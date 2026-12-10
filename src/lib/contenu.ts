/**
 * Le contenu du site, lu dans `content/*.json` (Contract SITE-006 § 7 : contenu en JSON, une seule
 * liste de produits et de prix). Ce fichier ne porte que les TYPES et les accès ; aucun texte.
 */
import siteJson from "@contenu/site.json";
import produitsJson from "@contenu/produits.json";
import accueilJson from "@contenu/accueil.json";
import catalogueJson from "@contenu/catalogue.json";
import ficheJson from "@contenu/fiche.json";
import faqJson from "@contenu/faq.json";
import ressourcesJson from "@contenu/ressources.json";
import contactJson from "@contenu/contact.json";
import legalJson from "@contenu/legal.json";
import introuvableJson from "@contenu/introuvable.json";
import courrielsJson from "@contenu/courriels.json";
import equipeJson from "@contenu/equipe.json";

export interface Lien { label: string; href: string }
/** Les formes que sait dessiner `VisuelProduit` (composant Visuel produit de la maquette). */
export type Forme = "tee" | "hoodie" | "beanie" | "tote" | "mug" | "poster" | "framed" | "sticker" | "phone";
export type CodeTechnique = "DTG" | "DTF" | "BRO" | "SUB" | "NUM" | "UV";
export interface Coloris { nom: string; teinte: string }
export interface Produit {
  id: string;
  slug: string;
  nom: string;
  ref: string;
  type: string;
  techniques: CodeTechnique[];
  marque: string;
  forme: Forme;
  teinte: string;
  /** Prix TTC « à partir de », en euros. */
  prix: number;
  /** Ce qui n'est connu que pour certains produits (la maquette ne détaille que le sweat 18500). */
  titre?: string;
  grammage?: string;
  coloris?: Coloris[];
  tailles?: string[];
  vues?: boolean;
  description?: (string | string[])[];
  emplacements?: string[];
}
export interface Technique { nom: string; texte: string; ideale: string; note: string }

export const site = siteJson;
export const ui = siteJson.ui;
export const techniques = produitsJson.techniques as Record<CodeTechnique, Technique>;
export const produits = produitsJson.produits as Produit[];
export const produitParSlug = (slug: string) => produits.find((p) => p.slug === slug);
export const accueil = accueilJson;
export const catalogue = catalogueJson;
export const fiche = ficheJson;
export const faq = faqJson;
export const ressources = ressourcesJson;
export const contact = contactJson;
export const legal = legalJson;
export const introuvable = introuvableJson;
export const courriels = courrielsJson;
export const equipe = equipeJson;

/** « 34,90 € » : le format des prix de la maquette. */
export const euros = (n: number) => `${n.toFixed(2).replace(".", ",")} €`;
/** Remplit « {cle} » dans un modèle de texte. */
export const remplir = (modele: string, v: Record<string, string | number>) =>
  modele.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ""));
