/**
 * La carte d'un produit (maquette : `lfx-product-card`) : `ProductCard` de la banque, en carte-lien
 * plate (`variant="plain"`) — le visuel dessiné à la place d'une photo, la référence et les
 * techniques en ligne d'informations, le prix « à partir de ». Pas de panier au lot 1.
 */
import Link from "next/link";
import { ProductCard } from "@luxflow/ui";
import { euros, techniques, ui, type Produit } from "@/lib/contenu";
import { VisuelProduit } from "./VisuelProduit";

export function CarteProduit({ p, avecTechniques = false }: { p: Produit; avecTechniques?: boolean }) {
  return (
    <ProductCard
      variant="plain"
      className="lfx-produit"
      href={`/catalogue/${p.slug}`}
      linkAs={Link}
      media={<VisuelProduit forme={p.forme} teinte={p.teinte} />}
      title={p.nom}
      meta={
        <>
          <span>{p.ref}</span>
          {avecTechniques && <span>{p.techniques.map((t) => techniques[t].nom).join(" · ")}</span>}
        </>
      }
      pricePrefix={ui.aPartirDe}
      price={euros(p.prix)}
    />
  );
}
