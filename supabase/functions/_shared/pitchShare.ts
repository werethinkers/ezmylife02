// Shareable view-only pitch links ("DocSend-lite"): the whole server side of /pitch/:shareId.
//
// Pure TypeScript on Web APIs only (fetch Request/Response, crypto.subtle), so it runs on Deno (the
// `pitch-share` function) and in Node (its tests, against an in-memory store). The function's index.ts only
// plugs in the real database.
//
// Rules this file enforces:
//  - Nobody reads a snapshot straight from the database: the tables have no public policy. A viewer goes
//    through `get`, which checks the passcode (PBKDF2, throttled), and returns a clean, re-validated snapshot.
//  - Speaker notes are stored and returned only when the owner chose to include them.
//  - Whatever is stored is re-sanitised on the way out, so a hand-edited row can never put markup or a
//    foreign image address into a viewer's page.
//  - View events never break a page: they answer { ok: false } instead of an error.

import { cleanLine } from "./pitchDeck.ts";

// ── Snapshot shape (what a viewer is shown) ──────────────────────────────────────────────────────
export interface ShareTheme {
  id: string;
  name: string;
  bg: string;
  surface: string;
  text: string;
  muted: string;
  accent: string;
  accent2: string;
  onAccent: string;
  headingFont: string;
  bodyFont: string;
  googleFonts?: string[];
  chart: string[];
  /** A small PNG as a data: URL. */
  logo?: string;
}

export type ShareChart =
  | { kind: "market"; rings: { label: "TAM" | "SAM" | "SOM"; value: string; note: string }[]; caption: string }
  | { kind: "traction"; unit: string; points: { label: string; value: number }[]; caption: string }
  | { kind: "unit"; total: string; segments: { label: string; value: number; display: string; share: number }[]; caption: string }
  | { kind: "funds"; slices: { label: string; pct: number; amount?: string }[]; total?: string; caption: string; illustrative: boolean };

export interface ShareSlide {
  n: number;
  kicker: string;
  headline: string;
  bullets: string[];
  table?: { head: string[]; rows: string[][] };
  chart?: ShareChart;
  /** Present only when the owner chose to share speaker notes. */
  notes?: string;
  words: number;
}

export interface PitchSnapshot {
  v: 1;
  name: string;
  theme: ShareTheme;
  slides: ShareSlide[];
}

// ── Sanitising ───────────────────────────────────────────────────────────────────────────────────
const HEX = /^#[0-9a-f]{6}$/i;
const FONT_STACK = /^[A-Za-z0-9 ',-]{1,200}$/;
const GOOGLE_FONT = /^[A-Za-z ]{1,40}:wght@[0-9;]{1,40}$/;
const PNG = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/;
export const MAX_LOGO_CHARS = 250_000;
export const MAX_SNAPSHOT_CHARS = 600_000;

// eslint-disable-next-line no-control-regex
const str = (v: unknown, max: number): string => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").slice(0, max) : "");
const cleanDeckTextSafe = (s: string) => s.replace(/\[[ \t]*placeholder[ \t]*[:\-–—][ \t]*([^\]\n]+?)[ \t]*\]/gi, "[$1]");
const num = (v: unknown, lo: number, hi: number): number => {
  const n = typeof v === "number" && Number.isFinite(v) ? v : 0;
  return Math.max(lo, Math.min(hi, n));
};
const color = (v: unknown, fallback: string) => (typeof v === "string" && HEX.test(v) ? v : fallback);
const arr = (v: unknown, max: number): unknown[] => (Array.isArray(v) ? v.slice(0, max) : []);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

function sanitizeChart(raw: unknown): ShareChart | undefined {
  const c = obj(raw);
  const caption = str(c.caption, 200);
  if (c.kind === "market") {
    const rings = arr(c.rings, 3).map((r) => {
      const o = obj(r);
      const label = o.label === "SAM" || o.label === "SOM" ? o.label : "TAM";
      return { label, value: str(o.value, 40), note: str(o.note, 60) } as { label: "TAM" | "SAM" | "SOM"; value: string; note: string };
    });
    return rings.length >= 2 ? { kind: "market", rings, caption } : undefined;
  }
  if (c.kind === "traction") {
    const points = arr(c.points, 12).map((p) => ({ label: str(obj(p).label, 12), value: num(obj(p).value, 0, 1e12) }));
    return points.length >= 2 ? { kind: "traction", unit: str(c.unit, 30), points, caption } : undefined;
  }
  if (c.kind === "unit") {
    const segments = arr(c.segments, 6).map((s) => { // unitChart makes at most 6 parts
      const o = obj(s);
      return { label: str(o.label, 40), value: num(o.value, 0, 1e12), display: str(o.display, 30), share: num(o.share, 0, 1) };
    });
    return segments.length >= 2 ? { kind: "unit", total: str(c.total, 40), segments, caption } : undefined;
  }
  if (c.kind === "funds") {
    const slices = arr(c.slices, 6).map((s) => {
      const o = obj(s);
      const amount = str(o.amount, 30);
      return { label: str(o.label, 40), pct: num(o.pct, 0, 100), ...(amount ? { amount } : {}) };
    });
    const total = str(c.total, 30);
    return slices.length >= 2 ? { kind: "funds", slices, ...(total ? { total } : {}), caption, illustrative: c.illustrative === true } : undefined;
  }
  return undefined;
}

