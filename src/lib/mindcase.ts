// Browser side of the live-data features, all through the mindcase-proxy edge function as the signed-in
// person: "Import from LinkedIn URL" / "Import job posts", "Find my business on Google Maps", and
// "Fetch live competitor / market data". The Mindcase key and address live only on the server.
import { AppCallError, callFunction } from "@/lib/credits";
import type { ImportedJob, ImportedPlace, ImportedProfile, ImportedReview, MarketData, ProxyRequest } from "../../supabase/functions/_shared/mindcase.ts";

export { linkedinJobUrl, linkedinProfileUrl, PROFILE_URL_HELP, JOB_INPUT_HELP, PLACES_HELP, MARKET_HELP, fetchedLabel, monthLabel } from "../../supabase/functions/_shared/mindcase.ts";
export type { ImportedJob, ImportedPlace, ImportedProfile, ImportedReview, MarketData } from "../../supabase/functions/_shared/mindcase.ts";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A failure the person can read: the server's message, or a plain fallback. */
export class ImportError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

async function call<T>(endpoint: ProxyRequest, input: Record<string, unknown>, fallback: string): Promise<T> {
  // One id per click: a retried request reuses it, so the server never starts (or pays for) a second run.
  const request_id = crypto.randomUUID();
  // A long run answers "still fetching" (202); ask again a few times before giving up.
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      return await callFunction<T>("mindcase-proxy", { endpoint, ...input, request_id });
    } catch (e) {
      const data = e instanceof AppCallError ? (e.data as { error?: string; message?: string; retry_after?: number } | null) : null;
      if (data?.error === "pending" && attempt < 3) {
        await sleep(Math.min(10, Math.max(2, data.retry_after ?? 4)) * 1000);
        continue;
      }
      if (data?.error === "sign_in_required") throw new ImportError("sign_in_required", endpoint.startsWith("linkedin/") ? "Sign in to import from LinkedIn." : "Sign in to fetch live data.");
      if (data?.error === "pending") throw new ImportError("busy", fallback);
      throw new ImportError(data?.error ?? "failed", data?.message || fallback);
    }
  }
  throw new ImportError("busy", fallback);
}

export interface ProfileImport {
  profile: ImportedProfile;
  text: string;
  cached: boolean;
}

/** One LinkedIn profile, by its URL (check it with linkedinProfileUrl first). */
export const importLinkedInProfile = (url: string) =>
  call<ProfileImport>("linkedin/profiles", { url }, "Couldn't fetch that URL—paste your profile text below instead.");

/** 1–3 LinkedIn jobs: by a LinkedIn job link, or by job title (and location). */
export const findLinkedInJobs = (input: { url?: string; query?: string; location?: string; limit?: number }) =>
  call<{ jobs: ImportedJob[]; cached: boolean }>("linkedin/jobs", input, "Couldn't fetch those jobs—paste the job post text instead.");

/** Up to `limit` (1–5) businesses on Google Maps matching a name in a city. */
export const findPlaces = (query: string, city: string, limit = 5) =>
  call<{ places: ImportedPlace[]; cached: boolean }>("google-maps/places", { query, city, limit }, "Couldn't search Google Maps for that—fill in your details by hand instead.");

/** Up to 5 of a place's most relevant Google reviews: stars and text only. */
export const placeReviews = (place: Pick<ImportedPlace, "placeId" | "name">) =>
  call<{ reviews: ImportedReview[]; cached: boolean }>("google-maps/reviews", { placeId: place.placeId, name: place.name }, "Couldn't fetch the reviews—add reviews by hand instead.");

/** Funded Indian companies and recent rounds in a sector, and traffic for up to 3 competitor websites. */
export const fetchMarketData = (sector: string, competitors: string[] = []) =>
  call<{ market: MarketData; cached: boolean }>("market", { sector, competitors: competitors.slice(0, 3) }, "Couldn't fetch live data—carry on without it: your report will label its own figures as estimates.");
