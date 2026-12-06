/**
 * Les pictogrammes du site, tracés au trait et posés dans l'`Icon` de la banque (viewBox, trait
 * arrondi, currentColor). Décoratifs : aria-hidden.
 */
import { Icon } from "@luxflow/ui";

type P = { className?: string };
const deco = { "aria-hidden": true as const, focusable: "false" as const };

export const Coche = ({ className }: P) => <Icon {...deco} className={className}><path d="M5 12l5 5 9-10" /></Icon>;
export const Menu = ({ className }: P) => <Icon {...deco} className={className}><path d="M4 7h16M4 12h16M4 17h16" /></Icon>;
export const Croix = ({ className }: P) => <Icon {...deco} className={className}><path d="M6 6l12 12M18 6L6 18" /></Icon>;
export const Enveloppe = ({ className }: P) => <Icon {...deco} className={className}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></Icon>;
export const Loupe = ({ className }: P) => <Icon {...deco} className={className}><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></Icon>;