function sanitizeTheme(raw: unknown): ShareTheme {
  const t = obj(raw);
  const chart = arr(t.chart, 6).filter((c): c is string => typeof c === "string" && HEX.test(c));
  const accent = color(t.accent, "#7C5CFF");
  const logo = typeof t.logo === "string" && t.logo.length <= MAX_LOGO_CHARS && PNG.test(t.logo) ? t.logo : undefined;
  const fonts = arr(t.googleFonts, 2).filter((f): f is string => typeof f === "string" && GOOGLE_FONT.test(f));
  return {
    id: str(t.id, 30),
    name: str(t.name, 40),
    bg: color(t.bg, "#0B1020"),
    surface: color(t.surface, "#161C33"),
    text: color(t.text, "#F4F6FF"),
    muted: color(t.muted, "#A3ACC9"),
    accent,
    accent2: color(t.accent2, "#22D3EE"),
    onAccent: color(t.onAccent, "#FFFFFF"),
    headingFont: typeof t.headingFont === "string" && FONT_STACK.test(t.headingFont) ? t.headingFont : "system-ui, sans-serif",
    bodyFont: typeof t.bodyFont === "string" && FONT_STACK.test(t.bodyFont) ? t.bodyFont : "system-ui, sans-serif",
    ...(fonts.length ? { googleFonts: fonts } : {}),
    chart: chart.length ? chart : [accent],
    ...(logo ? { logo } : {}),
  };
}

/** A clean snapshot from untrusted input, or null when it is not a usable deck. `includeNotes` false drops every note. */
export function sanitizeSnapshot(raw: unknown, includeNotes: boolean): PitchSnapshot | null {
  const s = obj(raw);
  const slides: ShareSlide[] = [];
  const seen = new Set<number>();
  for (const r of arr(s.slides, 12)) {
    const o = obj(r);
    const n = Math.round(num(o.n, 0, 99));
    if (n < 1 || n > 12 || seen.has(n)) continue;
    seen.add(n);
    const head = arr(obj(o.table).head, 8).map((c) => str(c, 80));
    const rows = arr(obj(o.table).rows, 12).map((row) => arr(row, 8).map((c) => str(c, 80)));
    const chart = o.chart ? sanitizeChart(o.chart) : undefined;
    const notes = includeNotes ? cleanDeckTextSafe(str(o.notes, 3000)) : "";
    slides.push({
      n,
      kicker: str(o.kicker, 60),
      // links saved before the "Key message:" / "[placeholder: …]" clean-up are repaired on the way out too
      headline: cleanLine(str(o.headline, 300)),
      bullets: arr(o.bullets, 8).map((b) => cleanLine(str(b, 300))).filter(Boolean),
      ...(head.length >= 2 && rows.length ? { table: { head, rows } } : {}),
      ...(chart ? { chart } : {}),
      ...(notes ? { notes } : {}),
      words: Math.round(num(o.words, 0, 1000)),
    });
  }
  if (slides.length < 3) return null;
  slides.sort((a, b) => a.n - b.n);
  const snap: PitchSnapshot = { v: 1, name: str(s.name, 80) || "Pitch deck", theme: sanitizeTheme(s.theme), slides };
  return JSON.stringify(snap).length <= MAX_SNAPSHOT_CHARS ? snap : null;
}

// ── Crypto ───────────────────────────────────────────────────────────────────────────────────────
const enc = new TextEncoder();
const toHex = (b: ArrayBuffer | Uint8Array) => Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join("");
const fromHex = (h: string) => new Uint8Array((h.match(/../g) ?? []).map((x) => parseInt(x, 16)));
const ITERATIONS = 100_000;

export function randomHex(bytes: number): string {
  return toHex(crypto.getRandomValues(new Uint8Array(bytes)));
}

