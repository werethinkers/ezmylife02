import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { CREDIT_PACKS } from "@/data/creditPacks";
import { defaultPrice, priceIdFor } from "@/apps/prices";

export const PRICING_MAP_KEY = ["tool-pricing-all"] as const;

/** The last price list seen in this browser, if any. */
export function cachedPricingMap(): { at?: number; map: Map<string, number> } | undefined {
  try {
    const c = JSON.parse(localStorage.getItem("ez.prices.v1") ?? "null");
    return c ? { at: c.at, map: new Map<string, number>(c.rows) } : undefined;
  } catch {
    return undefined;
  }
}

/** Credit cost for every priced app, in one request (minimum 1 credit per use). Also started at boot (src/lib/startupData.ts). */
export async function fetchPricingMap(): Promise<Map<string, number>> {
  const { data, error } = await supabase.from("tool_pricing").select("tool_id, credit_cost");
  if (error) throw error;
  const map = new Map<string, number>();
  for (const row of data ?? []) map.set(row.tool_id, Math.max(1, row.credit_cost ?? 1));
  try {
    localStorage.setItem("ez.prices.v1", JSON.stringify({ at: Date.now(), rows: [...map] }));
  } catch {
    /* ignore */
  }
  return map;
}

/** Credit cost for every priced app in one request (minimum 1 credit per use). */
export function usePricingMap() {
  const q = useQuery({
    queryKey: PRICING_MAP_KEY,
    queryFn: fetchPricingMap,
    initialData: () => {
      try {
        const c = JSON.parse(localStorage.getItem("ez.prices.v1") ?? "null");
        return c ? new Map<string, number>(c.rows) : undefined;
      } catch {
        return undefined;
      }
    },
    initialDataUpdatedAt: () => {
      try {
        return JSON.parse(localStorage.getItem("ez.prices.v1") ?? "null")?.at;
      } catch {
        return undefined;
      }
    },
    staleTime: 10 * 60 * 1000,
  });
  const map = q.data;
  return {
    costOf: (toolId: string) => {
      const id = priceIdFor(toolId);
      return Math.max(1, map?.get(id) ?? defaultPrice(id) ?? 1);
    },
    isLoading: q.isLoading,
  };
}

/** ₹ per credit at the smallest pack — the most a credit ever costs. */
export const RUPEES_PER_CREDIT_MAX = CREDIT_PACKS[0].inr / CREDIT_PACKS[0].credits;
/** ₹ per credit at the biggest pack — the least a credit costs. */
export const RUPEES_PER_CREDIT_MIN = Math.min(...CREDIT_PACKS.map((p) => p.inr / p.credits));

export const formatRupees = (n: number) =>
  n >= 100 ? `₹${Math.round(n).toLocaleString("en-IN")}` : `₹${n.toFixed(2).replace(/\.00$/, "")}`;
