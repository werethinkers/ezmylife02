// One function for every flagship app (see _shared/appSpecs/flagship-base.ts). Signed-in users only.
//
// What is charged (on the server, only when the step succeeds — see _shared/billing.ts):
//   final   – the finished result of an interview, upload, plan or pack app: the app's price.
//   variant – one picture from a photo studio app: the app's price, per picture.
//   start   – opens a coaching session: the app's price, per session.
//   ask     – a follow-up question on a finished result: "flagship-followup" (2 credits).
//   image   – an AI picture made from a result: "flagship-image" (30 credits).
//   section – regenerates one named ## section of a finished result, patched back in by the
//             client: "flagship-section" (2 credits), never the app's own (usually much higher) price.
// Free steps, capped so they stay cheap: "next" (the next interview question, Flash-Lite, short),
// and "turn" / "wrap" inside a paid coaching session (a signed session ticket is required).
import { billed } from "../_shared/billing.ts";
import { json } from "../_shared/http.ts";
import { chat, image, ModelError, type ChatMessage, type Part } from "../_shared/llm.ts";
import { APP_SPECS, COMMON_RULES } from "../_shared/appSpecs.ts";
import { emptyActualColumns, resultProblems, tidyResult } from "../_shared/outputGuard.ts";
import { FOLLOWUP_ID, IMAGE_ID, LITE, SECTION_ID, type FlagshipSpec } from "../_shared/appSpecs/flagship-base.ts";
import { TAX_APP, taxFinal, taxSectionRefusal, taxSectionRejection } from "./tax.ts";
import { CLAIM_LABEL, LINKEDIN_APP, NO_CLAIM_LABEL, ZERO_SCORE_ERROR, aboutFacts, dateFacts, jobPostKeywordFacts, linkedinFinal, linkedinInputRejection, linkedinSources, numberMapFacts, projectFacts } from "./linkedin.ts";
import { PITCH_DECK_APP, PITCH_SLIDES, cleanDeckText, pitchDeckProblems } from "../_shared/pitchDeck.ts";
import { cleanMarketData, marketFacts } from "../_shared/mindcase.ts";
import { resumeExperienceFacts } from "../_shared/resumeFacts.ts";
import { BANK_STATEMENT_APP, statementFacts, statementProblems, statementTotals } from "../_shared/statementFacts.ts";
import { EDUCATION_FUND_APP, askedInflation, askedReturn, educationFacts, educationPlan, educationProblems } from "../_shared/educationFund.ts";
import { VALUATION_APP, valuation, valuationFacts, valuationProblems } from "../_shared/valuationFacts.ts";
import { COMPLIANCE_APP, complianceFacts, complianceProblems, requiredFilings } from "../_shared/complianceItems.ts";
import { CAROUSEL_APP, carouselProblems, cleanCarousels } from "../_shared/carouselChecks.ts";
import { plainMaths } from "../_shared/plainMaths.ts";
import { CODING_COACH_APP, fixChildAppend, headingsOnTheirOwnLine } from "../_shared/codeChecks.ts";
import { planFacts } from "../_shared/planFacts.ts";
import { MUSIC_VIDEO_APP, withLyricsOutline } from "../_shared/lyricsOutline.ts";
import { FOUNDER_FILM_APP, voiceOverProblems } from "../_shared/voiceOverCheck.ts";
import { HEALTH_CHECK_APP, healthProblems } from "../_shared/healthScore.ts";
import { INVESTOR_APP, NEWSLETTER_APP, RULES_IN_SECTION_APPS, appProblems, fixApp, priceNotCost } from "../_shared/appChecks.ts";
import { FESTIVE_APP } from "../_shared/festivalDates.ts";
import { CASE_APP, LAUNCH_APP, POSH_APP, PRESS_APP, PRICING_APP, RENTAL_APP, RTI_APP, SOP_APP, caseProblems } from "../_shared/kitChecks.ts";
import { RETURNS_APP } from "../_shared/returnFacts.ts";
import { LIFE_PLAN_APP } from "../_shared/lifePlan.ts";
import { indianMoney } from "../_shared/planMoney.ts";
import { MOCK_INTERVIEW_APP, storyFacts, storyProblems } from "../_shared/storyCheck.ts";
// TEMPORARY job-match diagnostics for LinkedIn Profile Makeover (logging only; switch: DEBUG_JOBMATCH in jobmatchDebug.ts).
import { jmLog, jmRunStart, jmTry, logInputs, logRaw } from "../_shared/linkedin/jobmatchDebug.ts";

/** Apps whose form has "Fetch live competitor / market data"; only these read `live_data`. */
export const LIVE_MARKET_APPS = new Set([PITCH_DECK_APP, "market-sizing-lab"]);

/** Apps whose result is meant to keep blanks for the customer to fill in: a minutes template's [meeting date]
 *  and outcomes, an annual report's lines missing from the accounts, a proof point or brand story not given,
 *  the [date] of an event in a consumer complaint that the customer did not date, the [₹ amount] of a newsletter's
 *  sample news story, the [price] of a festive bundle item that was never entered (batch 7: sent back as
 *  unfinished, these were asked for as "the real value", which nobody has), the forms of a POSH kit, the dates of
 *  an RTI that is not filed yet, a press contact, the time a step takes ([time]) when no one said.
 *  Their blanks are not sent back as unfinished figures, which would have a date or figure made up to fill
 *  them (dev-site bug report, Dec 27 2026). */
export const BLANKS_KEPT_APPS = new Set(["board-meeting-pack", "annual-report-maker", "account-based-outreach-studio", "a-plus-content-builder", "consumer-complaint-builder", NEWSLETTER_APP, FESTIVE_APP, POSH_APP, RTI_APP, PRESS_APP, LAUNCH_APP, SOP_APP, RENTAL_APP, PRICING_APP, RETURNS_APP]);

/** Its scorecard is for weeks still to come: whatever the model writes under "Actual" is emptied. */
const MARKETING_PLAN_APP = "90-day-marketing-plan";
const PROPERTY_PHOTO_APP = "property-photo-enhancer";

const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const MAX_FIELD = 6000;
const MAX_INPUTS = 30_000;
const MAX_CONTEXT = 120_000; // ~30k tokens of document text
const MAX_RESULT = 24_000; // result text sent with a follow-up question
const MAX_IMAGES = 8;
const MAX_IMAGE_CHARS = 9_000_000;
const MAX_AUDIO_CHARS = 14_000_000; // ~10 MB recording
const SESSION_HOURS = 6;

type Action = "next" | "final" | "variant" | "start" | "turn" | "wrap" | "ask" | "image" | "section";
type Msg = { role: "user" | "assistant"; content: string };

