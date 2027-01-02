// Server tests for flagship-app: runs the real handler (billing included) under Node with every
// outside call (sign-in, credit RPCs, image providers) answered by a stub.
// Run: npm run test:server
import { served } from "./denoShim";
import "../../supabase/functions/flagship-app/index.ts";
import { imageVerdict, readRefusal, waitText } from "../../supabase/functions/_shared/providerBusy.ts";
import { chat, image, ModelError } from "../../supabase/functions/_shared/llm.ts";
import { callErrorData } from "../../src/lib/callErrors";
import { flagshipCareers } from "../../src/apps/defs/flagship-careers";
import { scoreDraft } from "../../supabase/functions/_shared/linkedin/score.ts";
import { readShownScores } from "../../supabase/functions/_shared/linkedin/finalize.ts";
import { aspectOfLook, looksLikeQuestion, todayLine } from "../../supabase/functions/flagship-app/index.ts";
import { emptyActualColumns, figurePlaceholders, fixDigitGrouping, resultProblems, tableTotalProblems, tidyResult } from "../../supabase/functions/_shared/outputGuard.ts";
import { fitToLimit, charCount } from "../../supabase/functions/_shared/textFit.ts";
import { COMMON_RULES } from "../../supabase/functions/_shared/appSpecs/base.ts";
import { FLAGSHIP_STYLE } from "../../supabase/functions/_shared/appSpecs/flagship-base.ts";

let failed = 0;
let passed = 0;
const check = (name: string, ok: boolean, detail?: unknown) => {
  if (ok) passed++;
  else failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `\n      ${JSON.stringify(detail)}`}`);
};

// ---- a scripted outside world ------------------------------------------------------------
type Answer = { status: number; body?: unknown; headers?: Record<string, string> };
interface World {
  gateway: Answer[]; // one answer per gateway call, in order (last one repeats)
  gemini: Answer[];
  signedIn: boolean;
}
let world: World;
let calls: { url: string; body: unknown }[] = [];
const IMG = "data:image/png;base64,iVBORw0KGgo=";
let coachTurns = 0; // turns the coaching session has used, as the database counts them

const respond = (a: Answer) =>
  new Response(typeof a.body === "string" ? a.body : JSON.stringify(a.body ?? {}), {
    status: a.status,
    headers: { "content-type": "application/json", ...(a.headers ?? {}) },
  });
const next = (list: Answer[]) => (list.length > 1 ? list.shift()! : list[0]);

globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  let body: unknown = null;
  try {
    body = init?.body ? JSON.parse(String(init.body)) : null;
  } catch {
    body = init?.body;
  }
  calls.push({ url, body });
  if (url.endsWith("/auth/v1/user")) return world.signedIn ? respond({ status: 200, body: { id: "user-1" } }) : respond({ status: 401, body: {} });
  if (url.includes("/rest/v1/rpc/start_tool_run")) return respond({ status: 200, body: { ok: true, run_id: "run-1", credits_required: 30 } });
  if (url.includes("/rest/v1/rpc/complete_tool_run")) {
    const ok = (body as { _success?: boolean })._success;
    return respond({ status: 200, body: { ok: true, charged: ok ? 30 : 0 } });
  }
  if (url.includes("/rest/v1/gemini_api_keys")) return respond({ status: 200, body: [] });
  if (url.includes("/rest/v1/rpc/flagship_coach_turn")) {
    coachTurns++;
    return respond({ status: 200, body: coachTurns <= (body as { _max: number })._max });
  }
  if (url.includes("/rest/v1/flagship_coach_sessions")) return respond({ status: 200, body: coachTurns ? [{ turns: coachTurns }] : [] });
  if (url.includes("/rest/v1/")) return respond({ status: 200, body: [] });
  if (url.includes("ai.gateway.lovable.dev")) return respond(next(world.gateway));
  if (url.includes("generativelanguage.googleapis.com")) return respond(next(world.gemini));
  return respond({ status: 200, body: {} });
}) as typeof fetch;

const okGateway: Answer = { status: 200, body: { choices: [{ message: { images: [{ image_url: { url: IMG } }] } }] } };
const gatewayBusy = (secs?: number): Answer => ({ status: 429, body: { error: "rate limited" }, headers: secs ? { "retry-after": String(secs) } : {} });
const geminiNoQuota: Answer = {
  status: 429,
  body: {
    error: {
      code: 429,
      status: "RESOURCE_EXHAUSTED",
      message: "Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 0, model: gemini-2.5-flash-preview-image",
      details: [{ "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: "37s" }],
    },
  },
};
const geminiDaily: Answer = {
  status: 429,
  body: { error: { code: 429, message: "Quota exceeded, limit: 100", details: [{ violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel" }] }] } },
};

const callImage = async (signedIn = true) => {
  calls = [];
  world.signedIn = signedIn;
  const req = new Request("https://fn.test/flagship-app", {
    method: "POST",
    headers: { Authorization: "Bearer user-token", "Content-Type": "application/json" },
    body: JSON.stringify({ tool_id: "linkedin-profile-makeover", action: "image", prompt: "LinkedIn banner, blue", request_id: "req-1" }),
  });
  const res = await served.handler!(req);
  const data = await res.json();
  const completes = calls.filter((c) => c.url.includes("complete_tool_run")).map((c) => (c.body as { _success: boolean })._success);
  return { res, data, completes };
};

const quiet = console.error;
console.error = () => undefined; // the code under test logs every provider failure on purpose

async function main() {
  check("flagship-app handler loaded", typeof served.handler === "function");

  // 1. The reported case: gateway busy, our Gemini keys have no image quota (limit 0).
  world = { gateway: [gatewayBusy(40)], gemini: [geminiNoQuota], signedIn: true };
  let r = await callImage();
  check("1a busy gateway + no-quota keys -> 429", r.res.status === 429, r.res.status);
  check("1b message says when to try again", /try again in about 40 seconds/.test(r.data.error), r.data.error);
  check("1c message says not charged", /not charged/i.test(r.data.error), r.data.error);
  check("1d retry_after returned (40)", r.data.retry_after === 40, r.data);
  check("1e Retry-After header set", r.res.headers.get("retry-after") === "40", r.res.headers.get("retry-after"));
  check("1f run closed as failed, never charged", r.completes.length === 1 && r.completes[0] === false, r.completes);

  // 2. Gateway out of its own credits (402) and keys with no quota: not "busy", honest message.
  world = { gateway: [{ status: 402, body: { error: "Payment required" } }], gemini: [geminiNoQuota], signedIn: true };
  r = await callImage();
  check("2a gateway 402 + no-quota keys -> 503 not available", r.res.status === 503 && /not available right now/.test(r.data.error), r.data);
  check("2b no charge", r.completes.every((x) => x === false), r.completes);

  // 3. Short wait: retried once after the wait, then succeeds and is charged once.
  world = { gateway: [gatewayBusy(1), okGateway], gemini: [geminiNoQuota], signedIn: true };
  r = await callImage();
  check("3a short wait retried -> picture made", r.res.status === 200 && r.data.output === IMG, r.data);
  check("3b charged exactly once", r.completes.length === 1 && r.completes[0] === true, r.completes);

  // 4. Daily quota on the only working key.
  world = { gateway: [{ status: 500, body: "oops" }], gemini: [geminiDaily], signedIn: true };
  r = await callImage();
  check("4a daily limit -> try again tomorrow", r.res.status === 429 && /tomorrow/.test(r.data.error), r.data);

  // 5. Gateway error, keys with no quota: a plain "try again in a minute", not a fake 429.
  world = { gateway: [{ status: 500, body: "oops" }], gemini: [geminiNoQuota], signedIn: true };
  r = await callImage();
  check("5a 500 + no-quota keys -> 502", r.res.status === 502 && /try again in a minute/.test(r.data.error), r.data);
  check("5b no charge on 502", r.completes.every((x) => x === false), r.completes);

  // 6. Signed out: 401 before any work or charge.
  world = { gateway: [okGateway], gemini: [geminiNoQuota], signedIn: false };
  r = await callImage(false);
  const providerCalls = calls.filter((c) => c.url.includes("gateway") || c.url.includes("googleapis")).length;
  check("6a signed out -> 401", r.res.status === 401, r.res.status);
  check("6b signed out -> no AI call, no run", providerCalls === 0 && !calls.some((c) => c.url.includes("start_tool_run")), calls.map((c) => c.url));

  // 7. Success path is charged once.
  world = { gateway: [okGateway], gemini: [geminiNoQuota], signedIn: true };
  r = await callImage();
  check("7a picture made -> 200 + one charge", r.res.status === 200 && r.completes.length === 1 && r.completes[0] === true, r);

  // 8. Text answers (chat) get the same clear message, not the provider's raw error.
  world = { gateway: [gatewayBusy(20)], gemini: [geminiNoQuota], signedIn: true };
  try {
    await chat([{ role: "user", content: "hi" }]);
    check("8 chat busy throws", false);
  } catch (e) {
    const m = e instanceof ModelError ? e.message : String(e);
    check("8a chat busy -> clear message", e instanceof ModelError && e.status === 429 && /busy right now\. Please try again in about 20 seconds/.test(m), m);
    check("8b no raw provider text", !/RESOURCE_EXHAUSTED|Quota exceeded|AI request failed/.test(m), m);
  }

  // 8c-8e (batch 6, F115): a busy moment with no stated wait is tried once more by itself; if still busy, the advice
  // is a minute, never "about 15 minutes"; a 503 is the same.
  world = { gateway: [gatewayBusy(), { status: 200, body: { choices: [{ message: { content: "second try" } }] } }], gemini: [geminiNoQuota], signedIn: true };
  check("8c busy once -> retried by itself and answered", (await chat([{ role: "user", content: "hi" }])) === "second try");
  world = { gateway: [gatewayBusy()], gemini: [geminiNoQuota], signedIn: true };
  try {
    await chat([{ role: "user", content: "hi" }]);
    check("8d busy twice throws", false);
  } catch (e) {
    const m = e instanceof ModelError ? e.message : String(e);
    check("8d busy twice -> try again in a minute", /busy right now\. Please try again in a minute\. You were not charged/.test(m) && !/15 minutes/.test(m), m);
  }
  world = { gateway: [{ status: 503, body: "unavailable" }, { status: 200, body: { choices: [{ message: { content: "after 503" } }] } }], gemini: [geminiNoQuota], signedIn: true };
  check("8e 503 once -> retried by itself", (await chat([{ role: "user", content: "hi" }])) === "after 503");

  // 9. Direct image() with a gateway success never touches Gemini.
  world = { gateway: [okGateway], gemini: [geminiNoQuota], signedIn: true };
  calls = [];
  const url = await image("x");
  check("9 gateway ok -> no Gemini call", url === IMG && !calls.some((c) => c.url.includes("googleapis")), calls.map((c) => c.url));

  // 9b. A network error never writes the Gemini key into the logs.
  const logged: string[] = [];
  console.error = (...a: unknown[]) => void logged.push(a.map(String).join(" "));
  const realFetch = globalThis.fetch;
  world = { gateway: [{ status: 500, body: "oops" }], gemini: [geminiNoQuota], signedIn: true };
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const u = String(input);
    if (u.includes("googleapis")) throw new TypeError(`error sending request for url (${u})`);
    return realFetch(input, init);
  }) as typeof fetch;
  try { await image("x"); } catch { /* expected */ }
  globalThis.fetch = realFetch;
  console.error = () => undefined;
  check("9b key hidden in logs", logged.some((l) => l.includes("key=[hidden]")) && !logged.some((l) => l.includes("gemini-key-1")), logged);

  // 9c. LinkedIn "final": the skills come back as real arrays, each one whole (bug: a bracketed example was split at its comma).
  const sample = (flagshipCareers["linkedin-profile-makeover"] as unknown as { upload: { sample: string } }).upload.sample;
  const reply = `# LinkedIn Profile Makeover: Neha Kulkarni
