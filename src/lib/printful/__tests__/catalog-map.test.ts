import { describe, it, expect, vi } from "vitest";

import {
  extractRegions,
  mapCategory,
  mapListItem,
  mapPlacements,
  mapProductDetail,
  mapProductPricing,
  mapProductTemplates,
  mapRegion,
  mapTechniques,
} from "../catalog-map";
import { getPrintfulClient } from "../client";
import { LivePrintfulClient } from "../live";
import type { RawProductDetail, RawProductListItem, RawVariant } from "../catalog-map";

describe("printful (LuxPrint) catalog mappers", () => {
  it("maps region strings tolerantly", () => {
    expect(mapRegion("europe")).toBe("EU");
    expect(mapRegion("EU")).toBe("EU");
    expect(mapRegion("united states")).toBe("US");
    expect(mapRegion("brazil")).toBe("OTHER");
  });

  it("extractRegions handles the array shape and drops out-of-stock", () => {
    const raw: RawVariant = {
      id: 1,
      product_id: 71,
      availability_status: [
        { region: "europe", status: "in_stock" },
        { region: "united states", status: "out_of_stock" },
      ],
    };
    const regions = extractRegions(raw);
    expect(regions).toContain("EU");
    expect(regions).not.toContain("US");
  });

  it("extractRegions ignore availability_regions, qui ne porte que des noms de pays", () => {
    // ⚠️ CE TEST EN REMPLACE UN FAUX. L'ancien fabriquait
    // `{ EU: "in_stock", US: "discontinued" }` et affirmait que c'était « la
    // forme ancienne » du champ. L'API ne produit jamais cela : relevé le
    // 2026-10-07, elle renvoie `{ "EU": "Europe", "CA": "Canada" }` — des NOMS
    // de pays. Le test et le code partageaient la même fiction, donc le test
    // passait en confirmant l'erreur plutôt qu'en la révélant.
    const raw: RawVariant = {
      id: 2,
      product_id: 71,
      availability_status: [{ region: "EU", status: "supplier_out_of_stock" }],
      availability_regions: { EU: "Europe", CA: "Canada" },
    };
    // La seule source de vérité est `availability_status`, qui dit « rupture ».
    expect(extractRegions(raw)).toEqual([]);
  });

  it("mapTechniques keeps keyed techniques with a fallback label", () => {
    const techniques = mapTechniques([
      { key: "DTG", display_name: "DTG printing", is_default: true },
      { key: "EMBROIDERY" },
      { display_name: "no key" },
    ]);
    expect(techniques).toEqual([
      { key: "DTG", label: "DTG printing" },
      { key: "EMBROIDERY", label: "EMBROIDERY" },
    ]);
  });

  it("mapCategory normalises parent_id and title", () => {
    expect(mapCategory({ id: 24, parent_id: 1, title: "T-shirts" })).toEqual({
      id: 24,
      parentId: 1,
      title: "T-shirts",
    });
    expect(mapCategory({ id: 5 })).toEqual({
      id: 5,
      parentId: 0,
      title: "Category 5",
    });
  });

  it("mapPlacements filters out preview/mockup files", () => {
    const placements = mapPlacements([
      { id: "front", title: "Front print" },
      { id: "back", title: "Back print" },
      { id: "preview" },
    ]);
    expect(placements.map((p) => p.id)).toEqual(["front", "back"]);
  });

  it("mapProductDetail filters variants by region and sets availableInEU", () => {
    const detail: RawProductDetail = {
      product: {
        id: 71,
        type: "T-SHIRT",
        title: "Unisex Staple T-Shirt",
        brand: "Bella + Canvas",
        files: [{ id: "front", title: "Front" }, { id: "preview" }],
      },
      variants: [
        {
          id: 4011,
          product_id: 71,
          name: "Black / S",
          price: "9.50",
          in_stock: true,
          availability_status: [{ region: "europe", status: "in_stock" }],
        },
        {
          id: 4099,
          product_id: 71,
          name: "Black / US only",
          price: "9.50",
          in_stock: true,
          availability_status: [{ region: "united states", status: "in_stock" }],
        },
      ],
    };
    const eu = mapProductDetail(detail, "EU");
    expect(eu.availableInEU).toBe(true);
    expect(eu.variants).toHaveLength(1);
    expect(eu.variants[0]?.variantId).toBe(4011);
    expect(eu.variants[0]?.baseCost).toBe(9.5);
    expect(eu.placements.map((p) => p.id)).toEqual(["front"]);
  });

  it("mapProductTemplates resolves variant × placement geometry", () => {
    const result = mapProductTemplates(
      71,
      {
        variant_mapping: [
          { variant_id: 9575, templates: [{ placement: "front", template_id: 150560 }] },
        ],
        templates: [
          {
            template_id: 150560,
            image_url: "https://cdn.local/front.png",
            // eslint-disable-next-line no-restricted-syntax
            background_color: "#0b0b0b",
            printfile_id: 1,
            template_width: 3000,
            template_height: 3000,
            print_area_width: 1010,
            print_area_height: 1346,
            print_area_top: 530,
            print_area_left: 1006,
            orientation: "any",
          },
          // A template with no image_url must be dropped.
          { template_id: 999 },
        ],
      },
      {
        available_placements: { front: "Front print", back: "Back print" },
        printfiles: [{ printfile_id: 1, width: 1800, height: 2400, dpi: 150 }],
      },
    );
    expect(result.productId).toBe(71);
    expect(result.placements).toEqual([
      { id: "front", label: "Front print" },
      { id: "back", label: "Back print" },
    ]);
    expect(result.variantMapping[9575]?.front).toBe(150560);
    expect(result.templatesById[999]).toBeUndefined();
    const tpl = result.templatesById[150560];
    expect(tpl?.imageUrl).toBe("https://cdn.local/front.png");
    expect(tpl?.printArea).toEqual({ top: 530, left: 1006, width: 1010, height: 1346 });
    expect(result.printfiles[1]).toEqual({ printfileId: 1, width: 1800, height: 2400, dpi: 150 });
  });

  it("mapProductPricing keys print + variant costs by technique (EUR)", () => {
    const pricing = mapProductPricing(71, {
      currency: "EUR",
      product: {
        id: 71,
        placements: [
          { id: "front", technique_key: "dtg", price: "5.25" },
          { id: "back", technique_key: "dtg", price: "5.25" },
          { id: "embroidery_chest_left", technique_key: "embroidery", price: "2.60" },
        ],
      },
      variants: [
        {
          id: 4011,
          techniques: [
            { technique_key: "dtg", price: "10.50" },
            { technique_key: "embroidery", price: "12.25" },
          ],
        },
      ],
    });
    expect(pricing.currency).toBe("EUR");
    expect(pricing.placementPrices.dtg?.front).toBe(5.25);
    expect(pricing.placementPrices.embroidery?.embroidery_chest_left).toBe(2.6);
    expect(pricing.variantPrices[4011]?.dtg).toBe(10.5);
    expect(pricing.variantPrices[4011]?.embroidery).toBe(12.25);
  });

  it("mapListItem yields a lightweight product (no variants)", () => {
    const raw: RawProductListItem = {
      id: 146,
      type: "MUG",
      title: "Enamel Mug 11oz",
      is_discontinued: false,
    };
    const product = mapListItem(raw);
    expect(product.productId).toBe(146);
    expect(product.variants).toHaveLength(0);
    expect(product.availableInEU).toBe(true);
  });
});