interface Body {
  tool_id?: string;
  action?: Action;
  inputs?: Record<string, unknown>;
  messages?: Msg[];
  context?: string;
  images?: string[];
  audio?: string;
  variant?: string;
  prompt?: string;
  result?: string;
  ticket?: string;
  instruction?: string;
  previous?: string;
  /** "section" only: the exact heading text of the one section to regenerate. */
  section?: string;
  /** Income Tax Regime Planner: the app's own normalised reading of the form, cross-checked on the server. */
  tax_input?: unknown;
  /** LinkedIn Profile Makeover: the exact profile text and job posts the app scores with (see ./linkedin.ts). */
  linkedin?: { profile_text?: unknown; job_posts?: unknown };
  /** Pitch Deck Builder, Market Sizing Lab: live competitor / market rows fetched through mindcase-proxy. */
  live_data?: unknown;
}

const specOf = (id: unknown): FlagshipSpec | null => {
  const s = typeof id === "string" ? (APP_SPECS[id] as FlagshipSpec | undefined) : undefined;
  return s?.flagship ? s : null;
};

/** The price id a request is charged under, or null for free steps. */
function chargeFor(b: Body | null): string | null {
  const spec = specOf(b?.tool_id);
  if (!spec || !b) return null;
  switch (b.action) {
    case "final":
      return ["interview", "analyse", "plan", "pack"].includes(spec.flagship.shell) ? (b.tool_id as string) : null;
    case "variant":
      return spec.flagship.shell === "studio" ? (b.tool_id as string) : null;
    case "start":
      return spec.flagship.shell === "coach" ? (b.tool_id as string) : null;
    case "ask":
      return FOLLOWUP_ID;
    case "image":
      return IMAGE_ID;
    case "section":
      return ["interview", "analyse", "plan", "pack"].includes(spec.flagship.shell) ? SECTION_ID : null;
    default:
      return null;
  }
}

function renderInputs(inputs: Record<string, unknown> | undefined): string {
  if (!inputs) return "";
  let out = "";
  for (const [k, v] of Object.entries(inputs)) {
    if (v === null || v === undefined || v === "") continue;
    const value = typeof v === "string" ? v : JSON.stringify(v);
    out += `- ${k.slice(0, 80)}: ${value.slice(0, MAX_FIELD)}\n`;
    if (out.length > MAX_INPUTS) break;
  }
  return out.slice(0, MAX_INPUTS);
}

const cleanMessages = (m: unknown, max: number): Msg[] =>
  (Array.isArray(m) ? m : [])
    .filter((x) => (x?.role === "user" || x?.role === "assistant") && typeof x.content === "string")
    .slice(-max)
    .map((x) => ({ role: x.role, content: String(x.content).slice(0, 4000) }));

const transcript = (msgs: Msg[], q = "Question", a = "Answer") =>
  msgs.map((m) => `${m.role === "assistant" ? q : a}: ${m.content}`).join("\n\n");

function cleanImages(images: unknown, max = MAX_IMAGES): string[] {
  if (!Array.isArray(images)) return [];
  return images
    .filter((s): s is string => typeof s === "string" && s.startsWith("data:image/") && s.length < MAX_IMAGE_CHARS)
    .slice(0, max);
}

const cleanAudio = (a: unknown): string | null =>
  typeof a === "string" && /^data:audio\/[\w.+-]+;base64,/.test(a) && a.length < MAX_AUDIO_CHARS ? a : null;

/** Today's date in India, for every prompt: without it the model dated reports to its training year
 *  ("Date of Review: October 2023", a due date of 2022-11-26; retest B021, B025, B051, B053). */
export function todayLine(now = new Date()): string {
  const d = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric", weekday: "long" }).format(now);
  // It used to say "work out every date you write from it", which put dates of the model's own on next steps and
  // meetings no one had set (90-Day Marketing Plan, Board Meeting Pack; dev-site bug report, Dec 27 2026).
  return `Today's date: ${d} (India time). Use it to work out the dates the task needs (deadlines, days overdue, ages, quarters, the rows of a schedule or tracker); never use an earlier year by mistake, never put a date already past on a step still to come, and where such a date can be worked out, write the real date, not a [placeholder]. Put a calendar date on a next step, an action or a meeting only when the customer gave that date or the task asks for dated rows; otherwise say when in words ("this week", "in week 2").`;
}

/** Shape asked for by a photo studio option or picture idea, from its words: book covers and posters are
 *  portrait, banners wide, stories tall (retest B049). undefined: no particular shape. */
