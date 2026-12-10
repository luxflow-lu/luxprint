/**
 * printful (LuxPrint) — domain types
 *
 * Adapter-level types that isolate the rest of the app from Printful's raw API.
 * Kept framework-agnostic and dependency-free so the whole adapter can be
 * ported to another ecosystem (e.g. LuxFlow / LuxPrint) without cross-repo deps.
 */

/** Fulfillment region. Phase 1 targets Europe. */
export type Region = "EU" | "US" | "OTHER";

/** Runtime mode. `mock` needs no API key; `test`/`live` require PRINTFUL_API_KEY. */
export type PrintfulMode = "mock" | "test" | "live";

/** A print/decoration technique (e.g. DTG, embroidery). */
export interface ProductTechnique {
  /** Printful technique key (e.g. "DTG", "EMBROIDERY"). */
  key: string;
  label: string;
}

/** A Printful catalog category (tree via parentId; roots have parentId 0). */
export interface CatalogCategory {
  id: number;
  parentId: number;
  title: string;
}

/** A print placement area on a product (e.g. front, back). */
export interface Placement {
  /** Printful placement id (e.g. "front", "back"). */
  id: string;
  label: string;
  /** Print area size in px at Printful's DPI, when known. */
  width?: number;
  height?: number;
}

/** A catalog variant (a specific size/color of a product). */
export interface CatalogVariant {
  variantId: number;
  productId: number;
  name: string;
  size?: string;
  color?: string;
  /** Hex color code for swatches (e.g. "#008db5"). */
  colorCode?: string;
  /** Material composition, human-readable (e.g. "100% combed ring spun cotton"). */
  material?: string;
  /** Base fulfillment cost (currency), excluding shipping/tax. May be stale vs plan pricing. */
  baseCost: number;
  currency: string;
  /** Regions where this variant can be fulfilled. */
  availabilityRegions: Region[];
  inStock: boolean;
  /** Variant preview image (Printful CDN), when known. */
  image?: string;
}

/** A catalog product (a type of blank item that can be customized). */
export interface CatalogProduct {
  productId: number;
  name: string;
  brand?: string;
  type: string;
  /** Human-readable category / product family (e.g. "T-Shirt"). */
  category?: string;
  /** Marketing description (may contain newline-separated bullet points). */
  description?: string;
  /** Printful main category id (resolve to a category via getCategories). */
  mainCategoryId?: number;
  /** Decoration techniques available for this product. */
  techniques?: ProductTechnique[];
  /** Product thumbnail (Printful CDN), when known. */
  image?: string;
  /** Placements available for customization. */
  placements: Placement[];
  variants: CatalogVariant[];
  /**
   * Variantes référencées dans la région demandée mais **en rupture**.
   *
   * ⚠️ DÉLIBÉRÉMENT HORS DE `variants`. Cette liste existe pour l'affichage :
   * montrer une taille grisée plutôt que de la faire disparaître, afin que le
   * visiteur sache qu'elle existe et puisse revenir. Mais `variants` reste la
   * liste de ce qui est RÉELLEMENT commandable, parce qu'elle alimente le prix
   * minimum, la reconstruction du panier et la commande : y glisser une
   * variante non achetable ferait afficher un prix qu'on ne peut pas honorer.
   *
   * Une variante qui n'est pas fabricable du tout dans la région n'apparaît
   * dans AUCUNE des deux listes — elle n'existe pas pour nous.
   */
  unavailableVariants?: CatalogVariant[];
  /**
   * Statuts de disponibilité rencontrés que l'adaptateur ne sait pas
   * interpréter.
   *
   * Remonté comme une donnée et non signalé ici : `printful (LuxPrint)` est sans
   * dépendance par choix, pour rester portable vers LuxPrint (voir l'en-tête du
   * paquet). C'est l'appelant qui alerte. Non vide = le vocabulaire de Printful
   * a bougé, et des variantes sont peut-être masquées à tort.
   */
  unknownAvailabilityStatuses?: readonly string[];
  /** True if at least one variant is EU-available. */
  availableInEU: boolean;
}

/** Print resolution of a placement's printfile (px at a given DPI). */
export interface PrintfileSpec {
  printfileId: number;
  width: number;
  height: number;
  dpi: number;
}

