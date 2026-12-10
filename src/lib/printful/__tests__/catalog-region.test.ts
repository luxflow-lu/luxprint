import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

import { mapSellingRegionName, mapV2ListItem } from "../catalog-map";
import { LivePrintfulClient } from "../live";

/**
 * Ce que ces tests gardent : **« catalogue Europe » doit vouloir dire Europe.**
 *
 * L'endpoint de liste de la v1 ne porte aucune disponibilité — vérifié sur
 * l'API réelle le 2026-10-07 : ni `availability_status`, ni
 * `availability_regions`, ni `in_stock`. Le code s'était donc rabattu sur
 * `availableInEU: !is_discontinued`, c'est-à-dire « disponible en Europe »
 * réduit à « pas abandonné ». Le filtre tournait et ne filtrait rien : 561
 * produits entraient au catalogue quand 316 sont vendables chez nous, et les
 * quatre fiches qui affichaient « À partir de 0,00 € » étaient précisément
 * quatre produits fabriqués hors d'Europe.
 *
 * Le garde essentiel est donc celui sur l'URL : si quelqu'un refait passer la
 * liste par la v1, le filtre redevient muet et ces tests rougissent.
 */

const client = new LivePrintfulClient({ apiKey: "clé-de-test", baseUrl: "https://exemple.test" });

function page(items: unknown[]) {
  return {
    status: 200,
    ok: true,
    statusText: "OK",
    json: async () => ({ data: items }),
  } as unknown as Response;
}

function v1List(items: unknown[]) {
  return {
    status: 200,
    ok: true,
    statusText: "OK",
    json: async () => ({ code: 200, result: items }),
  } as unknown as Response;
}

const item = (id: number) => ({
  id,
  name: `Produit ${id}`,
  brand: "Bella + Canvas",
  type: "T-SHIRT",
  image: "https://files.cdn.printful.com/x.jpg",
  main_category_id: 24,
  techniques: [{ key: "dtg", display_name: "DTG printing" }],
});

let fetchMock: ReturnType<typeof vi.fn>;
const urls = () => fetchMock.mock.calls.map((c) => String(c[0]));

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("mapSellingRegionName", () => {
  it("traduit les régions que Printful connaît", () => {
    expect(mapSellingRegionName("EU")).toBe("europe");
    expect(mapSellingRegionName("US")).toBe("usa");
  });

  it("rend undefined pour une région sans équivalent", () => {
    // "OTHER" n'est pas une région de vente : interroger l'API avec ce nom la
    // ferait échouer, et le catalogue entier disparaîtrait.
    expect(mapSellingRegionName("OTHER")).toBeUndefined();
  });
});

describe("mapV2ListItem", () => {
  it("remplit ce dont les filtres du catalogue ont besoin", () => {
    const p = mapV2ListItem(item(71), true);
    expect(p).toMatchObject({
      productId: 71,
      name: "Produit 71",
      brand: "Bella + Canvas",
      type: "T-SHIRT",
      mainCategoryId: 24,
      availableInEU: true,
    });
    expect(p.techniques).toEqual([{ key: "dtg", label: "DTG printing" }]);
  });

  it("normalise une marque absente en undefined plutôt qu'en null", () => {
    // La v2 rend `brand: null` ; un null traverserait les facettes et créerait
    // une marque vide dans la liste des filtres.
    expect(mapV2ListItem({ ...item(1), brand: null }, true).brand).toBeUndefined();
  });

  it("laisse variantes et emplacements vides : c'est le détail qui les hydrate", () => {
    const p = mapV2ListItem(item(71), true);
    expect(p.variants).toEqual([]);
    expect(p.placements).toEqual([]);
  });
});

describe("getCatalog avec une région", () => {
  it("interroge la v2 en nommant la région de vente", async () => {
    fetchMock.mockResolvedValue(page([item(71)]));
    await client.getCatalog({ region: "EU" });

    expect(urls()[0]).toContain("/v2/catalog-products");
    expect(urls()[0]).toContain("selling_region_name=europe");
    // Le garde central : la v1 ne sait pas filtrer, elle ne doit plus servir ici.
    expect(urls().some((u) => u.endsWith("/products"))).toBe(false);
  });

  it("parcourt toutes les pages et s'arrête sur une page incomplète", async () => {
    const pleine = Array.from({ length: 100 }, (_, i) => item(i + 1));
    fetchMock
      .mockResolvedValueOnce(page(pleine))
      .mockResolvedValueOnce(page(pleine))
      .mockResolvedValueOnce(page([item(999)]));

    const all = await client.getCatalog({ region: "EU" });

    expect(all).toHaveLength(201);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(urls()[1]).toContain("offset=100");
    expect(urls()[2]).toContain("offset=200");
  });

  it("ne tourne pas sans fin si chaque page revient pleine", async () => {
    // Le quota Printful est partagé avec tout le reste de la boutique : une
    // boucle sans borne la rendrait muette pour tous les visiteurs.
    fetchMock.mockResolvedValue(page(Array.from({ length: 100 }, (_, i) => item(i + 1))));
    await client.getCatalog({ region: "EU" });
    expect(fetchMock.mock.calls.length).toBeLessThanOrEqual(50);
  });

  it("honore limit et offset après avoir tout rassemblé", async () => {
    fetchMock.mockResolvedValue(page([item(1), item(2), item(3)]));
    const deux = await client.getCatalog({ region: "EU", offset: 1, limit: 2 });
    expect(deux.map((p) => p.productId)).toEqual([2, 3]);
  });
});

describe("getCatalog sans région", () => {
  it("garde la liste v1, qui n'a pas de filtre à offrir", async () => {
    fetchMock.mockResolvedValue(v1List([{ id: 71, title: "T-Shirt", type: "T-SHIRT" }]));
    const all = await client.getCatalog();
    expect(urls()[0]).toContain("/products");
    expect(urls()[0]).not.toContain("/v2/");
    expect(all[0]?.productId).toBe(71);
  });
});
