/**
 * La commande d'équipe — le domaine pur : la liste des personnes, l'import, les paliers, le total.
 *
 * Neuf (MUZIMERCH ne l'a pas). Pensé pour la question qui bloque un responsable de club, de PME ou
 * d'association : qui veut quoi, en quelle taille, avec quel nom. Deux façons de saisir :
 *   • « par personne » : une ligne par personne (nom ou poste, taille, quantité, texte imprimé) ;
 *   • « par taille » : seulement des quantités par taille, quand les noms ne sont pas connus.
 * Le lien de collecte (niveau 2) remplit la même liste, une personne à la fois.
 *
 * Pur et sans réseau : la page, la route du lien et la fabrication de la commande s'en servent.
 */

import { prixUnitaireCentimes } from './prix';

export type Saisie = 'personne' | 'taille';
export type Livraison = 'groupee' | 'individuelle';

export interface LignePersonne {
  nom: string;
  taille: string;
  quantite: number;
  /** Prénom, numéro ou poste imprimé sur la pièce, quand le design le prévoit. */
  texteNominatif?: string;
}

/** Un palier : à partir de `quantiteMin` pièces, `remiseMargePct` % de la marge est retiré. */
export interface Palier {
  quantiteMin: number;
  remiseMargePct: number;
}

export const QUANTITE_MAX_LIGNE = 99;
export const PERSONNES_MAX = 500;
export const NOM_MAX = 80;
export const TEXTE_NOMINATIF_MAX = 40;

// ─── Validation ──────────────────────────────────────────────────────────────

export type ErreurLigne = 'nom' | 'taille' | 'quantite' | 'texte';

/** Ce qui ne va pas sur une ligne, ou une liste vide. `tailles` = les tailles proposées. */
export function erreursLigne(ligne: LignePersonne, tailles: readonly string[], saisie: Saisie): ErreurLigne[] {
  const erreurs: ErreurLigne[] = [];
  const nom = ligne.nom.trim();
  if (saisie === 'personne' && (nom.length === 0 || nom.length > NOM_MAX)) erreurs.push('nom');
  if (!tailles.includes(ligne.taille)) erreurs.push('taille');
  if (!Number.isInteger(ligne.quantite) || ligne.quantite < 1 || ligne.quantite > QUANTITE_MAX_LIGNE) erreurs.push('quantite');
  if ((ligne.texteNominatif ?? '').length > TEXTE_NOMINATIF_MAX) erreurs.push('texte');
  return erreurs;
}

// ─── Import (CSV ou copier-coller depuis un tableur) ─────────────────────────

export interface ResultatImport {
  lignes: LignePersonne[];
  /** Numéros (à partir de 1) des lignes du fichier ignorées, avec la raison. */
  ignorees: { numero: number; raison: 'taille' | 'quantite' | 'nom' | 'trop' }[];
}

/**
 * Lit « nom;taille;quantité[;texte] », une personne par ligne. Accepte aussi la tabulation (un
 * copier-coller d'Excel ou de Numbers) et la virgule. Une ligne d'en-tête est sautée si sa taille
 * n'est pas une taille proposée. La quantité manquante vaut 1. La taille se lit sans casse (« m » = « M »).
 */
export function importerListe(texte: string, tailles: readonly string[]): ResultatImport {
  const parCle = new Map(tailles.map((t) => [t.toUpperCase(), t]));
  const lignes: LignePersonne[] = [];
  const ignorees: ResultatImport['ignorees'] = [];
  const brutes = texte.replace(/^\uFEFF/, '').split(/\r?\n/);
  brutes.forEach((brute, i) => {
    const numero = i + 1;
    if (brute.trim() === '') return;
    const sep = brute.includes('\t') ? '\t' : brute.includes(';') ? ';' : ',';
    const [nomBrut = '', tailleBrute = '', quantiteBrute = '', texteBrut = ''] = brute.split(sep).map((c) => c.trim().replace(/^"(.*)"$/, '$1'));
    const taille = parCle.get(tailleBrute.toUpperCase());
    if (!taille) {
      // Une première ligne sans taille reconnue est un en-tête, pas une erreur.
      if (lignes.length === 0 && ignorees.length === 0 && numero === 1) return;
      ignorees.push({ numero, raison: 'taille' });
      return;
    }
    const quantite = quantiteBrute === '' ? 1 : Number(quantiteBrute);
    if (!Number.isInteger(quantite) || quantite < 1 || quantite > QUANTITE_MAX_LIGNE) {
      ignorees.push({ numero, raison: 'quantite' });
      return;
    }
    if (nomBrut.length > NOM_MAX) {
      ignorees.push({ numero, raison: 'nom' });
      return;
    }
    if (lignes.length >= PERSONNES_MAX) {
      ignorees.push({ numero, raison: 'trop' });
      return;
    }
    lignes.push({ nom: nomBrut, taille, quantite, ...(texteBrut ? { texteNominatif: texteBrut.slice(0, TEXTE_NOMINATIF_MAX) } : {}) });
  });
  return { lignes, ignorees };
}

