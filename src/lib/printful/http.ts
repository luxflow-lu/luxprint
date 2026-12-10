/**
 * printful (LuxPrint) — minimal HTTP helper for the Printful v1 REST API.
 *
 * Dependency-free (uses global fetch). Isolates auth, base URL, error shape and
 * rate-limit awareness so the live client stays thin. Never logs the token.
 */

export const PRINTFUL_API_BASE = "https://api.printful.com";

export interface PrintfulHttpOptions {
  apiKey: string;
  baseUrl?: string;
  /** AbortSignal for cancellation / timeouts. */
  signal?: AbortSignal;
}

/**
 * Le nombre d'appels Printful qu'on laisse partir **en même temps**.
 *
 * ⚠️ UNE SEULE PAGE DE CATALOGUE EN DÉCLENCHAIT VINGT-QUATRE D'UN COUP. Chaque
 * vignette a besoin du prix de son produit, et le prix demande le produit
 * entier : `Promise.all` sur une page froide partait en rafale. Le plafond
 * Printful mesuré est de **120 requêtes par minute, partagé** entre le
 * catalogue, les prix, les guides de tailles et les mockups (checkpoint
 * muzimerch `K-02`, écosystème `K-03`) : cinq visiteurs sur cinq pages froides
 * au même instant suffisaient à l'atteindre.
 *
 * ⚠️ ET ÇA NE SE VOYAIT PAS. Un 429 n'affiche rien de particulier : la vignette
 * devient « Personnalisable » et la fiche se vide. On n'apprend la saturation
 * que par l'absence de prix — c'est-à-dire trop tard.
 *
 * ⚠️ CE PLAFOND EST PAR INSTANCE, PAS GLOBAL. En exécution sans serveur, chaque
 * instance a son propre compteur : ceci borne la **rafale** d'une page, pas le
 * total d'un pic de trafic. C'est la moitié du problème qu'un sémaphore peut
 * résoudre ; l'autre moitié est de ne pas redemander la même chose (cache long
 * sur les prix, côté application).
 *
 * Six : assez pour qu'une page de catalogue reste rapide (24 produits en quatre
 * vagues d'appels de ~200 ms), assez bas pour qu'une rafale ne consomme pas la
 * moitié du quota d'une minute.
 */
const APPELS_SIMULTANES_MAX = 6;

let enVol = 0;
const attente: (() => void)[] = [];

/**
 * Attend son tour, exécute, libère la place — même en cas d'échec.
 *
 * ⚠️ LE `finally` N'EST PAS DÉCORATIF : sans lui, un seul appel qui jette (un
 * 429, justement) retirerait une place pour toujours, et le sémaphore finirait
 * par bloquer toutes les lectures du catalogue. Un garde-fou qui se transforme
 * en panne est pire que pas de garde-fou.
 */
async function sousPlafond<T>(appel: () => Promise<T>): Promise<T> {
  /*
    ⚠️ LA PLACE SE TRANSMET, ELLE NE SE REND PAS POUR ÊTRE REPRISE. Une
    première version rendait la place (`enVol -= 1`) **puis** réveillait le
    suivant, qui la reprenait (`enVol += 1`). Entre les deux, un appelant
    arrivant trouvait `enVol` à cinq et passait : sept appels en vol pour un
    plafond de six. Un garde-fou qui déborde d'un cran à chaque vague ne plafonne
    plus rien.
  */
  if (enVol >= APPELS_SIMULTANES_MAX) {
    // On hérite de la place de celui qui nous réveille : elle reste comptée.
    await new Promise<void>((resoudre) => attente.push(resoudre));
  } else {
    enVol += 1;
  }

  try {
    return await appel();
  } finally {
    const suivant = attente.shift();
    if (suivant) suivant();
    else enVol -= 1;
  }
}

/** Lecture du nombre d'appels en vol — pour les tests, qui mesurent le pic. */
export function appelsEnVol(): number {
  return enVol;
}

/** Envelope every v1 endpoint wraps its payload in. */
interface PrintfulEnvelope<T> {
  code: number;
  result: T;
  error?: { reason?: string; message?: string };
}

export class PrintfulApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly path: string,
  ) {
    super(message);
    this.name = "PrintfulApiError";
  }
}

/**
 * Le statut qui fait foi.
 *
 * L'API v1 répond parfois **HTTP 200 avec un code d'erreur dans l'enveloppe**
 * (`{ code: 404, error: {...} }`). Se fier au seul statut de la réponse ferait
 * alors passer une absence pour une panne — et inversement. Le code de
 * l'enveloppe l'emporte dès qu'il signale une erreur.
 */
function effectiveStatus(resStatus: number, bodyCode?: number): number {
  return bodyCode != null && bodyCode >= 400 ? bodyCode : resStatus;
}

/**
 * « Ce produit n'existe pas » — la seule erreur qu'il soit légitime de mémoriser.
 *
 * Tout le reste (429, 5xx, délai dépassé, coupure réseau) est un échec
 * d'appel : il ne dit rien sur la ressource, il dit seulement qu'on n'a pas pu
 * la demander. Confondre les deux, c'est transformer un incident d'une seconde
 * en panne d'une heure, parce que le `null` d'un échec est mis en cache comme
 * s'il était une réponse.
 */
