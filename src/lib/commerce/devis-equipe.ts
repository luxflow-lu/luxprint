/**
 * Le message d'une demande de devis d'équipe (origine `equipe` de /api/demande).
 *
 * Tant que le panier n'existe pas, la commande d'équipe part en demande de devis : ce message est ce
 * que LuxPrint lit pour chiffrer. Il doit tenir dans la borne du paquet @luxflow/contacts
 * (5 000 caractères) : au-delà, la liste nominative est remplacée par la répartition par taille, qui
 * suffit à chiffrer, et le message dit que la liste sera demandée.
 */
import { nombreDePieces, repartitionParTaille, type LignePersonne } from './equipe';

export const MESSAGE_MAX = 5000;

export interface TextesMessage {
  entete: string;
  pieces: string;
  repartition: string;
  liste: string;
  tropLongue: string;
  precisions: string;
}

const remplir = (modele: string, v: Record<string, string | number>) =>
  modele.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? `{${k}}`));

export function messageDevisEquipe(entree: {
  textes: TextesMessage;
  produit: { nom: string; ref: string };
  saisie: string;
  livraison: string;
  tailles: readonly string[];
  lignes: readonly LignePersonne[];
  nominative: boolean;
  precisions?: string;
}): string {
  const { textes: t } = entree;
  const pieces = nombreDePieces(entree.lignes);
  const repartition = repartitionParTaille(entree.lignes, entree.tailles)
    .map((r) => `${r.taille} × ${r.quantite}`)
    .join(', ');
  const tete = [
    remplir(t.entete, { produit: entree.produit.nom, ref: entree.produit.ref }),
    remplir(t.pieces, { n: pieces, saisie: entree.saisie, livraison: entree.livraison }),
    remplir(t.repartition, { liste: repartition }),
  ];
  const precisions = entree.precisions?.trim() ? ['', t.precisions, entree.precisions.trim()] : [];

  const liste = entree.nominative
    ? ['', t.liste, ...entree.lignes.map((l) => [l.nom.trim(), l.taille, `× ${l.quantite}`, l.texteNominatif?.trim() ? `« ${l.texteNominatif.trim()} »` : ''].filter(Boolean).join(' · '))]
    : [];

  const complet = [...tete, ...liste, ...precisions].join('\n');
  if (complet.length <= MESSAGE_MAX) return complet;

  const court = [...tete, '', remplir(t.tropLongue, { n: entree.lignes.length }), ...precisions].join('\n');
  return court.slice(0, MESSAGE_MAX);
}
