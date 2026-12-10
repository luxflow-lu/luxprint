/**
 * printful (LuxPrint)
 *
 * Adapter that isolates ALL Printful dependency behind a stable interface.
 * L0 ships types + interface + a key-less mock. Real v1 client lands in L1+.
 *
 * Portability: dependency-free and framework-agnostic on purpose, so the same
 * pattern can be ported to LuxFlow (LuxPrint) without any cross-repo runtime dep.
 */

export * from "./types";
export * from "./client";
export { MockPrintfulClient } from "./mock";
export { LivePrintfulClient, type LivePrintfulOptions } from "./live";
export {
  PrintfulApiError,
  PRINTFUL_API_BASE,
  appelsEnVol,
  isNotFound,
  printfulGet,
  printfulPost,
  type PrintfulHttpOptions,
} from "./http";
export {
  mapOrderEstimate,
  mapOrderResult,
  mapShippingWindow,
  mapStandardShippingRate,
  toEstimatePayload,
  toShippingRatePayload,
  toOrderPayload,
  toRatesPayload,
  type RawShippingRates,
} from "./order-map";
export {
  mapRegion,
  extractRegions,
  readAvailability,
  IN_STOCK_STATUSES,
  type AvailabilityReading,
  mapVariant,
  mapPlacements,
  mapTechniques,
  mapCategory,
  mapProductDetail,
  mapListItem,
  mapTemplate,
  mapProductTemplates,
  mapProductPricing,
  mapSizeGuide,
} from "./catalog-map";
