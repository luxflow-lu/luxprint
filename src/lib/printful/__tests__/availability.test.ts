import { describe, expect, it } from "vitest";

import {
  IN_STOCK_STATUSES,
  mapProductDetail,
  readAvailability,
  type RawProductDetail,
  type RawVariant,
} from "../catalog-map";

/**
 * Ce que ces tests gardent : **on ne vend pas ce qu'on ne peut pas fabriquer.**
 *
 * Deux défauts se cumulaient. Le code cherchait le mot `out_of_stock`, que
 * l'API n'emploie pas — elle écrit `supplier_out_of_stock` — et un second bloc
 * rattrapait derrière lui en lisant `availability_regions` comme une carte de
 * statuts, alors que c'est un dictionnaire de noms de pays. Résultat : des
 * tailles en rupture chez le fournisseur étaient proposées à l'achat, et sur
 * le Premium Pullover le filtrage ne retirait littéralement rien (148 variantes
 * « vendables » sur 148, quand 138 l'étaient).
 *
 * Le vocabulaire utilisé ici est relevé sur l'API réelle le 2026-10-07, sur les
 * 20 produits de la sélection indexée : 7 034 relevés, trois statuts seulement
 * (`in_stock` 6969, `supplier_out_of_stock` 59, `stocked_on_demand` 6).
 */

const variante = (statuts: Array<[string, string]>, regions?: Record<string, string>): RawVariant =>
  ({
    id: 1,
    product_id: 71,
    price: "10.00",
    availability_status: statuts.map(([region, status]) => ({ region, status })),
    ...(regions ? { availability_regions: regions } : {}),
  }) as RawVariant;

describe("readAvailability — le vocabulaire relevé sur l'API", () => {
  it("retient in_stock", () => {
    expect(readAvailability(variante([["EU", "in_stock"]])).regions).toEqual(["EU"]);
  });

  it("retient stocked_on_demand : c'est le principe de l'impression à la demande", () => {
    expect(readAvailability(variante([["EU", "stocked_on_demand"]])).regions).toEqual(["EU"]);
  });

  it("écarte supplier_out_of_stock — le mot que l'ancien code ne reconnaissait pas", () => {
    // Le défaut exact : la liste noire cherchait `out_of_stock`, qui ne
    // correspond à rien dans cette chaîne.
    const lu = readAvailability(variante([["EU", "supplier_out_of_stock"]]));
    expect(lu.regions).toEqual([]);
    // Rupture connue : ce n'est pas un statut à signaler.
    expect(lu.unknownStatuses).toEqual([]);
  });

  it("écarte une région en rupture sans toucher aux autres", () => {
    const lu = readAvailability(
      variante([
        ["EU", "in_stock"],
        ["US", "supplier_out_of_stock"],
      ]),
    );
    expect(lu.regions).toContain("EU");
    expect(lu.regions).not.toContain("US");
  });
});

describe("readAvailability — availability_regions n'est pas une source de stock", () => {
  it("ne rend pas vendable une variante que availability_status dit en rupture", () => {
    // Le cas mesuré : `CA: supplier_out_of_stock` dans le relevé, et "CA"
    // malgré tout présent dans le dictionnaire de noms.
    const lu = readAvailability(
      variante([["EU", "supplier_out_of_stock"]], { EU: "Europe", CA: "Canada" }),
    );
    expect(lu.regions).toEqual([]);
  });

  it("n'invente aucune région à partir du dictionnaire de noms", () => {
    const lu = readAvailability(
      variante([["EU", "in_stock"]], { EU: "Europe", US: "United States" }),
    );
    expect(lu.regions).toEqual(["EU"]);
  });
});

describe("readAvailability — ce qu'on ne sait pas interpréter", () => {
  it("signale un statut inconnu et ne vend pas", () => {
    // Fail-closed : un mot que Printful inventerait demain ne doit pas devenir
    // vendable par défaut — c'est ainsi que `supplier_out_of_stock` est passé.
    const lu = readAvailability(variante([["EU", "en_cours_de_reassort"]]));
    expect(lu.regions).toEqual([]);
    expect(lu.unknownStatuses).toEqual(["en_cours_de_reassort"]);
  });

  it("traite l'absence du relevé comme une ignorance, pas comme une autorisation", () => {
    const lu = readAvailability({ id: 1, product_id: 71 } as RawVariant);
    expect(lu.regions).toEqual([]);
    expect(lu.unknownStatuses).toEqual(["<availability_status absent>"]);
  });

  it("ne dédouble pas un même statut inconnu", () => {
    const lu = readAvailability(
      variante([
        ["EU", "mystere"],
        ["US", "mystere"],
      ]),
    );
    expect(lu.unknownStatuses).toEqual(["mystere"]);
  });
});

