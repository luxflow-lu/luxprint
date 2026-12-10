/**
 * printful (LuxPrint) — pure mappers: raw Printful v1 JSON → domain types.
 *
 * Kept side-effect-free and network-free so they can be unit-tested with
 * fixtures (no API key, no calls). The live client fetches; these translate.
 *
 * NOTE: the exact v1 field carrying regional availability has varied across the
 * API; the region mapping below is intentionally tolerant (accepts both the
 * `availability_status` array and an `availability_regions` map) and must be
 * confirmed on the first real `test`-mode call. Until then only `mock` runs.
 */

import type {
  CatalogCategory,
  CatalogProduct,
  CatalogVariant,
  Placement,
  PlacementTemplate,
  PrintfileSpec,
  MeasurementUnit,
  ProductPricing,
  ProductTechnique,
  ProductTemplates,
  Region,
  SizeGuide,
} from "./types";

/** Raw technique entry on a product. */
export interface RawTechnique {
  key?: string;
  display_name?: string;
  is_default?: boolean;
}

/** Raw shape of an item in `GET /products` (list — no variants). */
export interface RawProductListItem {
  id: number;
  type: string;
  type_name?: string;
  title?: string;
  brand?: string | null;
  model?: string;
  image?: string;
  main_category_id?: number;
  techniques?: RawTechnique[];
  variant_count?: number;
  currency?: string;
  is_discontinued?: boolean;
  files?: RawProductFile[];
}

/** Raw shape of a category from `GET /categories`. */
export interface RawCategory {
  id: number;
  parent_id?: number;
  title?: string;
}

/** Raw `files` entry on a product detail (print placements + preview). */
export interface RawProductFile {
  id: string;
  type?: string;
  title?: string;
  additional_price?: string | null;
}

/** Raw `product` block of `GET /products/{id}`. */
export interface RawProductDetailProduct {
  id: number;
  type: string;
  type_name?: string;
  title?: string;
  brand?: string | null;
  image?: string;
  description?: string;
  main_category_id?: number;
  techniques?: RawTechnique[];
  files?: RawProductFile[];
}

/** Raw variant of `GET /products/{id}`. */
export interface RawVariant {
  id: number;
  product_id: number;
  name?: string;
  size?: string;
  color?: string;
  color_code?: string;
  image?: string;
  price?: string;
  in_stock?: boolean;
  material?: Array<{ name?: string; percentage?: number }>;
  /** La disponibilité réelle : [{ region: "EU", status: "in_stock" }, ...]. */
  availability_status?: Array<{ region?: string; status?: string }>;
  /**
   * ⚠️ CE N'EST PAS UNE CARTE DE STATUTS. Relevé sur l'API réelle le
   * 2026-10-07 : `{ "EU": "Europe", "CA": "Canada", "US": "United States" }`.
   * La valeur est le NOM LISIBLE du pays, pas son état de stock — et la clé est
   * présente même quand `availability_status` donne la région en rupture.
   *
   * Le code l'a longtemps lue comme « l'ancienne forme » `{ EU: "in_stock" }`.
   * « Europe » n'étant pas le mot « out_of_stock », la région était déclarée
   * disponible — par-dessus le relevé correct qui l'avait écartée. Elle n'entre
   * donc plus dans le calcul de la disponibilité ; voir `readAvailability`.
   */
  availability_regions?: Record<string, string>;
}

export interface RawProductDetail {
  product: RawProductDetailProduct;
  variants: RawVariant[];
}

/** File ids that are never printable placements. */
const NON_PLACEMENT_IDS = new Set(["preview", "mockup", "default_mockup"]);

/** Map a raw region string to our coarse Region enum. */
export function mapRegion(raw: string): Region {
  const s = raw.toLowerCase();
  if (s.includes("eu") || s.includes("europe")) return "EU";
  if (s.includes("us") || s.includes("united states") || s === "usa") return "US";
  return "OTHER";
}

