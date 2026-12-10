/**
 * Le prix de vente LuxPrint — pur, sans réseau, utilisable côté serveur comme dans le navigateur.
 *
 * Porté de MUZIMERCH (`lib/cart.ts`, partie prix), qui suit le modèle de Printful :
 *   • le prix d'un produit Printful COMPREND la première impression ;
 *   • chaque emplacement EN PLUS coûte son coût d'impression réel ;
 *   • la marge LuxPrint porte sur le PRODUIT seulement, jamais sur les impressions.
 *
 * Tout montant interne est en CENTIMES entiers : aucun arrondi flottant ne doit séparer le prix
 * affiché du prix encaissé. Les coûts Printful arrivent en euros (décimaux) et sont convertis une fois.
 */

/** Marge par défaut sur le produit. ⚠️ Provisoire : reprise de MUZIMERCH, à confirmer par Max. */
export const MARGE_PRODUIT_PCT_DEFAUT = 20;

/** Euros (décimaux, venus de Printful) vers centimes entiers. */
export function versCentimes(euros: number): number {
  if (!Number.isFinite(euros) || euros < 0) throw new RangeError(`montant invalide : ${euros}`);
  return Math.round(euros * 100);
}

/** Arrondi d'un pourcentage appliqué à des centimes (au centime le plus proche). */
function appliquer(centimes: number, pct: number): number {
  return Math.round((centimes * pct) / 100);
}

/**
 * Prix de vente d'un produit : coût Printful + marge, la remise d'équipe portant sur la MARGE seule.
 * Jamais sous le coût : une remise de 100 % vend au prix coûtant, pas en dessous.
 */
export function prixProduitCentimes(coutCentimes: number, margePct = MARGE_PRODUIT_PCT_DEFAUT, remiseMargePct = 0): number {
  if (margePct < 0) throw new RangeError('marge négative');
  const remise = Math.min(100, Math.max(0, remiseMargePct));
  const marge = appliquer(coutCentimes, margePct);
  return coutCentimes + marge - appliquer(marge, remise);
}

/**
 * Coût réel d'impression d'un emplacement pour une technique, tolérant à la divergence des
 * identifiants de Printful v2 : les prix de broderie arrivent préfixés (`embroidery_chest_left`)
 * quand le gabarit dit `chest_left`, ou l'inverse. Sans cette tolérance, la zone est facturée 0 :
 * une broderie offerte, vendue à perte (constaté dans MUZIMERCH).
 */
export function coutImpressionEmplacement(
  prixParTechnique: Record<string, Record<string, number>> | undefined,
  technique: string,
  emplacement: string,
): number {
  const parEmplacement = prixParTechnique?.[technique];
  if (!parEmplacement) return 0;
  const exact = parEmplacement[emplacement];
  if (typeof exact === 'number') return exact;
  const sansTechnique = (id: string) => (technique && id.startsWith(`${technique}_`) ? id.slice(technique.length + 1) : id);
  const cible = sansTechnique(emplacement);
  for (const cle of Object.keys(parEmplacement)) {
    if (sansTechnique(cle) === cible) return parEmplacement[cle] as number;
  }
  return 0;
}

/**
 * Coût des emplacements EN PLUS, au prix coûtant : le plus cher est compris dans le produit,
 * les autres s'additionnent (c'est ce que fait l'estimateur de Printful).
 */
export function impressionsEnPlusCentimes(coutsCentimes: number[]): number {
  if (coutsCentimes.length <= 1) return 0;
  const total = coutsCentimes.reduce((s, c) => s + c, 0);
  return total - Math.max(...coutsCentimes);
}

/** Prix unitaire d'une pièce : produit (1ʳᵉ impression comprise) + impressions en plus. */
export function prixUnitaireCentimes(entree: {
  coutProduitCentimes: number;
  coutsImpressionCentimes: number[];
  margePct?: number;
  remiseMargePct?: number;
}): number {
  return (
    prixProduitCentimes(entree.coutProduitCentimes, entree.margePct, entree.remiseMargePct) +
    impressionsEnPlusCentimes(entree.coutsImpressionCentimes)
  );
}

const euros = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });

/** « 17,90 € » — l'espace insécable de `Intl` est gardée. */
export function formaterEuros(centimes: number): string {
  return euros.format(centimes / 100);
}