describe("mapProductDetail remonte les statuts inconnus", () => {
  const detail = (statuts: string[]): RawProductDetail =>
    ({
      product: { id: 71, title: "T-Shirt", type: "T-SHIRT" },
      variants: statuts.map((status, i) => ({
        id: i + 1,
        product_id: 71,
        price: "10.00",
        availability_status: [{ region: "EU", status }],
      })),
    }) as RawProductDetail;

  it("ne porte pas le champ quand tout est compris", () => {
    const p = mapProductDetail(detail(["in_stock", "supplier_out_of_stock"]), "EU");
    expect(p.unknownAvailabilityStatuses).toBeUndefined();
  });

  it("porte les statuts inconnus, collectés AVANT le filtre de région", () => {
    // Une variante au statut inconnu est écartée par le filtre : chercher
    // l'anomalie après filtrage revient à ne jamais la voir.
    const p = mapProductDetail(detail(["in_stock", "zarbi"]), "EU");
    expect(p.unknownAvailabilityStatuses).toEqual(["zarbi"]);
    expect(p.variants).toHaveLength(1);
  });
});

describe("rupture contre non fabricable : deux sorts différents", () => {
  /**
   * La distinction qui permet de griser une taille plutôt que de la faire
   * disparaître. Une taille en rupture en Europe existe et reviendra — le
   * visiteur doit la voir barrée pour savoir qu'elle existe. Une taille
   * fabriquée uniquement aux États-Unis n'a rien à faire sur une boutique qui
   * ne livre qu'en Europe : elle n'est pas affichée du tout.
   */
  const detail = (variantes: Array<Array<[string, string]>>): RawProductDetail =>
    ({
      product: { id: 71, title: "T-Shirt", type: "T-SHIRT" },
      variants: variantes.map((statuts, i) => ({
        id: i + 1,
        product_id: 71,
        price: "10.00",
        availability_status: statuts.map(([region, status]) => ({ region, status })),
      })),
    }) as RawProductDetail;

  it("sépare les commandables des variantes en rupture", () => {
    const p = mapProductDetail(
      detail([[["EU", "in_stock"]], [["EU", "supplier_out_of_stock"]]]),
      "EU",
    );
    expect(p.variants).toHaveLength(1);
    expect(p.unavailableVariants).toHaveLength(1);
  });

  it("n'affiche pas du tout une variante non fabricable dans la région", () => {
    const p = mapProductDetail(detail([[["US", "in_stock"]]]), "EU");
    expect(p.variants).toHaveLength(0);
    expect(p.unavailableVariants).toBeUndefined();
  });

  it("ne porte pas la liste quand rien n'est en rupture", () => {
    const p = mapProductDetail(detail([[["EU", "in_stock"]]]), "EU");
    expect(p.unavailableVariants).toBeUndefined();
  });

  it("sans région demandée, tout reste commandable et rien n'est mis de côté", () => {
    // Le contrat d'origine : `getCatalog()` sans région ne filtre pas.
    const p = mapProductDetail(detail([[["EU", "supplier_out_of_stock"]]]));
    expect(p.variants).toHaveLength(1);
    expect(p.unavailableVariants).toBeUndefined();
  });

  it("compte comme disponible une région à la fois en stock et en rupture", () => {
    // Plusieurs entrées pour la même région : au moins un canal peut fabriquer.
    const p = mapProductDetail(
      detail([
        [
          ["EU", "supplier_out_of_stock"],
          ["EU", "in_stock"],
        ],
      ]),
      "EU",
    );
    expect(p.variants).toHaveLength(1);
    expect(p.unavailableVariants).toBeUndefined();
  });
});

describe("IN_STOCK_STATUSES", () => {
  it("reste une liste blanche courte et explicite", () => {
    // Si cette liste enfle, c'est qu'on est reparti vers une liste noire
    // déguisée : chaque ajout doit être un statut OBSERVÉ et vendable.
    expect(IN_STOCK_STATUSES).toEqual(["in_stock", "stocked_on_demand"]);
  });
});