/**
 * Les statuts qui autorisent une vente. **Liste blanche, et c'est délibéré.**
 *
 * Le code tenait auparavant une liste de statuts interdits — `out_of_stock`,
 * `discontinued`, `unavailable` — et réputait vendable tout ce qui n'y figurait
 * pas. Or l'API écrit `supplier_out_of_stock`, qu'aucune de ces trois valeurs
 * ne reconnaît : des tailles en rupture chez le fournisseur étaient proposées à
 * l'achat (10 sur 148 sur le Premium Pullover, mesuré le 2026-10-07).
 *
 * Une liste noire doit deviner tous les mots que le fournisseur peut inventer,
 * et son erreur se paie en commandes impossibles à fabriquer. Une liste blanche
 * se trompe dans l'autre sens : elle masque un produit vendable, ce qui se voit
 * et se corrige. Tout statut hors de cette liste est par ailleurs remonté à
 * l'appelant pour être signalé — on apprend le vocabulaire de Printful par une
 * alerte, pas par un client qui ne reçoit jamais son colis.
 *
 * **Les deux valeurs ci-dessous sont relevées, pas supposées.** Vocabulaire
 * observé le 2026-10-07 sur les 20 produits de la sélection indexée,
 * 7 034 relevés (variante × région) :
 *
 *     in_stock                 6969   vendable
 *     supplier_out_of_stock      59   rupture chez le fournisseur
 *     stocked_on_demand           6   vendable (fabriqué à la demande)
 *
 * `stocked_on_demand` est tenu pour vendable : c'est le principe même de
 * l'impression à la demande. Si un délai particulier s'y attachait, il faudrait
 * l'afficher — à vérifier le jour où un client en commande une.
 */
export const IN_STOCK_STATUSES: readonly string[] = ["in_stock", "stocked_on_demand"];

export interface AvailabilityReading {
  /** Régions où cette variante peut réellement être fabriquée. */
  regions: Region[];
  /**
   * Régions où la variante est référencée mais en rupture.
   *
   * Distinct de « absente de la liste » : une taille en rupture en Europe
   * existe et reviendra, alors qu'une taille fabriquée uniquement aux
   * États-Unis n'a rien à faire sur une boutique qui ne livre qu'en Europe.
   * La première est affichée grisée, la seconde n'est pas affichée.
   */
  unavailableRegions: Region[];
  /** Statuts rencontrés que nous ne savons pas interpréter, en minuscules. */
  unknownStatuses: string[];
}

/**
 * Lecture de la disponibilité d'une variante brute.
 *
 * `availability_regions` n'entre PAS dans le calcul : c'est un dictionnaire de
 * noms de pays (voir son commentaire). Si `availability_status` est absent, on
 * ne sait rien — la variante est alors tenue pour indisponible et l'absence est
 * remontée comme un statut inconnu. Supposer l'inverse reviendrait à vendre à
 * l'aveugle, ce que ce correctif existe précisément pour empêcher.
 */
export function readAvailability(raw: RawVariant): AvailabilityReading {
  const regions = new Set<Region>();
  const unavailable = new Set<Region>();
  const unknown = new Set<string>();

  if (!Array.isArray(raw.availability_status) || raw.availability_status.length === 0) {
    unknown.add("<availability_status absent>");
    return { regions: [], unavailableRegions: [], unknownStatuses: [...unknown] };
  }

  for (const entry of raw.availability_status) {
    if (!entry.region) continue;
    const region = mapRegion(entry.region);
    const status = (entry.status ?? "").toLowerCase();
    if (IN_STOCK_STATUSES.includes(status)) {
      regions.add(region);
    } else {
      // Référencée dans cette région, mais pas vendable maintenant.
      unavailable.add(region);
      if (!KNOWN_UNAVAILABLE_STATUSES.includes(status)) {
        unknown.add(status || "<statut vide>");
      }
    }
  }

  return {
    regions: [...regions],
    // Une région à la fois en stock et en rupture (plusieurs entrées pour la
    // même région) compte comme disponible : au moins un canal peut fabriquer.
    unavailableRegions: [...unavailable].filter((r) => !regions.has(r)),
    unknownStatuses: [...unknown],
  };
}

