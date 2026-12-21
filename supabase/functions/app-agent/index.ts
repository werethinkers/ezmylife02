// The website guide's "do it for me" agent (src/components/guide/).
//
// Two small steps, both free and answered as JSON:
//   pick: { step: "pick", message }            → up to 3 live apps that fit the request, best first.
//   fill: { step: "fill", message, toolId, fields } → values for that app's form, taken only from what
//         the person wrote (never invented). The browser opens the app with these values; the app then
//         runs and charges as it always does, so no credits are spent here.
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { chat } from "../_shared/llm.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

type Row = { id: string; name: string; description: string | null; category: string | null };

const STOP = new Set("the and for with that this you your are can how what which want need app apps tool tools help make from have into about please something some just like also get any create write give".split(" "));
const words = (s: string) =>
  s.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.replace(/(ies|es|s)$/, ""));

/** Apps whose name (3x), category (2x) or description share the most words with the request. */
function shortlist(rows: Row[], asked: string, n: number): Row[] {
  const q = new Set(words(asked));
  if (!q.size) return [];
  return rows
    .map((t, i) => {
      const name = new Set(words(t.name)), cat = new Set(words(t.category ?? "")), desc = new Set(words(t.description ?? ""));
      let s = 0;
      for (const w of q) s += (name.has(w) ? 3 : 0) + (cat.has(w) ? 2 : 0) + (desc.has(w) ? 1 : 0);
      return { t, i, s };
    })
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, n)
    .map((x) => x.t);
}

/** One JSON answer from the shared model helper (Lovable gateway if set, else the project's Gemini keys). */
async function askJson(system: string, user: string): Promise<any> {
  const text = await chat(
    [{ role: "system", content: system }, { role: "user", content: user }],
    { model: "google/gemini-3-flash-preview", json: true, temperature: 0.2, maxTokens: 800 },
  );
  return JSON.parse(String(text).replace(/^```(?:json)?|```$/g, "").trim());
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const body = await req.json();
    const message = String(body?.message ?? "").slice(0, 1500).trim();
    if (!message) return json({ error: "empty" }, 400);

    if (body.step === "fill") {
      const toolId = String(body.toolId ?? "");
      const fields = (Array.isArray(body.fields) ? body.fields : []).slice(0, 30).map((f: any) => ({
        key: String(f?.key ?? "").slice(0, 60),
        label: String(f?.label ?? "").slice(0, 120),
        type: String(f?.type ?? "text").slice(0, 20),
        options: Array.isArray(f?.options) ? f.options.slice(0, 40).map((o: unknown) => String(o).slice(0, 80)) : undefined,
      })).filter((f: any) => f.key);
      if (!toolId || !fields.length) return json({ values: {} });
      const system =
        "You fill a form for a small-business app from the person's request. Answer with JSON {\"values\":{fieldKey:string}}. " +
        "Use only facts the person wrote; leave out any field they did not give (never invent names, numbers, dates or prices). " +
        "For a select field use one of its options exactly. A free-text 'details'/'notes'/'brief' field may restate the request.";
      const out = await askJson(system, `Request: ${message}\n\nFields:\n${JSON.stringify(fields)}`);
      const allowed = new Map(fields.map((f: any) => [f.key, f]));
      const values: Record<string, string> = {};
      for (const [k, v] of Object.entries(out?.values ?? {})) {
        const f = allowed.get(k) as any;
        if (!f || v == null || typeof v === "object") continue;
        const val = String(v).slice(0, 4000).trim();
        if (!val) continue;
        if (f.options && !f.options.includes(val)) continue;
        values[k] = val;
      }
      return json({ values });
    }

    // step "pick"
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: rows } = await sb.from("tools_catalog").select("id,name,description,category").eq("is_live", true).limit(5000);
    const list = shortlist((rows ?? []) as Row[], message, 30);
    if (!list.length) return json({ picks: [] });
    const system =
      "You route a small-business owner's request to apps in a store. Answer with JSON " +
      "{\"picks\":[{\"id\":string,\"why\":string}]}: at most 3 ids from the list, best first, only apps that really do the job; " +
      "'why' is one short plain sentence (max 14 words) addressed to the person. Empty list if none fits.";
    const catalog = list.map((t) => `${t.id} | ${t.name} | ${String(t.description ?? "").slice(0, 200)}`).join("\n");
    const out = await askJson(system, `Request: ${message}\n\nApps:\n${catalog}`);
    const ids = new Set(list.map((t) => t.id));
    const picks = (Array.isArray(out?.picks) ? out.picks : [])
      .filter((p: any) => ids.has(String(p?.id)))
      .slice(0, 3)
      .map((p: any) => ({ id: String(p.id), why: String(p.why ?? "").slice(0, 140) }));
    return json({ picks });
  } catch (e) {
    console.error("app-agent error", e);
    return json({ error: "unavailable" }, 503);
  }
});