// ─── Totaux et paliers ───────────────────────────────────────────────────────

export function nombreDePieces(lignes: readonly Pick<LignePersonne, 'quantite'>[]): number {
  return lignes.reduce((s, l) => s + (Number.isInteger(l.quantite) && l.quantite > 0 ? l.quantite : 0), 0);
}

/** Quantités par taille, dans l'ordre des tailles proposées (ce que Printful reçoit : une ligne par variante). */
export function repartitionParTaille(lignes: readonly LignePersonne[], tailles: readonly string[]): { taille: string; quantite: number }[] {
  return tailles
    .map((taille) => ({ taille, quantite: nombreDePieces(lignes.filter((l) => l.taille === taille)) }))
    .filter((r) => r.quantite > 0);
}

/** Le palier atteint (le plus haut dont le seuil est atteint), ou `undefined`. */
export function palierAtteint(pieces: number, paliers: readonly Palier[]): Palier | undefined {
  return [...paliers].sort((a, b) => b.quantiteMin - a.quantiteMin).find((p) => pieces >= p.quantiteMin && p.remiseMargePct > 0);
}

/** Le prochain palier et le nombre de pièces qui manquent pour l'atteindre. */
export function prochainPalier(pieces: number, paliers: readonly Palier[]): { palier: Palier; manque: number } | undefined {
  const suivant = [...paliers].sort((a, b) => a.quantiteMin - b.quantiteMin).find((p) => p.quantiteMin > pieces && p.remiseMargePct > 0);
  return suivant ? { palier: suivant, manque: suivant.quantiteMin - pieces } : undefined;
}

export interface Recapitulatif {
  pieces: number;
  palier?: Palier;
  prochain?: { palier: Palier; manque: number };
  prixUnitaireBaseCentimes: number;
  prixUnitaireCentimes: number;
  sousTotalCentimes: number;
  /** Ce que le palier fait gagner sur la commande entière. */
  economieCentimes: number;
}

/**
 * Le récapitulatif d'une commande d'équipe, hors port (le port vient de l'estimation Printful,
 * qui dépend de l'adresse et du mode de livraison).
 */
export function recapitulatif(entree: {
  lignes: readonly LignePersonne[];
  coutProduitCentimes: number;
  coutsImpressionCentimes: number[];
  margePct?: number;
  paliers: readonly Palier[];
}): Recapitulatif {
  const pieces = nombreDePieces(entree.lignes);
  const palier = palierAtteint(pieces, entree.paliers);
  const prochain = prochainPalier(pieces, entree.paliers);
  const base = prixUnitaireCentimes({
    coutProduitCentimes: entree.coutProduitCentimes,
    coutsImpressionCentimes: entree.coutsImpressionCentimes,
    margePct: entree.margePct,
  });
  const unitaire = prixUnitaireCentimes({
    coutProduitCentimes: entree.coutProduitCentimes,
    coutsImpressionCentimes: entree.coutsImpressionCentimes,
    margePct: entree.margePct,
    remiseMargePct: palier?.remiseMargePct ?? 0,
  });
  return {
    pieces,
    ...(palier ? { palier } : {}),
    ...(prochain ? { prochain } : {}),
    prixUnitaireBaseCentimes: base,
    prixUnitaireCentimes: unitaire,
    sousTotalCentimes: unitaire * pieces,
    economieCentimes: (base - unitaire) * pieces,
  };
}

// ─── Le lien de collecte ─────────────────────────────────────────────────────

/** Statut vu par une personne qui ouvre le lien. */
export type EtatLien = 'ouvert' | 'date_passee' | 'close';

export function etatLien(statut: string, dateLimite: Date | null, maintenant: Date = new Date()): EtatLien {
  if (statut !== 'collecte') return 'close';
  if (dateLimite && maintenant.getTime() > dateLimite.getTime()) return 'date_passee';
  return 'ouvert';
}
