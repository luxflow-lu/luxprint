import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PrintfulApiError, isNotFound } from "../http";
import { LivePrintfulClient } from "../live";

/**
 * Ce que ces tests gardent : **un échec d'appel ne doit jamais ressembler à une
 * réponse**.
 *
 * Avant, les quatre lectures de catalogue faisaient `catch { return null }`.
 * Ce `null` remontait dans un cache d'une heure, qui le mémorisait comme un
 * résultat valide : un 429 d'une seconde figeait la fiche vide pour une heure,
 * et rien ne la distinguait d'un produit réellement retiré du catalogue.
 *
 * La règle tenue ici : `null` ⇔ Printful a confirmé l'absence (404). Tout le
 * reste est relancé, donc jamais mémorisé.
 */

const client = new LivePrintfulClient({ apiKey: "clé-de-test", baseUrl: "https://exemple.test" });

/** Réponse v1 : enveloppe `{ code, result }`, ou `{ code, error }`. */
function envelope(status: number, body: unknown) {
  return {
    status,
    ok: status >= 200 && status < 300,
    statusText: String(status),
    json: async () => body,
  } as unknown as Response;
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Les quatre lectures qui étaient mises en cache, et leur appel minimal. */
const LECTURES: ReadonlyArray<[string, () => Promise<unknown>]> = [
  ["getProduct", () => client.getProduct(71, "EU")],
  ["getProductPrices", () => client.getProductPrices(71)],
  ["getSizeGuide", () => client.getSizeGuide(71)],
  ["getProductTemplates", () => client.getProductTemplates(71)],
];

describe("une absence confirmée rend null", () => {
  it.each(LECTURES)("%s : un 404 rend null", async (_nom, lire) => {
    fetchMock.mockResolvedValue(envelope(404, { code: 404, error: { reason: "Not Found" } }));
    await expect(lire()).resolves.toBeNull();
  });
});

describe("un échec d'appel est relancé, jamais transformé en null", () => {
  // Le 429 est le cas qui nous est arrivé : le plafond Printful est partagé
  // entre le catalogue, les prix, les guides et les mockups.
  it.each(LECTURES)("%s : un 429 lève", async (_nom, lire) => {
    fetchMock.mockResolvedValue(envelope(429, { code: 429 }));
    await expect(lire()).rejects.toThrow(PrintfulApiError);
  });

  it.each(LECTURES)("%s : un 500 lève", async (_nom, lire) => {
    fetchMock.mockResolvedValue(envelope(500, { code: 500, error: { reason: "boom" } }));
    await expect(lire()).rejects.toThrow(PrintfulApiError);
  });

  it.each(LECTURES)("%s : une coupure réseau lève", async (_nom, lire) => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    await expect(lire()).rejects.toThrow("fetch failed");
  });

  it.each(LECTURES)("%s : une réponse illisible lève", async (_nom, lire) => {
    fetchMock.mockResolvedValue({
      status: 200,
      ok: true,
      statusText: "OK",
      json: async () => {
        throw new SyntaxError("Unexpected token");
      },
    } as unknown as Response);
    await expect(lire()).rejects.toThrow(PrintfulApiError);
  });
});

describe("le statut qui fait foi", () => {
  /**
   * Le piège propre à l'API v1 : elle répond parfois **HTTP 200** en plaçant le
   * vrai code dans l'enveloppe. Se fier au seul statut de la réponse ferait
   * passer cette absence pour une panne — et la fiche d'un produit retiré
   * serait réessayée indéfiniment au lieu d'être mémorisée.
   */
  it("un 200 portant un code 404 dans l'enveloppe est une absence", async () => {
    fetchMock.mockResolvedValue(envelope(200, { code: 404, error: { reason: "Not Found" } }));
    await expect(client.getProduct(71, "EU")).resolves.toBeNull();
  });

  it("un 200 portant un code 500 dans l'enveloppe reste un échec", async () => {
    fetchMock.mockResolvedValue(envelope(200, { code: 500, error: { reason: "boom" } }));
    await expect(client.getProduct(71, "EU")).rejects.toThrow(PrintfulApiError);
  });
});

