// Manages tool run lifecycle: start (quote + balance check) and complete (debit on success).
// For work done in the browser only. A run started here is marked as the browser's to finish; every
// other run belongs to the server (_shared/billing.ts) and cannot be finished from here, or anyone
// could report their own paid run as failed while it was still working and keep the result free.
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";
import { ensurePrice } from "../_shared/billing.ts";
import { APP_SPECS } from "../_shared/appSpecs.ts";
import { inBackground } from "../_shared/whatsapp.ts";
import { notifyTaskDone } from "../_shared/notify.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

/*
 * Price of one browser use when an app has no pricing row yet. An app whose AI step is charged under
 * its own id (spec.chargeId, e.g. "tool-1-ai") must not lend that price to the per-use charge: the page
 * shows the use price, and whichever charge created the row first used to set it for both.
 * Use prices above 1 are listed here (keep in step with src/apps/prices).
 */
const USE_PRICES: Record<string, number> = { "bhed-prabhed": 25 };
function usePrice(toolId: string): number {
  if (USE_PRICES[toolId]) return USE_PRICES[toolId];
  const spec = APP_SPECS[toolId];
  return spec && (!spec.chargeId || spec.chargeId === toolId) ? spec.credits : 1;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } },
    );
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("No authorization header");
    const { data: ud, error: ue } = await supabase.auth.getUser(authHeader.replace("Bearer ", ""));
    if (ue || !ud.user) throw new Error("Auth failed");
    const uid = ud.user.id;

    const body = await req.json();
    const action = body.action as string;

    if (action === "start") {
      const tool_id = String(body.tool_id || "").trim();
      if (!tool_id) throw new Error("tool_id required");
      // Every catalogue app costs at least 1 credit per use: create the minimum price for an
      // app that has none yet (only for real catalogue apps, so ids can't be invented).
      const { data: priced } = await supabase.from("tool_pricing").select("tool_id").eq("tool_id", tool_id).maybeSingle();
      if (!priced) {
        const { data: app } = await supabase.from("tools_catalog").select("id").eq("id", tool_id).maybeSingle();
        if (app) await ensurePrice(tool_id, usePrice(tool_id));
      }
      const { data, error } = await supabase.rpc("start_tool_run", { _uid: uid, _tool_id: tool_id });
      if (error) throw new Error(error.message);
      if (data?.ok && data.run_id) {
        const { error: markError } = await supabase.from("tool_runs").update({ metadata: { settled_by: "client" } }).eq("id", data.run_id);
        // Unmarked, it could never be completed: fail now, before the browser does the work.
        if (markError) throw new Error(markError.message);
      }
      return new Response(JSON.stringify(data), { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 });
    }

    if (action === "complete") {
      const run_id = String(body.run_id || "").trim();
      const success = !!body.success;
      const errorText = body.error ? String(body.error).slice(0, 500) : null;
      if (!run_id) throw new Error("run_id required");
      const { data: run, error: runError } = await supabase.from("tool_runs").select("tool_id, metadata").eq("id", run_id).eq("user_id", uid).maybeSingle();
      if (runError) throw new Error(runError.message);
      if (run && run.metadata?.settled_by !== "client") {
        return new Response(JSON.stringify({ error: "not_allowed", message: "This run can't be finished from here." }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 403,
        });
      }
      // No such run of theirs: complete_tool_run answers "not_found".
      const { data, error } = await supabase.rpc("complete_tool_run", {
        _uid: uid, _run_id: run_id, _success: success, _error: errorText,
      });
      if (error) throw new Error(error.message);
      // Browser-only apps (editors, converters): the result stays on the device, so the update just confirms it.
      if (success && data?.ok && !data.noop) {
        if (run?.tool_id) {
          inBackground(notifyTaskDone({
            userId: uid, toolId: run.tool_id, runId: run_id,
            output: "Done! Your result has been saved to your device.",
          }));
        }
      }
      return new Response(JSON.stringify(data), { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 });
    }

    throw new Error("Unknown action");
  } catch (e) {
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : String(e) }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 500,
    });
  }
});