export function aspectOfLook(text: string): string | undefined {
  const t = text.toLowerCase();
  // A ratio written in the option itself ("Vertical 2:3") wins, and "square" comes before the kind of thing it is:
  // "a square social media poster" was drawn as a 3:4 poster (B7-06, Jan 1 2027).
  const written = t.match(/\b(1:1|2:3|3:2|3:4|4:3|4:5|5:4|9:16|16:9|21:9)\b/);
  if (written) return written[1];
  if (/\b(square|instagram post)\b/.test(t)) return "1:1";
  if (/\b(story|stories|reel|vertical|9:16|phone wallpaper)\b/.test(t)) return "9:16";
  if (/\b(wide|banner|landscape|header|16:9|youtube thumbnail|cover photo|social image)\b/.test(t)) return "16:9";
  if (/\b(book cover|cover design|poster|flyer|portrait orientation|a4|2:3|3:4|4:5)\b/.test(t)) return "3:4";
  if (/\b(dp|profile picture)\b/.test(t)) return "1:1";
  return undefined;
}
/** A finished interview question: ends in a question mark (any script) and is more than a heading. */
export function looksLikeQuestion(q: string): boolean {
  const t = q.replace(/[*_#`]/g, "").trim();
  return t.length >= 12 && /[?？।]\s*["”')]*$/.test(t) && !/^#{1,6}\s/.test(q.trim());
}

const ASPECT_WORDS: Record<string, string> = {
  "9:16": "tall vertical 9:16 frame (taller than wide)",
  "16:9": "wide horizontal 16:9 frame (wider than tall)",
  "3:4": "portrait 3:4 frame (taller than wide)",
  "1:1": "square 1:1 frame",
  "4:5": "portrait 4:5 frame (taller than wide)",
  "2:3": "portrait 2:3 frame (taller than wide)",
  "3:2": "landscape 3:2 frame (wider than tall)",
  "4:3": "landscape 4:3 frame (wider than tall)",
  "5:4": "landscape 5:4 frame (wider than tall)",
  "21:9": "very wide 21:9 frame",
};

/** An unfinished `[Your Business Name]`-style placeholder — not a markdown link, not a `[1]` footnote. */
function hasPlaceholder(s: string): boolean {
  const spans = s.match(/\[[^\]\n]{2,80}\](?!\()/g) ?? [];
  return spans.some((m) => !/^\[\d+\]$/.test(m));
}

/**
 * Cuts a markdown section's text down to `max` words if the model ran over, so the Brand Identity
 * Kit's "100 words" promise holds even on the rare generation that doesn't stick to it itself.
 * A no-op when the heading isn't found or the section is already short enough.
 */
function clampSectionWords(markdown: string, heading: RegExp, max: number): string {
  const m = markdown.match(heading);
  if (!m || m.index === undefined) return markdown;
  const start = m.index + m[0].length;
  const rest = markdown.slice(start);
  const nextHeading = rest.search(/\n#{1,6}\s/);
  const sectionEnd = nextHeading === -1 ? rest.length : nextHeading;
  const section = rest.slice(0, sectionEnd).trim();
  const words = section.split(/\s+/).filter(Boolean);
  if (words.length <= max) return markdown;
  const clamped = `${words.slice(0, max).join(" ").replace(/[,;:—-]+$/, "")}.`;
  return `${markdown.slice(0, start)}\n\n${clamped}\n${rest.slice(sectionEnd)}`;
}

/** Field labels whose value is longer than the form's own maxLength for them — the server-side
 *  half of that limit, so a request that bypasses the form can't send something long enough to
 *  waste tokens or time out. */
function overLimitFields(inputs: Record<string, unknown> | undefined, limits: Record<string, number> | undefined): string[] {
  if (!inputs || !limits) return [];
  return Object.entries(limits)
    .filter(([label, max]) => typeof inputs[label] === "string" && (inputs[label] as string).length > max)
    .map(([label]) => label);
}

// ---- Coaching session tickets: HMAC-signed { user, app, expiry }, so free turns need a paid start.
const enc = new TextEncoder();
const b64url = (buf: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function hmac(data: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(SERVICE_ROLE || "flagship"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
}
async function makeTicket(user: string, app: string): Promise<string> {
  // i: the session's id, so the server can count its turns (the client's message list can be trimmed).
  const payload = b64url(enc.encode(JSON.stringify({ u: user, a: app, e: Date.now() + SESSION_HOURS * 3600_000, i: crypto.randomUUID() })));
  return `${payload}.${await hmac(payload)}`;
}
/** The ticket's session id ("" for tickets made before ids), or null when the ticket is not valid.
 *  graceMs lets a paid session still be summed up after its time for turns has run out. */
async function checkTicket(ticket: unknown, user: string | null, app: string, graceMs = 0): Promise<string | null> {
  if (typeof ticket !== "string" || !user) return null;
  const [payload, sig] = ticket.split(".");
  if (!payload || !sig || (await hmac(payload)) !== sig) return null;
  try {
    const p = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
    const ok = p.u === user && p.a === app && typeof p.e === "number" && p.e + graceMs > Date.now();
    return ok ? (typeof p.i === "string" ? p.i : "") : null;
  } catch {
    return null;
  }
}
/** Counts one turn of a coaching session in the database; false once the session has used `max` turns. */
async function takeCoachTurn(sessionId: string, user: string, app: string, max: number): Promise<boolean> {
  // The counter guards against abuse; if it can't be reached, fall back to the message count rather than fail the turn.
  try {
    const r = await fetch(`${Deno.env.get("SUPABASE_URL") ?? ""}/rest/v1/rpc/flagship_coach_turn`, {
      method: "POST",
      headers: { apikey: SERVICE_ROLE, Authorization: `Bearer ${SERVICE_ROLE}`, "Content-Type": "application/json" },
      body: JSON.stringify({ _session_id: sessionId, _user_id: user, _app: app, _max: max }),
    });
    if (!r.ok) {
      console.error("flagship_coach_turn", r.status, (await r.text()).slice(0, 200));
      return true;
    }
    return (await r.json()) === true;
  } catch (e) {
    console.error("flagship_coach_turn", e);
    return true;
  }
}
/** Turns a session has used so far; 0 when it can't be read (takeCoachTurn still counts each one). */
async function coachTurnsUsed(sessionId: string): Promise<number> {
  try {
    const r = await fetch(`${Deno.env.get("SUPABASE_URL") ?? ""}/rest/v1/flagship_coach_sessions?select=turns&id=eq.${encodeURIComponent(sessionId.slice(0, 64))}`, {
      headers: { apikey: SERVICE_ROLE, Authorization: `Bearer ${SERVICE_ROLE}` },
    });
    if (!r.ok) {
      await r.body?.cancel();
      return 0;
    }
    const n = Number(((await r.json()) as { turns?: unknown }[])?.[0]?.turns);
    return Number.isFinite(n) ? n : 0;
  } catch {
    return 0;
  }
}
/**
 * One coaching reply. When the light model gives none, although nobody said "busy", it is asked once more in
 * another way: the app's own model, the session as one message, and a reminder to use its own words. Gemini
 * returns an empty reply when an answer would repeat a published text, which well-known coding problems are,
 * and every reply of the Coding Interview Coach failed while the Case Interview Coach's worked (batch 4).
 */
async function coachReply(system: string, history: Msg[], model?: string): Promise<string> {
  try {
    // 600 tokens cut replies mid-sentence (retest B058).
    return await chat([{ role: "system", content: system }, ...history], { model: LITE, maxTokens: 2000 });
  } catch (e) {
    if (e instanceof ModelError && (e.status === 429 || e.status === 504)) throw e;
    console.error(`[flagship-app] coach reply failed (${e instanceof Error ? e.message : String(e)}); asking again another way`);
    return await chat(
      [
        { role: "system", content: `${system}\n\nWrite everything in your own words. Never repeat the wording of a published problem, article or solution: set your own version of it instead.` },
        { role: "user", content: `The session so far:\n${transcript(history, "Coach", "Customer")}\n\nWrite only the coach's next reply.` },
      ],
      { model: model ?? LITE, maxTokens: 2000 },
    );
  }
}
// A paid session's summary can still be had for a week after its 6 hours of turns.
const WRAP_GRACE_MS = 7 * 24 * 3600_000;

Deno.serve(
  billed(
    {
      tool: (b: Body | null) => chargeFor(b),
      defaultCredits: (id) => APP_SPECS[id]?.credits,
      // Studio pictures and "Make slide visuals" are AI images: free credits pay for only a few of them.
      isImage: (id) => id === IMAGE_ID || specOf(id)?.flagship.shell === "studio",
    },
    async (_req, ctx) => {
      const body = (ctx.body ?? {}) as Body;
      const toolId = String(body.tool_id ?? "");
      const spec = specOf(toolId);
      if (!spec) return json({ error: "unknown_app" }, 400);
      const f = spec.flagship;
      const tooLong = overLimitFields(body.inputs, f.fieldLimits);
      if (tooLong.length) return json({ error: `Too long: ${tooLong.join(", ")}. Please shorten and try again.` }, 400);
      const system = `${spec.system}\n\n${COMMON_RULES}`;
      // LinkedIn Profile Makeover: the job-post keywords reach the model as one pair of lists worked out here
      // (jobPostKeywordFacts); an older page also sent its own "missing from the profile" list, which contradicted them.
      // Music Video Storyboard: the lyrics go as an outline, so the answer is never stopped for repeating them (F122).
      const inputs = renderInputs(
        toolId === LINKEDIN_APP && body.inputs
          ? Object.fromEntries(Object.entries(body.inputs).filter(([k]) => !/missing from the profile/i.test(k)))
          : toolId === MUSIC_VIDEO_APP
            ? withLyricsOutline(body.inputs)
            : body.inputs,
      );
      // The public API (keyboard, Siri) calls with the service key and names the person it already checked and charged.
      const userId = ctx.caller.internal && typeof (body as Record<string, unknown>).user_id === "string" ? String((body as Record<string, unknown>).user_id) : ctx.caller.userId;

      try {
        switch (body.action) {
          // Free: the next interview question (Flash-Lite, short answers, capped length).
          case "next": {
            if (f.shell !== "interview") return json({ error: "bad_action" }, 400);
            const max = (f.maxTurns ?? 20) * 2;
            const history = cleanMessages(body.messages, max + 2);
            if (history.length > max) return json({ ok: true, output: "", done: true });
            const prompt = [
              `You are interviewing the customer so you can write ${spec.task?.split("\n")[0].replace(/^Write /, "").replace(/\.$/, "") ?? "their result"} afterwards.`,
              f.guide ?? "",
              "Ask exactly one warm, specific question at a time, building on what they just said. Reflect one detail back in a few words before asking, so they feel heard. Keep it under 60 words. Use their language (English, Hindi or Hinglish). Do not write the final result.",
              "Once they have answered a topic, move on to the next topic you still need. Never ask for more of the same thing twice in a row, and never ask them to reach a number (\"four more\", \"the full list of eight\"). If they say that is all, take them at their word.",
              inputs ? `What they told you before starting:\n${inputs}` : "",
              history.length ? `Interview so far:\n${transcript(history)}` : "This is the first question.",
              "Reply with only your next question: one or two complete sentences ending with a question mark. Never reply with only a heading or a title.",
            ]
              .filter(Boolean)
              .join("\n\n");
            // Room to finish: at 300 tokens the questions came back cut off mid-sentence ("... got it. Who") or as a bare
            // title (retest B060, B069). The prompt still asks for under 60 words.
            let q = (await chat([{ role: "user", content: prompt }], { model: LITE, maxTokens: 1500 })).trim();
            if (!looksLikeQuestion(q)) {
              const again = (await chat([{ role: "user", content: `${prompt}\n\nYour last reply was cut short or had no question in it. Write the whole question again, complete, ending with "?".` }], { model: LITE, maxTokens: 1500 })).trim();
              if (looksLikeQuestion(again)) q = again;
            }
            return json({ ok: true, output: q });
          }

          // Paid: the finished result.
          case "final": {
            if (!["interview", "analyse", "plan", "pack"].includes(f.shell)) return json({ error: "bad_action" }, 400);
            const history = cleanMessages(body.messages, (f.maxTurns ?? 30) * 2 + 2);
            const context = typeof body.context === "string" ? body.context.slice(0, MAX_CONTEXT) : "";
            const imgs = cleanImages(body.images);
            const audio = cleanAudio(body.audio);
            if (f.shell === "analyse" && !context.trim() && !imgs.length && !audio && !inputs.trim()) {
              return json({ error: "Add a file, a photo or some text first." }, 400);
            }
            if (f.shell === "interview" && history.filter((m) => m.role === "user").length < 2 && !inputs.trim()) {
              return json({ error: "Answer a few questions first." }, 400);
            }
            if (toolId === TAX_APP) {
              return await taxFinal({
                inputs: body.inputs,
                clientInput: body.tax_input,
                context,
                images: imgs,
                model: spec.model,
                instruction: typeof body.previous === "string" && body.instruction ? String(body.instruction) : undefined,
              });
            }
            // LinkedIn Profile Makeover: today's date and the role durations worked out from the profile go into the
            // prompt; after the model answers, the result is fact-checked, its skills verified and its score computed.
            const li = toolId === LINKEDIN_APP ? linkedinSources(body.linkedin, context, body.inputs) : null;
            // Every generation logs as its own run, under the browser's runId when the page sent one (logging only).
            if (li) jmRunStart("server (flagship-app) generation", typeof (body as Record<string, unknown>).debug_run_id === "string" ? String((body as Record<string, unknown>).debug_run_id) : undefined);
            // Not a profile (a 2-character paste, a recipe): refused before the model runs. A 4xx is never charged.
            const notProfile = li && linkedinInputRejection(li, { hasMedia: imgs.length > 0 || !!audio, revision: typeof body.previous === "string" && !!body.instruction });
            if (notProfile) return json({ error: notProfile, code: "not_a_profile", charged: 0 }, 422);
            // Live competitor / market rows (checked again here: same caps, fetched in the last 30 days), labelled as live data.
            const live = LIVE_MARKET_APPS.has(toolId) ? marketFacts(cleanMarketData(body.live_data)) : "";
            // Bank Statement Analyser: the Debit and Credit columns counted and summed in code, as fixed facts.
            const statement = toolId === BANK_STATEMENT_APP ? statementTotals(context) : null;
            // Figures and lists worked out in code from the form, as fixed facts (dev-site bug report, batch 4).
            const change = typeof body.previous === "string" && body.instruction ? String(body.instruction) : "";
            const fund = toolId === EDUCATION_FUND_APP ? educationPlan(body.inputs, change) : null;
            const worth = toolId === VALUATION_APP ? valuation(body.inputs) : null;
            // Debt payoff, franchise payback, health score, goals, freelancer buckets, home loan, GST matching (batch 5).
            const computed = planFacts(toolId, body.inputs, context);
            const filings = toolId === COMPLIANCE_APP ? requiredFilings(body.inputs) : [];
            // A change request with a new amount in it ("what if I save ₹15,000") alters a figure these were worked out
            // from, so the result is no longer held to them. A new inflation or return rate is already in the plan.
            const newFigures = /\d/.test(change) && !(fund && (askedInflation(change) !== null || askedReturn(change) !== null));
            const text = [
              todayLine(),
              inputs ? `What the customer told us:\n${inputs}` : "",
              live,
              statement ? statementFacts(statement) : "",
              fund ? educationFacts(fund) : "",
              worth ? valuationFacts(worth) : "",
              computed,
              (fund || worth || computed) && newFigures ? "The customer's change request at the end alters one of these figures: work the same formulas again with it, and show the working." : "",
              complianceFacts(filings),
              li ? dateFacts(li.profileText, li.today) : "",
              // Resume Studio: years of experience worked out from the role dates (fresh run Dec 23, F006).
              toolId === "resume-studio" ? resumeExperienceFacts(`${inputs}\n${context}`, new Date().toISOString().slice(0, 10)) : "",
              // The job-post keywords they can claim (their evidence backs each one) and the ones they must not.
              li ? jobPostKeywordFacts(li) : "",
              // How long the About can honestly be, from how many facts they gave.
              li ? aboutFacts(li) : "",
              // Their projects (rewritten under ## Projects rewrites) and, with no job at all, that there is no Experience.
              li ? projectFacts(li) : "",
              // Each of their real numbers and the bullet it measures, so every figure lands on its own bullet.
              li ? numberMapFacts(li) : "",
              history.length ? `Interview with the customer (their own words; keep their voice and details):\n${transcript(history)}` : "",
              context ? `Their documents:\n${context}` : "",
              imgs.length ? `${imgs.length} photo(s) or scanned page(s) are attached. Read them carefully.` : "",
              audio ? "A recording is attached. Work from what is actually said in it." : "",
              `Task:\n${spec.task}`,
            ]
              .filter(Boolean)
              .join("\n\n");
            const content: Part[] = [
              { type: "text", text },
              ...imgs.map((url) => ({ type: "image_url", image_url: { url } }) as Part),
              ...(audio ? [{ type: "image_url", image_url: { url: audio } } as Part] : []),
            ];
            const messages: ChatMessage[] = [{ role: "system", content: system }, { role: "user", content: content.length > 1 ? content : text }];
            if (typeof body.previous === "string" && body.instruction) {
              messages.push({ role: "assistant", content: body.previous.slice(0, 40_000) });
              messages.push({ role: "user", content: `Revise the result: ${String(body.instruction).slice(0, 1000)}. Return the full revised result in the same format.` });
            }
            const jmTimes: Record<string, number> = {};
            let jmT = Date.now();
            if (li) {
              logInputs("server (flagship-app, before generation; used for the prompt's keyword facts)", { posts: li.jobPosts, originalText: li.profileText, facts: li.impactAnswers, target: li.target ?? "" });
              jmTimes.inputStagesMs = Date.now() - jmT;
              jmTry("STAGE generation-input", () => {
                const kwFacts = jobPostKeywordFacts(li);
                const listAfter = (label: RegExp) => (kwFacts.split("\n").find((l) => label.test(l)) ?? "").replace(/^[^:]*\):\s*|^[^:]*:\s*/, "").replace(/\.$/, "").split(/,\s*(?![^(]*\))/).filter(Boolean);
                jmLog("STAGE generation-input", {
                  ranIn: "server (flagship-app)",
                  model: spec.model,
                  settings: {
                    maxTokens: spec.maxTokens,
                    temperature: "not set (provider default)",
                    reasoning: /flash/.test(spec.model ?? "") && !/image/.test(spec.model ?? "") ? 'reasoning_effort "none" on the gateway (sent again without it if rejected)' : "provider default",
                    provider: "Lovable AI gateway first; our own Gemini keys if it fails (see _shared/llm.ts)",
                    revision: typeof body.previous === "string" && !!body.instruction,
                  },
                  includes: {
                    jobPostKeywords: !!kwFacts,
                    keywordsTheyCanClaim: listAfter(new RegExp(CLAIM_LABEL)),
                    keywordsTheyMustNotClaim: listAfter(new RegExp(NO_CLAIM_LABEL)),
                    targetRole: !!li.target?.trim() && text.includes(li.target.trim()),
                    targetRoleValue: li.target ?? "",
                    numbersAnswers: li.impactAnswers.map((a, n) => ({ field: n + 1, given: !!a.trim(), inPrompt: !!a.trim() && text.includes(a.trim()) })),
                    jobPostTextItself: li.jobPosts.some((p) => p.trim() && text.includes(p.trim().slice(0, 60))),
                    images: imgs.length,
                    audio: !!audio,
                  },
                  systemPrompt: system,
                  userPrompt: text,
                  extraMessages: messages.slice(2),
                });
              });
              jmT = Date.now();
            }
            const out = await chat(messages, { model: spec.model, maxTokens: spec.maxTokens });
            if (li) {
              jmTimes.generationMs = Date.now() - jmT;
              logRaw("STAGE generation-raw", "server (flagship-app, model reply before any check)", out ?? "", { model: spec.model });
            }
            // An empty or blank reply is a failure, not a result: answer with an error status so the
            // billing wrapper (billed(), which only charges a 2xx response) never charges for it.
            if (!out || !out.trim()) {
              return json({ error: "No result came back. Please try again. You were not charged." }, 502);
            }
            let finalOut = li ? out : plainMaths(out);
            // The Brand Identity Kit must never ship with unfinished template placeholders (the prompt
            // already says so — this is the safety net for the rare case one slips through): ask once
            // for a clean rewrite with a committed name and real detail everywhere, instead of returning it as is.
            if (toolId === "brand-identity-studio" && hasPlaceholder(finalOut)) {
              try {
                const retry = await chat(
                  [
                    ...messages,
                    { role: "assistant", content: finalOut.slice(0, 40_000) },
                    {
                      role: "user",
                      content:
                        "That still has unfinished placeholder text in square brackets (like [Your Business Name] or [.com]). Rewrite the whole kit with no placeholders anywhere: commit to one real, concrete business name (your own top recommendation, if one wasn't given) and real details throughout, and drop any 'To complete' section. Return the full kit in the same format.",
                    },
                  ],
                  { model: spec.model, maxTokens: spec.maxTokens },
                );
                if (retry?.trim() && !hasPlaceholder(retry)) finalOut = retry;
              } catch {
                // Keep the first result rather than fail the whole request over the retry.
              }
            }
            // The brand story is promised at 100 words or fewer; the prompt already asks for that,
            // this just guarantees it on the rare run that goes over instead of trusting the model.
            if (toolId === "brand-identity-studio") {
              finalOut = clampSectionWords(finalOut, /^#{1,6}\s*brand story\b.*$/im, 100);
            }
            // The Pitch Deck Builder promises 12 named slides (Go-to-Market is Slide 9) and 10 investor questions. If the
            // model dropped or renamed one, ask once for the full deck again, naming exactly what is wrong; keep the
            // retry only if it is better than the first answer. Nothing is charged for either call unless this returns 2xx.
            if (toolId === PITCH_DECK_APP) {
              const problems = pitchDeckProblems(finalOut);
              if (problems.length) {
                try {
                  const retry = await chat(
                    [
                      ...messages,
                      { role: "assistant", content: finalOut.slice(0, 40_000) },
                      {
                        role: "user",
                        content: `The deck does not match the promised format: ${problems.join("; ")}. Rewrite the WHOLE deck in the same format with exactly these 12 slides, each headed '### Slide n: Name' — ${PITCH_SLIDES.map((n, i) => `${i + 1} ${n}`).join(", ")} — put the 'Contact:' line inside Slide 12, and give exactly 10 investor questions numbered Q1 to Q10. Keep every figure consistent between the Traction, Business Model and Financials slides.`,
                      },
                    ],
                    { model: spec.model, maxTokens: spec.maxTokens },
                  );
                  if (retry?.trim() && pitchDeckProblems(retry).length < problems.length) finalOut = retry;
                } catch {
                  // Keep the first deck rather than fail the whole request over the retry.
                }
              }
              // Never ship a literal "Key message:" label or "[placeholder: …]" in the deck.
              finalOut = cleanDeckText(finalOut);
            }
            // Every other result: unfinished figure placeholders ("[Insert SOM]", "[Current Date]", "[₹1.38 Cr]") and
            // tables whose Total row isn't the sum of the rows above get one rewrite, naming each problem
            // (retest B034, B042, B047, B048, B051, B053, B056, B070, B075, B079). The rewrite is kept only if it has
            // fewer problems. Nothing extra is charged: billed() charges this request once, on success.
            // A bank statement result whose totals differ from the statement's own rows is redone the same way.
            if (!li && toolId !== "brand-identity-studio" && toolId !== PITCH_DECK_APP) {
              const keepBlanks = BLANKS_KEPT_APPS.has(toolId);
              const problemsOf = (md: string) => [
                ...resultProblems(md, { keepBlanks }),
                ...(statement ? statementProblems(md, statement) : []),
                ...(fund && !newFigures ? educationProblems(md, fund) : []),
                ...(worth && !newFigures ? valuationProblems(md, worth) : []),
                ...complianceProblems(md, filings),
                ...(toolId === CAROUSEL_APP && !change ? carouselProblems(md) : []),
                // Voice-over that fits its seconds, as narration (Founder Story Video Studio, batch 5).
                ...(toolId === HEALTH_CHECK_APP && !newFigures ? healthProblems(md, body.inputs) : []),
                ...(toolId === FOUNDER_FILM_APP ? voiceOverProblems(md, String(body.inputs?.["Film length"] ?? "2 minutes")) : []),
                // Invented news figures, a missing Day 2, claims and prices not entered, life cover (batch 7).
                ...(newFigures ? [] : appProblems(toolId, md, body.inputs, change, { context, answers: history.filter((m) => m.role === "user").map((m) => m.content).join("\n"), media: imgs.length > 0 || !!audio })),
              ];
              const problems = problemsOf(finalOut);
              if (problems.length) {
                try {
                  const retry = await chat(
                    [
                      ...messages,
                      { role: "assistant", content: finalOut.slice(0, 40_000) },
                      {
                        role: "user",
                        content: `Fix these problems and return the WHOLE result again in the same format:\n- ${problems.join("\n- ")}\n\n${
                          keepBlanks
                            ? "Make every Total row equal the sum of its rows (change the wrong line, not a figure the customer gave). Keep every blank the task asks for (such as [meeting date] or an outcome still to be decided) as a blank: never fill one with a date, figure or fact of your own."
                            : "Work out every figure and date from the numbers the customer gave and today's date, and write the real value. Make every Total row equal the sum of its rows (change the wrong line, not the stated budget). Keep [brackets] only for a detail only the customer knows (a name, phone, address), never for a figure, a date or a computed value."
                        }`,
                      },
                    ],
                    { model: spec.model, maxTokens: spec.maxTokens },
                  );
                  const redone = plainMaths(retry ?? "");
                  if (redone.trim() && problemsOf(redone).length < problems.length) finalOut = redone;
                } catch {
                  // Keep the first result rather than fail the whole request over the retry.
                }
              }
              finalOut = tidyResult(finalOut);
              if (toolId === MARKETING_PLAN_APP) finalOut = emptyActualColumns(finalOut);
              if (toolId === CAROUSEL_APP) finalOut = cleanCarousels(finalOut);
              if (toolId === LIFE_PLAN_APP) finalOut = indianMoney(finalOut);
              // Repairs with one right answer: blanks in a form, a total made of its parts, a tag in the HTML (Jan 1 2027).
              if (!newFigures) finalOut = fixApp(toolId, finalOut, body.inputs, change);
            }
            if (li) {
              jmT = Date.now();
              const done = await linkedinFinal(finalOut, li, { model: spec.model, images: imgs });
              jmTimes.validatorsAndScoreMs = Date.now() - jmT;
              jmLog("STAGE timing", { ranIn: "server (flagship-app)", ...jmTimes, note: "validator stages log their own ms too" });
              // A draft that scores 0 / 100 is not a result: answer with an error so billed() charges nothing.
              if (done.afterTotal === 0) return json({ error: ZERO_SCORE_ERROR, code: "zero_score", charged: 0 }, 422);
              // The skills also come back as real arrays (never comma-joined text), so each one stays whole.
              return json({
                ok: true,
                output: done.md,
                verifiedSkills: done.verifiedSkills,
                suggestedSkills: done.suggestedSkills,
                experienceMode: done.experienceMode,
                projects: done.projects,
                noExperienceAdvice: done.noExperienceAdvice,
                profileIssues: done.profileIssues,
                warnings: done.warnings,
              });
            }
            return json({ ok: true, output: finalOut });
          }

          // 2 credits flat (never the app's own price): redo one named section of an existing
          // result. The client patches the returned section back into its saved copy — this
          // only ever sees and returns that one section, never the whole kit.
          case "section": {
            if (!["interview", "analyse", "plan", "pack"].includes(f.shell)) return json({ error: "bad_action" }, 400);
            const sectionName = String(body.section ?? "").trim().slice(0, 120);
            const previous = typeof body.previous === "string" ? body.previous.slice(0, 40_000) : "";
            if (!sectionName) return json({ error: "Pick a section to regenerate." }, 400);
            if (!previous.trim()) return json({ error: "Make the result once first." }, 400);
            if (toolId === TAX_APP) {
              const refusal = taxSectionRefusal(sectionName);
              if (refusal) return refusal;
            }
            const shape = f.sections?.find((s) => s.toLowerCase().startsWith(sectionName.toLowerCase())) ?? sectionName;
            const instruction = typeof body.instruction === "string" ? body.instruction.trim().slice(0, 300) : "";
            const prompt = [
              `Here is the result already made, in full, for context:\n${previous}`,
              `Task: rewrite ONLY the "${sectionName}" section (the "## ${sectionName}" heading and what follows it), matching this shape: ${shape}.`,
              // The app's own rules (every line of its task after the first two), so a remade section keeps to them.
              RULES_IN_SECTION_APPS.has(toolId) ? `Rules for the whole result; keep to those that touch this section:\n${(spec.task ?? "").split("\n").slice(2).join("\n")}` : "",
              instruction ? `Specific change the customer asked for in this section: ${instruction}` : "",
              "Stay exactly consistent with the rest of the result above — same name, numbers, colours and voice; do not change what any other section says.",
              `Return ONLY that one section — start with its own "## ${sectionName}" heading line and nothing before it, and write nothing after the section ends. No preamble, no other sections.`,
            ]
              .filter(Boolean)
              .join("\n\n");
            const out = await chat([{ role: "system", content: system }, { role: "user", content: prompt }], { model: spec.model, maxTokens: 2500 });
            if (!out || !out.trim()) return json({ error: "No result came back. Please try again. You were not charged." }, 502);
            if (toolId === TAX_APP) {
              const rejection = taxSectionRejection(out, previous);
              if (rejection) return rejection;
            }
            const done = fixApp(toolId, plainMaths(out.trim()), body.inputs, instruction);
            return json({ ok: true, output: toolId === MARKETING_PLAN_APP ? emptyActualColumns(done) : toolId === CAROUSEL_APP ? cleanCarousels(done) : toolId === LIFE_PLAN_APP ? indianMoney(done) : done });
          }

          // Paid per picture: one photo studio option.
          case "variant": {
            if (f.shell !== "studio") return json({ error: "bad_action" }, 400);
            const look = f.variants?.[String(body.variant ?? "")];
            if (!look) return json({ error: "Pick one of the options." }, 400);
            const photos = cleanImages(body.images, 2);
            // The option's shape (book cover portrait, wide banner) goes into the prompt and the request (retest B049).
            const aspect = aspectOfLook(`${String(body.variant ?? "")} ${look}`);
            // The staging style is for the staged picture only: sent with "Decluttered", it brought in new furniture and
            // art (B7-12, Jan 1 2027).
            const details =
              toolId === PROPERTY_PHOTO_APP && body.variant !== "staged" && body.inputs
                ? renderInputs(Object.fromEntries(Object.entries(body.inputs).filter(([k]) => !/staging style/i.test(k))))
                : inputs;
            const prompt = [
              look,
              aspect ? `Frame: ${ASPECT_WORDS[aspect]}.` : "",
              details ? `Details from the customer:\n${details}` : "",
              spec.task ?? "",
              "High quality, no watermark. Spell any title or name exactly as given.",
            ]
              .filter(Boolean)
              .join("\n\n")
              .slice(0, 4000);
            const url = await image(prompt, photos, undefined, aspect);
            return json({ ok: true, output: url, aspect });
          }

          // Paid per session: open a coaching session and give the first reply.
          case "start": {
            if (f.shell !== "coach" || !userId) return json({ error: "bad_action" }, 400);
            const opening = await chat(
              [
                { role: "system", content: `${system}\n\n${f.guide ?? ""}` },
                { role: "user", content: `${todayLine()}\n\n${inputs ? `About me:\n${inputs}\n\n` : ""}Start the session: greet me in one line, then give the plan for this session with the key numbers from what I told you, and end with your first question or the first exercise. Write full sentences under any heading; never reply with only a heading.` },
              ],
              // 500 tokens came back as a bare title (retest B058).
              { model: LITE, maxTokens: 2000 },
            );
            return json({ ok: true, output: headingsOnTheirOwnLine(plainMaths(opening)), ticket: await makeTicket(userId, toolId) });
          }

          // Free inside a paid session: one coaching turn.
          case "turn": {
            if (f.shell !== "coach") return json({ error: "bad_action" }, 400);
            const sessionId = await checkTicket(body.ticket, userId, toolId);
            if (sessionId === null) return json({ error: "session_ended", message: "This session's time for questions has ended. Get your summary, or start a new one." }, 403);
            const max = (f.maxTurns ?? 20) * 2;
            const history = cleanMessages(body.messages, max + 2);
            const full = () => json({ error: "session_full", message: "This session is full. Get your summary, then start a new one." }, 409);
            if (history.length > max) return full();
            if (!history.length || history[history.length - 1].role !== "user") return json({ error: "Say something first." }, 400);
            // Counted on the server too: sending only the last few messages must not give endless turns. A turn is
            // used up only by a reply that arrived: failed ones used to count, so a session could run out of turns
            // without a single answer (Coding Interview Coach; dev-site bug report, batch 4).
            if (sessionId && (await coachTurnsUsed(sessionId)) >= (f.maxTurns ?? 20)) return full();
            const reply = await coachReply(`${system}\n\n${f.guide ?? ""}${inputs ? `\n\nAbout the customer:\n${inputs}` : ""}\n\nKeep each reply short (under 150 words), finish every sentence, and end with one question or next exercise.`, history, spec.model);
            if (sessionId && userId && !(await takeCoachTurn(sessionId, userId, toolId, f.maxTurns ?? 20))) return full();
            return json({ ok: true, output: headingsOnTheirOwnLine(plainMaths(toolId === CODING_COACH_APP ? fixChildAppend(reply) : reply)) });
          }

          // Free inside a paid session: the scored summary that closes it.
          case "wrap": {
            if (f.shell !== "coach") return json({ error: "bad_action" }, 400);
            if ((await checkTicket(body.ticket, userId, toolId, WRAP_GRACE_MS)) === null) return json({ error: "session_ended", message: "This session has ended. Start a new one." }, 403);
            const history = cleanMessages(body.messages, (f.maxTurns ?? 20) * 2 + 2);
            if (!history.length) return json({ error: "Have the session first." }, 400);
            // Replies that never came through leave a paid session with only its opening: it can still be finished,
            // as a plan to practise with, but there is nothing to score.
            const answered = history.some((m) => m.role === "user");
            // A summary once credited one short reply with a full approach, a dp[i] definition and its complexity
            // (Coding Interview Coach, batch 4 follow-up): what they said is held to their own lines.
            const ownWords = answered ? "\n\nReview only what the Customer lines in the transcript actually say. Never credit them with an approach, a definition, code, a complexity or a conclusion they did not write, even if it would be the right one; something the Coach said is not theirs. Mark every exercise or problem they did not answer \"Not attempted\". Address the person as \"you\" throughout; never call them \"the customer\"." : "";
            // Batch 6 (F108, F112): a summary dropped answers, dated "your next VC pitch meeting on Monday 4 January", wrote
            // model answers with stories the person never told, and gave a hire verdict after two answers.
            const answers = history.filter((m) => m.role === "user").length;
            const heldToFacts = answered
              ? `\n\nThe person answered ${answers} time${answers === 1 ? "" : "s"}. Use every one of those answers: each appears in the answer-by-answer review, including the last one even if the coach never replied to it. Never invent a date, a meeting, an event, a name or a number they did not give (no "your next pitch meeting on Monday 4 January"): say "your next meeting" without a date unless they gave one. A model, stronger or rewritten answer uses only facts from their set-up and their own answers; where it needs a story, an example or a figure they did not give, write [your example] or [your figure] for them to fill in; such a blank belongs in an answer only, never in a drill, a score, a case figure or a tip. Where something was not reached or not answered, write "Not attempted" as its score, never 0/10.${answers < 5 ? ` This was a short session (${answers} answer${answers === 1 ? "" : "s"}): say so in one line at the top. Give no overall score and no hire, invest or pass verdict: write "Not enough answers for an overall verdict" where they belong, score only the answers given, and suggest a longer session.` : ""}`
              : "";
            // Mock Interview Coach: the questions they gave no story to get a STAR template, not a made-up story (batch 7).
            const mock = toolId === MOCK_INTERVIEW_APP;
            const ask: ChatMessage[] = [
              { role: "system", content: system },
              { role: "user", content: `${todayLine()}\n\n${inputs ? `About the customer:\n${inputs}\n\n` : ""}Session transcript:\n${transcript(history, "Coach", "Customer")}\n\nTask:\n${spec.task}${ownWords}${heldToFacts}${mock ? storyFacts(history) : ""}${answered ? "" : "\n\nThe customer gave no answers in this session. Score nothing: write \"Not scored: no answers were given\" wherever a score, a result or a review of their work belongs, and never describe anything they said or did. Fill the other sections with what still helps them: how to work through the exercise the coach opened with, and a practice plan for what they told us."}` },
            ];
            const opts = { model: spec.model, maxTokens: 3000 };
            let out = await chat(ask, opts);
            const reportProblems = (md: string) => (mock ? storyProblems(md, history) : toolId === CASE_APP ? caseProblems(md) : []);
            const invented = reportProblems(out);
            if (invented.length) {
              try {
                const retry = await chat([...ask, { role: "assistant", content: out }, { role: "user", content: `Fix these problems and return the WHOLE report again, otherwise unchanged:\n- ${invented.join("\n- ")}` }], opts);
                if (retry.trim() && reportProblems(retry).length < invented.length) out = retry;
              } catch {
                // Keep the first report rather than fail the summary over the retry.
              }
            }
            // Investor Q&A Rehearsal: the ₹150 customers pay is a price, not a "cost per test" (batch 7).
            if (toolId === INVESTOR_APP) out = priceNotCost(out, `${inputs}\n${history.filter((m) => m.role === "user").map((m) => m.content).join("\n")}`);
            return json({ ok: true, output: fixApp(toolId, plainMaths(toolId === CODING_COACH_APP ? fixChildAppend(out) : out), body.inputs) });
          }

          // 2 credits: a follow-up question on a finished result.
          case "ask": {
            const result = typeof body.result === "string" ? body.result.slice(0, MAX_RESULT) : "";
            const history = cleanMessages(body.messages, 8);
            if (!result || !history.length || history[history.length - 1].role !== "user") return json({ error: "Ask a question first." }, 400);
            const s = APP_SPECS[FOLLOWUP_ID];
            const reply = await chat([{ role: "system", content: `${s.system}\n\n=== THE RESULT ===\n${result}\n=== END ===` }, ...history], {
              model: s.model,
              maxTokens: s.maxTokens,
            });
            return json({ ok: true, output: plainMaths(reply) });
          }

          // 30 credits: an AI picture made from a result.
          case "image": {
            const what = String(body.prompt ?? "").trim().slice(0, 1200);
            if (!what) return json({ error: "Describe the picture first." }, 400);
            const style = f.imageStyle ?? "Clean, professional, warm natural light.";
            // What the result is about (brand, product), so the picture shows their product, and the shape asked for (retest B063).
            const subject = typeof (body as Record<string, unknown>).subject === "string" ? String((body as Record<string, unknown>).subject).slice(0, 800) : "";
            const asked = String((body as Record<string, unknown>).aspect ?? "");
            const aspect = ASPECT_WORDS[asked] ? asked : aspectOfLook(what);
            const url = await image(
              [
                what,
                subject ? `It is for this customer's own product or business. Show exactly this product or business, not anything else:\n${subject}` : "",
                aspect ? `Frame: ${ASPECT_WORDS[aspect]}.` : "",
                `Style: ${style}`,
                "High quality, coherent composition, no watermark, no text unless asked.",
              ]
                .filter(Boolean)
                .join("\n\n"),
              cleanImages(body.images, 1),
              undefined,
              aspect,
            );
            return json({ ok: true, output: url, aspect });
          }

          default:
            return json({ error: "bad_action" }, 400);
        }
      } catch (e) {
        // A non-2xx answer is never charged (billed() charges only on success); the message says so.
        if (e instanceof ModelError) {
          // Which app and why, so a run of "busy" answers on one app can be told apart in the logs (retest Dec 29).
          console.error(`[flagship-app] ${toolId} ${body.action}: ${e.status}${e.code ? ` ${e.code}` : ""}: ${e.message}`);
          const status = e.status >= 400 ? e.status : 500;
          const headers = e.retryAfter ? { "Retry-After": String(e.retryAfter) } : undefined;
          return json({ error: e.message, code: e.code, retry_after: e.retryAfter, charged: 0 }, status, headers);
        }
        console.error("[flagship-app] failed:", e);
        return json({ error: "Something went wrong on our side. Please try again. You were not charged.", charged: 0 }, 500);
      }
    },
  ),
);
