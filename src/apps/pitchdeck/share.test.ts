// Run: npm run test:pitchdeck
/* eslint-disable @typescript-eslint/no-explicit-any -- the handler answers loosely-typed JSON */
import assert from "node:assert/strict";
import { handlePitchShare, sanitizeSnapshot, SHARE_ID, type ShareDeps, type ShareChart } from "../../../supabase/functions/_shared/pitchShare";
import type { DeckChart } from "./charts";
import { buildDeck } from "./deck";
import { MemoryStore } from "./memoryStore";
import { SAMPLE_INPUTS, sampleDeckMd } from "./sample";
import { buildSnapshot } from "./shareSnapshot";
import { resolveTheme } from "./themes";

// The client's chart types and the server's must agree (a compile-time check).
const _compat = (c: DeckChart): ShareChart => c;
void _compat;

const LOGO = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEUlEQVR4nGP8z8Dwn4EIwDiqEAAAbNMD/XVqjwAAAABJRU5ErkJggg==";
const slides = buildDeck(sampleDeckMd(), SAMPLE_INPUTS);
const theme = resolveTheme({ themeId: "impact-agri", primary: "#E11D48", logo: LOGO });

let t = 1_700_000_000_000;
const store = new MemoryStore();
store.clock = () => t;
let user: string | null = "user-1";
const deps: ShareDeps = { store, userId: async () => user, secret: "test-secret", now: () => t, siteUrl: "https://ezyourlife.com" };
const call = async (body: unknown, headers: Record<string, string> = {}) => {
  const res = await handlePitchShare(new Request("https://x.test/functions/v1/pitch-share", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) }), deps);
  return { status: res.status, body: (await res.json()) as Record<string, any> };
};

// 1. Save an unprotected link; notes are left out by default.
const snap = buildSnapshot(slides, theme, "KhetiMitra", false);
assert.ok(slides.some((s) => s.notes) && !snap.slides.some((s) => s.notes), "client strips notes by default");
let r = await call({ action: "save", deckRef: "deck-a", title: "KhetiMitra", snapshot: buildSnapshot(slides, theme, "KhetiMitra", true), includeNotes: false });
assert.equal(r.status, 200);
const shareId = r.body.share.shareId as string;
assert.match(shareId, SHARE_ID);
assert.equal(r.body.share.url, `https://ezyourlife.com/pitch/${shareId}`);
assert.equal(r.body.share.protected, false);
// even though the client sent notes, the server drops them when includeNotes is false
assert.ok(!JSON.stringify(store.rows[0].snapshot).includes("operator keeps sixty percent"));

r = await call({ action: "get", shareId });
assert.equal(r.status, 200);
assert.equal(r.body.snapshot.slides.length, 12);
assert.equal(r.body.snapshot.name, "KhetiMitra");
assert.equal(r.body.snapshot.theme.accent, "#E11D48");
assert.equal(r.body.snapshot.theme.logo, LOGO);
assert.ok(!r.body.snapshot.slides.some((s: any) => s.notes), "no notes");
assert.equal(r.body.snapshot.slides[5].chart.kind, "traction");
assert.equal(r.body.snapshot.slides[11].chart.kind, "funds");
assert.ok(!("passcode_hash" in r.body) && !JSON.stringify(r.body).includes("salt"));

// 2. Same deck again updates the same link; notes can be switched on.
r = await call({ action: "save", deckRef: "deck-a", snapshot: buildSnapshot(slides, theme, "KhetiMitra", true), includeNotes: true });
assert.equal(r.body.share.shareId, shareId, "one link per deck");
assert.equal(store.rows.length, 1);
r = await call({ action: "get", shareId });
assert.ok(r.body.snapshot.slides.find((s: any) => s.n === 7).notes.includes("operator keeps sixty percent"));
// switching them off again also removes them from what is stored
await call({ action: "save", deckRef: "deck-a", snapshot: buildSnapshot(slides, theme, "KhetiMitra", true), includeNotes: false });
assert.ok(!JSON.stringify(store.rows[0].snapshot).includes("sixty percent"));

