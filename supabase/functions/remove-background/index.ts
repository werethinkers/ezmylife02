// Remove Background, single photo: the photo's bytes in, a transparent PNG's bytes out.
//
// Uses the same cutout() as bulk jobs. Nothing is charged here: the app's price is taken by the
// page when a photo is added (UsageGate, through tool-charge) and covers 30 minutes. Each cut-out
// costs us money, so this function only reads the run records to check that such a use is open.
import { corsHeaders, json, preflight } from "../_shared/http.ts";
import { identify } from "../_shared/billing.ts";
import { cutout, CutoutError, MAX_PHOTO_BYTES } from "../_shared/cutout.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const TOOL_ID = "remove-background";
/** The page's 30 minutes, plus a little for clocks and for a photo added at the last moment. */
const USE_WINDOW_MS = 35 * 60_000;

/** Whether this person's paid use of the app is still open. Null when it could not be checked. */
async function hasOpenUse(userId: string): Promise<boolean | null> {
  const since = new Date(Date.now() - USE_WINDOW_MS).toISOString();
  const q = `user_id=eq.${encodeURIComponent(userId)}&tool_id=eq.${TOOL_ID}&status=eq.succeeded&finished_at=gte.${encodeURIComponent(since)}&select=id&limit=1`;
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/tool_runs?${q}`, {
      headers: { apikey: SERVICE_ROLE, Authorization: `Bearer ${SERVICE_ROLE}` },
    });
    return r.ok ? ((await r.json()) as unknown[]).length > 0 : null;
  } catch {
    return null;
  }
}

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  try {
    const caller = await identify(req);
    if (!caller?.userId) return json({ error: "sign_in_required", message: "Please sign in to use this app." }, 401);
    if (Number(req.headers.get("content-length") ?? 0) > MAX_PHOTO_BYTES) {
      return json({ error: "too_large", message: "This photo is too large. Please use a smaller one." }, 413);
    }
    const open = await hasOpenUse(caller.userId);
    if (open === null) return json({ error: "server", message: "Something went wrong on our side. Please try again." }, 503);
    if (!open) {
      return json({ error: "use_expired", message: "Your 30 minutes in this app are over. Reload the page and add your photo again to start a new use." }, 403);
    }
    const png = await cutout(new Uint8Array(await req.arrayBuffer()));
    // Sent as octet-stream because supabase-js hands that to the page as a Blob (image/png would be read as text).
    return new Response(png as BodyInit, { headers: { ...corsHeaders, "Content-Type": "application/octet-stream" } });
  } catch (e) {
    if (e instanceof CutoutError) return json({ error: e.code, message: e.message }, e.status);
    console.error("remove-background failed", e instanceof Error ? e.message : "unknown error");
    return json({ error: "server", message: "Something went wrong on our side. Please try again." }, 500);
  }
});
