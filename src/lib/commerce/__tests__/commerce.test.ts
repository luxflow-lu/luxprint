import { describe, expect, it } from 'vitest';

import {
  coutImpressionEmplacement,
  formaterEuros,
  impressionsEnPlusCentimes,
  prixProduitCentimes,
  prixUnitaireCentimes,
  versCentimes,
} from '../prix';
import {
  erreursLigne,
  etatLien,
  importerListe,
  palierAtteint,
  prochainPalier,
  recapitulatif,
  repartitionParTaille,
  type Palier,
} from '../equipe';
import { empreinteJeton, formeDeJeton, memeEmpreinte, nouveauJeton } from '../jeton';

const TAILLES = ['S', 'M', 'L', 'XL'];

describe('prix', () => {
  it('convertit les euros de Printful en centimes sans dérive flottante', () => {
    expect(versCentimes(12.95)).toBe(1295);
    expect(versCentimes(0.1 + 0.2)).toBe(30);
    expect(() => versCentimes(-1)).toThrow();
    expect(() => versCentimes(Number.NaN)).toThrow();
  });

  it('ajoute la marge au produit seulement', () => {
    expect(prixProduitCentimes(1000)).toBe(1200);
    expect(prixProduitCentimes(1000, 30)).toBe(1300);
  });

  it('la remise d\'équipe porte sur la marge, jamais sous le coût', () => {
    expect(prixProduitCentimes(1000, 20, 50)).toBe(1100);
    expect(prixProduitCentimes(1000, 20, 100)).toBe(1000);
    expect(prixProduitCentimes(1000, 20, 250)).toBe(1000);
  });

  it('compte le plus cher des emplacements comme compris, les autres au prix coûtant', () => {
    expect(impressionsEnPlusCentimes([])).toBe(0);
    expect(impressionsEnPlusCentimes([525])).toBe(0);
    expect(impressionsEnPlusCentimes([525, 260, 525])).toBe(785);
    expect(prixUnitaireCentimes({ coutProduitCentimes: 1000, coutsImpressionCentimes: [525, 260] })).toBe(1460);
  });

  it('trouve le coût de broderie malgré le préfixe de technique (sinon : broderie offerte)', () => {
    const prix = { embroidery: { embroidery_chest_left: 2.6 }, dtg: { front: 5.25 } };
    expect(coutImpressionEmplacement(prix, 'embroidery', 'chest_left')).toBe(2.6);
    expect(coutImpressionEmplacement({ embroidery: { chest_left: 2.6 } }, 'embroidery', 'embroidery_chest_left')).toBe(2.6);
    expect(coutImpressionEmplacement(prix, 'dtg', 'front')).toBe(5.25);
    expect(coutImpressionEmplacement(prix, 'dtg', 'back')).toBe(0);
    expect(coutImpressionEmplacement(undefined, 'dtg', 'front')).toBe(0);
  });

  it('formate en euros à la française', () => {
    expect(formaterEuros(1790).replace(/\s/g, ' ')).toBe('17,90 €');
  });
});

describe('commande d\'équipe : la liste', () => {
  it('signale le nom manquant en saisie par personne, pas en saisie par taille', () => {
    const ligne = { nom: '  ', taille: 'M', quantite: 1 };
    expect(erreursLigne(ligne, TAILLES, 'personne')).toEqual(['nom']);
    expect(erreursLigne(ligne, TAILLES, 'taille')).toEqual([]);
  });

  it('refuse une taille non proposée et une quantité hors bornes', () => {
    expect(erreursLigne({ nom: 'Camille', taille: '3XL', quantite: 0 }, TAILLES, 'personne')).toEqual(['taille', 'quantite']);
    expect(erreursLigne({ nom: 'Camille', taille: 'M', quantite: 1.5 }, TAILLES, 'personne')).toEqual(['quantite']);
  });

  it('importe le format de la maquette, saute l\'en-tête et lit la taille sans casse', () => {
    const r = importerListe('Nom;Taille;Quantité\nCamille;m;1\nLéo;XL;2\n\nSam;L', TAILLES);
    expect(r.lignes).toEqual([
      { nom: 'Camille', taille: 'M', quantite: 1 },
      { nom: 'Léo', taille: 'XL', quantite: 2 },
      { nom: 'Sam', taille: 'L', quantite: 1 },
    ]);
    expect(r.ignorees).toEqual([]);
  });

  it('accepte un copier-coller de tableur (tabulations) et le texte imprimé', () => {
    const r = importerListe('Camille\tM\t1\tCAMILLE 7', TAILLES);
    expect(r.lignes).toEqual([{ nom: 'Camille', taille: 'M', quantite: 1, texteNominatif: 'CAMILLE 7' }]);
  });

  it('dit quelles lignes il ignore, et pourquoi', () => {
    const r = importerListe('Camille;M;1\nLéo;XXS;1\nSam;L;0\nNoé;S;abc', TAILLES);
    expect(r.lignes).toHaveLength(1);
    expect(r.ignorees).toEqual([
      { numero: 2, raison: 'taille' },
      { numero: 3, raison: 'quantite' },
      { numero: 4, raison: 'quantite' },
    ]);
  });

  it('répartit par taille dans l\'ordre des tailles proposées', () => {
    const lignes = [
      { nom: 'a', taille: 'L', quantite: 2 },
      { nom: 'b', taille: 'S', quantite: 1 },
      { nom: 'c', taille: 'L', quantite: 1 },
    ];
    expect(repartitionParTaille(lignes, TAILLES)).toEqual([
      { taille: 'S', quantite: 1 },
      { taille: 'L', quantite: 3 },
    ]);
  });
});

