/**
 * printful (LuxPrint) — order request/response mapping.
 *
 * Kept apart from the catalog maps: this is the ORDER surface. Today it covers
 * only cost ESTIMATION (`/orders/estimate-costs`), which creates NO order and is
 * safe to call at checkout. Order CREATION mapping joins here in the payment lot,
 * and only ever runs after Stripe capture.
 */

import type {
  DeliveryWindow,
  OrderDraft,
  OrderEstimate,
  OrderRecipient,
  OrderResult,
  OrderStatus,
  ShippingRateRequest,
} from "./types";

/** Printful's `costs` block (amounts come back as strings or numbers). */
interface RawEstimateCosts {
  currency?: string;
  subtotal?: number | string;
  shipping?: number | string;
  tax?: number | string;
  vat?: number | string;
  total?: number | string;
}

/** `POST /orders/estimate-costs` result. */
export interface RawEstimateResult {
  costs?: RawEstimateCosts;
}

const num = (v: unknown): number => {
  const n = typeof v === "string" ? parseFloat(v) : typeof v === "number" ? v : 0;
  return Number.isFinite(n) ? n : 0;
};
const round2 = (n: number): number => Math.round(n * 100) / 100;

/**
 * Le destinataire au format v1 (`address2`, `state_code`, `phone`, `email`).
 *
 * ⚠️ UNE SEULE FONCTION POUR L'ESTIMATION ET LA COMMANDE. Le complément
 * d'adresse, la région et le téléphone étaient enregistrés mais jamais
 * transmis : le colis partait sans « Bât. B », et le transporteur sans numéro
 * à appeler. Deux copies du même bloc avaient dérivé ensemble ; une seule ne
 * peut plus dériver. Les champs absents ne sont pas envoyés du tout, plutôt
 * qu'en chaîne vide que Printful lirait comme une valeur.
 */
function toRecipientPayload(r: OrderRecipient): Record<string, unknown> {
  return {
    name: r.name,
    address1: r.address1,
    ...(r.address2 ? { address2: r.address2 } : {}),
    city: r.city,
    ...(r.stateCode ? { state_code: r.stateCode } : {}),
    country_code: r.countryCode,
    zip: r.zip,
    ...(r.phone ? { phone: r.phone } : {}),
    ...(r.email ? { email: r.email } : {}),
  };
}

/**
 * Build the estimate-costs payload from a draft. Files carry only `type`
 * (placement) + `url`: geometry doesn't affect cost, so we send the minimum
 * Printful needs and nothing it might reject.
 */
export function toEstimatePayload(draft: OrderDraft): Record<string, unknown> {
  return {
    recipient: toRecipientPayload(draft.recipient),
    items: draft.items.map((it) => ({
      variant_id: it.variantId,
      quantity: it.quantity,
      files: it.files.map((f) => ({ type: f.placementId, url: f.url })),
    })),
  };
}

/**
 * Map Printful's cost estimate to our shape. `costs` is what Printful charges US
 * (the cost side, used for shipping pass-through + margin), not the retail price.
 * EU tax lands under `vat`; some responses use `tax` — we sum both (one is 0).
 */
export function mapOrderEstimate(raw: RawEstimateResult): OrderEstimate {
  const c = raw.costs ?? {};
  const productCost = round2(num(c.subtotal));
  const shippingCost = round2(num(c.shipping));
  const taxCost = round2(num(c.tax) + num(c.vat));
  const total = num(c.total) ? round2(num(c.total)) : round2(productCost + shippingCost + taxCost);
  return { productCost, shippingCost, taxCost, total, currency: c.currency ?? "EUR" };
}

/**
 * `POST /shipping/rates` — une option d'expédition.
 *
 * ⚠️ LES NOMS SONT EN camelCase ICI, pas en snake_case. Tout le reste de la v1
 * rend `country_code`, `external_id`, `min_delivery_days`… mais cet endroit
 * précis rend `minDeliveryDays` et `minDeliveryDate` : mesuré sur la réponse
 * réelle des quinze destinations. Les deux formes sont lues, parce qu'un champ
 * manquant ferait disparaître le délai annoncé sans rien casser de visible.
 */
interface RawShippingRate {
  id?: string;
  name?: string;
  rate?: number | string;
  currency?: string;
  minDeliveryDays?: number;
  maxDeliveryDays?: number;
  min_delivery_days?: number;
  max_delivery_days?: number;
  minDeliveryDate?: string;
  maxDeliveryDate?: string;
  min_delivery_date?: string;
  max_delivery_date?: string;
}

/** `POST /shipping/rates` result. */
export type RawShippingRates = RawShippingRate[];

/**
 * Charge utile des tarifs d'expédition.
 *
 * ⚠️ `locale: "fr_FR"` N'EST PAS COSMÉTIQUE : sans elle, Printful renvoie
 * « Flat Rate (Estimated delivery: Oct 19⁠–22) », qu'on afficherait à un client
 * francophone ou qu'on devrait réécrire — donc réinventer. Avec elle, le
 * libellé et les dates arrivent déjà en français.
 *
 * Les fichiers ne sont pas envoyés : le transport ne dépend que des variantes
 * et de la destination, et un visuel en data-URL ferait échouer l'appel.
 */
export function toRatesPayload(draft: OrderDraft): Record<string, unknown> {
  return {
    recipient: {
      address1: draft.recipient.address1,
      city: draft.recipient.city,
      country_code: draft.recipient.countryCode,
      zip: draft.recipient.zip,
    },
    items: draft.items.map((it) => ({
      variant_id: it.variantId,
      quantity: it.quantity,
    })),
    currency: "EUR",
    locale: "fr_FR",
  };
}