describe("le port avant l'adresse", () => {
  const demande = { countryCode: "FR", items: [{ variantId: 4025, quantity: 1 }] };

  /**
   * ⚠️ L'INVERSE DE `getDeliveryWindow`, QUI AVALE SON ÉCHEC. Ici le résultat
   * part en cache : un `undefined` de panne y resterait une journée.
   */
  it("relance un échec au lieu de rendre « pas de tarif »", async () => {
    fetchMock.mockResolvedValue(envelope(429, { code: 429 }));
    await expect(client.getStandardShippingRate(demande)).rejects.toBeInstanceOf(PrintfulApiError);
  });

  it("rend le tarif STANDARD de la réponse", async () => {
    fetchMock.mockResolvedValue(
      envelope(200, { code: 200, result: [{ id: "STANDARD", rate: "4.49", currency: "EUR" }] }),
    );
    await expect(client.getStandardShippingRate(demande)).resolves.toBe(4.49);
    expect(String(fetchMock.mock.calls[0]![0])).toBe("https://exemple.test/shipping/rates");
  });
});

describe("isNotFound", () => {
  it("ne reconnaît que l'absence", () => {
    expect(isNotFound(new PrintfulApiError("absent", 404, "/products/1"))).toBe(true);
    expect(isNotFound(new PrintfulApiError("plafond", 429, "/products/1"))).toBe(false);
    expect(isNotFound(new PrintfulApiError("panne", 500, "/products/1"))).toBe(false);
  });

  it("ne se laisse pas abuser par une erreur qui n'en est pas une des nôtres", () => {
    // Une erreur réseau n'a pas de statut : la prendre pour une absence
    // rétablirait exactement le défaut qu'on vient de corriger.
    expect(isNotFound(new TypeError("fetch failed"))).toBe(false);
    expect(isNotFound({ status: 404 })).toBe(false);
    expect(isNotFound(null)).toBe(false);
  });
});

describe("findOrderByExternalId — la vérification qui précède toute création", () => {
  // ⚠️ ICI PLUS QU'AILLEURS, UN ÉCHEC N'EST PAS UNE ABSENCE. Un `null` dit
  // « aucune commande, créez-la » : rendu sur un 429, il ferait fabriquer (et
  // payer) le même colis deux fois.
  it("interroge la v1 par identifiant externe (préfixe @)", async () => {
    fetchMock.mockResolvedValue(
      envelope(200, { code: 200, result: { id: 77, external_id: "o1", status: "draft" } }),
    );
    await expect(client.findOrderByExternalId("o1")).resolves.toEqual({
      orderId: "77",
      externalId: "o1",
      status: "draft",
    });
    expect(String(fetchMock.mock.calls[0]![0])).toBe("https://exemple.test/orders/@o1");
  });

  it("un 404 rend null : aucune commande n'existe encore", async () => {
    fetchMock.mockResolvedValue(envelope(404, { code: 404, error: { reason: "Not Found" } }));
    await expect(client.findOrderByExternalId("o1")).resolves.toBeNull();
  });

  it("un 429 lève, pour que l'appelant ne crée rien", async () => {
    fetchMock.mockResolvedValue(envelope(429, { code: 429 }));
    await expect(client.findOrderByExternalId("o1")).rejects.toThrow(PrintfulApiError);
  });
});

describe("getSizeGuide — un produit sans guide n'est pas une panne", () => {
  /*
    ⚠️ PRINTFUL RÉPOND 200 AVEC `result: null` pour un produit sans guide. Le
    mapping lisait `raw.product_id` sur ce `null` et levait : l'exception,
    relancée, n'était jamais mise en cache — chaque visite de la fiche refaisait
    l'appel et remontait une erreur (MUZIMERCH-2/-4, 49 événements en 24 h).
    L'absence de guide est une réponse : elle doit rendre `null`, donc être
    mémorisée par le cache comme toute réponse.
  */
  it("rend null, sans lever, quand Printful renvoie un résultat vide", async () => {
    fetchMock.mockResolvedValue(envelope(200, { code: 200, result: null }));
    await expect(client.getSizeGuide(71)).resolves.toBeNull();
  });

  it("rend null quand le guide ne porte aucun tableau", async () => {
    fetchMock.mockResolvedValue(
      envelope(200, {
        code: 200,
        result: { product_id: 71, available_sizes: [], size_tables: [] },
      }),
    );
    await expect(client.getSizeGuide(71)).resolves.toBeNull();
  });
});
