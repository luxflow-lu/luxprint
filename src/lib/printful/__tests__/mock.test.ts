import { describe, it, expect } from "vitest";

import { getPrintfulClient } from "../client";
import { MockPrintfulClient } from "../mock";
import type { OrderDraft } from "../types";

describe("printful (LuxPrint) mock", () => {
  it("factory returns the mock client in mock mode", async () => {
    const client = await getPrintfulClient("mock");
    expect(client).toBeInstanceOf(MockPrintfulClient);
  });

  it("factory refuses live/test without an API key", async () => {
    const prev = process.env.PRINTFUL_API_KEY;
    delete process.env.PRINTFUL_API_KEY;
    await expect(getPrintfulClient("live")).rejects.toThrow(/PRINTFUL_API_KEY/);
    if (prev !== undefined) process.env.PRINTFUL_API_KEY = prev;
  });

  it("EU filter only returns EU-available variants", async () => {
    const client = new MockPrintfulClient();
    const products = await client.getCatalog({ region: "EU" });
    expect(products.length).toBeGreaterThan(0);
    for (const p of products) {
      expect(p.availableInEU).toBe(true);
      for (const v of p.variants) {
        expect(v.availabilityRegions).toContain("EU");
      }
    }
  });

  it("mockup task resolves with one image per variant×file", async () => {
    const client = new MockPrintfulClient();
    const task = await client.createMockupTask({
      productId: 71,
      variantIds: [4011, 4012],
      files: [{ url: "https://cdn.local/design.png", placementId: "front" }],
    });
    expect(task.status).toBe("completed");
    expect(task.mockups).toHaveLength(2);
  });

  it("estimate + order: total covers product cost (margin invariant)", async () => {
    const client = new MockPrintfulClient();
    const draft: OrderDraft = {
      externalId: "luxprint_order_1",
      recipient: {
        name: "Test",
        address1: "1 rue Test",
        city: "Paris",
        countryCode: "FR",
        zip: "75001",
      },
      items: [
        {
          variantId: 4011,
          quantity: 2,
          files: [{ url: "https://cdn.local/d.png", placementId: "front" }],
        },
      ],
    };
    const estimate = await client.estimateOrder(draft);
    expect(estimate.total).toBeGreaterThan(estimate.productCost);

    const order = await client.createOrder(draft);
    expect(order.status).toBe("confirmed");
    expect(order.externalId).toBe("luxprint_order_1");
    expect(await client.getOrder(order.orderId)).not.toBeNull();
  });
});