/**
 * Les ruptures que nous connaissons. Elles ne rendent pas la variante vendable
 * — elles évitent seulement de crier au statut inconnu pour un cas attendu.
 *
 * Seul `supplier_out_of_stock` a été observé sur l'API ; les trois autres sont
 * conservés parce qu'ils étaient déjà là et qu'une rupture de plus dans cette
 * liste ne coûte rien. C'est l'inverse qui coûtait cher : c'est en cherchant
 * `out_of_stock`, un mot que l'API n'emploie pas, que le code déclarait
 * vendables des variantes en rupture.
 */
const KNOWN_UNAVAILABLE_STATUSES: readonly string[] = [
  "out_of_stock",
  "supplier_out_of_stock",
  "discontinued",
  "unavailable",
];

/** Régions où une variante brute peut être fabriquée. */
export function extractRegions(raw: RawVariant): Region[] {
  return readAvailability(raw).regions;
}

function formatMaterial(
  material?: Array<{ name?: string; percentage?: number }>,
): string | undefined {
  if (!Array.isArray(material) || material.length === 0) return undefined;
  const parts = material
    .filter((m) => m.name)
    .map((m) => (m.percentage != null ? `${m.percentage}% ${m.name}` : m.name));
  return parts.length ? parts.join(", ") : undefined;
}

export function mapVariant(raw: RawVariant): CatalogVariant {
  const regions = extractRegions(raw);
  return {
    variantId: raw.id,
    productId: raw.product_id,
    name: raw.name ?? `Variant ${raw.id}`,
    size: raw.size,
    color: raw.color,
    colorCode: raw.color_code,
    material: formatMaterial(raw.material),
    baseCost: raw.price ? Number.parseFloat(raw.price) : 0,
    currency: "EUR",
    availabilityRegions: regions,
    inStock: raw.in_stock ?? false,
    image: raw.image,
  };
}

export function mapTechniques(raw?: RawTechnique[]): ProductTechnique[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((t) => t.key)
    .map((t) => ({ key: t.key as string, label: t.display_name ?? (t.key as string) }));
}

export function mapCategory(raw: RawCategory): CatalogCategory {
  return {
    id: raw.id,
    parentId: raw.parent_id ?? 0,
    title: raw.title ?? `Category ${raw.id}`,
  };
}

export function mapPlacements(files?: RawProductFile[]): Placement[] {
  if (!Array.isArray(files)) return [];
  return files
    .filter((f) => f.id && !NON_PLACEMENT_IDS.has(f.id))
    .map((f) => ({ id: f.id, label: f.title ?? f.id }));
}

/**
 * Map a full product detail into a domain CatalogProduct. When `region` is
 * given, variants are filtered to that region and `availableInEU` reflects it.
 */
export function mapProductDetail(detail: RawProductDetail, region?: Region): CatalogProduct {
  const p = detail.product;
  const brutes = detail.variants ?? [];

  // Un seul parcours des variantes brutes : la lecture de disponibilité y sert
  // trois fois — ce qui est commandable, ce qui est en rupture, et les statuts
  // qu'on ne sait pas interpréter. Ces derniers sont collectés AVANT tout
  // filtre : un statut inconnu écarte justement la variante qui le porte, donc
  // le chercher après filtrage reviendrait à ne jamais le voir.
  const inconnus = new Set<string>();
  const commandables: CatalogVariant[] = [];
  const enRupture: CatalogVariant[] = [];

  for (const raw of brutes) {
    const lu = readAvailability(raw);
    for (const statut of lu.unknownStatuses) inconnus.add(statut);

    const variante = mapVariant(raw);
    if (!region) {
      commandables.push(variante);
    } else if (lu.regions.includes(region)) {
      commandables.push(variante);
    } else if (lu.unavailableRegions.includes(region)) {
      // Référencée chez nous, mais en rupture : affichable grisée.
      enRupture.push(variante);
    }
    // Sinon : pas fabricable dans cette région, elle n'existe pas pour nous.
  }

  const variants = commandables;
  return {
    productId: p.id,
    name: p.title ?? p.type_name ?? `Product ${p.id}`,
    brand: p.brand ?? undefined,
    type: p.type,
    category: p.type_name,
    description: p.description,
    mainCategoryId: p.main_category_id,
    techniques: mapTechniques(p.techniques),
    image: p.image ?? variants[0]?.image,
    placements: mapPlacements(p.files),
    variants,
    ...(enRupture.length > 0 ? { unavailableVariants: enRupture } : {}),
    ...(inconnus.size > 0 ? { unknownAvailabilityStatuses: [...inconnus] } : {}),
    availableInEU:
      variants.some((v) => v.availabilityRegions.includes("EU")) ||
      (detail.variants ?? []).some((v) => extractRegions(v).includes("EU")),
  };
}