export async function hashPasscode(passcode: string, saltHex: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(passcode), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: fromHex(saltHex), iterations: ITERATIONS }, key, 256);
  return toHex(bits);
}

/** Compares two hex strings without stopping at the first difference. */
export function sameHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

async function hmac(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return toHex(await crypto.subtle.sign("HMAC", key, enc.encode(message)));
}

const TOKEN_HOURS = 6;
/** Proof of a correct passcode: expires, and stops working if the passcode is changed. */
export async function makeToken(secret: string, shareId: string, passHash: string, nowMs: number): Promise<string> {
  const exp = nowMs + TOKEN_HOURS * 3600_000;
  return `${exp}.${await hmac(secret, `${shareId}.${exp}.${passHash.slice(0, 16)}`)}`;
}
export async function tokenOk(secret: string, shareId: string, passHash: string, token: unknown, nowMs: number): Promise<boolean> {
  if (typeof token !== "string") return false;
  const [expS, sig] = token.split(".");
  const exp = Number(expS);
  if (!Number.isFinite(exp) || exp < nowMs || !sig) return false;
  return sameHex(sig, await hmac(secret, `${shareId}.${exp}.${passHash.slice(0, 16)}`));
}

const ALPHABET = "23456789abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
/** An unguessable link id: 12 characters from a 56-letter alphabet (about 70 bits). */
export function newShareId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}

export const SHARE_ID = /^[2-9a-km-zA-HJ-NP-Z]{12}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ── Storage the handler needs (the function plugs in Postgres; the tests use a Map) ─────────────
export interface DeckRow {
  id: string;
  share_id: string;
  user_id: string;
  deck_ref: string;
  title: string;
  snapshot: unknown;
  include_notes: boolean;
  passcode_hash: string | null;
  passcode_salt: string | null;
  is_active: boolean;
  updated_at: string;
}

export interface ShareStore {
  findByShareId(shareId: string): Promise<DeckRow | null>;
  findByRef(userId: string, ref: string): Promise<DeckRow | null>;
  countByUser(userId: string): Promise<number>;
  insert(row: Omit<DeckRow, "id" | "updated_at">): Promise<DeckRow>;
  update(id: string, patch: Partial<Omit<DeckRow, "id">>): Promise<DeckRow>;
  recordEvent(deckId: string, viewId: string, slide: number): Promise<void>;
  recentFailures(shareId: string, who: string, sinceMs: number): Promise<number>;
  recordFailure(shareId: string, who: string): Promise<void>;
}

export interface ShareDeps {
  store: ShareStore;
  /** The signed-in user's id for this request, or null. */
  userId: (req: Request) => Promise<string | null>;
  /** Server secret used to sign passcode proofs. */
  secret: string;
  now?: () => number;
  /** Public site address, to build links. */
  siteUrl?: string;
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });

const MAX_DECKS_PER_USER = 100;
const MAX_FAILS = 8;
const FAIL_WINDOW_MS = 15 * 60_000;

async function who(req: Request, secret: string): Promise<string> {
  const ip = (req.headers.get("x-forwarded-for") ?? req.headers.get("cf-connecting-ip") ?? "unknown").split(",")[0].trim();
  return (await hmac(secret, `ip.${ip}`)).slice(0, 24);
}

/** What the owner sees about a link (never the passcode or its hash). */
const status = (row: DeckRow, siteUrl = "") => ({
  shareId: row.share_id,
  url: `${siteUrl}/pitch/${row.share_id}`,
  includeNotes: row.include_notes,
  protected: !!row.passcode_hash,
  active: row.is_active,
  updatedAt: row.updated_at,
});

