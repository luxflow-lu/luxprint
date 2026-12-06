"use client";
/**
 * La partie interactive d'une fiche (maquette : 3 · Fiche produit) : visuel avec vue devant / dos,
 * coloris, tailles et guide des tailles. Ne s'affiche que pour ce que le produit déclare : la
 * maquette ne détaille que le sweat 18500, les autres fiches montrent le visuel seul.
 * Assemble `Card`, `Badge` et `ToggleButton` (vue) de la banque ; les pastilles de coloris et de
 * taille reprennent les extensions de la maquette (`lfx-pastille`, `lfx-taille`).
 */
import { useState, type ReactNode } from "react";
import { Badge, Card, ToggleButton } from "@luxflow/ui";
import { fiche, type Produit } from "@/lib/contenu";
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
            <div className="lfx-pastilles">
              {p.coloris.map((x, k) => (
                <button key={x.nom} type="button" className="lfx-pastille" aria-pressed={k === c} aria-label={x.nom} onClick={() => setC(k)} style={{ "--lfx-teinte": x.teinte } as React.CSSProperties}><span /></button>
              ))}
            </div>
          </fieldset>
        )}
        {p.tailles && (
          <fieldset className="lfx-groupe">
            <legend>{fiche.tailles}</legend>
            <div className="lfx-tailles">
              {p.tailles.map((t) => (
                <button key={t} type="button" className="lfx-taille" aria-pressed={t === taille} onClick={() => setTaille(t)}>{t}</button>
              ))}
            </div>
            <button type="button" className="lfx-lien lfx-lien-bouton" aria-expanded={guide} aria-controls="guide-tailles" onClick={() => setGuide((g) => !g)}>{fiche.guide.bouton}</button>
            {guide && (
              <div id="guide-tailles" className="lfx-guide">
                <table>
                  <caption className="sr-only">{fiche.guide.legende}</caption>
                  <thead><tr><th scope="col">{fiche.guide.mesure}</th>{p.tailles.map((t) => <th key={t} scope="col">{t}</th>)}</tr></thead>
                  <tbody>{fiche.guide.lignes.map((l) => <tr key={l}><th scope="row">{l}</th>{p.tailles!.map((t) => <td key={t}>{fiche.guide.inconnu}</td>)}</tr>)}</tbody>
                </table>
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