// 3. Passcode protection.
r = await call({ action: "save", deckRef: "deck-a", snapshot: snap, includeNotes: false, passcode: "pitch-2026" });
assert.equal(r.body.share.protected, true);
assert.ok(store.rows[0].passcode_hash && store.rows[0].passcode_hash !== "pitch-2026" && store.rows[0].passcode_salt);
r = await call({ action: "get", shareId });
assert.equal(r.status, 401);
assert.equal(r.body.error, "passcode_required");
assert.equal(r.body.snapshot, undefined, "no deck without the passcode");
r = await call({ action: "get", shareId, passcode: "wrong-one" });
assert.equal(r.status, 403);
assert.equal(r.body.snapshot, undefined);
r = await call({ action: "get", shareId, passcode: "pitch-2026" });
assert.equal(r.status, 200);
assert.ok(r.body.snapshot && r.body.token);
const token = r.body.token as string;
// the proof works for opening and for events, without the passcode again
r = await call({ action: "get", shareId, token });
assert.equal(r.status, 200);
const viewId = "11111111-1111-4111-8111-111111111111";
assert.equal((await call({ action: "event", shareId, viewId, slide: 0 })).body.ok, false, "no event without proof on a protected pitch");
assert.equal((await call({ action: "event", shareId, viewId, slide: 0, token: "1.abc" })).body.ok, false);
assert.equal((await call({ action: "event", shareId, viewId, slide: 0, token })).body.ok, true);
// a token is for one link, and dies with time and with a changed passcode
await call({ action: "save", deckRef: "deck-b", snapshot: snap, includeNotes: false });
const other = store.rows[1].share_id;
assert.equal((await call({ action: "get", shareId: other, token })).status, 200, "unprotected link ignores tokens");
t += 7 * 3600_000;
assert.equal((await call({ action: "get", shareId, token })).status, 401, "token expired");
t -= 7 * 3600_000;
await call({ action: "save", deckRef: "deck-a", snapshot: snap, includeNotes: false, passcode: "new-secret" });
assert.equal((await call({ action: "get", shareId, token })).status, 401, "changing the passcode invalidates old proofs");
assert.equal((await call({ action: "get", shareId, passcode: "pitch-2026" })).status, 403);
assert.equal((await call({ action: "get", shareId, passcode: "new-secret" })).status, 200);
// leaving passcode out keeps it; null removes it
await call({ action: "save", deckRef: "deck-a", snapshot: snap, includeNotes: false });
assert.equal((await call({ action: "get", shareId })).status, 401, "passcode kept when not mentioned");
await call({ action: "save", deckRef: "deck-a", snapshot: snap, includeNotes: false, passcode: null });
assert.equal((await call({ action: "get", shareId })).status, 200, "passcode removed");

// 4. Guessing is throttled (even a right guess is refused after too many wrong ones).
await call({ action: "save", deckRef: "deck-a", snapshot: snap, includeNotes: false, passcode: "guess-me-not" });
let last = 0;
for (let i = 0; i < 9; i++) last = (await call({ action: "get", shareId, passcode: `nope-${i}` }, { "x-forwarded-for": "9.9.9.9" })).status;
assert.equal(last, 429);
assert.equal((await call({ action: "get", shareId, passcode: "guess-me-not" }, { "x-forwarded-for": "9.9.9.9" })).status, 429);
assert.equal((await call({ action: "get", shareId, passcode: "guess-me-not" }, { "x-forwarded-for": "8.8.8.8" })).status, 200, "another visitor is not locked out");
t += 16 * 60_000;
assert.equal((await call({ action: "get", shareId, passcode: "guess-me-not" }, { "x-forwarded-for": "9.9.9.9" })).status, 200, "lock lifts after the window");
await call({ action: "save", deckRef: "deck-a", snapshot: snap, includeNotes: false, passcode: null });

// 5. Events: once per viewer per slide, bad input ignored, per-slide reach for the owner.
const v1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const v2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const id = store.rows[0].id;
for (const [v, s] of [[v1, 0], [v1, 1], [v1, 2], [v1, 2], [v1, 3], [v2, 0], [v2, 1]] as const) assert.equal((await call({ action: "event", shareId, viewId: v, slide: s })).body.ok, true);
assert.deepEqual(store.stats(id), { 0: 3, 1: 2, 2: 1, 3: 1 }, "3 openings (one earlier, with a passcode token), 2 reached slide 2");
assert.equal((await call({ action: "event", shareId, viewId: "nope", slide: 1 })).body.ok, false);
assert.equal((await call({ action: "event", shareId, viewId: v1, slide: 13 })).body.ok, false);
assert.equal((await call({ action: "event", shareId: "short", viewId: v1, slide: 1 })).body.ok, false);
assert.equal((await call({ action: "event", shareId: "x".repeat(12), viewId: v1, slide: 1 })).status, 200, "unknown link: still no error page");

