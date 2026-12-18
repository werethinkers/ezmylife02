// Shareable view-only pitch links: /pitch/:shareId. All the rules live in ../_shared/pitchShare.ts (tested in
// Node); this file only connects it to Postgres. Deployed with verify_jwt = false (see supabase/config.toml)
// because viewers are not signed in; the owner actions check the user's token themselves.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { handlePitchShare, type DeckRow, type ShareStore } from "../_shared/pitchShare.ts";

const URL_ = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const admin = createClient(URL_, SERVICE_ROLE, { auth: { persistSession: false, autoRefreshToken: false } });

const COLUMNS = "id,share_id,user_id,deck_ref,title,snapshot,include_notes,passcode_hash,passcode_salt,is_active,updated_at";

function fail(where: string, error: { message: string } | null): never {
  throw new Error(`${where}: ${error?.message ?? "unknown"}`);
}

const store: ShareStore = {
  async findByShareId(shareId) {
    const { data, error } = await admin.from("shared_decks").select(COLUMNS).eq("share_id", shareId).maybeSingle();
    if (error) fail("findByShareId", error);
    return (data as DeckRow | null) ?? null;
  },
  async findByRef(userId, ref) {
    const { data, error } = await admin.from("shared_decks").select(COLUMNS).eq("user_id", userId).eq("deck_ref", ref).maybeSingle();
    if (error) fail("findByRef", error);
    return (data as DeckRow | null) ?? null;
  },
  async countByUser(userId) {
    const { count, error } = await admin.from("shared_decks").select("id", { count: "exact", head: true }).eq("user_id", userId);
    if (error) fail("countByUser", error);
    return count ?? 0;
  },
  async insert(row) {
    const { data, error } = await admin.from("shared_decks").insert(row).select(COLUMNS).single();
    if (error) fail("insert", error);
    return data as DeckRow;
  },
  async update(id, patch) {
    const { data, error } = await admin.from("shared_decks").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id).select(COLUMNS).single();
    if (error) fail("update", error);
    return data as DeckRow;
  },
  async recordEvent(deckId, viewId, slide) {
    const { error } = await admin.from("pitch_view_events").upsert({ deck_id: deckId, view_id: viewId, slide }, { onConflict: "deck_id,view_id,slide", ignoreDuplicates: true });
    if (error) fail("recordEvent", error);
  },
  async recentFailures(shareId, who, sinceMs) {
    const { count, error } = await admin
      .from("pitch_share_attempts")
      .select("id", { count: "exact", head: true })
      .eq("share_id", shareId)
      .eq("who", who)
      .gte("at", new Date(sinceMs).toISOString());
    if (error) fail("recentFailures", error);
    return count ?? 0;
  },
  async recordFailure(shareId, who) {
    await admin.from("pitch_share_attempts").insert({ share_id: shareId, who });
    // Keep the table small: now and then, drop anything older than a day.
    if (Math.random() < 0.05) await admin.from("pitch_share_attempts").delete().lt("at", new Date(Date.now() - 24 * 3600_000).toISOString());
  },
};

Deno.serve((req) =>
  handlePitchShare(req, {
    store,
    secret: SERVICE_ROLE,
    siteUrl: Deno.env.get("SITE_URL") ?? "https://ezyourlife.com",
    async userId(r) {
      const token = r.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
      if (!token) return null;
      const { data, error } = await admin.auth.getUser(token);
      return error ? null : (data.user?.id ?? null);
    },
  }).catch((e) => {
    console.error("pitch-share failed", e);
    return new Response(JSON.stringify({ ok: false, error: "server_error" }), {
      status: 500,
      headers: { "Access-Control-Allow-Origin": "*", "Content-Type": "application/json" },
    });
  }),
);