/** Raw `GET /mockup-generator/templates/{id}` shapes. */
export interface RawTemplate {
  template_id: number;
  image_url?: string;
  background_url?: string | null;
  background_color?: string | null;
  printfile_id?: number;
  template_width?: number;
  template_height?: number;
  print_area_width?: number;
  print_area_height?: number;
  print_area_top?: number;
  print_area_left?: number;
  orientation?: string;
}
export interface RawVariantMapping {
  variant_id: number;
  templates?: Array<{ placement?: string; template_id?: number }>;
}
export interface RawTemplatesResult {
  variant_mapping?: RawVariantMapping[];
  templates?: RawTemplate[];
}
/** Raw `GET /mockup-generator/printfiles/{id}` shapes. */
export interface RawPrintfile {
  printfile_id: number;
  width?: number;
  height?: number;
  dpi?: number;
}
export interface RawPrintfilesResult {
  available_placements?: Record<string, string>;
  printfiles?: RawPrintfile[];
}

/** Map one raw template into the domain shape (network-free). */
export function mapTemplate(raw: RawTemplate): PlacementTemplate | null {
  if (!raw.image_url) return null;
  return {
    placement: "",
    templateId: raw.template_id,
    imageUrl: raw.image_url,
    ...(raw.background_url ? { backgroundUrl: raw.background_url } : {}),
    ...(raw.background_color ? { backgroundColor: raw.background_color } : {}),
    templateWidth: raw.template_width ?? 0,
    templateHeight: raw.template_height ?? 0,
    printArea: {
      top: raw.print_area_top ?? 0,
      left: raw.print_area_left ?? 0,
      width: raw.print_area_width ?? 0,
      height: raw.print_area_height ?? 0,
    },
    printfileId: raw.printfile_id ?? 0,
    ...(raw.orientation ? { orientation: raw.orientation } : {}),
  };
}

/**
 * Combine `/templates/{id}` and `/printfiles/{id}` into a ProductTemplates: the
 * garment photo + exact print-area geometry per variant × placement, plus the
 * printfile resolutions. The template entries carry no `placement` (it comes
 * from `variant_mapping`), so we index by templateId and resolve per variant.
 */
export function mapProductTemplates(
  productId: number,
  templatesRes: RawTemplatesResult,
  printfilesRes: RawPrintfilesResult,
): ProductTemplates {
  const templatesById: Record<number, PlacementTemplate> = {};
  for (const raw of templatesRes.templates ?? []) {
    const t = mapTemplate(raw);
    if (t) templatesById[t.templateId] = t;
  }

  const variantMapping: Record<number, Record<string, number>> = {};
  for (const vm of templatesRes.variant_mapping ?? []) {
    const byPlacement: Record<string, number> = {};
    for (const entry of vm.templates ?? []) {
      if (entry.placement && entry.template_id != null) {
        byPlacement[entry.placement] = entry.template_id;
      }
    }
    variantMapping[vm.variant_id] = byPlacement;
  }

  const printfiles: Record<number, PrintfileSpec> = {};
  for (const pf of printfilesRes.printfiles ?? []) {
    printfiles[pf.printfile_id] = {
      printfileId: pf.printfile_id,
      width: pf.width ?? 0,
      height: pf.height ?? 0,
      dpi: pf.dpi ?? 0,
    };
  }

  const placements = Object.entries(printfilesRes.available_placements ?? {}).map(
    ([id, label]) => ({ id, label }),
  );

  return { productId, placements, printfiles, templatesById, variantMapping };
}