/**
 * A mockup template for one variant × placement — the exact data Printful's own
 * editor uses. `imageUrl` is the garment photo; `printArea` is the printable
 * rectangle positioned within the template (in template px), so a native editor
 * can overlay the print zone precisely on the product photo.
 */
export interface PlacementTemplate {
  placement: string;
  templateId: number;
  /** Garment/product photo (the "ghost" mockup) for this variant × placement. */
  imageUrl: string;
  /** Colored background layer behind the garment, when provided. */
  backgroundUrl?: string;
  backgroundColor?: string;
  /** Template canvas size in px (imageUrl is drawn at this size). */
  templateWidth: number;
  templateHeight: number;
  /** Printable rectangle within the template, in template px. (0,0) = top-left. */
  printArea: { top: number; left: number; width: number; height: number };
  /** Links to the printfile giving the real print resolution. */
  printfileId: number;
  orientation?: string;
}

/**
 * All mockup templates for a product: placements, printfile resolutions, and a
 * variant → placement → template lookup. Lets a native customizer show the right
 * garment photo and print area for any color/placement, and export at the right
 * print resolution.
 */
export interface ProductTemplates {
  productId: number;
  /** Available print placements (id + human label). */
  placements: { id: string; label: string }[];
  /** Printfile specs by printfileId. */
  printfiles: Record<number, PrintfileSpec>;
  /** Templates by templateId. */
  templatesById: Record<number, PlacementTemplate>;
  /** variantId → placement id → templateId. */
  variantMapping: Record<number, Record<string, number>>;
}

/**
 * Real fulfillment pricing for a product (Printful v2 catalog prices, EUR).
 *
 * Printful's cost model: the variant base price ALREADY includes one print on
 * the primary placement; every ADDITIONAL placement adds its own placement
 * price. (Verified via the order estimator: 1 print = base; +1 placement = base
 * + that placement's price.) So a faithful item cost is:
 *   variantBase(technique) + Σ(printCost of the additional placements).
 */
export interface ProductPricing {
  productId: number;
  currency: string;
  /** Print cost per placement, per technique: placementPrices[techniqueKey][placementId]. */
  placementPrices: Record<string, Record<string, number>>;
  /** Variant base cost per technique: variantPrices[variantId][techniqueKey]. */
  variantPrices: Record<number, Record<string, number>>;
}

// ─── Size guide ──────────────────────────────────────────────────────────────

/** Unit a size guide is expressed in. Europe defaults to cm. */
export type MeasurementUnit = "cm" | "inches";

/** One cell of a size table: a size's value (single or a min–max range). */
export interface SizeValue {
  size: string;
  /** Pre-formatted value ("71" or "71–74"); the unit lives on the table. */
  value: string;
}

/** One measured dimension across all sizes (e.g. Chest, Length). */
export interface SizeMeasurement {
  label: string;
  values: SizeValue[];
}

/**
 * A size table. `kind` distinguishes the garment's own measurements ("product")
 * from Printful's "measure yourself" body guide ("body").
 */
export interface SizeTable {
  kind: "product" | "body";
  unit: MeasurementUnit;
  description?: string;
  /** Illustrative measurement image (Printful CDN), when provided. */
  imageUrl?: string;
  imageDescription?: string;
  measurements: SizeMeasurement[];
}

/** A product's full size guide (garment + body tables), unit-specific. */
export interface SizeGuide {
  productId: number;
  availableSizes: string[];
  tables: SizeTable[];
}

export interface CatalogQuery {
  /** Restrict to products with at least one variant available in this region. */
  region?: Region;
  category?: string;
  limit?: number;
  offset?: number;
}

/**
 * Placement geometry of a design within a print area.
 * (0,0) = top-left of the print area (Printful convention). Same object is used
 * for BOTH the live mockup and the fulfillment order, so preview === print.
 */
export interface FilePosition {
  /** Print area size, in px, at Printful's DPI. */
  areaWidth: number;
  areaHeight: number;
  /** Placed design size, in px. */
  width: number;
  height: number;
  /** Offset from the print area's top-left, in px. */
  top: number;
  left: number;
  /** If false, the design may extend outside the print area. Default true. */
  limitToPrintArea?: boolean;
}

