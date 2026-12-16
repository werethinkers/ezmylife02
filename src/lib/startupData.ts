import type { QueryClient } from "@tanstack/react-query";
import { cachedCatalog, fetchToolsCatalog } from "@/hooks/useToolsCatalog";
import { cachedPricingMap, fetchPricingMap, PRICING_MAP_KEY } from "@/hooks/usePricingMap";
import { fetchProductRows } from "@/instant/api";

const CATALOG_KEY = ["tools-catalog"];
const TEN_MIN = 10 * 60 * 1000;

/**
 * Starts the store's shared data the moment the app script runs, all at once, instead of each page
 * asking only after it has drawn (which held the home page's skeletons for seconds on a phone).
 * Same query keys as the hooks (useToolsCatalog, usePricingMap, useProducts), so pages pick up these
 * requests instead of sending their own. The copy saved in this browser is put in the cache first, so a
 * repeat visit draws at once and only refreshes what is older than the hooks would keep.
 */
export function prefetchStartupData(qc: QueryClient) {
  const catalog = cachedCatalog();
  if (catalog?.list?.length && !qc.getQueryData(CATALOG_KEY)) qc.setQueryData(CATALOG_KEY, catalog.list, { updatedAt: catalog.at });
  const prices = cachedPricingMap();
  if (prices && !qc.getQueryData(PRICING_MAP_KEY)) qc.setQueryData(PRICING_MAP_KEY, prices.map, { updatedAt: prices.at });

  void qc.prefetchQuery({ queryKey: CATALOG_KEY, queryFn: fetchToolsCatalog, staleTime: TEN_MIN });
  void qc.prefetchQuery({ queryKey: PRICING_MAP_KEY, queryFn: fetchPricingMap, staleTime: TEN_MIN });
  void qc.prefetchQuery({ queryKey: ["ip-products"], queryFn: fetchProductRows, staleTime: 5 * 60 * 1000 });
}
