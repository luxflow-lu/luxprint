/**
 * printful (LuxPrint) — live Printful v1 client.
 *
 * Implements PrintfulClient against api.printful.com. L1 implements the CATALOG
 * surface (getCatalog / getProduct) — the only thing needed to curate an offer.
 * Mockup + order methods are wired in later lots (L2 / L4) and throw a clear
 * error until then, so nothing facturable can ever be triggered by accident.
 *
 * Requires a private Printful token (PRINTFUL_API_KEY). Toggle with
 * PRINTFUL_MODE=test|live; we stay on `mock` until this is validated.
 */

import type { PrintfulClient } from "./client";
import {
  mapCategory,
  mapListItem,
  mapSellingRegionName,
  mapV2ListItem,
  mapProductDetail,
  mapProductPricing,
  mapProductTemplates,
  mapSizeGuide,
  type RawCategory,
  type RawPrintfilesResult,
  type RawProductDetail,
  type RawProductListItem,
  type RawSizeGuide,
  type RawTemplatesResult,
  type RawV2ListItem,
  type RawV2Prices,
} from "./catalog-map";
import {
  isNotFound,
  printfulDelete,
  printfulGet,
  printfulGetV2,
  printfulPost,
  type PrintfulHttpOptions,
} from "./http";
import {
  mapOrderEstimate,
  mapOrderResult,
  mapShippingWindow,
  mapStandardShippingRate,
  toEstimatePayload,
  toShippingRatePayload,
  toOrderPayload,
  toRatesPayload,
  type RawEstimateResult,
  type RawOrderResult,
  type RawShippingRates,
} from "./order-map";
import type {
  CatalogCategory,
  DeliveryWindow,
  CatalogProduct,
  CatalogQuery,
  MeasurementUnit,
  MockupTaskRequest,
  MockupTaskResult,
  OrderDraft,
  OrderEstimate,
  OrderResult,
  ProductPricing,
  ProductTemplates,
  ShippingRateRequest,
  SizeGuide,
} from "./types";

export interface LivePrintfulOptions {
  apiKey: string;
  baseUrl?: string;
}

export class LivePrintfulClient implements PrintfulClient {
  private readonly http: PrintfulHttpOptions;

  constructor(opts: LivePrintfulOptions) {
    if (!opts.apiKey) {
      throw new Error("[printful (LuxPrint)] LivePrintfulClient requires PRINTFUL_API_KEY.");
    }
    this.http = { apiKey: opts.apiKey, baseUrl: opts.baseUrl };
  }

  /**
   * List catalog products. NOTE: v1 `GET /products` is lightweight (no variants
   * or per-region availability), so results have empty variants/placements;
   * hydrate a product via `getProduct` before curating prices/zones. `region`
   * filtering is only meaningful at product level (see getProduct).
   */
  async getCatalog(query?: CatalogQuery): Promise<CatalogProduct[]> {
    const products = query?.region
      ? await this.listBySellingRegion(query.region)
      : (await printfulGet<RawProductListItem[]>("/products", this.http)).map(mapListItem);

    const offset = query?.offset ?? 0;
    const limit = query?.limit ?? products.length;
    return products.slice(offset, offset + limit);
  }

  /**
   * Liste des produits réellement vendables dans une région, via la v2.
   *
   * La v1 ne sait pas le faire : son endpoint de liste ne porte aucune
   * disponibilité, si bien que le filtre « Europe » se réduisait à « pas
   * abandonné » et laissait entrer 561 produits au lieu de 316.
   *
   * Si la région n'a pas d'équivalent côté Printful, on retombe sur la liste
   * v1 non filtrée : rendre une liste vide ferait disparaître le catalogue
   * entier pour une région mal nommée.
   */
  private async listBySellingRegion(region: CatalogQuery["region"]): Promise<CatalogProduct[]> {
    const name = region ? mapSellingRegionName(region) : undefined;
    if (!name) {
      return (await printfulGet<RawProductListItem[]>("/products", this.http)).map(mapListItem);
    }

    const out: CatalogProduct[] = [];
    const pageSize = 100;
    // On pagine sur la TAILLE des pages et non sur le total annoncé :
    // `printfulGetV2` déballe l'enveloppe et ne rend pas `paging`. Une page
    // incomplète est la dernière. La borne de 50 tours est un garde-fou : sans
    // elle, un serveur qui renverrait toujours une page pleine nous ferait
    // tourner sans fin sur un quota partagé avec tout le reste de la boutique.
    for (let page = 0; page < 50; page++) {
      const items = await printfulGetV2<RawV2ListItem[]>(
        `/v2/catalog-products?selling_region_name=${encodeURIComponent(name)}` +
          `&limit=${pageSize}&offset=${page * pageSize}`,
        this.http,
      );
      for (const item of items ?? []) out.push(mapV2ListItem(item, true));
      if (!items || items.length < pageSize) break;
    }
    return out;
  }

  async getCategories(): Promise<CatalogCategory[]> {
    // GET /categories → { result: { categories: [...] } }.
    const res = await printfulGet<{ categories?: RawCategory[] }>("/categories", this.http);
    return (res.categories ?? []).map(mapCategory);
  }

