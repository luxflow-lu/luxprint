/**
 * La carte d'un produit (maquette : `lfx-product-card`) : visuel, nom, référence, prix « à partir de ».
 * `ProductCard` de la banque ne convient pas : il exige une image (`src`) et porte un bouton
 * « ajouter au panier » ; ici toute la carte est un lien vers la fiche, sans panier au lot 1.
 * Manque nommé dans TICKETS_BANQUE.md.
 */
import Link from "next/link";
import { euros, techniques, ui, type Produit } from "@/lib/contenu";
import { VisuelProduit } from "./VisuelProduit";

export function CarteProduit({ p, avecTechniques = false }: { p: Produit; avecTechniques?: boolean }) {
  return (
    <Link href={`/catalogue/${p.slug}`} className="lfx-produit">
      <span className="lfx-produit-media"><VisuelProduit forme={p.forme} teinte={p.teinte} /></span>
      <span className="lfx-produit-textes">
        <span className="lfx-produit-nom">{p.nom}</span>
        <span className="lfx-produit-ref">{p.ref}</span>
        <span className="lfx-produit-prix">{ui.aPartirDe} <strong>{euros(p.prix)}</strong></span>
        {avecTechniques && <span className="lfx-produit-tech">{p.techniques.map((t) => techniques[t].nom).join(" · ")}</span>}
      </span>
    </Link>
  );
}