// 6. Owner actions need an account, and each owner only sees their own deck.
user = null;
assert.equal((await call({ action: "save", deckRef: "deck-z", snapshot: snap })).status, 401);
assert.equal((await call({ action: "status", deckRef: "deck-a" })).status, 401);
user = "user-2";
assert.equal((await call({ action: "status", deckRef: "deck-a" })).body.share, null, "another user's deck is not theirs");
r = await call({ action: "save", deckRef: "deck-a", snapshot: snap, includeNotes: false });
assert.notEqual(r.body.share.shareId, shareId, "same deckRef, different owner, different link");
user = "user-1";
assert.equal((await call({ action: "status", deckRef: "deck-a" })).body.share.shareId, shareId);
assert.equal((await call({ action: "save", deckRef: "deck-a", snapshot: snap, passcode: "abc" })).status, 400, "passcode too short");
assert.equal((await call({ action: "save", deckRef: "deck-a", snapshot: { slides: [] } })).status, 400, "not a deck");

// 7. Revoke makes the link vanish, but the numbers stay; saving again brings it back.
r = await call({ action: "revoke", deckRef: "deck-a" });
assert.equal(r.body.share.active, false);
assert.equal((await call({ action: "get", shareId })).status, 404);
assert.equal((await call({ action: "event", shareId, viewId: v2, slide: 5 })).body.ok, false);
assert.equal(store.stats(id)[0], 3, "analytics kept");
await call({ action: "save", deckRef: "deck-a", snapshot: snap, includeNotes: false });
assert.equal((await call({ action: "get", shareId })).status, 200);
assert.equal((await call({ action: "get", shareId: "not-a-real-id" })).status, 404);

// 8. Anything stored is re-sanitised on the way out.
store.rows[0].include_notes = false;
store.rows[0].snapshot = {
  v: 1,
  name: "<img src=x onerror=alert(1)>",
  theme: { ...theme, logo: "https://evil.example/x.png", bg: "red; background:url(//evil)", headingFont: "x}</style><script>", googleFonts: ["Poppins:wght@400", "x;y"] },
  slides: [{ n: 1, kicker: "Title", headline: "Hi", bullets: ["a"], notes: "SECRET NOTES", words: 2 }, { n: 2, kicker: "Problem", headline: "<b>x</b>", bullets: [], words: 1 }, { n: 3, kicker: "Solution", headline: "y", bullets: [], words: 1, chart: { kind: "evil" } }, { n: 1, kicker: "dup", headline: "dup", bullets: [], words: 0 }],
};
r = await call({ action: "get", shareId });
assert.equal(r.status, 200);
const out = r.body.snapshot;
assert.equal(out.theme.logo, undefined, "foreign image address dropped");
assert.equal(out.theme.bg, "#0B1020", "invalid colour replaced");
assert.equal(out.theme.headingFont, "system-ui, sans-serif");
assert.deepEqual(out.theme.googleFonts, ["Poppins:wght@400"]);
assert.ok(!JSON.stringify(out).includes("SECRET NOTES"), "notes never leak when not included");
assert.equal(out.slides.length, 3, "duplicate slide number dropped");
assert.equal(out.slides[2].chart, undefined);
assert.equal(sanitizeSnapshot({ slides: [{ n: 1 }, { n: 2 }] }, false), null);
const big = sanitizeSnapshot({ name: "big", slides: Array.from({ length: 20 }, (_, i) => ({ n: i + 1, kicker: "k", headline: "h".repeat(900), bullets: Array(20).fill("b".repeat(900)), notes: "n".repeat(9000), words: 1 })) }, true)!;
assert.equal(big.slides.length, 12, "at most 12 slides");
assert.equal(big.slides[0].headline.length, 300);
assert.equal(big.slides[0].bullets.length, 8);
assert.equal(big.slides[0].notes!.length, 3000);
assert.equal(sanitizeSnapshot({ name: "x", theme: { ...theme, logo: `data:image/png;base64,${"A".repeat(260_000)}` }, slides: slides.slice(0, 4) }, false)!.theme.logo, undefined, "oversized logo dropped");

assert.equal((await call({ action: "nope", deckRef: "x" })).status, 400);
console.log("pitch share tests ok");
