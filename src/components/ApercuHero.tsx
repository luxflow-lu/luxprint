"use client";
/**
 * L'illustration du hero de l'accueil (maquette : carte vitrée du sweat « Maison Lumen » + coloris,
 * et la carte de boutique). Décorative et fictive : Maison Lumen n'est pas un client. Les pastilles
 * de coloris changent la teinte du sweat (`aria-pressed`, comme les pastilles de la maquette).
 * Assemble `Card` et `StatusBadge` de la banque.
 */
import { useState } from "react";
import { Card, StatusBadge } from "@luxflow/ui";
import { accueil } from "@/lib/contenu";
import { Pastilles } from "./Pastilles";
import { VisuelProduit, sombre } from "./VisuelProduit";
import type { Forme } from "@/lib/contenu";

const a = accueil.hero.apercu;

export function ApercuHero() {
  const [i, setI] = useState(1);
  const c = a.teintes[i];
  return (
    <div className="lfx-hero-apercu" role="group" aria-label={a.aria}>
      <Card variant="glass" padding="none" className="lfx-hero-carte">
        <div className="lfx-hero-carte-tete">
          <span className="lfx-pile">
            <span className="lfx-hero-carte-nom">{a.produit}</span>
            <span className="lfx-hero-carte-ref">{a.ref}</span>
          </span>
          <StatusBadge status="reussi" label={a.statut} />
        </div>
        <div className="lfx-hero-carte-visuel">
          <VisuelProduit forme="hoodie" teinte={c.teinte} />
          <span className="lfx-hero-marquage" data-clair={sombre(c.teinte) ? undefined : ""}>
            <span className="lfx-hero-monogramme" aria-hidden="true">{a.monogramme}</span>
            <span className="lfx-hero-marque">{a.marque}</span>
          </span>
        </div>
        <div className="lfx-hero-carte-pied">
          <Pastilles label={a.coloris} teintes={a.teintes} choisie={i} onChoix={setI} />
          <span className="lfx-hero-coloris">{a.coloris} : <strong>{c.nom}</strong></span>
        </div>
      </Card>
      <Card padding="none" className="lfx-hero-boutique" aria-hidden="true">
        <span className="lfx-hero-boutique-tete"><span className="lfx-point" />{a.boutique}</span>
        <span className="lfx-hero-boutique-produits">
          {a.vitrine.map((v, k) => <span key={k} className="lfx-hero-boutique-produit"><VisuelProduit forme={v.forme as Forme} teinte={v.teinte} /></span>)}
        </span>
      </Card>
    </div>
  );
}