  /**
   * Mockup templates (free/read-only): garment photos + exact print-area
   * geometry per variant × placement. Combines the templates and printfiles
   * endpoints — the same data Printful's own editor uses.
   */
  async getProductTemplates(productId: number): Promise<ProductTemplates | null> {
    try {
      const [templates, printfiles] = await Promise.all([
        printfulGet<RawTemplatesResult>(`/mockup-generator/templates/${productId}`, this.http),
        printfulGet<RawPrintfilesResult>(`/mockup-generator/printfiles/${productId}`, this.http),
      ]);
      return mapProductTemplates(productId, templates, printfiles);
    } catch (error) {
      // `null` ne veut dire qu'une chose : Printful a confirmé l'absence. Tout
      // autre échec est relancé, pour qu'il ne soit pas mémorisé par le cache
      // de l'appelant comme s'il était une réponse (voir isNotFound).
      if (isNotFound(error)) return null;
      throw error;
    }
  }

  /**
   * Real fulfillment pricing (v2 catalog prices, EUR/Europe). Read-only; used to
   * price the offer honestly. Returns null on any error (caller falls back).
   */
  async getProductPrices(productId: number): Promise<ProductPricing | null> {
    try {
      const raw = await printfulGetV2<RawV2Prices>(
        `/v2/catalog-products/${productId}/prices?selling_region_name=europe`,
        this.http,
      );
      return mapProductPricing(productId, raw);
    } catch (error) {
      // `null` ne veut dire qu'une chose : Printful a confirmé l'absence. Tout
      // autre échec est relancé, pour qu'il ne soit pas mémorisé par le cache
      // de l'appelant comme s'il était une réponse (voir isNotFound).
      if (isNotFound(error)) return null;
      throw error;
    }
  }

  /**
   * Size guide (v1 `GET /products/{id}/sizes`). Read-only; `unit` defaults to
   * cm (Europe). `null` = pas de guide (404, ou `result: null` que Printful rend
   * pour un produit qui n'en a pas) : une réponse, que le cache mémorise.
   */
  async getSizeGuide(productId: number, unit: MeasurementUnit = "cm"): Promise<SizeGuide | null> {
    try {
      const raw = await printfulGet<RawSizeGuide | null>(
        `/products/${productId}/sizes?unit=${unit}`,
        this.http,
      );
      return mapSizeGuide(productId, raw);
    } catch (error) {
      // `null` ne veut dire qu'une chose : Printful a confirmé l'absence. Tout
      // autre échec est relancé, pour qu'il ne soit pas mémorisé par le cache
      // de l'appelant comme s'il était une réponse (voir isNotFound).
      if (isNotFound(error)) return null;
      throw error;
    }
  }

  async getProduct(
    productId: number,
    region?: CatalogQuery["region"],
  ): Promise<CatalogProduct | null> {
    try {
      const detail = await printfulGet<RawProductDetail>(`/products/${productId}`, this.http);
      return mapProductDetail(detail, region);
    } catch (error) {
      // `null` ne veut dire qu'une chose : Printful a confirmé l'absence. Tout
      // autre échec est relancé, pour qu'il ne soit pas mémorisé par le cache
      // de l'appelant comme s'il était une réponse (voir isNotFound).
      if (isNotFound(error)) return null;
      throw error;
    }
  }

  /**
   * Mockup Generator (v1) — async, FREE (not facturable). Creates a task; poll
   * getMockupTask until `completed`. Same file+position feeds the order (L4).
   */
  async createMockupTask(req: MockupTaskRequest): Promise<MockupTaskResult> {
    const payload = {
      variant_ids: req.variantIds,
      format: "png",
      files: req.files.map((f) => ({
        placement: f.placementId,
        image_url: f.url,
        ...(f.position
          ? {
              position: {
                area_width: f.position.areaWidth,
                area_height: f.position.areaHeight,
                width: f.position.width,
                height: f.position.height,
                top: f.position.top,
                left: f.position.left,
                limit_to_print_area: f.position.limitToPrintArea ?? true,
              },
            }
          : {}),
      })),
    };
    const res = await printfulPost<{ task_key: string; status?: string }>(
      `/mockup-generator/create-task/${req.productId}`,
      payload,
      this.http,
    );
    return {
      taskId: res.task_key,
      status: res.status === "completed" ? "completed" : "pending",
      mockups: [],
    };
  }

  async getMockupTask(taskId: string): Promise<MockupTaskResult> {
    const res = await printfulGet<{
      task_key: string;
      status: string;
      error?: string;
      mockups?: Array<{
        placement?: string;
        variant_ids?: number[];
        mockup_url?: string;
      }>;
    }>(`/mockup-generator/task?task_key=${encodeURIComponent(taskId)}`, this.http);
    const status: MockupTaskResult["status"] =
      res.status === "completed" ? "completed" : res.status === "failed" ? "failed" : "pending";
    const mockups = (res.mockups ?? []).flatMap((m) =>
      (m.variant_ids ?? []).map((variantId) => ({
        variantId,
        placementId: m.placement ?? "default",
        url: m.mockup_url ?? "",
      })),
    );
    return {
      taskId,
      status,
      mockups,
      ...(res.error ? { error: res.error } : {}),
    };
  }