## Profile Score
Strong payments focus.
## Quick wins
- Add a number to each bullet.
## Headlines (5)
1. Product Manager at Kiranpay Technologies | Payments & UPI
2. Payments Product Manager | UPI AutoPay | SQL, A/B testing
## About section
I'm a product manager with 5 years in payments. I work with engineering, design and risk teams to ship features for small merchants.
## Experience rewrites
### Product Manager, Kiranpay Technologies, Pune (Apr 2022 – Present)
- Led the UPI AutoPay launch for subscription merchants
### Business Analyst, Ledgerline Analytics, Pune (Jul 2019 – Mar 2022)
- Built SQL dashboards on merchant onboarding drop-offs
## Skills
### Verified Skills (from your profile — ready to add to LinkedIn)
- UPI
- Payments
- SQL
- A/B testing
- Jira
- JIRA
### Learn, or add only if true
- Data Analytics Tools (e.g, Tableau)
- Kubernetes: Helpful for container orchestration, which complements your SQL experience
`;
  world = { gateway: [{ status: 200, body: { choices: [{ message: { content: reply } }] } }], gemini: [geminiNoQuota], signedIn: true };
  calls = [];
  const finalRes = await served.handler!(
    new Request("https://fn.test/flagship-app", {
      method: "POST",
      headers: { Authorization: "Bearer user-token", "Content-Type": "application/json" },
      body: JSON.stringify({
        tool_id: "linkedin-profile-makeover",
        action: "final",
        request_id: "req-final",
        inputs: { Goal: "Get hired", "Target role or audience": "Senior product manager roles in fintech" },
        linkedin: { profile_text: sample, job_posts: ["Requirements\n• SQL\n• A/B testing\n• Product roadmaps"] },
      }),
    }),
  );
  const fin = await finalRes.json();
  check("9c final -> 200", finalRes.status === 200, fin);
  check("9d verifiedSkills and suggestedSkills are string arrays", Array.isArray(fin.verifiedSkills) && Array.isArray(fin.suggestedSkills) && [...fin.verifiedSkills, ...fin.suggestedSkills].every((x: unknown) => typeof x === "string"), fin);
  check("9e a bracketed example stays whole (comma and 'e.g.,' fixed)", fin.suggestedSkills?.includes("Data Analytics Tools (e.g., Tableau)") && !fin.suggestedSkills.some((x: string) => /^Tableau\)$|\(e\.g$/.test(x)), fin.suggestedSkills);
  check("9f note kept whole, not split at its comma", fin.suggestedSkills?.includes("Kubernetes") && !fin.suggestedSkills.some((x: string) => /^which complements|^Helpful for/.test(x)), fin.suggestedSkills);
  check("9g most relevant skills first, Jira once", fin.verifiedSkills?.slice(0, 2).sort().join() === "A/B testing,SQL" && fin.verifiedSkills.filter((x: string) => /^jira$/i.test(x)).length === 1, fin.verifiedSkills);
  check("9h report text has the same whole skill and the arrays match it", /- Data Analytics Tools \(e\.g\., Tableau\)/.test(fin.output) && !/^- Tableau\)/m.test(fin.output), fin.output?.slice(0, 200));
  const finHeads = (fin.output.split(/^## Headlines.*$/m)[1] ?? "").split(/^## /m)[0].split("\n").filter((l: string) => /^\d\./.test(l));
  check("9i five headlines, none a copy of the current one", finHeads.length === 5 && !finHeads.some((l: string) => /Payments & UPI$/.test(l) && /Product Manager at Kiranpay Technologies/.test(l)), finHeads);
  // The promised "after" equals "Check again" on the returned text: the same scorer, the same text, the same posts.
  const recheck = scoreDraft(fin.output, ["Requirements\n• SQL\n• A/B testing\n• Product roadmaps"], sample, "", "Senior product manager roles in fintech").score;
  const promised = readShownScores(fin.output).after;
  check("9j report's 'after' score == Check again on the returned text", !!promised && promised.total === recheck.total && promised.parts.every((p, i) => p.value === recheck.areas[i].value), { promised, recheck: recheck.areas.map((a) => a.value) });

  // 9k–9m. "Credits only when it works": a text that isn't a profile is refused before the model runs, never charged.
  const finalWith = async (profileText: string, extra: Record<string, unknown> = {}) => {
    world = { gateway: [{ status: 200, body: { choices: [{ message: { content: reply } }] } }], gemini: [geminiNoQuota], signedIn: true };
    calls = [];
    const res = await served.handler!(
      new Request("https://fn.test/flagship-app", {
        method: "POST",
        headers: { Authorization: "Bearer user-token", "Content-Type": "application/json" },
        body: JSON.stringify({ tool_id: "linkedin-profile-makeover", action: "final", request_id: "req-junk", inputs: { Goal: "Get hired" }, context: `### Pasted text\n${profileText}`, linkedin: { profile_text: profileText, job_posts: [] }, ...extra }),
      }),
    );
    const data = await res.json();
    const completes = calls.filter((c) => c.url.includes("complete_tool_run")).map((c) => (c.body as { _success: boolean })._success);
    return { res, data, completes, modelCalls: calls.filter((c) => c.url.includes("ai.gateway.lovable.dev")).length };
  };
  const twoChars = await finalWith("hi");
  check("9k a 2-character paste -> 422, model never called, not charged", twoChars.res.status === 422 && twoChars.modelCalls === 0 && !twoChars.completes.includes(true), { status: twoChars.res.status, model: twoChars.modelCalls, completes: twoChars.completes });
  check("9l its message asks for the real profile", /actual LinkedIn profile/.test(twoChars.data.error) && twoChars.data.charged === 0, twoChars.data);
  const recipe = await finalWith("Masala chai: boil 2 cups of water with ginger, cardamom and cloves. Add 2 teaspoons of tea leaves and sugar, then 1 cup of milk. Simmer for 3 minutes, strain and serve hot.");
  check("9m a recipe -> 422, model never called, not charged", recipe.res.status === 422 && recipe.modelCalls === 0 && !recipe.completes.includes(true), { status: recipe.res.status, model: recipe.modelCalls, completes: recipe.completes });
  const withPhoto = await finalWith("hi", { images: [IMG] });
  check("9n photos may be the profile: not refused on the text alone", withPhoto.res.status !== 422, { status: withPhoto.res.status, data: withPhoto.data });

  // 10. Pure helpers.
  check("10a reads Gemini retryDelay", readRefusal(429, null, JSON.stringify(geminiNoQuota.body)).retryAfter === 37);
  check("10b reads limit: 0", readRefusal(429, null, JSON.stringify(geminiNoQuota.body)).noQuota === true);
  check("10c reads PerDay", readRefusal(429, null, JSON.stringify(geminiDaily.body)).daily === true);
  check("10d Retry-After header wins", readRefusal(429, "12", "retry in 50s").retryAfter === 12);
  check("10e timeout verdict", imageVerdict([{ status: 0, timeout: true }]).status === 504);
  check("10f wait text minutes", waitText(150) === "about 3 minutes", waitText(150));

  // 11. Client: errors without a server message get a clear one.
  check("11a platform stop (546) -> took too long, not charged", /took too long.*not charged/.test(String(callErrorData(546, null, "Edge Function returned a non-2xx status code").message)));
  check("11b network -> check connection", /internet connection/.test(String(callErrorData(undefined, null, "Failed to send a request to the Edge Function").message)));
  check("11c server message kept", callErrorData(429, { error: "Too many pictures…" }).error === "Too many pictures…");
  check("11d bare 500 -> clear, not charged", /our side.*not charged/.test(String(callErrorData(500, null, "x").message)));

  // 12. "Fetch live competitor / market data": reaches the prompt, labelled as live data, for its two apps only.
  const live = {
    sector: "Agritech",
    fetchedAt: new Date().toISOString(),
    companies: [{ name: "DeHaat", subSector: "Farm inputs", totalRaisedUsd: 194000000, lastRoundStage: "Series E", lastRoundDate: "2025-03", leadInvestors: ["Temasek"], website: "dehaat.com" }],
    rounds: [],
    traffic: [],
  };
  const promptFor = async (tool: string, extra: Record<string, unknown>) => {
    calls = [];
    world = { gateway: [{ status: 200, body: { choices: [{ message: { content: "# Result\n\nDone." } }] } }], gemini: [geminiNoQuota], signedIn: true };
    await served.handler!(
      new Request("https://fn.test/flagship-app", {
        method: "POST",
        headers: { Authorization: "Bearer user-token", "Content-Type": "application/json" },
        body: JSON.stringify({ tool_id: tool, action: "final", request_id: `req-live-${tool}`, inputs: { "Product and who pays for it": "Soil tests for farmers" }, ...extra }),
      }),
    );
    return JSON.stringify(calls.filter((c) => c.url.includes("ai.gateway.lovable.dev")).map((c) => c.body));
  };
  const sized = await promptFor("market-sizing-lab", { live_data: live });
  check("12a Market Sizing Lab: live rows in the prompt, with the live-data tag", sized.includes("LIVE DATA, fetched on") && sized.includes("(live data: India Funding,") && sized.includes("DeHaat") && sized.includes("US$194.0M"), sized.slice(0, 300));
  const deck = await promptFor("pitch-deck-builder", { live_data: live });
  check("12b Pitch Deck Builder: live rows in the prompt", deck.includes("LIVE DATA, fetched on") && deck.includes("DeHaat"));
  const other = await promptFor("franchise-readiness-check", { live_data: live });
  check("12c another app: live_data ignored", other.length > 2 && !other.includes("LIVE DATA") && !other.includes("DeHaat"), other.slice(0, 200));
  const stale = await promptFor("market-sizing-lab", { live_data: { ...live, fetchedAt: "2020-01-01T00:00:00Z" } });
  check("12d stale live data ignored", stale.length > 2 && !stale.includes("LIVE DATA"));


  // 13. Dec 22, 2026 retest fixes, on the real handler with a scripted model.
  const say = (content: string): Answer => ({ status: 200, body: { choices: [{ message: { content } }] } });
  const post = async (body: Record<string, unknown>, gateway: Answer[]) => {
    calls = [];
    world = { gateway, gemini: [geminiNoQuota], signedIn: true };
    const res = await served.handler!(
      new Request("https://fn.test/flagship-app", {
        method: "POST",
        headers: { Authorization: "Bearer user-token", "Content-Type": "application/json" },
        body: JSON.stringify({ request_id: `req-${Math.random()}`, ...body }),
      }),
    );
    const gw = calls.filter((c) => c.url.includes("ai.gateway.lovable.dev")).map((c) => c.body as Record<string, unknown>);
    const data = await res.json();
    const completes = calls.filter((c) => c.url.includes("complete_tool_run")).map((c) => (c.body as { _success: boolean })._success);
    return { res, data, gw, completes };
  };
  // B060 / B069: interview questions with room to finish, and a cut-off reply asked again.
  let q = await post({ tool_id: "sales-playbook-builder", action: "next", inputs: { Business: "CloudBooks" }, messages: [] }, [say("Maharashtra and Gujarat CA firms, got it. Who"), say("Got it, CA firms in Maharashtra and Gujarat. Who signs off on buying software at a typical firm?")]);
  check("13a cut-off question asked again, complete one returned", q.res.status === 200 && q.data.output.endsWith("?") && q.gw.length === 2, { data: q.data, n: q.gw.length });
  check("13b interview question has room (maxTokens 1500)", q.gw[0]?.max_tokens === 1500, q.gw[0]?.max_tokens);
  check("13c a bare title is not a question", !looksLikeQuestion("Selling accounting software to CA firms with your team of six") && looksLikeQuestion("Which cities do your six reps cover?"));
  // B021 / B051 / B053: today's date in the prompt.
  check("13d today's date line names the year", /Today's date: .*2026/.test(todayLine(new Date("2026-12-22T09:00:00Z"))), todayLine(new Date("2026-12-22T09:00:00Z")));
  // B042: a result with figure placeholders is rewritten once; the clean one is returned.
  const dirty = "# Market size\n\n| Layer | Value |\n|---|---|\n| TAM | Rs 2,160 crore |\n| SAM | [Insert SAM Revenue, e.g., Rs 216 crore] |\n| SOM | [Insert SOM Revenue] |";
  const clean = "# Market size\n\n| Layer | Value |\n|---|---|\n| TAM | Rs 2,160 crore |\n| SAM | Rs 216 crore |\n| SOM | Rs 21.6 crore |";
  let f = await post({ tool_id: "market-sizing-lab", action: "final", inputs: { "Product and who pays for it": "Billing app for kirana stores" } }, [say(dirty), say(clean)]);
  check("13e placeholders -> one rewrite, clean result returned", f.res.status === 200 && f.data.output === clean && f.gw.length === 2, { out: f.data.output, n: f.gw.length });
  check("13f final prompt carries today's date", JSON.stringify(f.gw[0]).includes("Today's date:"));
  check("13g rewrite request names the placeholders", JSON.stringify(f.gw[1]).includes("[Insert SAM Revenue"));
  // B034: a budget whose lines don't add up to its Total is rewritten.
  const badBudget = "# Plan\n\n| Line | Amount (Rs) |\n|---|---|\n| Manufacturing | 5,000,000 |\n| Marketing | 400,000 |\n| Website | 50,000 |\n| Content | 150,000 |\n| Reserve | 300,000 |\n| **Total** | **1,500,000** |";
  const goodBudget = badBudget.replace("5,000,000", "600,000");
  f = await post({ tool_id: "d2c-brand-launch-planner", action: "final", inputs: { Brand: "Pahadi Crunch" } }, [say(badBudget), say(goodBudget)]);
  check("13h wrong Total -> rewrite kept", f.data.output === goodBudget, f.data.output);
  // A rewrite that is no better is not kept, and the first result still comes back (charged once).
  f = await post({ tool_id: "d2c-brand-launch-planner", action: "final", inputs: { Brand: "Pahadi Crunch" } }, [say(badBudget), say(badBudget)]);
  const completes = calls.filter((c) => c.url.includes("complete_tool_run")).map((c) => (c.body as { _success: boolean })._success);
  check("13i no better rewrite -> first result, charged once", f.res.status === 200 && f.data.output === badBudget && completes.length === 1 && completes[0] === true, { completes });
  // A clean result costs one model call only.
  f = await post({ tool_id: "d2c-brand-launch-planner", action: "final", inputs: { Brand: "Pahadi Crunch" } }, [say(goodBudget)]);
  check("13j clean result -> no extra call", f.gw.length === 1, f.gw.length);
  // B009 / B076: stray double backticks and broken digit grouping tidied.
  f = await post({ tool_id: "seo-audit-and-fix-plan", action: "final", inputs: { Website: "sharmadental.in" } }, [say("# SEO\n\nHome ``https://sharmadental.in/`` and EBITDA ₹52,00000.")]);
  check("13k result tidied", f.data.output === "# SEO\n\nHome `https://sharmadental.in/` and EBITDA ₹52,00,000.", f.data.output);
  // B049: a book cover option asks for its shape; B063: picture ideas carry the product and the shape.
  let v = await post({ tool_id: "book-cover-designer", action: "variant", variant: "minimal", inputs: { Title: "The Last Train to Shimla" } }, [okGateway]);
  check("13l book cover -> 2:3 asked and returned", v.data.aspect === "2:3" && JSON.stringify(v.gw[0]).includes("portrait 2:3 frame"), { aspect: v.data.aspect });
  v = await post({ tool_id: "book-cover-designer", action: "variant", variant: "banner", inputs: { Title: "The Last Train to Shimla" } }, [okGateway]);
  check("13m launch banner -> 16:9", v.data.aspect === "16:9", v.data.aspect);
  v = await post({ tool_id: "a-plus-content-builder", action: "image", prompt: "Wide top banner with the product", subject: "SleepWell memory foam pillow, Rs 999" }, [okGateway]);
  const imgPrompt = JSON.stringify(v.gw[0]);
  check("13n picture prompt names the product and a wide frame", imgPrompt.includes("SleepWell memory foam pillow") && imgPrompt.includes("16:9") && v.data.aspect === "16:9", imgPrompt.slice(0, 300));
  check("13o shape words", aspectOfLook("Vertical 2:3 cover") === "2:3" && aspectOfLook("A wide social media launch banner") === "16:9" && aspectOfLook("A photo of the product") === undefined);
  // B058: coach opening has room to finish.
  const coach = await post({ tool_id: "salary-negotiation-coach", action: "start", inputs: { Role: "Senior Data Engineer" } }, [say("Hello! Here is the plan for today. What is your first ask?")]);
  check("13p coach opening maxTokens 2000", coach.gw[0]?.max_tokens === 2000, coach.gw[0]?.max_tokens);
  // B039 / B074 / B077 and B005: the platform name and invented terms are ruled out in every prompt.
  check("13q no platform name as the customer's context", !/customer of EZYOURLIFE/.test(FLAGSHIP_STYLE) && /never mention the app or platform/i.test(FLAGSHIP_STYLE) && /Never mention the app or platform/.test(COMMON_RULES));
  check("13r placeholders only for what only the customer knows", /never use one for a figure, a date or a computed value/.test(FLAGSHIP_STYLE));
  // Output guard units.
  check("13s figure placeholders", figurePlaceholders("[Current Date] [Name] [₹1.38 Cr] [Company Name] - [x] done").join("|") === "[Current Date]|[₹1.38 Cr]");
  check("13t table totals", tableTotalProblems("| A | B |\n|---|---|\n| x | 10 |\n| y | 20 |\n| Total | 40 |").length === 1 && tableTotalProblems("| A | B |\n|---|---|\n| x | 10 |\n| y | 20 |\n| Total | 30 |").length === 0);
  check("13u digit grouping", fixDigitGrouping("10,08,16,44 and 11,89,63,40 and 2,160 and 9,517,072") === "1,00,81,644 and 1,18,96,340 and 2,160 and 9,517,072");
  check("13v tidyResult keeps code blocks", tidyResult("```\n``x``\n```") === "```\n``x``\n```");
  check("13w resultProblems empty on clean text", resultProblems(clean).length === 0);
  // B011: social post kept inside its limit, hashtags dropped first, never mid-word.
  const long = "Sharma Sweets in Indore launches sugar-free kaju katli for Diwali! Rs 450 per 500 g, made with real cashews and no added sugar. Order on WhatsApp today and get it delivered across Indore before the festival rush begins. Taste the tradition, guilt-free. #Diwali #SugarFree #Indore #KajuKatli #mithai";
  const fit = fitToLimit(long, 280);
  check("13x post fits 280, last hashtags dropped first, text kept whole", charCount(long) > 280 && charCount(fit) <= 280 && !fit.includes("#mithai") && fit.startsWith(long.split(" #")[0]), { len: charCount(fit), fit });
  check("13x2 no hashtags to drop -> ends on a whole sentence or word", (() => { const t = fitToLimit("word ".repeat(80).trim(), 50); return charCount(t) <= 50 && /word…$/.test(t); })());
  check("13y short post unchanged", fitToLimit("Hello Indore! #Diwali", 280) === "Hello Indore! #Diwali");

  // Dec 27 2026 re-test: the 90-Day Marketing Plan's Actual columns came back holding the targets.
  const card = (a: string, b: string) => `# Plan\n\n## Funnel and targets\n\n| Metric | Target | Actual at this budget | Variance |\n|---|---|---|---|\n| Sales | 1,800 | 1,196 | 604 |\n\n## Weekly scorecard to track\n\n| Metric | Weekly target | Actual (Week 1) | Actual (Week 2) | Variance |\n|---|---|---|---|---|\n| Reach | 57,692 |${a}|${a}|${b}|\n| Sales | 92 |${a}|${a}|${b}|`;
  f = await post({ tool_id: "90-day-marketing-plan", action: "final", inputs: { Business: "Chai Kettle" } }, [say(card(" 57,692 ", " 0 "))]);
  check("18a Actual and variance cells emptied, targets and funnel kept", f.data.output === card("  ", "  "), f.data.output);
  const prompt90 = JSON.stringify(f.gw[0]);
  check("18b plan prompt: empty Actual, no invented ratings, in-season content", ["leave every cell under an Actual or variance column empty", "Never write a rating, review", "no monsoon content in a January to March plan"].every((x) => prompt90.includes(x)));
  f = await post({ tool_id: "90-day-marketing-plan", action: "section", section: "Weekly scorecard to track", previous: "# Plan" }, [say("## Weekly scorecard to track\n\n| Metric | Target | Actual |\n|---|---|---|\n| Leads | 231 | 231 |")]);
  check("18c redone section emptied too", f.data.output.endsWith("| Leads | 231 |  |"), f.data.output);
  check("18d Actual rows with weeks across the top", emptyActualColumns("| Metric | Row | W1 | W2 |\n|---|---|---|---|\n| Reach | Target | 5 | 5 |\n| Reach | Actual | 5 | 5 |\n| Reach | Variance | 0 | 0 |") === "| Metric | Row | W1 | W2 |\n|---|---|---|---|\n| Reach | Target | 5 | 5 |\n| Reach | Actual |  |  |\n| Reach | Variance |  |  |");
  const untouched = "| Metric | Actual today | Goal |\n|---|---|---|\n| Followers | 4,000 | 6,000 |\n\n| Line | Figure |\n|---|---|\n| Target | 600 |\n| Variance | 201 |";
  check("18e today's figures and a plain variance row kept", emptyActualColumns(untouched) === untouched, emptyActualColumns(untouched));
  f = await post({ tool_id: "a-plus-content-builder", action: "final", inputs: { Brand: "Rangrez" } }, [say("# A+\n\nWill it fade? [colour-fastness test result]")]);
  check("18f A+ worries: given facts only, blank kept without a rewrite", JSON.stringify(f.gw[0]).includes("Answer each buyer worry only with facts") && f.gw.length === 1 && f.data.output.includes("[colour-fastness test result]"), f.data.output);
  f = await post({ tool_id: "account-based-outreach-studio", action: "final", inputs: { "Your company": "ColdTrack" }, context: "News: new plant" }, [say("# Outreach\n\nHello, my name is [your name] from ColdTrack.")]);
  check("18g outreach: given claims only, [your name] kept", ["Never add a feature, benefit", "write [your name] wherever"].every((x) => JSON.stringify(f.gw[0]).includes(x)) && f.data.output.includes("[your name]"), f.data.output);

  // ---- Batch 4 of the dev-site bug report (Dec 27 2026) ----
  // Child Education Fund Planner: the figures are given to the model, and ₹9,436 with a surplus is sent back.
  const eduInputs = { "Child's name (optional) and age": "Aarav, 6", "Likely course": "Engineering (India)", "Cost of that course today (₹), if known": "1800000", "Saved for this so far (₹)": "200000", "Can save per month (₹)": "10000", "Yearly school fees now (₹)": "120000" };
  const fundPlan = (needed: string, last: string) => `# Plan\n\nFuture cost ₹45,32,706.\n\n| Item | Amount |\n|---|---|\n| Monthly Saving Needed | ${needed} |\n| ${last} |`;
  f = await post({ tool_id: "child-education-fund-planner", action: "final", inputs: eduInputs }, [say(fundPlan("₹9,436", "Surplus | ₹564 a month")), say(fundPlan("₹11,764", "Shortfall | ₹1,764 a month"))]);
  check("19a education fund: worked-out figures in the prompt", ["Monthly Saving Needed: ₹11,764", "shortfall of ₹1,764 a month", "never \\\"pre-retirement"].every((x) => JSON.stringify(f.gw[0]).includes(x)), JSON.stringify(f.gw[0]).slice(-900));
  check("19b education fund: a wrong saving is sent back once and the right one returned, charged once", f.gw.length === 2 && f.data.output.includes("₹11,764") && f.completes.length === 1 && f.completes[0] === true, { n: f.gw.length, out: f.data.output });
  f = await post({ tool_id: "child-education-fund-planner", action: "final", inputs: eduInputs, previous: "# Plan", instruction: "What if I save ₹15,000 a month?" }, [say(fundPlan("₹11,764", "Surplus | ₹3,236 a month"))]);
  check("19c education fund: a new amount in a change request is not fought", f.gw.length === 1 && JSON.stringify(f.gw[0]).includes("alters one of these figures"), f.gw.length);
  f = await post({ tool_id: "business-valuation-estimator", action: "final", inputs: { "Last year revenue (₹)": "38000000", "Last year net profit or EBITDA (₹)": "5200000", "Expected yearly growth (%)": "18" } }, [say("# Valuation\n\nAdjusted value: ₹4.16 crore")]);
  check("19d valuation: figures in the prompt, an unexplained adjusted value sent back", JSON.stringify(f.gw[0]).includes("₹2,60,00,000 (₹2.60 crore)") && f.gw.length === 2 && JSON.stringify(f.gw[1]).includes("no working"), JSON.stringify(f.gw[1] ?? f.gw[0]).slice(-700));
  f = await post({ tool_id: "compliance-calendar-builder", action: "final", inputs: { "Business type": "Private limited company", "Registrations you have": "GST (monthly), TDS deductor (TAN)" } }, [say("# Calendar\n\nGSTR-1 every month")]);
  check("19e compliance: missing filings named in the redo", f.gw.length === 2 && ["GSTR-9", "TDS return for Q4", "AOC-4"].every((x) => JSON.stringify(f.gw[1]).includes(x)), f.gw.length);
  // Batch 5 (Dec 29 2026): debt payoff worked out in code reaches the prompt; a health score that disagrees is sent back.
  f = await post({ tool_id: "debt-freedom-planner", action: "final", inputs: { "Each debt: name, balance, interest rate, minimum payment": "Credit card: ₹60,000, 36%, min ₹3,000\nPersonal loan: ₹1,20,000, 12%, EMI ₹4,000", "Extra you can pay each month beyond minimums (₹)": "3000" } }, [say("# Plan")]);
  check("21a debt plan: payoff months and interest in the prompt", ["Credit card cleared in month 13", "₹29,158", "Use these figures exactly"].every((x) => JSON.stringify(f.gw[0]).includes(x)), JSON.stringify(f.gw[0]).slice(-1500));
  f = await post({ tool_id: "financial-health-check-up", action: "final", inputs: { "Take-home per month (₹)": "90000", "Saved or invested per month (₹)": "12000", "Emergency fund covers": "Nothing" } }, [say("# Check-up\n\nScore: 70/100"), say("# Check-up\n\nScore: 25/100")]);
  check("21b health check: a wrong total is sent back once", f.gw.length === 2 && JSON.stringify(f.gw[1]).includes("out of 100 everywhere"), f.gw.length);
  // Retest Dec 29 (F070-R, F102-R): both apps said "The AI is busy" live. With a normal model answer they return it.
  f = await post({ tool_id: "career-switch-planner", action: "final", inputs: { "Current role and field": "Mechanical design engineer", "Target field or role": "Data analyst", Experience: "4–7 years", "Learning time per week": "10–20 hours", "Your skills and achievements": "AutoCAD, Excel modelling", "Budget for courses (₹)": "40000", "Salary you need at minimum": "₹9 lakh" } }, [say("# Plan\n\nHeadline: Engineer with [years] years")]);
  check("22a career switch: a normal answer comes back, one call", f.res.status === 200 && f.gw.length === 1, { status: f.res.status, n: f.gw.length });
  f = await post({ tool_id: "freelancer-money-studio", action: "final", inputs: { "Income in the last 6–12 months (per month)": "Apr 80k, May 1.4L, Jun 30k", "What you do": "UI designer", "Personal spending per month (₹)": "55000", "Work costs per month (₹)": "8000", "Savings now (₹)": "120000" } }, [say("# Plan\n\nSalary ₹52,083")]);
  check("22b freelancer: a normal answer comes back with the code figures in the prompt", f.res.status === 200 && JSON.stringify(f.gw[0]).includes("the salary IS the personal bucket"), { status: f.res.status });
  const blank: Answer = { status: 200, body: { choices: [{ message: { content: "" }, finish_reason: "RECITATION" }] } };
  f = await post({ tool_id: "freelancer-money-studio", action: "final", inputs: { "Income in the last 6–12 months (per month)": "80k, 90k", "Personal spending per month (₹)": "55000" } }, [blank, say("# Plan\n\nDone")]);
  check("22c an empty answer is asked for once more in other words and the result returned", f.res.status === 200 && f.gw.length === 2 && JSON.stringify(f.gw[1]).includes("came back empty") && f.data.output === "# Plan\n\nDone", { status: f.res.status, n: f.gw.length, data: f.data });
  f = await post({ tool_id: "freelancer-money-studio", action: "final", inputs: { "Income in the last 6–12 months (per month)": "80k, 90k", "Personal spending per month (₹)": "55000" } }, [blank, blank]);
  check("22d two empty answers (RECITATION) -> \"can't work from this text\", not \"busy\", not charged", f.res.status === 422 && /can't work from this text/.test(String(f.data.error)) && !f.completes.includes(true), { status: f.res.status, data: f.data });
  f = await post({ tool_id: "carousel-studio", action: "final", inputs: { Topic: "GST" } }, [say("# Pack\n\nLate fee is ₹50 a day [check]")]);
  check("19f carousel: 7 to 10 slides asked for, [check] never printed", JSON.stringify(f.gw[0]).includes("Every carousel has 7 to 10 slides") && f.data.output === "# Pack\n\nLate fee is ₹50 a day", f.data.output);
  f = await post({ tool_id: "consumer-complaint-builder", action: "final", inputs: { Story: "Laptop broken" } }, [say("# Complaint\n\nI emailed you on [date].")]);
  check("19g consumer complaint: [date] stays a blank", f.gw.length === 1 && f.data.output.includes("[date]"), f.data.output);
  f = await post({ tool_id: "seo-audit-and-fix-plan", action: "final", inputs: { Website: "sharmadental.in" } }, [say("# Plan\n\n$\\text{EMI} = 5 \\times 2$")]);
  check("19h LaTeX taken out of a result", f.data.output === "# Plan\n\nEMI = 5 × 2", f.data.output);

  // Coaches: the session's numbers, and replies that never come.
  const begin = async (id: string) => (await post({ tool_id: id, action: "start", inputs: { Level: "SDE-1" } }, [say("Hello! Here is your first problem. What is your approach?")])).data.ticket as string;
  const empty: Answer = { status: 200, body: { choices: [{ message: { content: "" }, finish_reason: "RECITATION" }] } };
  coachTurns = 0;
  let ticket = await begin("coding-interview-coach");
  const talk = [{ role: "assistant", content: "Hello!" }, { role: "user", content: "Here is my code:\n```python\nprint(1)\n```" }];
  f = await post({ tool_id: "coding-interview-coach", action: "turn", ticket, messages: talk }, [empty, say("Good start. Time is $O(n \\log n)$. What about an empty list?")]);
  check("20a coding coach: an empty reply is asked for again another way, code block kept", f.res.status === 200 && f.gw.length === 2 && JSON.stringify(f.gw[1]).includes("never repeat published text") && JSON.stringify(f.gw[1]).includes("```python") && f.data.output === "Good start. Time is O(n log n). What about an empty list?", { status: f.res.status, n: f.gw.length, data: f.data });
  check("20b a reply that arrived uses one turn", coachTurns === 1, coachTurns);
  f = await post({ tool_id: "coding-interview-coach", action: "turn", ticket, messages: talk }, [empty]);
  check("20c no reply at all -> an error, and no turn used up", f.res.status >= 422 && f.gw.length >= 2 && coachTurns === 1 && !/busy/i.test(String(f.data.error)), { status: f.res.status, coachTurns, error: f.data.error });
  f = await post({ tool_id: "coding-interview-coach", action: "turn", ticket, messages: talk }, [gatewayBusy(30)]);
  check("20d busy is said at once, not asked again", f.res.status === 429 && f.gw.length === 1 && coachTurns === 1, { status: f.res.status, n: f.gw.length });
  coachTurns = 20;
  f = await post({ tool_id: "coding-interview-coach", action: "turn", ticket, messages: talk }, [say("Hi")]);
  check("20e a full session is refused before any model call", f.res.status === 409 && f.gw.length === 0, { status: f.res.status, n: f.gw.length });
  f = await post({ tool_id: "coding-interview-coach", action: "wrap", ticket, messages: talk.slice(0, 1) }, [say("# Report\n\nNot scored: no answers were given")]);
  check("20f finishing with no answers gives a plan and scores nothing", f.res.status === 200 && JSON.stringify(f.gw[0]).includes("The customer gave no answers in this session"), f.data);
  f = await post({ tool_id: "coding-interview-coach", action: "wrap", ticket, messages: talk }, [say("# Report\n\n```python\nif node.left: queue.append(node.val)\n```")]);
  check("20g a normal session's summary is asked for as before", f.res.status === 200 && !JSON.stringify(f.gw[0]).includes("gave no answers"), f.data);
  // Batch 4 follow-up (Dec 29 2026): one short reply was credited with a whole approach, and the sample
  // traversal pushed node.val instead of the child.
  check("20g2 summary reviews only the candidate's own lines, unanswered is Not attempted", ["Review only what the Customer lines", "Not attempted", "Check every sample solution"].every((x) => JSON.stringify(f.gw[0]).includes(x)), JSON.stringify(f.gw[0]).slice(-900));
  check("20g3 a traversal that queues the value gets the child", f.data.output.includes("queue.append(node.left)") && !f.data.output.includes("node.val"), f.data.output);
  f = await post({ tool_id: "coding-interview-coach", action: "wrap", ticket, messages: [] }, [say("# Report")]);
  check("20h nothing at all to sum up is still refused", f.res.status === 400, f.res.status);
  coachTurns = 0;
  f = await post({ tool_id: "case-interview-coach", action: "start", inputs: { "Case type": "Profitability" } }, [say("Hello! Case data… What would you ask first?")]);
  check("20i case coach fixes its numbers in the first reply and keeps them", ["fix them in a small table called Case data", "Never change a number already given"].every((x) => JSON.stringify(f.gw[0]).includes(x)));
  ticket = f.data.ticket;
  f = await post({ tool_id: "case-interview-coach", action: "wrap", ticket, messages: talk }, [say("# Scorecard")]);
  check("20j scorecard doesn't mark the candidate down for the coach's figures", JSON.stringify(f.gw[0]).includes("say that the coach's figure was wrong"));
  check("20k scorecard claims no error in figures that agree, and splits a cost change into unit cost and volume", ["Never report an error, contradiction or typo in the coach's own figures", "₹30 lakh from volume"].every((x) => JSON.stringify(f.gw[0]).includes(x)));

  // Batch 7 (Dec 31 2026).
  const newsIn = { Topic: "Indian startup funding news decoded", Reader: "Founders" };
  const kit = (issue: string) => say(`# Kit\n\n## First issue in full\n\n${issue}\n\n## Growth plan to 1,000 subscribers\n\nGrow 10% a week.`);
  f = await post({ tool_id: "newsletter-engine", action: "final", inputs: newsIn }, [kit("[Startup name] raised [₹ amount] in a [round].")]);
  check("24a newsletter: [₹ amount] is kept, not sent back as unfinished", f.gw.length === 1 && f.data.output.includes("[₹ amount]"), { n: f.gw.length, out: f.data.output });
  f = await post({ tool_id: "newsletter-engine", action: "final", inputs: newsIn }, [kit("Acme raised ₹83 crore; volume fell -15%."), kit("[Startup name] raised [₹ amount]; volume changed [x%].")]);
  check("24b newsletter: invented figures get one rewrite, and it is kept", f.gw.length === 2 && JSON.stringify(f.gw[1]).includes("₹83 crore") && f.data.output.includes("[₹ amount]") && f.completes.filter(Boolean).length === 1, { n: f.gw.length, out: f.data.output });
  f = await post({ tool_id: "newsletter-engine", action: "section", section: "First issue in full", previous: "# Kit\n\n## First issue in full\n\nx" }, [say("## First issue in full\n\n[Startup name]")]);
  check("24c a section made again gets the app's own rules", JSON.stringify(f.gw[0]).includes("never invent news"), JSON.stringify(f.gw[0]).slice(0, 400));
  const lifeIn = { "Your age": "35–44", "Take-home income per month (₹)": "145000", "Insurance: life cover, health cover": "Employer health cover ₹5 lakh, term plan ₹50 lakh", "Goals with year and today's cost": "Retire at 58 with ₹70k/month today's money" };
  f = await post({ tool_id: "financial-life-planner", action: "final", inputs: lifeIn }, [say("# Plan\n\n## Insurance check\n\nNeeded ₹3,13,20,000. Cover now ₹50,000,000 (₹50 lakh). Gap ₹2,63,20,000.")]);
  check("24d life planner: cover printed as ₹50,00,000 (₹50 lakh)", f.gw.length === 1 && f.data.output.includes("₹50,00,000 (₹50 lakh)") && JSON.stringify(f.gw[0]).includes("₹3,13,20,000 needed"), f.data.output);

  coachTurns = 0;
  ticket = await begin("mock-interview-coach");
  const mockTalk = [{ role: "assistant", content: "Tell me about a time you disagreed with your manager. What happened?" }, { role: "user", content: "I usually just talk to them." }];
  const report = (a: string) => say(`# Report\n\n## Model answers for the weakest three\n\n### 1. A time you disagreed with your manager\n\n${a}\n\n## Prep sheet\n\n- Practise`);
  f = await post({ tool_id: "mock-interview-coach", action: "wrap", ticket, messages: mockTalk }, [report("In my last role I disagreed with my manager about a launch. We ran a test and I won."), report("In [the situation], [who disagreed] wanted something else. I [what you did], and [result].")]);
  check("24e mock interview: a made-up story is sent back for a STAR template", f.gw.length === 2 && JSON.stringify(f.gw[0]).includes("STAR template with blanks") && f.data.output.includes("[the situation]") && !f.data.output.includes("I won"), { n: f.gw.length, out: f.data.output });
  ticket = await begin("investor-q-a-rehearsal");
  f = await post({ tool_id: "investor-q-a-rehearsal", action: "wrap", ticket, inputs: { "Short summary: problem, solution, traction, ask": "Our village operators test in 10 minutes for ₹150." }, messages: talk }, [say("# Report\n\n- **Cost per test:** ₹150")]);
  check("24f investor prep sheet: the ₹150 is a price", f.data.output.includes("**Price per test:** ₹150"), f.data.output);

  // List of Jan 1 2027. B7-06: the square poster asks for a square; B7-12: the staging style stays out of "Decluttered".
  v = await post({ tool_id: "poster-and-flyer-studio", action: "variant", variant: "square", inputs: { Headline: "Grand Opening" } }, [okGateway]);
  check("25a square poster -> 1:1", v.data.aspect === "1:1" && JSON.stringify(v.gw[0]).includes("square 1:1 frame"), v.data.aspect);
  check("25b poster shapes", aspectOfLook("A square social media poster") === "1:1" && aspectOfLook("A portrait A4 poster") === "3:4" && aspectOfLook("A tall 9:16 story poster") === "9:16" && aspectOfLook("A wide horizontal shop banner") === "16:9");
  v = await post({ tool_id: "property-photo-enhancer", action: "variant", variant: "declutter", inputs: { Space: "Hall", "Staging style": "Premium" } }, [okGateway]);
  const staged = await post({ tool_id: "property-photo-enhancer", action: "variant", variant: "staged", inputs: { Space: "Hall", "Staging style": "Premium" } }, [okGateway]);
  check("25c staging style only for the staged picture", !JSON.stringify(v.gw[0]).includes("Premium") && JSON.stringify(v.gw[0]).includes("Hall") && JSON.stringify(staged.gw[0]).includes("Premium"), JSON.stringify(v.gw[0]).slice(0, 300));
  // B7-16: the worked-out figures reach the prompt, and a report without them is sent back once.
  const retire = { "Current age": "41", "Retire at age": "58", "Monthly spending today that will continue after retiring (₹)": "65000", "Retirement savings now (₹)": "2400000", "Saving towards retirement each month (₹)": "30000" };
  f = await post({ tool_id: "retirement-readiness-studio", action: "final", inputs: retire }, [say("# Report\n\nSIP grows to ₹3,97,52,675."), say("# Report\n\n₹1,82,71,386 + ₹1,98,39,233 = ₹3,81,10,619")]);
  check("25d retirement: facts sent, wrong sums redone", f.gw.length === 2 && JSON.stringify(f.gw[0]).includes("₹3,81,10,619") && JSON.stringify(f.gw[1]).includes("₹1,98,39,233") && f.data.output.includes("₹3,81,10,619"), { n: f.gw.length, out: f.data.output });
  // B7-14: nothing is filed yet, so the kit keeps its blanks and is not sent back for them.
  f = await post({ tool_id: "rti-application-studio", action: "final", inputs: { Government: "State" } }, [say("# Pack\n\n## Tracking sheet\n\n| Step | Date | Status |\n|---|---|---|\n| File RTI | 1 January 2027 | Completed |")]);
  check("25e rti: blanks and Pending, one call", f.gw.length === 1 && f.data.output.includes("| File RTI | [date] | Pending |"), { n: f.gw.length, out: f.data.output });
  ticket = await begin("mock-interview-coach");
  f = await post({ tool_id: "mock-interview-coach", action: "wrap", ticket, inputs: { Role: "PM" }, messages: talk }, [say("# Report\n\n| Question | Score | Missing |\n|---|---|---|\n| Why us | 0/10 | No answer given |")]);
  check("25f mock: Not attempted, not 0/10", f.data.output.includes("| Why us | Not attempted |"), f.data.output);

  console.error = quiet;
  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) process.exit(1);
}

main().catch((e) => {
  console.error = quiet;
  console.error(e);
  process.exit(1);
});
