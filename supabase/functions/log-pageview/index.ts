// Server-side page view logger — captures real client IP, geo, device.
//
// Analytics must never break or slow a page, so this function never answers 5xx: a bad body, an
// unknown tool id or a database hiccup is logged here and answered 200 { ok: false }.
// The common failure was page_views.tool_id → tools_catalog(id): a /tool/<id> page with no
// catalogue row (aliases, apps not in the catalogue yet) broke the foreign key on every visit.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FK_VIOLATION = "23503";
const INVALID_TEXT = "22P02";

function getIp(req: Request): string | null {
  const h = req.headers;
  const xff = h.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return h.get("cf-connecting-ip") || h.get("x-real-ip") || null;
}

async function sha256(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const buf = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function parseUA(ua: string): { device_type: string; browser: string; os: string } {
  const u = ua.toLowerCase();
  const device_type = /mobile|android.*mobile|iphone|ipod/.test(u)
    ? "mobile"
    : /ipad|tablet|android(?!.*mobile)/.test(u)
    ? "tablet"
    : "desktop";
  const browser = /edg\//.test(u) ? "Edge"
    : /chrome|crios/.test(u) ? "Chrome"
    : /firefox|fxios/.test(u) ? "Firefox"
    : /safari/.test(u) ? "Safari"
    : /opr\//.test(u) ? "Opera"
    : "Other";
  const os = /windows/.test(u) ? "Windows"
    : /mac os x|macintosh/.test(u) ? "macOS"
    : /android/.test(u) ? "Android"
    : /iphone|ipad|ipod/.test(u) ? "iOS"
    : /linux/.test(u) ? "Linux"
    : "Other";
  return { device_type, browser, os };
}

async function lookupGeo(ip: string): Promise<{ country?: string; city?: string }> {
  try {
    // A slow geo service must not hold the request open.
    const r = await fetch(`https://ipapi.co/${ip}/json/`, {
      headers: { "User-Agent": "ezyourlife-tracker" },
      signal: AbortSignal.timeout(1500),
    });
    if (!r.ok) return {};
    const j = await r.json();
    return { country: typeof j.country_name === "string" ? j.country_name : undefined, city: typeof j.city === "string" ? j.city : undefined };
  } catch {
    return {};
  }
}

const reply = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

/** A short string or null: anything else from the client is dropped, not trusted. */
const str = (v: unknown, max: number): string | null => (typeof v === "string" && v.trim() ? v.slice(0, max) : null);
const uuid = (v: unknown): string | null => (typeof v === "string" && UUID.test(v) ? v : null);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return reply({ ok: false, error: "POST only" }, 405);

  // Beacons and aborted keepalive requests can arrive with an empty or partial body.
  let body: Record<string, unknown>;
  try {
    const parsed = JSON.parse(await req.text());
    if (!parsed || typeof parsed !== "object") return reply({ ok: false, error: "bad body" }, 400);
    body = parsed as Record<string, unknown>;
  } catch {
    return reply({ ok: false, error: "bad body" }, 400);
  }

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !key) {
      console.error("log-pageview: missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
      return reply({ ok: false });
    }
    const supabase = createClient(url, key, { auth: { persistSession: false } });

    // Beacon update path: time on page for an earlier view.
    if (body.update_id !== undefined || body.time_on_page_ms !== undefined) {
      const id = uuid(body.update_id);
      const ms = typeof body.time_on_page_ms === "number" && Number.isFinite(body.time_on_page_ms)
        ? Math.max(0, Math.min(Math.round(body.time_on_page_ms), 2_147_483_647))
        : null;
      if (!id || ms === null) return reply({ ok: false, error: "bad update" }, 400);
      const { error } = await supabase.from("page_views").update({ time_on_page_ms: ms }).eq("id", id);
      if (error) console.error("log-pageview update:", error.code, error.message);
      return reply({ ok: !error });
    }

    const path = str(body.path, 2048);
    if (!path) return reply({ ok: false, error: "path required" }, 400);

    const ip = getIp(req);
    const ip_hash = ip ? await sha256(ip + "::ezyourlife") : null;
    const ua = str(body.user_agent, 500) ?? req.headers.get("user-agent") ?? "";
    const { device_type, browser, os } = parseUA(ua);
    const geo = ip ? await lookupGeo(ip) : {};

    const row = {
      path,
      referrer: str(body.referrer, 2048),
      utm_source: str(body.utm_source, 200),
      utm_medium: str(body.utm_medium, 200),
      utm_campaign: str(body.utm_campaign, 200),
      country: geo.country ?? null,
      city: geo.city ?? null,
      user_agent: ua.slice(0, 500),
      session_id: str(body.session_id, 100),
      user_id: uuid(body.user_id),
      tool_id: str(body.tool_id, 120),
      ip_address: ip,
      ip_hash,
      device_type,
      browser,
      os,
    };

    const insert = (r: typeof row) => supabase.from("page_views").insert(r).select("id").single();
    let { data, error } = await insert(row);
    // Unknown tool id (no catalogue row) or a value the column rejects: keep the view, drop the field.
    if (error && (error.code === FK_VIOLATION || error.code === INVALID_TEXT)) {
      ({ data, error } = await insert({ ...row, tool_id: null, user_id: error.code === INVALID_TEXT ? null : row.user_id }));
    }
    if (error) {
      console.error("log-pageview insert:", error.code, error.message);
      return reply({ ok: false });
    }
    return reply({ ok: true, id: data?.id });
  } catch (e) {
    console.error("log-pageview:", e);
    return reply({ ok: false });
  }
});