export async function handlePitchShare(req: Request, deps: ShareDeps): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  // deno-lint-ignore no-explicit-any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let body: any;
  try {
    body = await req.json();
  } catch {
    return json({ ok: false, error: "bad_json" }, 400);
  }
  const now = (deps.now ?? Date.now)();
  const { store, secret } = deps;
  const action = String(body?.action ?? "");

  // ── Public: open a pitch ───────────────────────────────────────────────────────────────────────
  if (action === "get") {
    const shareId = String(body.shareId ?? "");
    const row = SHARE_ID.test(shareId) ? await store.findByShareId(shareId) : null;
    // A missing, revoked or malformed link all look the same.
    if (!row || !row.is_active) return json({ ok: false, error: "not_found" }, 404);
    if (row.passcode_hash && row.passcode_salt) {
      const proven = await tokenOk(secret, shareId, row.passcode_hash, body.token, now);
      let token: string | undefined;
      if (!proven) {
        if (typeof body.passcode !== "string" || !body.passcode) return json({ ok: false, protected: true, error: "passcode_required" }, 401);
        const w = await who(req, secret);
        if ((await store.recentFailures(shareId, w, now - FAIL_WINDOW_MS)) >= MAX_FAILS) return json({ ok: false, protected: true, error: "too_many_attempts" }, 429);
        const given = await hashPasscode(body.passcode.slice(0, 64), row.passcode_salt);
        if (!sameHex(given, row.passcode_hash)) {
          await store.recordFailure(shareId, w);
          return json({ ok: false, protected: true, error: "wrong_passcode" }, 403);
        }
        token = await makeToken(secret, shareId, row.passcode_hash, now);
      }
      const snap = sanitizeSnapshot(row.snapshot, row.include_notes);
      if (!snap) return json({ ok: false, error: "not_found" }, 404);
      return json({ ok: true, snapshot: snap, ...(token ? { token } : {}) });
    }
    const snap = sanitizeSnapshot(row.snapshot, row.include_notes);
    if (!snap) return json({ ok: false, error: "not_found" }, 404);
    return json({ ok: true, snapshot: snap });
  }

  // ── Public: a view event (fire and forget; never an error page) ───────────────────────────────
  if (action === "event") {
    try {
      const shareId = String(body.shareId ?? "");
      const viewId = String(body.viewId ?? "");
      const slide = Number(body.slide);
      if (!SHARE_ID.test(shareId) || !UUID.test(viewId) || !Number.isInteger(slide) || slide < 0 || slide > 12) return json({ ok: false });
      const row = await store.findByShareId(shareId);
      if (!row || !row.is_active) return json({ ok: false });
      if (row.passcode_hash && !(await tokenOk(secret, shareId, row.passcode_hash, body.token, now))) return json({ ok: false });
      await store.recordEvent(row.id, viewId, slide);
      return json({ ok: true });
    } catch (e) {
      console.error("pitch-share event failed", e);
      return json({ ok: false });
    }
  }

  // ── Owner actions need a signed-in user ───────────────────────────────────────────────────────
  const uid = await deps.userId(req);
  if (!uid) return json({ ok: false, error: "sign_in_required" }, 401);
  const ref = String(body.deckRef ?? "").slice(0, 100);
  if (!ref) return json({ ok: false, error: "deck_ref_required" }, 400);

  if (action === "status") {
    const row = await store.findByRef(uid, ref);
    return json({ ok: true, share: row ? status(row, deps.siteUrl) : null });
  }

  if (action === "revoke") {
    const row = await store.findByRef(uid, ref);
    if (!row) return json({ ok: true, share: null });
    const next = await store.update(row.id, { is_active: false });
    return json({ ok: true, share: status(next, deps.siteUrl) });
  }

  if (action === "save") {
    const includeNotes = body.includeNotes === true;
    const snapshot = sanitizeSnapshot(body.snapshot, includeNotes);
    if (!snapshot) return json({ ok: false, error: "bad_snapshot" }, 400);
    const title = str(body.title, 120) || snapshot.name;
    // passcode: undefined keeps what is set, "" or null removes it, a string sets it.
    let patch: { passcode_hash: string | null; passcode_salt: string | null } | undefined;
    if (body.passcode === null || body.passcode === "") patch = { passcode_hash: null, passcode_salt: null };
    else if (typeof body.passcode === "string") {
      const p = body.passcode.trim();
      if (p.length < 4 || p.length > 32) return json({ ok: false, error: "passcode_length" }, 400);
      const salt = randomHex(16);
      patch = { passcode_hash: await hashPasscode(p, salt), passcode_salt: salt };
    }
    const existing = await store.findByRef(uid, ref);
    if (existing) {
      const next = await store.update(existing.id, { title, snapshot, include_notes: includeNotes, is_active: true, ...(patch ?? {}) });
      return json({ ok: true, share: status(next, deps.siteUrl) });
    }
    if ((await store.countByUser(uid)) >= MAX_DECKS_PER_USER) return json({ ok: false, error: "too_many_links" }, 429);
    let shareId = newShareId();
    for (let i = 0; i < 4 && (await store.findByShareId(shareId)); i++) shareId = newShareId();
    const row = await store.insert({
      share_id: shareId,
      user_id: uid,
      deck_ref: ref,
      title,
      snapshot,
      include_notes: includeNotes,
      passcode_hash: patch?.passcode_hash ?? null,
      passcode_salt: patch?.passcode_salt ?? null,
      is_active: true,
    });
    return json({ ok: true, share: status(row, deps.siteUrl) });
  }

  return json({ ok: false, error: "unknown_action" }, 400);
}