export function isNotFound(error: unknown): boolean {
  return error instanceof PrintfulApiError && error.status === 404;
}

/**
 * GET a v1 endpoint and unwrap its `result`. Throws PrintfulApiError on non-2xx
 * or on an error envelope. `path` starts with "/" (e.g. "/products/71").
 */
export async function printfulGet<T>(path: string, opts: PrintfulHttpOptions): Promise<T> {
  const base = opts.baseUrl ?? PRINTFUL_API_BASE;
  const res = await sousPlafond(() =>
    fetch(`${base}${path}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${opts.apiKey}`,
        "Content-Type": "application/json",
      },
      signal: opts.signal,
    }),
  );

  let body: PrintfulEnvelope<T> | undefined;
  try {
    body = (await res.json()) as PrintfulEnvelope<T>;
  } catch {
    // fall through to status-based error below
  }

  if (res.status === 429) {
    throw new PrintfulApiError("Printful rate limit reached (429)", 429, path);
  }
  if (!res.ok || !body || body.code >= 400) {
    const reason = body?.error?.reason || body?.error?.message || res.statusText;
    throw new PrintfulApiError(
      `Printful GET ${path} failed: ${reason}`,
      effectiveStatus(res.status, body?.code),
      path,
    );
  }
  return body.result;
}

/** Envelope every v2 endpoint wraps its payload in (`data` instead of `result`). */
interface PrintfulV2Envelope<T> {
  data?: T;
  error?: { reason?: string; message?: string };
}

/**
 * GET a v2 endpoint (base + "/v2/...") and unwrap its `data`. The v2 API uses a
 * `{ data }` envelope (not `{ result }`) and is read-only where we use it
 * (catalog pricing). Throws PrintfulApiError on non-2xx or an error body.
 */
export async function printfulGetV2<T>(path: string, opts: PrintfulHttpOptions): Promise<T> {
  const base = opts.baseUrl ?? PRINTFUL_API_BASE;
  const res = await sousPlafond(() =>
    fetch(`${base}${path}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${opts.apiKey}`,
        "Content-Type": "application/json",
      },
      signal: opts.signal,
    }),
  );

  let body: PrintfulV2Envelope<T> | undefined;
  try {
    body = (await res.json()) as PrintfulV2Envelope<T>;
  } catch {
    // fall through to status-based error below
  }

  if (res.status === 429) {
    throw new PrintfulApiError("Printful rate limit reached (429)", 429, path);
  }
  if (!res.ok || !body || body.data === undefined) {
    const reason = body?.error?.reason || body?.error?.message || res.statusText;
    throw new PrintfulApiError(`Printful GET ${path} failed: ${reason}`, res.status, path);
  }
  return body.data;
}

/**
 * POST a v1 endpoint and unwrap its `result`. Used for the (free) Mockup
 * Generator — NOT for orders. Throws PrintfulApiError on non-2xx / error body.
 */
/**
 * Suppression (v1). Printful s'en sert pour ANNULER une commande : elle n'est
 * réellement supprimée que tant qu'elle n'est pas partie en production, sinon
 * l'API refuse — et ce refus est une information, pas une panne.
 */
export async function printfulDelete<T>(path: string, opts: PrintfulHttpOptions): Promise<T> {
  const base = opts.baseUrl ?? PRINTFUL_API_BASE;
  const res = await sousPlafond(() =>
    fetch(`${base}${path}`, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${opts.apiKey}`,
        "Content-Type": "application/json",
      },
      signal: opts.signal,
    }),
  );

  let body: PrintfulEnvelope<T> | undefined;
  try {
    body = (await res.json()) as PrintfulEnvelope<T>;
  } catch {
    // fall through to status-based error below
  }

  if (res.status === 429) {
    throw new PrintfulApiError("Printful rate limit reached (429)", 429, path);
  }
  if (!res.ok || !body || body.code >= 400) {
    const reason = body?.error?.reason || body?.error?.message || res.statusText;
    throw new PrintfulApiError(
      `Printful DELETE ${path} failed: ${reason}`,
      effectiveStatus(res.status, body?.code),
      path,
    );
  }
  return body.result;
}

export async function printfulPost<T>(
  path: string,
  payload: unknown,
  opts: PrintfulHttpOptions,
): Promise<T> {
  const base = opts.baseUrl ?? PRINTFUL_API_BASE;
  const res = await sousPlafond(() =>
    fetch(`${base}${path}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${opts.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: opts.signal,
    }),
  );

  let body: PrintfulEnvelope<T> | undefined;
  try {
    body = (await res.json()) as PrintfulEnvelope<T>;
  } catch {
    // fall through to status-based error below
  }

  if (res.status === 429) {
    throw new PrintfulApiError("Printful rate limit reached (429)", 429, path);
  }
  if (!res.ok || !body || body.code >= 400) {
    const reason = body?.error?.reason || body?.error?.message || res.statusText;
    throw new PrintfulApiError(
      `Printful POST ${path} failed: ${reason}`,
      effectiveStatus(res.status, body?.code),
      path,
    );
  }
  return body.result;
}
