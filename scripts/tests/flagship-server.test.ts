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

  console.error = quiet;
  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) process.exit(1);
}

main().catch((e) => {
  console.error = quiet;
  console.error(e);
  process.exit(1);
});
