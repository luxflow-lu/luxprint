import { describe, it, expect } from "vitest";

import {
  mapOrderEstimate,
  mapOrderResult,
  mapStandardShippingRate,
  toEstimatePayload,
  toOrderPayload,
  toShippingRatePayload,
  type RawEstimateResult,
} from "../order-map";
import type { OrderDraft } from "../types";

const draft: OrderDraft = {
  externalId: "luxprint-123",
  recipient: {
    name: "Max Zaoui",
    address1: "1 rue de la Paix",
    city: "Luxembourg",
    countryCode: "LU",
    zip: "1611",
    email: "max@example.com",
  },
  items: [
    {
      variantId: 4011,
      quantity: 2,
      files: [
        { placementId: "front", url: "https://cdn/front.png" },
        { placementId: "back", url: "https://cdn/back.png" },
      ],
    },
  ],
};

describe("toEstimatePayload", () => {
  it("mappe le destinataire et les articles au format Printful (snake_case)", () => {
    const payload = toEstimatePayload(draft) as {
      recipient: Record<string, unknown>;
      items: Array<{ variant_id: number; quantity: number; files: Array<Record<string, string>> }>;
    };
    expect(payload.recipient).toMatchObject({
      name: "Max Zaoui",
      country_code: "LU",
      zip: "1611",
    });
    expect(payload.items[0]).toMatchObject({ variant_id: 4011, quantity: 2 });
    // Les fichiers utilisent `type` (= placement) + `url`, sans géométrie.
    expect(payload.items[0]!.files).toEqual([
      { type: "front", url: "https://cdn/front.png" },
      { type: "back", url: "https://cdn/back.png" },
    ]);
  });
});

describe("mapOrderEstimate", () => {
  it("mappe les coûts (montants string ou number), TVA sous `vat`", () => {
    const raw: RawEstimateResult = {
      costs: { currency: "EUR", subtotal: "21.00", shipping: "4.79", vat: "4.76", total: "30.55" },
    };
    const est = mapOrderEstimate(raw);
    expect(est).toEqual({
      productCost: 21,
      shippingCost: 4.79,
      taxCost: 4.76,
      total: 30.55,
      currency: "EUR",
    });
  });

  it("somme `tax` et `vat` (l'un des deux est à 0)", () => {
    const est = mapOrderEstimate({ costs: { tax: 2, vat: 0, subtotal: 10, shipping: 5 } });
    expect(est.taxCost).toBe(2);
    // total absent → recomposé : 10 + 5 + 2.
    expect(est.total).toBe(17);
  });

  it("dégrade proprement sur une réponse vide", () => {
    const est = mapOrderEstimate({});
    expect(est).toEqual({
      productCost: 0,
      shippingCost: 0,
      taxCost: 0,
      total: 0,
      currency: "EUR",
    });
  });
});

describe("toOrderPayload", () => {
  it("crée un DRAFT (aucun champ confirm) au format Printful", () => {
    const payload = toOrderPayload(draft) as {
      confirm?: unknown;
      external_id: string;
      items: Array<{ variant_id: number; files: Array<Record<string, unknown>> }>;
    };
    expect(payload.confirm).toBeUndefined(); // jamais confirmé ici
    expect(payload.external_id).toBe("luxprint-123");
    expect(payload.items[0]!.variant_id).toBe(4011);
    expect(payload.items[0]!.files[0]).toMatchObject({
      type: "front",
      url: "https://cdn/front.png",
    });
  });

  it("inclut la position quand elle est fournie", () => {
    const withPos = {
      ...draft,
      items: [
        {
          variantId: 1,
          quantity: 1,
          files: [{ placementId: "front", url: "u", position: { width: 10 } as never }],
        },
      ],
    };
    const payload = toOrderPayload(withPos) as {
      items: Array<{ files: Array<{ position?: unknown }> }>;
    };
    expect(payload.items[0]!.files[0]!.position).toEqual({ width: 10 });
  });
});

