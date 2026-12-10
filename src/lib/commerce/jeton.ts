/**
 * Le jeton d'un lien de collecte : 32 octets aléatoires en base64url dans l'adresse, et seulement
 * son empreinte sha256 en base. Côté serveur uniquement (Node `crypto`).
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export function nouveauJeton(): { jeton: string; empreinte: string } {
  const jeton = randomBytes(32).toString('base64url');
  return { jeton, empreinte: empreinteJeton(jeton) };
}

/** Empreinte hexadécimale (64 caractères), la forme qu'exige la base. */
export function empreinteJeton(jeton: string): string {
  return createHash('sha256').update(jeton, 'utf8').digest('hex');
}

/** Un jeton reçu a-t-il la forme d'un des nôtres ? Refuser tôt évite une requête en base. */
export function formeDeJeton(jeton: string): boolean {
  return /^[A-Za-z0-9_-]{43}$/.test(jeton);
}

/** Comparaison à temps constant de deux empreintes. */
export function memeEmpreinte(a: string, b: string): boolean {
  const x = Buffer.from(a, 'hex');
  const y = Buffer.from(b, 'hex');
  return x.length === 32 && y.length === 32 && timingSafeEqual(x, y);
}
