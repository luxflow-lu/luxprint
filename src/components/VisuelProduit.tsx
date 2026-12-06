/**
 * Le visuel d'un produit (maquette : composant « Visuel produit ») : une silhouette au trait par
 * forme, remplie de la teinte du produit. Aucune photo n'existe encore (les maquettes Printful
 * arriveront au lot 2) ; ce n'est pas une capture et il ne prétend pas l'être.
 * La teinte arrive par la propriété `--lfx-teinte` (seul `style=` admis : une variable) ; le trait
 * et le détail suivent la clarté de la teinte, calculée ici comme dans la maquette.
 */
import type { Forme } from "@/lib/contenu";

export const sombre = (hex: string) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return true;
  const n = parseInt(m[1], 16);
  return 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255) < 140;
};

const formes: Record<Forme, JSX.Element> = {
  tee: (
    <g>
      <path className="lfx-v-fond" d="M70 28 L46 38 L16 64 L34 92 L54 80 L54 176 L146 176 L146 80 L166 92 L184 64 L154 38 L130 28 C126 42 114 50 100 50 C86 50 74 42 70 28 Z" />
      <path className="lfx-v-trait" d="M70 28 C74 42 86 50 100 50 C114 50 126 42 130 28" />
    </g>
  ),
  hoodie: (
    <g>
      <path className="lfx-v-fond" d="M74 34 L48 44 L18 74 L32 156 L54 152 L56 180 L144 180 L146 152 L168 156 L182 74 L152 44 L126 34 C124 18 112 10 100 10 C88 10 76 18 74 34 Z" />
      <path className="lfx-v-trait" d="M78 42 C84 60 116 60 122 42" />
      <path className="lfx-v-trait" d="M94 58 L92 84 M106 58 L108 84" />
      <path className="lfx-v-detail" d="M70 132 H130 L138 164 H62 Z" />
    </g>
  ),
  beanie: (
    <g>
      <path className="lfx-v-fond" d="M44 128 C44 74 70 46 100 46 C130 46 156 74 156 128 Z" />
      <rect className="lfx-v-fond" x="38" y="120" width="124" height="38" rx="8" />
      <path className="lfx-v-cotes" d="M56 124 V154 M72 124 V154 M88 124 V154 M104 124 V154 M120 124 V154 M136 124 V154 M150 124 V154" />
    </g>
  ),
  tote: (
    <g>
      <path className="lfx-v-anse-bord" d="M72 74 C72 30 128 30 128 74" />
      <path className="lfx-v-anse" d="M72 74 C72 30 128 30 128 74" />
      <rect className="lfx-v-fond" x="48" y="70" width="104" height="114" rx="4" />
    </g>
  ),
  mug: (
    <g>
      <path className="lfx-v-anse-bord lfx-v-anse-bord--mug" d="M136 82 C168 82 168 140 136 140" />
      <path className="lfx-v-anse lfx-v-anse--mug" d="M136 82 C168 82 168 140 136 140" />
      <path className="lfx-v-fond" d="M44 54 H140 V160 C140 170 132 176 122 176 H62 C52 176 44 170 44 160 Z" />
      <ellipse className="lfx-v-detail" cx="92" cy="54" rx="48" ry="6" />
    </g>
  ),
  poster: (
    <g>
      <rect className="lfx-v-fond" x="52" y="22" width="96" height="156" rx="2" />
      <rect className="lfx-v-plein" x="62" y="34" width="76" height="96" rx="1" />
      <rect className="lfx-v-plein" x="62" y="142" width="54" height="6" rx="3" />
      <rect className="lfx-v-plein" x="62" y="156" width="34" height="5" rx="2.5" />
    </g>
  ),
  framed: (
    <g>
      <rect className="lfx-v-cadre" x="44" y="18" width="112" height="164" rx="2" />
      <rect className="lfx-v-papier" x="54" y="28" width="92" height="144" />
      <rect className="lfx-v-plein lfx-v-plein--clair" x="66" y="40" width="68" height="88" />
      <rect className="lfx-v-plein lfx-v-plein--clair" x="66" y="140" width="44" height="6" rx="3" />
    </g>
  ),
  sticker: (
    <g>
      <rect className="lfx-v-planche" x="36" y="28" width="128" height="144" rx="10" />
      <circle className="lfx-v-fond" cx="76" cy="72" r="24" />
      <rect className="lfx-v-fond" x="104" y="50" width="44" height="44" rx="10" />
      <path className="lfx-v-fond" d="M52 150 L76 108 L100 150 Z" />
      <circle className="lfx-v-fond" cx="126" cy="130" r="20" />
    </g>
  ),
  phone: (
    <g>
      <rect className="lfx-v-fond" x="62" y="16" width="76" height="168" rx="16" />
      <rect className="lfx-v-detail" x="72" y="26" width="30" height="30" rx="9" />
      <circle className="lfx-v-lentille" cx="81" cy="35" r="4" />
      <circle className="lfx-v-lentille" cx="93" cy="47" r="4" />
    </g>
  ),
};

export function VisuelProduit({ forme, teinte, className }: { forme: Forme; teinte: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 200 200"
      aria-hidden="true"
      focusable="false"
      className={["lfx-visuel", sombre(teinte) ? "lfx-visuel--sombre" : "lfx-visuel--clair", className].filter(Boolean).join(" ")}
      style={{ "--lfx-teinte": teinte } as React.CSSProperties}
    >
      {formes[forme]}
    </svg>
  );
}