  /**
   * Real cost estimate (shipping + tax) for a draft. Uses `/orders/estimate-costs`,
   * which computes costs WITHOUT creating an order — safe to call at checkout.
   */
  async estimateOrder(draft: OrderDraft): Promise<OrderEstimate> {
    const raw = await printfulPost<RawEstimateResult>(
      "/orders/estimate-costs",
      toEstimatePayload(draft),
      this.http,
    );
    return mapOrderEstimate(raw);
  }

  /**
   * La fenêtre de livraison réelle pour cette adresse.
   *
   * ⚠️ UN APPEL DE PLUS PAR ESTIMATION, ET C'EST ASSUMÉ. `estimate-costs` rend
   * les coûts mais **aucun délai** ; `shipping/rates` rend les délais et les
   * dates. Les deux sont nécessaires, et l'appelant les lance en parallèle pour
   * ne rien ajouter à l'attente du client. Le plafond mesuré est de 120 requêtes
   * par minute (checkpoint écosystème `K-03`) : deux par passage en caisse.
   *
   * ⚠️ UN ÉCHEC NE DOIT PAS BLOQUER LA COMMANDE. Sans délai, on en annonce
   * aucun ; sans estimation, il n'y a pas de total. Ce `undefined` est donc un
   * repli volontaire, pas une erreur avalée.
   */
  async getDeliveryWindow(draft: OrderDraft): Promise<DeliveryWindow | undefined> {
    try {
      const raw = await printfulPost<RawShippingRates>(
        "/shipping/rates",
        toRatesPayload(draft),
        this.http,
      );
      return mapShippingWindow(raw);
    } catch {
      return undefined;
    }
  }

  /**
   * Le port `STANDARD` pour un pays, sans adresse. Lecture seule, comme
   * `getDeliveryWindow`, dont il diffère sur un point : **un échec remonte**.
   * L'appelant met le résultat en cache, et un repli posé ici serait mémorisé
   * avec lui (doctrine de `catalog-fallback.ts`, côté muzimerch).
   */
  async getStandardShippingRate(request: ShippingRateRequest): Promise<number | undefined> {
    const raw = await printfulPost<RawShippingRates>(
      "/shipping/rates",
      toShippingRatePayload(request),
      this.http,
    );
    return mapStandardShippingRate(raw);
  }

  /**
   * Create a Printful order as a DRAFT (no `confirm`): nothing is submitted for
   * fulfillment or charged until a deliberate, separate confirmation step. HARD
   * RULE (contract §10): the caller runs this ONLY after Stripe capture, and a DB
   * constraint refuses to record a Printful id on an unpaid order.
   */
  async createOrder(draft: OrderDraft): Promise<OrderResult> {
    const raw = await printfulPost<RawOrderResult>("/orders", toOrderPayload(draft), this.http);
    return mapOrderResult(raw);
  }

  /**
   * Lecture d'une commande. Contrairement aux lectures de catalogue, elle
   * n'est jamais mise en cache : son `null` ne fige donc rien et reste un
   * repli acceptable. À reprendre le jour où le suivi de commande arrive.
   */
  async getOrder(orderId: string): Promise<OrderResult | null> {
    try {
      const raw = await printfulGet<RawOrderResult>(
        `/orders/${encodeURIComponent(orderId)}`,
        this.http,
      );
      return mapOrderResult(raw);
    } catch {
      return null;
    }
  }

  /**
   * Recherche par notre identifiant : la v1 accepte l'`external_id` à la place
   * de l'id Printful dans `GET /orders/{id}`, préfixé par `@`.
   *
   * ⚠️ PAS DE `catch { return null }` ICI. L'appelant crée la commande sur ce
   * `null` : un 429 pris pour une absence ferait imprimer (et payer) le même
   * colis deux fois. Seul le 404 est une absence.
   */
  async findOrderByExternalId(externalId: string): Promise<OrderResult | null> {
    try {
      const raw = await printfulGet<RawOrderResult>(
        `/orders/@${encodeURIComponent(externalId)}`,
        this.http,
      );
      return mapOrderResult(raw);
    } catch (error) {
      if (isNotFound(error)) return null;
      throw error;
    }
  }

  /**
   * Annulation. Le `false` couvre deux cas qu'on ne cherche pas à distinguer
   * ici : la commande est déjà en production (Printful refuse, légitimement) ou
   * l'appel a échoué. Dans les deux cas l'appelant doit prévenir un humain,
   * parce qu'un remboursement a pu être émis pour un article qui sera imprimé.
   */
  async cancelOrder(orderId: string): Promise<boolean> {
    try {
      await printfulDelete<RawOrderResult>(`/orders/${encodeURIComponent(orderId)}`, this.http);
      return true;
    } catch {
      return false;
    }
  }
}
