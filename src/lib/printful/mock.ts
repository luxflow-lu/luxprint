/**
 * printful (LuxPrint) — mock implementation (L0)
 *
 * Deterministic, dependency-free fake so the shop can be built, run and
 * tested end-to-end WITHOUT a Printful API key. Real v1 client replaces this
 * in L1+ behind the same PrintfulClient interface.
 */

import type { PrintfulClient } from "./client";
import type {
  CatalogCategory,
  CatalogProduct,
  CatalogQuery,
  DeliveryWindow,
  MeasurementUnit,
  MockupTaskRequest,
  MockupTaskResult,
  OrderDraft,
  OrderEstimate,
  OrderResult,
  ProductPricing,
  ProductTemplates,
  Region,
  ShippingRateRequest,
  SizeGuide,
} from "./types";

function id(prefix: string): string {
  const rnd =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2);
  return `${prefix}_${rnd}`;
}

const MOCK_CATALOG: CatalogProduct[] = [
  {
    productId: 71,
    name: "Unisex Staple T-Shirt (Bella + Canvas 3001)",
    brand: "Bella + Canvas",
    type: "T-SHIRT",
    mainCategoryId: 24,
    techniques: [{ key: "DTG", label: "DTG printing" }],
    availableInEU: true,
    placements: [
      { id: "front", label: "Front", width: 1800, height: 2400 },
      { id: "back", label: "Back", width: 1800, height: 2400 },
    ],
    variants: [
      {
        variantId: 4011,
        productId: 71,
        name: "Black / S",
        size: "S",
        color: "Black",
        baseCost: 9.5,
        currency: "EUR",
        availabilityRegions: ["EU", "US"],
        inStock: true,
      },
      {
        variantId: 4012,
        productId: 71,
        name: "Black / M",
        size: "M",
        color: "Black",
        baseCost: 9.5,
        currency: "EUR",
        availabilityRegions: ["EU", "US"],
        inStock: true,
      },
      {
        variantId: 4013,
        productId: 71,
        name: "White / M",
        size: "M",
        color: "White",
        baseCost: 9.5,
        currency: "EUR",
        availabilityRegions: ["EU"],
        inStock: true,
      },
    ],
  },
  {
    productId: 146,
    name: "Enamel Mug 11oz",
    brand: "Generic",
    type: "MUG",
    mainCategoryId: 5,
    techniques: [{ key: "SUBLIMATION", label: "Sublimation" }],
    availableInEU: true,
    placements: [{ id: "default", label: "Wrap", width: 2700, height: 1050 }],
    variants: [
      {
        variantId: 9001,
        productId: 146,
        name: "White / 11oz",
        size: "11oz",
        color: "White",
        baseCost: 7.25,
        currency: "EUR",
        availabilityRegions: ["EU"],
        inStock: true,
      },
    ],
  },
];

const EU_ONLY = (p: CatalogProduct): CatalogProduct => ({
  ...p,
  variants: p.variants.filter((v) => v.availabilityRegions.includes("EU")),
});

export class MockPrintfulClient implements PrintfulClient {
  private mockupTasks = new Map<string, MockupTaskResult>();
  private orders = new Map<string, OrderResult>();

  async getCatalog(query?: CatalogQuery): Promise<CatalogProduct[]> {
    let products = MOCK_CATALOG.map((p) => ({ ...p }));
    if (query?.region === "EU") {
      products = products.filter((p) => p.availableInEU).map(EU_ONLY);
    }
    const offset = query?.offset ?? 0;
    const limit = query?.limit ?? products.length;
    return products.slice(offset, offset + limit);
  }

  async getProduct(productId: number, region?: Region): Promise<CatalogProduct | null> {
    const product = MOCK_CATALOG.find((p) => p.productId === productId);
    if (!product) return null;
    if (region === "EU") return EU_ONLY(product);
    return { ...product };
  }