describe("printful (LuxPrint) live factory wiring", () => {
  it("returns a LivePrintfulClient when a key is present", async () => {
    const prev = process.env.PRINTFUL_API_KEY;
    process.env.PRINTFUL_API_KEY = "test-token-not-used-offline";
    const client = await getPrintfulClient("test");
    expect(client).toBeInstanceOf(LivePrintfulClient);
    if (prev === undefined) delete process.env.PRINTFUL_API_KEY;
    else process.env.PRINTFUL_API_KEY = prev;
  });

  // L4 (this lot) implements order creation. It POSTs a DRAFT — never confirmed
  // here — and maps the result. The "guarded until L4" throw is intentionally gone.
  it("live createOrder poste un DRAFT et mappe le résultat", async () => {
    const client = new LivePrintfulClient({ apiKey: "x" });
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({ code: 200, result: { id: 555, external_id: "x", status: "draft" } }),
        {
          status: 200,
          headers: { "content-type": "application/json" },
        },
      ),
    );
    try {
      const res = await client.createOrder({
        externalId: "x",
        recipient: { name: "t", address1: "a", city: "c", countryCode: "FR", zip: "1" },
        items: [{ variantId: 1, quantity: 1, files: [{ placementId: "front", url: "u" }] }],
      });
      expect(res).toMatchObject({ orderId: "555", status: "draft", externalId: "x" });
      const [url, init] = fetchMock.mock.calls[0]!;
      expect(String(url)).toContain("/orders");
      expect(JSON.parse(String(init?.body)).confirm).toBeUndefined(); // draft, jamais confirmé
    } finally {
      fetchMock.mockRestore();
    }
  });
});