/**
 * Map a lightweight list item (no variants available from `GET /products`).
 * Variants/placements are hydrated later via `getProduct`.
 */
export function mapListItem(raw: RawProductListItem): CatalogProduct {
  return {
    productId: raw.id,
    name: raw.title ?? raw.type_name ?? `Product ${raw.id}`,
    brand: raw.brand ?? undefined,
    type: raw.type,
    category: raw.type_name,
    mainCategoryId: raw.main_category_id,
    techniques: mapTechniques(raw.techniques),
    image: raw.image,
    placements: mapPlacements(raw.files),
    variants: [],
    // Unknown at list level (v1 exposes availability per-product only).
    availableInEU: !raw.is_discontinued,
  };
}

// ─── v2 catalog list (GET /v2/catalog-products?selling_region_name=…) ────────

/**
 * Pourquoi la liste passe par la v2 alors que le détail reste en v1.
 *
 * `GET /products` (v1) ne porte **aucune** information de disponibilité : ni
 * `availability_status`, ni `availability_regions`, ni `in_stock` — vérifié sur
 * l'API réelle le 2026-10-07. C'est pourquoi `mapListItem` se rabattait sur
 * `availableInEU: !is_discontinued`, c'est-à-dire « disponible en Europe » réduit
 * à « pas abandonné ». Le filtre existait, tournait, et ne filtrait pas l'Europe :
 * 561 produits entraient au catalogue quand 316 seulement sont vendables chez nous.
 *
 * La v2 sait filtrer par région de vente, et c'est le même paramètre que celui
 * déjà utilisé pour les prix. Les produits qu'elle renvoie sont vendables dans la
 * région demandée **par construction** : d'où `availableInEU: true` sans calcul.
 */

/** Raw shape of an item in `GET /v2/catalog-products` (list — no variants). */
export interface RawV2ListItem {
  id: number;
  name?: string;
  brand?: string | null;
  type?: string;
  model?: string;
  image?: string;
  variant_count?: number;
  is_discontinued?: boolean;
  main_category_id?: number;
  techniques?: RawTechnique[];
}

/**
 * Nom de région attendu par la v2 (`selling_region_name`). Les valeurs sont des
 * libellés en minuscules, pas les codes à deux lettres de la v1.
 */
export function mapSellingRegionName(region: Region): string | undefined {
  switch (region) {
    case "EU":
      return "europe";
    case "US":
      return "usa";
    // "OTHER" ne désigne aucune région de vente côté Printful : on rend
    // `undefined` pour que l'appelant retombe sur la liste non filtrée plutôt
    // que d'interroger l'API avec un nom qu'elle refusera.
    default:
      return undefined;
  }
}

/**
 * `availableInRegion` est passé par l'appelant : c'est la région demandée à
 * l'API qui fait foi, pas un champ de la réponse — la v2 ne renvoie que ce
 * qu'elle sait fabriquer là-bas.
 */
export function mapV2ListItem(raw: RawV2ListItem, availableInRegion: boolean): CatalogProduct {
  return {
    productId: raw.id,
    name: raw.name ?? `Product ${raw.id}`,
    brand: raw.brand ?? undefined,
    type: raw.type ?? "",
    category: raw.type,
    mainCategoryId: raw.main_category_id,
    techniques: mapTechniques(raw.techniques),
    image: raw.image,
    // La liste ne porte ni variantes ni géométrie : le détail les hydrate.
    placements: [],
    variants: [],
    availableInEU: availableInRegion,
  };
}

// ─── v2 pricing (GET /v2/catalog-products/{id}/prices) ───────────────────────

/** Raw v2 placement price entry. */
export interface RawV2Placement {
  id: string;
  technique_key?: string;
  price?: string;
}

/** Raw v2 variant technique price entry. */
export interface RawV2VariantTechnique {
  technique_key?: string;
  price?: string;
}

export interface RawV2Variant {
  id: number;
  techniques?: RawV2VariantTechnique[];
}