  async getCategories(): Promise<CatalogCategory[]> {
    return [
      { id: 24, parentId: 0, title: "Men's clothing" },
      { id: 5, parentId: 0, title: "Home & living" },
    ];
  }

  async getProductTemplates(productId: number): Promise<ProductTemplates | null> {
    const product = MOCK_CATALOG.find((p) => p.productId === productId);
    if (!product) return null;
    // Deterministic fake: one square template per placement, print area inset
    // ~⅓ of the canvas. Enough to drive the editor without a key.
    const templatesById: Record<number, ProductTemplates["templatesById"][number]> = {};
    const variantMapping: Record<number, Record<string, number>> = {};
    const printfiles: ProductTemplates["printfiles"] = {};
    let templateId = 1000;
    product.placements.forEach((pl, i) => {
      const printfileId = 1 + i;
      printfiles[printfileId] = {
        printfileId,
        width: pl.width ?? 1800,
        height: pl.height ?? 2400,
        dpi: 150,
      };
    });
    for (const v of product.variants) {
      const byPlacement: Record<string, number> = {};
      product.placements.forEach((pl, i) => {
        const printfileId = 1 + i;
        templateId += 1;
        templatesById[templateId] = {
          placement: pl.id,
          templateId,
          imageUrl: `https://mock.printful.local/templates/${v.variantId}/${pl.id}.png`,
          // eslint-disable-next-line no-restricted-syntax
          backgroundColor: v.colorCode ?? "#ffffff",
          templateWidth: 3000,
          templateHeight: 3000,
          printArea: { top: 800, left: 1000, width: 1000, height: 1340 },
          printfileId,
        };
        byPlacement[pl.id] = templateId;
      });
      variantMapping[v.variantId] = byPlacement;
    }
    return {
      productId,
      placements: product.placements.map((pl) => ({ id: pl.id, label: pl.label })),
      printfiles,
      templatesById,
      variantMapping,
    };
  }

  async getProductPrices(productId: number): Promise<ProductPricing | null> {
    const product = MOCK_CATALOG.find((p) => p.productId === productId);
    if (!product) return null;
    // Deterministic fake: 5.25 per placement print, variant base = its baseCost,
    // under a single "dtg" technique — enough to drive retail pricing offline.
    const placementPrices: Record<string, Record<string, number>> = { dtg: {} };
    for (const pl of product.placements) {
      (placementPrices.dtg as Record<string, number>)[pl.id] = 5.25;
    }
    const variantPrices: Record<number, Record<string, number>> = {};
    for (const v of product.variants) {
      variantPrices[v.variantId] = { dtg: v.baseCost };
    }
    return { productId, currency: "EUR", placementPrices, variantPrices };
  }

  async getSizeGuide(productId: number, unit: MeasurementUnit = "cm"): Promise<SizeGuide | null> {
    const product = MOCK_CATALOG.find((p) => p.productId === productId);
    if (!product) return null;
    const sizes = [
      ...new Set(product.variants.map((v) => v.size).filter((s): s is string => Boolean(s))),
    ];
    if (sizes.length === 0) return null;
    // Deterministic fake: length/width grow one step per size, so the table is
    // realistic enough to drive the UI offline (cm vs inches both supported).
    const base =
      unit === "inches" ? { length: 27, width: 18, step: 1 } : { length: 68, width: 46, step: 2.5 };
    const round1 = (n: number) => Math.round(n * 10) / 10;
    return {
      productId,
      availableSizes: sizes,
      tables: [
        {
          kind: "product",
          unit,
          description: "Mesures du vêtement (données de démonstration).",
          measurements: [
            {
              label: "Longueur",
              values: sizes.map((s, i) => ({
                size: s,
                value: String(round1(base.length + i * base.step)),
              })),
            },
            {
              label: "Largeur",
              values: sizes.map((s, i) => ({
                size: s,
                value: String(round1(base.width + i * base.step)),
              })),
            },
          ],
        },
      ],
    };
  }

