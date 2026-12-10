"use client";
/**
 * La partie interactive d'une fiche (maquette : 3 · Fiche produit) : visuel avec vue devant / dos,
 * coloris, tailles et guide des tailles. Ne s'affiche que pour ce que le produit déclare : la
 * maquette ne détaille que le sweat 18500, les autres fiches montrent le visuel seul.
 * Assemble `Card`, `Badge` et `ToggleButton` de la banque (vue, coloris par `Pastilles`, tailles) ;
 * l'allure des pastilles et des tailles de la maquette est posée par les jetons `--lf-toggle-*`.
 */
import { useState, type ReactNode } from "react";
import { Badge, Button, Card, Table, ToggleButton } from "@luxflow/ui";
import { fiche, type Produit } from "@/lib/contenu";
import { Pastilles } from "./Pastilles";
import { VisuelProduit } from "./VisuelProduit";

export function VisuelFiche({ p, coloris }: { p: Produit; coloris: string }) {
  const [vue, setVue] = useState("devant");
  return (
    <div className="lfx-fiche-visuel">
      <Card padding="none" className="lfx-fiche-media">
        {p.vues && <Badge className="lfx-fiche-vue">{vue === "devant" ? fiche.vue.devant : fiche.vue.dos}</Badge>}
        <VisuelProduit forme={p.forme} teinte={coloris} />
      </Card>
      {p.vues && (
        <ToggleButton
          label={fiche.vue.aria}
          value={vue}
          onChange={setVue}
          className="lfx-segments"
          options={[{ value: "devant", label: fiche.vue.devant }, { value: "dos", label: fiche.vue.dos }]}
        />
      )}
    </div>
  );
}

/** `entete` (titre, prix) et `suite` (tarif dégressif, actions, repères) sont rendus côté serveur. */
export function ChoixProduit({ p, entete, suite }: { p: Produit; entete: ReactNode; suite: ReactNode }) {
  const [c, setC] = useState(p.coloris ? 1 % p.coloris.length : 0);
  const [taille, setTaille] = useState(p.tailles?.[1]);
  const [guide, setGuide] = useState(false);
  const coloris = p.coloris?.[c];

  return (
    <div className="lfx-fiche-grille">
      <VisuelFiche p={p} coloris={coloris?.teinte ?? p.teinte} />
      <div className="lfx-fiche-choix">
        {entete}
        {p.coloris && coloris && (
          <fieldset className="lfx-groupe">
            <legend>{fiche.coloris} <span className="lfx-groupe-valeur">· {coloris.nom}</span></legend>
            <Pastilles label={fiche.coloris} teintes={p.coloris} choisie={c} onChoix={setC} />
          </fieldset>
        )}
        {p.tailles && (
          <fieldset className="lfx-groupe">
            <legend>{fiche.tailles}</legend>
            <ToggleButton
              label={fiche.tailles}
              value={taille ?? ""}
              onChange={setTaille}
              className="lfx-tailles"
              options={p.tailles.map((t) => ({ value: t, label: t }))}
            />
            <Button variant="link" size="sm" className="lfx-lien-bouton" aria-expanded={guide} aria-controls="guide-tailles" onClick={() => setGuide((g) => !g)}>{fiche.guide.bouton}</Button>
            {guide && (
              <div id="guide-tailles" className="lfx-guide">
                <Table
                  caption={fiche.guide.legende}
                  captionHidden
                  rowHeader="mesure"
                  variant="plain"
                  columns={[{ key: "mesure", title: fiche.guide.mesure }, ...p.tailles.map((t) => ({ key: t, title: t, align: "center" as const }))]}
                  data={fiche.guide.lignes.map((l) => ({ id: l, mesure: l, ...Object.fromEntries(p.tailles!.map((t) => [t, fiche.guide.inconnu])) }))}
                />
                <p className="lfx-note">{fiche.guide.note}</p>
              </div>
            )}
          </fieldset>
        )}
        {suite}
      </div>
    </div>
  );
}