/** Raw v2 `data` payload of the prices endpoint. */
export interface RawV2Prices {
  currency?: string;
  product?: { id?: number; placements?: RawV2Placement[] };
  variants?: RawV2Variant[];
}

const toNumber = (raw?: string): number => {
  const n = Number.parseFloat(raw ?? "");
  return Number.isFinite(n) ? n : 0;
};

/**
 * Map the v2 prices payload into real, technique-aware fulfillment costs:
 * per-placement print prices and per-variant base prices, both keyed by
 * technique. Currency defaults to EUR (our selling region).
 */
export function mapProductPricing(productId: number, raw: RawV2Prices): ProductPricing {
  const placementPrices: Record<string, Record<string, number>> = {};
  for (const pl of raw.product?.placements ?? []) {
    const tech = pl.technique_key;
    if (!tech || !pl.id) continue;
    (placementPrices[tech] ??= {})[pl.id] = toNumber(pl.price);
  }

  const variantPrices: Record<number, Record<string, number>> = {};
  for (const v of raw.variants ?? []) {
    if (v.id == null) continue;
    const byTech: Record<string, number> = {};
    for (const t of v.techniques ?? []) {
      if (t.technique_key) byTech[t.technique_key] = toNumber(t.price);
    }
    variantPrices[v.id] = byTech;
  }

  return { productId, currency: raw.currency ?? "EUR", placementPrices, variantPrices };
}

// ─── Size guide (GET /products/{id}/sizes) ───────────────────────────────────

/** Raw cell: either a single `value` or a `min_value`/`max_value` range. */
export interface RawSizeValue {
  size: string;
  value?: string;
  min_value?: string;
  max_value?: string;
}
export interface RawSizeMeasurement {
  type_label: string;
  values?: RawSizeValue[];
}
export interface RawSizeTable {
  /** "measure" (garment) | "measure_yourself" (body). */
  type: string;
  unit?: string;
  description?: string;
  image_url?: string;
  image_description?: string;
  measurements?: RawSizeMeasurement[];
}
export interface RawSizeGuide {
  product_id?: number;
  available_sizes?: string[];
  size_tables?: RawSizeTable[];
}

/** Format a raw cell into one string ("71" or "71–74"). */
function formatSizeValue(v: RawSizeValue): string {
  if (v.min_value != null && v.max_value != null) {
    return v.min_value === v.max_value ? v.min_value : `${v.min_value}–${v.max_value}`;
  }
  return v.value ?? "";
}

/**
 * Map Printful's raw size-guide payload to the domain SizeGuide, or `null` when
 * the product has no guide.
 *
 * ⚠️ « PAS DE GUIDE » EST UNE RÉPONSE, PAS UNE PANNE. Printful rend `200` avec
 * `result: null` pour un produit sans guide ; lire `raw.product_id` dessus
 * levait, l'exception était relancée et donc jamais mise en cache — chaque
 * visite de la fiche refaisait l'appel et remontait une erreur (Sentry
 * MUZIMERCH-2/-4). Un guide sans aucun tableau n'a rien à montrer non plus.
 */
export function mapSizeGuide(
  productId: number,
  raw: RawSizeGuide | null | undefined,
): SizeGuide | null {
  if (!raw || !raw.size_tables || raw.size_tables.length === 0) return null;
  const unitOf = (u?: string): MeasurementUnit => (u === "inches" ? "inches" : "cm");
  return {
    productId: raw.product_id ?? productId,
    availableSizes: raw.available_sizes ?? [],
    tables: raw.size_tables.map((t) => ({
      kind: t.type === "measure_yourself" ? ("body" as const) : ("product" as const),
      unit: unitOf(t.unit),
      ...(t.description ? { description: t.description } : {}),
      ...(t.image_url ? { imageUrl: t.image_url } : {}),
      ...(t.image_description ? { imageDescription: t.image_description } : {}),
      measurements: (t.measurements ?? []).map((m) => ({
        label: m.type_label,
        values: (m.values ?? []).map((v) => ({ size: v.size, value: formatSizeValue(v) })),
      })),
    })),
  };
}
