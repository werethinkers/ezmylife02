import { supabase } from "@/integrations/supabase/client";
import type { PitchSnapshot } from "../../../supabase/functions/_shared/pitchShare";

/*
 * The browser's side of shareable pitch links: the viewer page opens a pitch and logs views; the owner saves, turns
 * off and reads the numbers of a link. Every call goes to the `pitch-share` function (see supabase/functions/pitch-share).
 */

const BASE = import.meta.env.VITE_SUPABASE_URL ?? "https://cmwnjexfpcfpoeyemxhb.supabase.co";
const ENDPOINT = `${BASE}/functions/v1/pitch-share`;
const ANON = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_0d1Osr0mqhLIlJHUW-nJqQ_g65tRdbr") as string;

export interface ShareStatus {
  shareId: string;
  url: string;
  includeNotes: boolean;
  protected: boolean;
  active: boolean;
  updatedAt: string;
}

export interface OpenResult {
  ok: boolean;
  snapshot?: PitchSnapshot;
  /** Proof of a correct passcode, to send with later calls. */
  token?: string;
  reason?: "not_found" | "passcode_required" | "wrong_passcode" | "too_many_attempts" | "error";
}

async function post(body: Record<string, unknown>, auth?: string, keepalive = false): Promise<{ status: number; data: Record<string, unknown> }> {
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: ANON, Authorization: `Bearer ${auth ?? ANON}` },
    body: JSON.stringify(body),
    keepalive,
  });
  let data: Record<string, unknown> = {};
  try {
    data = await res.json();
  } catch {
    /* not JSON */
  }
  return { status: res.status, data };
}

/** The address people open: always this site's own origin. */
export const pitchUrl = (shareId: string) => `${window.location.origin}/pitch/${shareId}`;

// ── Viewer ───────────────────────────────────────────────────────────────────────────────────────
export async function openPitch(shareId: string, opts: { passcode?: string; token?: string } = {}): Promise<OpenResult> {
  try {
    const { status, data } = await post({ action: "get", shareId, ...opts });
    if (status === 200 && data.ok) return { ok: true, snapshot: data.snapshot as PitchSnapshot, token: typeof data.token === "string" ? data.token : undefined };
    if (status === 404) return { ok: false, reason: "not_found" };
    if (data.error === "passcode_required" || data.error === "wrong_passcode" || data.error === "too_many_attempts") return { ok: false, reason: data.error };
    return { ok: false, reason: "error" };
  } catch {
    return { ok: false, reason: "error" };
  }
}

/** Fire and forget: a view must never slow down or break the page. */
export function logPitchEvent(shareId: string, viewId: string, slide: number, token?: string) {
  try {
    void post({ action: "event", shareId, viewId, slide, token }, undefined, true).catch(() => undefined);
  } catch {
    /* ignore */
  }
}

// ── Owner ────────────────────────────────────────────────────────────────────────────────────────
async function ownerCall(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const { data: session } = await supabase.auth.getSession();
  const token = session.session?.access_token;
  if (!token) throw new Error("sign_in_required");
  const { status, data } = await post(body, token);
  if (status === 401) throw new Error("sign_in_required");
  if (!data.ok) throw new Error(typeof data.error === "string" ? data.error : "failed");
  return data;
}

export async function shareStatus(deckRef: string): Promise<ShareStatus | null> {
  return ((await ownerCall({ action: "status", deckRef })).share as ShareStatus | null) ?? null;
}

/** Creates the link, or updates it (same address) with the latest deck. `passcode`: undefined keeps it, null removes it. */
export async function saveShare(input: { deckRef: string; title: string; snapshot: PitchSnapshot; includeNotes: boolean; passcode?: string | null }): Promise<ShareStatus> {
  return (await ownerCall({ action: "save", ...input })).share as ShareStatus;
}

export async function revokeShare(deckRef: string): Promise<ShareStatus | null> {
  return ((await ownerCall({ action: "revoke", deckRef })).share as ShareStatus | null) ?? null;
}

export interface PitchStats {
  /** How many viewers opened it. */
  views: number;
  /** Viewers who reached each slide, by slide number 1..12. */
  slides: Record<number, number>;
  lastAt?: string;
}

/** The owner's numbers (the database only returns rows for links they own). */
export async function fetchStats(shareId: string): Promise<PitchStats> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any).rpc("pitch_deck_stats", { p_share_id: shareId });
  if (error) throw new Error(error.message);
  return statsFrom((data ?? []) as { slide: number; viewers: number | string; last_at?: string }[]);
}

export function statsFrom(rows: { slide: number; viewers: number | string; last_at?: string | null }[]): PitchStats {
  const out: PitchStats = { views: 0, slides: {} };
  for (const r of rows) {
    const n = Number(r.viewers);
    if (r.slide === 0) out.views = n;
    else out.slides[r.slide] = n;
    if (r.last_at && (!out.lastAt || r.last_at > out.lastAt)) out.lastAt = r.last_at;
  }
  return out;
}

/**
 * Where viewers drop off: for each slide, how many reached it and what share of the previous slide's viewers
 * went on (null for slide 1, which is compared with the openings).
 */
export function dropOff(stats: PitchStats, slides: number | number[]): { n: number; viewers: number; kept: number | null; lost: number }[] {
  const rows: { n: number; viewers: number; kept: number | null; lost: number }[] = [];
  let prev = stats.views;
  // Views are logged by each slide's own number, which can skip (a deck without slide 7): walk those numbers.
  const numbers = Array.isArray(slides) ? slides : Array.from({ length: slides }, (_, i) => i + 1);
  for (const n of numbers) {
    const v = stats.slides[n] ?? 0;
    rows.push({ n, viewers: v, kept: prev > 0 ? Math.min(1, v / prev) : null, lost: Math.max(0, prev - v) });
    prev = v;
  }
  return rows;
}
