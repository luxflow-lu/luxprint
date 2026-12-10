"use client";
/**
 * Les pastilles de coloris (maquette : fiche produit et carte du hero) : `ToggleButton` de la banque,
 * une option par teinte. Le nom du coloris est le nom de l'option (`ariaLabel`) : c'est lui que
 * lit un lecteur d'écran, la pastille de couleur n'est qu'un décor.
 */
import { ToggleButton } from "@luxflow/ui";

export function Pastilles({ label, teintes, choisie, onChoix }: {
  label: string;
  teintes: readonly { nom: string; teinte: string }[];
  choisie: number;
  onChoix: (k: number) => void;
}) {
  return (
    <ToggleButton
      label={label}
      value={String(choisie)}
      onChange={(v) => onChoix(Number(v))}
      className="lfx-pastilles"
      options={teintes.map((t, k) => ({
        value: String(k),
        ariaLabel: t.nom,
        label: <span className="lfx-pastille-teinte" aria-hidden="true" style={{ "--lfx-teinte": t.teinte } as React.CSSProperties} />,
      }))}
    />
  );
}