/** A design file the customer uploaded (hosted at a public URL for Printful to fetch). */
export interface DesignFile {
  /** Public URL Printful can fetch (e.g. Supabase Storage). */
  url: string;
  /** Print placement id (e.g. "front", "back", "default"). */
  placementId: string;
  /** Optional placement geometry; omit to fill the print area. */
  position?: FilePosition;
}

/** Async mockup task lifecycle. */
export type MockupTaskStatus = "pending" | "completed" | "failed";

export interface MockupTaskRequest {
  /** Catalog product id the variants belong to (needed by the v1 endpoint). */
  productId: number;
  variantIds: number[];
  files: DesignFile[];
}

export interface MockupImage {
  variantId: number;
  placementId: string;
  url: string;
}

export interface MockupTaskResult {
  taskId: string;
  status: MockupTaskStatus;
  mockups: MockupImage[];
  error?: string;
}

/** Recipient for a fulfillment order. */
export interface OrderRecipient {
  name: string;
  address1: string;
  /** Complément (bâtiment, étage, boîte) — sans lui, le colis s'égare. */
  address2?: string;
  city: string;
  /** Région/État — exigé par Printful pour les États-Unis, le Canada, l'Australie. */
  stateCode?: string;
  countryCode: string;
  zip: string;
  /** Joint par le transporteur en cas de souci de livraison. */
  phone?: string;
  email?: string;
}

export interface OrderItemInput {
  variantId: number;
  quantity: number;
  files: DesignFile[];
}

export interface OrderDraft {
  recipient: OrderRecipient;
  items: OrderItemInput[];
  /** Our internal order id, echoed for reconciliation. */
  externalId: string;
}

export interface OrderEstimate {
  productCost: number;
  shippingCost: number;
  taxCost: number;
  total: number;
  currency: string;
}

/**
 * La fenêtre de livraison annoncée au client, pour **sa** destination.
 *
 * ⚠️ C'EST UNE INFORMATION PRÉCONTRACTUELLE OBLIGATOIRE. L'article L221-5 3° du
 * code de la consommation impose d'indiquer « la date ou le délai auquel le
 * professionnel s'engage à livrer le bien » **avant** que le consommateur ne
 * soit lié. Le tunnel n'annonçait que les frais de port : le délai n'existait
 * nulle part entre le panier et le paiement (checkpoint muzimerch `H-03`).
 *
 * ⚠️ ET IL DÉPEND DU PAYS. Mesuré sur les quinze destinations proposées : 3 à 6
 * jours pour la France, l'Allemagne, l'Italie ou la Suède, 4 à 6 pour la
 * Belgique, l'Espagne ou la Pologne, 2 à 4 pour le Royaume-Uni. Annoncer un
 * chiffre unique pour tous, c'est en annoncer un faux pour la plupart — et un
 * délai dépassé ouvre la résolution de la vente (art. L216-2).
 *
 * Les bornes viennent de `POST /shipping/rates` (lecture, aucune commande
 * créée), qui rend aussi les **dates calendaires** : ce sont elles qu'on
 * affiche, parce qu'une date se vérifie et qu'un nombre de jours se discute.
 */
export interface DeliveryWindow {
  /** Jours ouvrés minimum, production comprise, tels que Printful les calcule. */
  minDays?: number;
  maxDays?: number;
  /** Dates ISO (`2026-10-19`) de la fourchette, calculées par Printful. */
  minDate?: string;
  maxDate?: string;
  /** Coût du transport pour cette fenêtre, dans la devise rendue. */
  rate?: number;
  currency: string;
}

/** Ce qu'il faut pour demander le port avant de connaître l'adresse. */
export interface ShippingRateRequest {
  /** Code ISO 3166-1 alpha-2 du pays de destination. */
  countryCode: string;
  items: { variantId: number; quantity: number }[];
}

export type OrderStatus =
  | "draft"
  | "pending"
  | "confirmed"
  | "fulfilled"
  | "shipped"
  | "canceled"
  | "failed";

export interface OrderResult {
  orderId: string;
  externalId: string;
  status: OrderStatus;
  estimate?: OrderEstimate;
}