/**
 * La fenêtre de livraison la plus tôt parmi les options proposées.
 *
 * ⚠️ ON PREND LA PLUS LENTE DES BORNES HAUTES, PAS LA PLUS FLATTEUSE. Quand
 * Printful propose plusieurs transporteurs, on retient celui dont la borne
 * **haute** est la plus proche : c'est la seule option qu'on peut tenir sans
 * savoir lequel partira. Promettre la fourchette du plus rapide alors que
 * l'envoi partira peut-être par l'autre, c'est se donner tort d'avance.
 */
export function mapShippingWindow(raw: RawShippingRates | undefined): DeliveryWindow | undefined {
  const options = (raw ?? [])
    .map((r) => ({
      minDays: r.minDeliveryDays ?? r.min_delivery_days,
      maxDays: r.maxDeliveryDays ?? r.max_delivery_days,
      minDate: r.minDeliveryDate ?? r.min_delivery_date,
      maxDate: r.maxDeliveryDate ?? r.max_delivery_date,
      rate: r.rate != null ? round2(num(r.rate)) : undefined,
      currency: r.currency ?? "EUR",
    }))
    .filter((o) => o.maxDays != null || o.maxDate != null);

  if (options.length === 0) return undefined;

  const [choisie] = options.sort((a, b) => {
    if (a.maxDate && b.maxDate && a.maxDate !== b.maxDate) return a.maxDate < b.maxDate ? -1 : 1;
    return (a.maxDays ?? 99) - (b.maxDays ?? 99);
  });

  // `choisie` existe : `options` n'est pas vide et `sort` conserve la longueur.
  const o = choisie as (typeof options)[number];
  return {
    ...(o.minDays != null ? { minDays: o.minDays } : {}),
    ...(o.maxDays != null ? { maxDays: o.maxDays } : {}),
    ...(o.minDate ? { minDate: o.minDate } : {}),
    ...(o.maxDate ? { maxDate: o.maxDate } : {}),
    ...(o.rate != null ? { rate: o.rate } : {}),
    currency: o.currency,
  };
}

/**
 * Charge utile du port pour une destination connue seulement par son pays.
 *
 * Avant l'adresse, on ne sait que le pays visé et ce qui part. Printful s'en
 * contente (mesuré le 2026-10-31 : le pays seul rend 200), et une rue inventée
 * pour remplir le formulaire ne changerait rien au tarif.
 */
export function toShippingRatePayload(request: ShippingRateRequest): Record<string, unknown> {
  return {
    recipient: { country_code: request.countryCode },
    items: request.items.map((it) => ({ variant_id: it.variantId, quantity: it.quantity })),
    currency: "EUR",
    locale: "fr_FR",
  };
}

/**
 * Le tarif de l'option `STANDARD`, seule option que le tunnel facture.
 *
 * ⚠️ C'EST `STANDARD` ET RIEN D'AUTRE, PAS LE MOINS CHER NI LE PREMIER. La
 * commande reprend le port d'`estimate-costs`, et ce montant égale `STANDARD`
 * sur les sept paniers comparés le 2026-10-31 (quantités, variantes, panier
 * mixte, Allemagne, Royaume-Uni). Les autres options existent à côté :
 * `PRINTFUL_FAST` à 11,59 € pour un mug à 6,44 €. `rate` de `DeliveryWindow` ne
 * convient pas : il suit l'option la plus rapide, donc parfois celle-là.
 *
 * Rend `undefined` si `STANDARD` manque ou si le montant ne se lit pas : il n'y
 * a alors rien à annoncer, et surtout pas un chiffre de repli.
 */
export function mapStandardShippingRate(raw: RawShippingRates | undefined): number | undefined {
  const standard = (raw ?? []).find((r) => r.id === "STANDARD");
  if (!standard || (standard.currency ?? "EUR") !== "EUR") return undefined;
  const rate = round2(num(standard.rate));
  return rate > 0 ? rate : undefined;
}

/**
 * Build the create-order payload from a draft. Unlike the estimate, files carry
 * their `position` so the print lands exactly where the customer placed it. This
 * creates a DRAFT by default (no `confirm`) — nothing is submitted for fulfillment
 * or charged until a deliberate, separate confirmation step.
 */
export function toOrderPayload(draft: OrderDraft): Record<string, unknown> {
  return {
    external_id: draft.externalId,
    recipient: toRecipientPayload(draft.recipient),
    items: draft.items.map((it) => ({
      variant_id: it.variantId,
      quantity: it.quantity,
      files: it.files.map((f) => ({
        type: f.placementId,
        url: f.url,
        ...(f.position ? { position: f.position } : {}),
      })),
    })),
  };
}

/** Printful's order object (create/get). Amounts/ids come back loosely typed. */
export interface RawOrderResult {
  id?: number | string;
  external_id?: string;
  status?: string;
}

const ORDER_STATUSES: readonly OrderStatus[] = [
  "draft",
  "pending",
  "confirmed",
  "fulfilled",
  "shipped",
  "canceled",
  "failed",
];

/** Map Printful's order object to our shape; unknown statuses fold to "pending". */
export function mapOrderResult(raw: RawOrderResult): OrderResult {
  const raw_status = (raw.status ?? "").toLowerCase();
  const status = ORDER_STATUSES.includes(raw_status as OrderStatus)
    ? (raw_status as OrderStatus)
    : "pending";
  return {
    orderId: String(raw.id ?? ""),
    externalId: raw.external_id ?? "",
    status,
  };
}