  async createMockupTask(req: MockupTaskRequest): Promise<MockupTaskResult> {
    const taskId = id("mockup");
    // Mock resolves immediately as completed (real API is async via webhook).
    const result: MockupTaskResult = {
      taskId,
      status: "completed",
      mockups: req.variantIds.flatMap((variantId) =>
        req.files.map((f) => ({
          variantId,
          placementId: f.placementId,
          url: `https://mock.printful.local/mockups/${taskId}/${variantId}/${f.placementId}.png`,
        })),
      ),
    };
    this.mockupTasks.set(taskId, result);
    return result;
  }

  async getMockupTask(taskId: string): Promise<MockupTaskResult> {
    return (
      this.mockupTasks.get(taskId) ?? {
        taskId,
        status: "failed",
        mockups: [],
        error: "unknown task",
      }
    );
  }

  /**
   * Aucun tarif : un montant de démonstration finirait affiché comme un vrai
   * chiffre sur la fiche. Sans clé, le site retombe sur sa mention sans montant.
   */
  async getStandardShippingRate(_request: ShippingRateRequest): Promise<number | undefined> {
    return undefined;
  }

  async estimateOrder(draft: OrderDraft): Promise<OrderEstimate> {
    const productCost = draft.items.reduce((sum, item) => {
      const variant = MOCK_CATALOG.flatMap((p) => p.variants).find(
        (v) => v.variantId === item.variantId,
      );
      return sum + (variant?.baseCost ?? 0) * item.quantity;
    }, 0);
    const shippingCost = 4.99;
    const taxCost = Number((productCost * 0.2).toFixed(2));
    return {
      productCost: Number(productCost.toFixed(2)),
      shippingCost,
      taxCost,
      total: Number((productCost + shippingCost + taxCost).toFixed(2)),
      currency: "EUR",
    };
  }

  /**
   * Une fenêtre plausible, dérivée du pays comme le fait Printful.
   *
   * ⚠️ LES BORNES SONT CELLES MESURÉES SUR L'API RÉELLE pour les quinze
   * destinations : 2 à 4 jours pour le Royaume-Uni, 3 à 6 pour la France,
   * l'Allemagne, l'Italie, l'Irlande, les Pays-Bas, la Suède et le Danemark,
   * 4 à 6 pour les autres. Un mock qui rend un chiffre arbitraire ferait passer
   * un affichage faux pour un affichage vérifié.
   */
  async getDeliveryWindow(draft: OrderDraft): Promise<DeliveryWindow | undefined> {
    const RAPIDES = new Set(["GB"]);
    const MOYENS = new Set(["FR", "DE", "IT", "IE", "NL", "SE", "DK"]);
    const pays = draft.recipient.countryCode.toUpperCase();
    const [minDays, maxDays] = RAPIDES.has(pays) ? [2, 4] : MOYENS.has(pays) ? [3, 6] : [4, 6];

    const jour = (n: number) => {
      const d = new Date(Date.now() + n * 24 * 60 * 60 * 1000);
      return d.toISOString().slice(0, 10);
    };

    return {
      minDays,
      maxDays,
      minDate: jour(minDays),
      maxDate: jour(maxDays),
      rate: 4.49,
      currency: "EUR",
    };
  }

  async createOrder(draft: OrderDraft): Promise<OrderResult> {
    const estimate = await this.estimateOrder(draft);
    const result: OrderResult = {
      orderId: id("order"),
      externalId: draft.externalId,
      status: "confirmed",
      estimate,
    };
    this.orders.set(result.orderId, result);
    return result;
  }

  async getOrder(orderId: string): Promise<OrderResult | null> {
    return this.orders.get(orderId) ?? null;
  }

  async findOrderByExternalId(externalId: string): Promise<OrderResult | null> {
    for (const order of this.orders.values()) {
      if (order.externalId === externalId) return order;
    }
    return null;
  }

  /** Annule si la commande existe encore — comme Printful pour un brouillon. */
  async cancelOrder(orderId: string): Promise<boolean> {
    return this.orders.delete(orderId);
  }
}
