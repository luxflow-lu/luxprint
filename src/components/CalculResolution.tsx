"use client";
/**
 * « Votre image est-elle assez grande ? » (maquette : Ressources, calculateur) : dpi = pixels ÷ (cm ÷ 2,54).
 * Seuils de la maquette : ≥ 300 excellent, ≥ 150 correct, sinon trop faible. `Field`, `Input` et
 * `StatusBadge` de la banque, posés dans le bloc sombre de la page.
 */
import { useState } from "react";
import { Field, Input, StatusBadge } from "@luxflow/ui";
import { remplir, ressources } from "@/lib/contenu";

const c = ressources.calcul;

export function CalculResolution() {
  const [px, setPx] = useState(c.depart.pixels);
  const [cm, setCm] = useState(c.depart.cm);
  const p = Number(px.replace(",", "."));
  const l = Number(cm.replace(",", "."));
  const ok = p > 0 && l > 0;
  const dpi = ok ? Math.round(p / (l / 2.54)) : 0;
  const vise = ok ? Math.ceil((300 * l) / 2.54) : 0;
  const v = !ok ? c.verdicts.vide : dpi >= 300 ? c.verdicts.excellent : dpi >= 150 ? c.verdicts.correct : c.verdicts.faible;
  const statut = !ok ? "attente" : dpi >= 300 ? "reussi" : dpi >= 150 ? "encours" : "echoue";

  return (
    <div className="lfx-calcul">
      <div className="lfx-form-ligne">
        <Field label={c.pixels}><Input type="number" inputMode="numeric" min={1} value={px} onChange={(e) => setPx(e.target.value)} /></Field>
        <Field label={c.cm}><Input type="number" inputMode="decimal" min={1} step="0.5" value={cm} onChange={(e) => setCm(e.target.value)} /></Field>
      </div>
      <div className="lfx-calcul-resultat" aria-live="polite">
        <span className="lfx-calcul-dpi">{ok ? remplir(c.dpi, { n: dpi }) : c.dpiVide}</span>
        <StatusBadge status={statut} label={v.label} />
        <p className="lfx-calcul-conseil">{remplir(v.conseil, { px: vise.toLocaleString("fr-FR") })}</p>
      </div>
    </div>
  );
}