describe("mapOrderResult", () => {
  it("mappe l'objet commande Printful vers notre forme", () => {
    expect(mapOrderResult({ id: 42, external_id: "o1", status: "draft" })).toEqual({
      orderId: "42",
      externalId: "o1",
      status: "draft",
    });
  });

  it("replie un statut inconnu sur pending", () => {
    expect(mapOrderResult({ id: 1, status: "inprocess" }).status).toBe("pending");
  });
});

describe("destinataire complet (complément d'adresse, région, téléphone)", () => {
  // ⚠️ L'adresse enregistrée porte `address2`, `state_code` et `phone`, mais
  // ils n'étaient pas transmis : un « Bât. B, 3e étage » disparaissait entre
  // la caisse et l'étiquette du colis, et le transporteur n'avait aucun numéro
  // à appeler. Noms v1 (`address2`, `state_code`, `phone`).
  const complet: OrderDraft = {
    ...draft,
    recipient: {
      ...draft.recipient,
      address2: "Bât. B, 3e étage",
      stateCode: "CA",
      phone: "+352 621 000 000",
    },
  };

  it.each([
    ["toOrderPayload", toOrderPayload],
    ["toEstimatePayload", toEstimatePayload],
  ] as const)("%s transmet address2, state_code et phone", (_nom, construire) => {
    const payload = construire(complet) as { recipient: Record<string, unknown> };
    expect(payload.recipient).toMatchObject({
      address2: "Bât. B, 3e étage",
      state_code: "CA",
      phone: "+352 621 000 000",
    });
  });

  it("n'envoie aucune clé vide quand ces champs sont absents", () => {
    const payload = toOrderPayload(draft) as { recipient: Record<string, unknown> };
    expect(payload.recipient).not.toHaveProperty("address2");
    expect(payload.recipient).not.toHaveProperty("state_code");
    expect(payload.recipient).not.toHaveProperty("phone");
  });
});

describe("le port avant l'adresse", () => {
  it("ne demande que le pays et les variantes", () => {
    expect(
      toShippingRatePayload({ countryCode: "FR", items: [{ variantId: 4025, quantity: 2 }] }),
    ).toEqual({
      recipient: { country_code: "FR" },
      items: [{ variant_id: 4025, quantity: 2 }],
      currency: "EUR",
      locale: "fr_FR",
    });
  });

  /**
   * ⚠️ RELEVÉ RÉEL, Allemagne, 2026-10-31 : la livraison rapide est listée à côté
   * de l'option facturée. Annoncer autre chose que `STANDARD` serait annoncer un
   * port que le tunnel ne prendra pas.
   */
  it("lit l'option STANDARD, même quand elle n'est ni seule ni première", () => {
    expect(
      mapStandardShippingRate([
        { id: "PRINTFUL_FAST", rate: "11.59", currency: "EUR" },
        { id: "STANDARD_CARBON_OFFSET", rate: "6.67", currency: "EUR" },
        { id: "STANDARD", rate: "6.59", currency: "EUR" },
      ]),
    ).toBe(6.59);
  });

  it("n'invente rien quand STANDARD manque ou ne se lit pas", () => {
    expect(mapStandardShippingRate(undefined)).toBeUndefined();
    expect(mapStandardShippingRate([])).toBeUndefined();
    expect(mapStandardShippingRate([{ id: "PRINTFUL_FAST", rate: "11.59" }])).toBeUndefined();
    expect(mapStandardShippingRate([{ id: "STANDARD", rate: "n/a" }])).toBeUndefined();
    expect(mapStandardShippingRate([{ id: "STANDARD", rate: "0" }])).toBeUndefined();
  });

  it("n'annonce pas en euros un tarif rendu dans une autre devise", () => {
    expect(
      mapStandardShippingRate([{ id: "STANDARD", rate: "4.49", currency: "USD" }]),
    ).toBeUndefined();
  });
});