describe('commande d\'équipe : paliers et total', () => {
  const paliers: Palier[] = [
    { quantiteMin: 50, remiseMargePct: 50 },
    { quantiteMin: 10, remiseMargePct: 25 },
  ];

  it('prend le plus haut palier atteint, et ignore un palier à 0 %', () => {
    expect(palierAtteint(9, paliers)).toBeUndefined();
    expect(palierAtteint(10, paliers)?.quantiteMin).toBe(10);
    expect(palierAtteint(80, paliers)?.quantiteMin).toBe(50);
    expect(palierAtteint(80, [{ quantiteMin: 1, remiseMargePct: 0 }])).toBeUndefined();
  });

  it('dit combien de pièces manquent pour le palier suivant', () => {
    expect(prochainPalier(7, paliers)).toEqual({ palier: { quantiteMin: 10, remiseMargePct: 25 }, manque: 3 });
    expect(prochainPalier(60, paliers)).toBeUndefined();
  });

  it('calcule le récapitulatif : 12 pièces, palier 10, économie chiffrée', () => {
    const lignes = Array.from({ length: 12 }, (_, i) => ({ nom: `P${i}`, taille: 'M', quantite: 1 }));
    const r = recapitulatif({ lignes, coutProduitCentimes: 2000, coutsImpressionCentimes: [525], paliers });
    // base : 2000 + 400 = 2400 ; palier 25 % de la marge : 2000 + 300 = 2300
    expect(r.pieces).toBe(12);
    expect(r.prixUnitaireBaseCentimes).toBe(2400);
    expect(r.prixUnitaireCentimes).toBe(2300);
    expect(r.sousTotalCentimes).toBe(27600);
    expect(r.economieCentimes).toBe(1200);
    expect(r.prochain?.manque).toBe(38);
  });

  it('sans palier défini, aucune remise (les paliers sont « à confirmer »)', () => {
    const r = recapitulatif({ lignes: [{ nom: 'a', taille: 'M', quantite: 30 }], coutProduitCentimes: 1000, coutsImpressionCentimes: [], paliers: [] });
    expect(r.prixUnitaireCentimes).toBe(1200);
    expect(r.economieCentimes).toBe(0);
    expect(r.palier).toBeUndefined();
  });
});

describe('lien de collecte', () => {
  it('est ouvert pendant la collecte, fermé après la date limite ou la clôture', () => {
    const demain = new Date(Date.now() + 86_400_000);
    const hier = new Date(Date.now() - 86_400_000);
    expect(etatLien('collecte', demain)).toBe('ouvert');
    expect(etatLien('collecte', null)).toBe('ouvert');
    expect(etatLien('collecte', hier)).toBe('date_passee');
    expect(etatLien('close', demain)).toBe('close');
    expect(etatLien('brouillon', null)).toBe('close');
  });

  it('produit un jeton imprévisible et ne garde que son empreinte', () => {
    const a = nouveauJeton();
    const b = nouveauJeton();
    expect(a.jeton).not.toBe(b.jeton);
    expect(formeDeJeton(a.jeton)).toBe(true);
    expect(a.empreinte).toMatch(/^[0-9a-f]{64}$/);
    expect(a.empreinte).toBe(empreinteJeton(a.jeton));
    expect(memeEmpreinte(a.empreinte, empreinteJeton(a.jeton))).toBe(true);
    expect(memeEmpreinte(a.empreinte, b.empreinte)).toBe(false);
    expect(formeDeJeton('../../etc')).toBe(false);
  });
});

import { MESSAGE_MAX, messageDevisEquipe } from '../devis-equipe';

describe('message du devis d\'équipe', () => {
  const textes = {
    entete: 'Commande d\'équipe : {produit} ({ref}).',
    pieces: '{n} pièce(s), saisie {saisie}, livraison {livraison}.',
    repartition: 'Répartition : {liste}.',
    liste: 'Liste :',
    tropLongue: 'Liste de {n} personnes trop longue.',
    precisions: 'Précisions :',
  };
  const base = { textes, produit: { nom: 'Sweat', ref: 'Gildan 18500' }, saisie: 'par personne', livraison: 'groupée', tailles: TAILLES };

  it('donne la répartition par taille et la liste nominative', () => {
    const m = messageDevisEquipe({
      ...base,
      nominative: true,
      precisions: 'Logo blanc.',
      lignes: [
        { nom: 'Camille', taille: 'M', quantite: 1, texteNominatif: 'CAM 7' },
        { nom: 'Léo', taille: 'L', quantite: 2 },
      ],
    });
    expect(m).toContain('3 pièce(s)');
    expect(m).toContain('Répartition : M × 1, L × 2.');
    expect(m).toContain('Camille · M · × 1 · « CAM 7 »');
    expect(m).toContain('Léo · L · × 2');
    expect(m.endsWith('Logo blanc.')).toBe(true);
  });

  it('reste sous la borne du paquet : une liste énorme devient la répartition seule', () => {
    const lignes = Array.from({ length: 400 }, (_, i) => ({ nom: `Personne numéro ${i} · service logistique`, taille: 'M', quantite: 1 }));
    const m = messageDevisEquipe({ ...base, nominative: true, lignes });
    expect(m.length).toBeLessThanOrEqual(MESSAGE_MAX);
    expect(m).toContain('Répartition : M × 400.');
    expect(m).toContain('Liste de 400 personnes trop longue.');
  });
});
