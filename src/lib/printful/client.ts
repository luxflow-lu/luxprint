/**
 * printful (LuxPrint) — client interface + factory
 *
 * The rest of the app depends ONLY on this interface, never on Printful's raw
 * API. Implementations: MockPrintfulClient (no key, L0) and the real v1 client
 * (L1+). The factory switches on PRINTFUL_MODE so we can build & test without a key.
 */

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
  PrintfulMode,
  ProductPricing,
  ProductTemplates,
  Region,
  ShippingRateRequest,
  SizeGuide,
} from "./types";

export interface PrintfulClient {
  /** List catalog products (optionally filtered by region, e.g. EU). */
  getCatalog(query?: CatalogQuery): Promise<CatalogProduct[]>;
  /** Fetch one product; when `region` is given, variants are filtered to it. */
  getProduct(productId: number, region?: Region): Promise<CatalogProduct | null>;
  /** All catalog categories (tree via parentId; used for category facets). */
  getCategories(): Promise<CatalogCategory[]>;
  /**
   * Mockup templates for a product (garment photos + exact print-area geometry
   * per variant × placement). Read-only/free — powers a native customizer.
   */
  getProductTemplates(productId: number): Promise<ProductTemplates | null>;
  /**
   * Real fulfillment pricing (v2 catalog prices): variant base + per-placement
   * print costs, per technique. Read-only; used to compute honest retail prices.
   */
  getProductPrices(productId: number): Promise<ProductPricing | null>;
  /**
   * Size guide (garment + "measure yourself" tables) for a product, in the given
   * unit (cm for Europe by default). Read-only; null when unavailable.
   */
  getSizeGuide(productId: number, unit?: MeasurementUnit): Promise<SizeGuide | null>;

  /** Mockups are async: create a task, then poll (or receive a webhook). */
  createMockupTask(req: MockupTaskRequest): Promise<MockupTaskResult>;
  getMockupTask(taskId: string): Promise<MockupTaskResult>;

  /** Cost of a draft (real cost incl. shipping/tax — used for margin). */
  estimateOrder(draft: OrderDraft): Promise<OrderEstimate>;
  /**
   * La fenêtre de livraison pour cette destination — information
   * précontractuelle obligatoire (art. L221-5 3°).
   *
   * Lecture seule : `POST /shipping/rates` ne crée aucune commande, comme
   * `estimate-costs`. Rend `undefined` quand Printful ne propose rien pour cette
   * adresse : l'appelant doit alors **se taire** plutôt qu'annoncer un délai de
   * repli, un délai inventé étant pire que pas de délai.
   */
  getDeliveryWindow(draft: OrderDraft): Promise<DeliveryWindow | undefined>;
  /**
   * Le port `STANDARD` pour un pays, avant de connaître l'adresse. Lecture seule,
   * comme `getDeliveryWindow`, mais un échec **remonte** : le résultat part en
   * cache, et l'absence de tarif (`undefined`) ne doit pas s'y confondre avec une
   * panne.
   */
  getStandardShippingRate(request: ShippingRateRequest): Promise<number | undefined>;
  /**
   * Create a fulfillment order.
   * HARD RULE (see contract §10): callers MUST only invoke this AFTER the
   * customer's Stripe payment is captured. Never fulfill an unpaid order.
   */
  createOrder(draft: OrderDraft): Promise<OrderResult>;
  getOrder(orderId: string): Promise<OrderResult | null>;
  /**
   * La commande déjà créée pour notre identifiant (`external_id`), ou `null`.
   *
   * C'est la vérification qui précède toute création : si l'écriture de l'id en
   * base a échoué après un `createOrder` réussi, le rejeu doit RETROUVER la
   * commande, pas en fabriquer une seconde. Contrairement à `getOrder`, un
   * échec d'appel est relancé : `null` ne veut dire qu'« aucune commande »,
   * puisque l'appelant crée sur ce `null`.
   */
  findOrderByExternalId(externalId: string): Promise<OrderResult | null>;
  /**
   * Annule une commande chez Printful.
   *
   * N'aboutit que tant qu'elle n'est pas partie en production : au-delà,
   * Printful refuse, et ce refus est la bonne réponse — on ne peut pas
   * dé-imprimer un T-shirt. Rend `true` seulement si l'annulation a été prise
   * en compte, pour que l'appelant sache s'il doit prévenir un humain.
   */
  cancelOrder(orderId: string): Promise<boolean>;
}

/** Resolve the runtime mode from env; defaults to the safest option (mock). */
export function getPrintfulMode(): PrintfulMode {
  const raw = (
    typeof process !== "undefined" ? process.env?.PRINTFUL_MODE : undefined
  )?.toLowerCase();
  if (raw === "live" || raw === "test") return raw;
  return "mock";
}

/** Read the private Printful token from env (server-only; never NEXT_PUBLIC_). */
export function getPrintfulApiKey(): string | undefined {
  return typeof process !== "undefined" ? process.env?.PRINTFUL_API_KEY : undefined;
}

/**
 * Factory. Returns a client for the given (or env-resolved) mode.
 * - `mock`: no key, deterministic fake (L0).
 * - `test`/`live`: real Printful v1 client (L1 catalog); requires PRINTFUL_API_KEY.
 *   The catalog surface is read-only — nothing facturable is reachable here
 *   (mockup/order live methods land in L2/L4).
 */
export async function getPrintfulClient(
  mode: PrintfulMode = getPrintfulMode(),
): Promise<PrintfulClient> {
  if (mode === "mock") {
    const { MockPrintfulClient } = await import("./mock");
    return new MockPrintfulClient();
  }
  const apiKey = getPrintfulApiKey();
  if (!apiKey) {
    throw new Error(
      `[printful (LuxPrint)] mode "${mode}" requires PRINTFUL_API_KEY (set it in .env.local, keep PRINTFUL_MODE=mock until validated).`,
    );
  }
  const { LivePrintfulClient } = await import("./live");
  return new LivePrintfulClient({ apiKey });
}
