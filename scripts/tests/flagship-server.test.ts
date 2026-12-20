// Server tests for flagship-app: runs the real handler (billing included) under Node with every
// outside call (sign-in, credit RPCs, image providers) answered by a stub.
// Run: npm run test:server
import { served } from "./denoShim";
import "../../supabase/functions/flagship-app/index.ts";
import { imageVerdict, readRefusal, waitText } from "../../supabase/functions/_shared/providerBusy.ts";
import { chat, image, ModelError } from "../../supabase/functions/_shared/llm.ts";
import { callErrorData } from "../../src/lib/callErrors";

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
  gemini: Answer[]; // one answer per Gemini call, in order (last one repeats)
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
  if (url.includes("ai.gateway.lovable.dev")) return respond({ status: 500, body: "the Lovable gateway must never be called" });
  if (url.includes("generativelanguage.googleapis.com")) return respond(next(world.gemini));
  return respond({ status: 200, body: {} });
}) as typeof fetch;

// LOVABLE_API_KEY is still set in the test environment (denoShim) to prove it is ignored.
const okGemini: Answer = { status: 200, body: { candidates: [{ content: { parts: [{ inlineData: { mimeType: "image/png", data: IMG.split(",")[1] } }] } }] } };
const okGeminiText: Answer = { status: 200, body: { candidates: [{ content: { parts: [{ text: "Hello" }] } }] } };
const geminiBusy = (secs: number): Answer => ({
  status: 429,
  body: { error: { code: 429, status: "RESOURCE_EXHAUSTED", message: "Resource has been exhausted.", details: [{ "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: `${secs}s` }] } },
});
const gatewayCalls = () => calls.filter((c) => c.url.includes("ai.gateway.lovable.dev")).length;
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

  // 1. Our Gemini key is busy and asks for 40 seconds.
  world = { gemini: [geminiBusy(40)], signedIn: true };
  let r = await callImage();
  check("1a busy key -> 429", r.res.status === 429, r.res.status);
  check("1b message says when to try again", /try again in about 40 seconds/.test(r.data.error), r.data.error);
  check("1c message says not charged", /not charged/i.test(r.data.error), r.data.error);
  check("1d retry_after returned (40)", r.data.retry_after === 40, r.data);
  check("1e Retry-After header set", r.res.headers.get("retry-after") === "40", r.res.headers.get("retry-after"));
  check("1f run closed as failed, never charged", r.completes.length === 1 && r.completes[0] === false, r.completes);
  check("1g the Lovable gateway is never called", gatewayCalls() === 0, calls.map((c) => c.url));

  // 2. Keys with no image quota (limit: 0): not "busy", an honest "not available".
  world = { gemini: [geminiNoQuota], signedIn: true };
  r = await callImage();
  check("2a no-quota keys -> 503 not available", r.res.status === 503 && /not available right now/.test(r.data.error), r.data);
  check("2b no charge", r.completes.every((x) => x === false), r.completes);

  // 3. Short wait: retried once after the wait, then succeeds and is charged once.
  world = { gemini: [geminiBusy(1), okGemini], signedIn: true };
  r = await callImage();
  check("3a short wait retried -> picture made", r.res.status === 200 && r.data.output === IMG, r.data);
  check("3b charged exactly once", r.completes.length === 1 && r.completes[0] === true, r.completes);

  // 4. Daily quota on the only key.
  world = { gemini: [geminiDaily], signedIn: true };
  r = await callImage();
  check("4a daily limit -> try again tomorrow", r.res.status === 429 && /tomorrow/.test(r.data.error), r.data);

  // 5. Google answers 500: a plain "try again in a minute", not a fake 429.
  world = { gemini: [{ status: 500, body: "oops" }], signedIn: true };
  r = await callImage();
  check("5a 500 -> 502", r.res.status === 502 && /try again in a minute/.test(r.data.error), r.data);
  check("5b no charge on 502", r.completes.every((x) => x === false), r.completes);

  // 6. Signed out: 401 before any work or charge.
  world = { gemini: [okGemini], signedIn: false };
  r = await callImage(false);
  const providerCalls = calls.filter((c) => c.url.includes("gateway") || c.url.includes("googleapis")).length;
  check("6a signed out -> 401", r.res.status === 401, r.res.status);
  check("6b signed out -> no AI call, no run", providerCalls === 0 && !calls.some((c) => c.url.includes("start_tool_run")), calls.map((c) => c.url));

  // 7. Success path on our own key is charged once.
  world = { gemini: [okGemini], signedIn: true };
  r = await callImage();
  check("7a picture made -> 200 + one charge", r.res.status === 200 && r.completes.length === 1 && r.completes[0] === true, r);
  check("7b no gateway call", gatewayCalls() === 0, calls.map((c) => c.url));

  // 8. Text answers (chat) get the same clear message, not the provider's raw error.
  world = { gemini: [geminiBusy(20)], signedIn: true };
  calls = [];
  try {
    await chat([{ role: "user", content: "hi" }]);
    check("8 chat busy throws", false);
  } catch (e) {
    const m = e instanceof ModelError ? e.message : String(e);
    check("8a chat busy -> clear message", e instanceof ModelError && e.status === 429 && /busy right now\. Please try again in about 20 seconds/.test(m), m);
    check("8b no raw provider text", !/RESOURCE_EXHAUSTED|Quota exceeded|AI request failed/.test(m), m);
  }
  check("8c chat uses 3.5 Flash-Lite by default, never the gateway", calls.some((c) => c.url.includes("gemini-3.5-flash-lite:generateContent")) && gatewayCalls() === 0, calls.map((c) => c.url));
  world = { gemini: [okGeminiText], signedIn: true };
  check("8d chat answers from our key", (await chat([{ role: "user", content: "hi" }])) === "Hello");

  // 9. Direct image() goes straight to our Gemini key.
  world = { gemini: [okGemini], signedIn: true };
  calls = [];
  const url = await image("x");
  check("9 image -> Gemini only", url === IMG && gatewayCalls() === 0 && calls.some((c) => c.url.includes("googleapis")), calls.map((c) => c.url));

  // 9b. A network error never writes the Gemini key into the logs.
  const logged: string[] = [];
  console.error = (...a: unknown[]) => void logged.push(a.map(String).join(" "));
  const realFetch = globalThis.fetch;
  world = { gemini: [geminiNoQuota], signedIn: true };
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const u = String(input);
    if (u.includes("googleapis")) throw new TypeError(`error sending request for url (${u})`);
    return realFetch(input, init);
  }) as typeof fetch;
  try { await image("x"); } catch { /* expected */ }
  globalThis.fetch = realFetch;
  console.error = () => undefined;
  check("9b key hidden in logs", logged.some((l) => l.includes("key=[hidden]")) && !logged.some((l) => l.includes("gemini-key-1")), logged);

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

  console.error = quiet;
  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) process.exit(1);
}

main().catch((e) => {
  console.error = quiet;
  console.error(e);
  process.exit(1);
});
