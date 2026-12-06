/**
 * Logo LuxPrint (le fichier de la maquette, `INTERN/_luxprint-entrees/logo-luxprint.svg`), en ligne pour
 * n'ajouter aucune requête, suivi du mot « LuxPrint ». Ses couleurs sont celles de la marque, fixes
 * quelle que soit la portée : le blanc des lettres sur l'orange est le logo, pas un texte.
 */
import { site } from "@/lib/contenu";

export function Logo() {
  return (
    <span className="lfx-logo">
      <svg className="lfx-logo-mark" viewBox="0 0 376.69 376.31" aria-hidden="true" focusable="false">
        <path className="lfx-logo-fond" d="M326.36,0H50.33C22.53,0,0,22.54,0,50.33v275.65c0,27.8,22.53,50.33,50.33,50.33h276.03c27.79,0,50.33-22.53,50.33-50.33V50.33c0-27.79-22.54-50.33-50.33-50.33Z" />
        <g className="lfx-logo-lettres">
          <path d="M222.24,260.59v57.04h-113.17c-27.79,0-50.33-22.53-50.33-50.33V109.01c0-27.8,22.54-50.33,50.33-50.33h11.45v192.67c0,2.55,2.07,4.62,4.62,4.62h92.48c2.55,0,4.62,2.07,4.62,4.62Z" />
          <path d="M317.96,109.01v45.24h-163.53c0,15.36,0-35.97,0-38.53v-57.04h113.2c27.79,0,50.33,22.53,50.33,50.33Z" />
          <path d="M317.96,154.25v113.05c0,27.8-22.53,50.33-50.33,50.33h-11.49v-91.22c0-2.37-1.8-4.33-4.16-4.6h-.05c-.01.08-.03.16-.06.25h-92.82c-2.55,0-4.62-2.07-4.62-4.62v-63.19h97.44c.03.1.05.17.06.26,1.39-.16,2.79-.26,4.21-.26h61.82Z" />
        </g>
        <rect className="lfx-logo-fond" x="204.57" y="120.35" width="53.09" height="33.9" rx="5.11" ry="5.11" />
      </svg>
      <span className="lfx-logo-word">{site.nom}</span>
    </span>
  );
}
