// Dec 24, 2026: NDA (tool-62), Rent Agreement (tool-60), OCR and StoryBook Creator all failed with "The AI couldn't
// answer just now" once gemini-2.5-flash-lite, then ai-app's default model, stopped answering on Dec 23. The default is
// now gemini-3.5-flash-lite (FALLBACK_LITE). This runs the real ai-app handler (billing included) for each of the four
// apps while the old Flash-Lite answers nowhere, and checks that each asks the newer Flash-Lite first (on the gateway,
// and on our own Gemini key when the gateway can't), never the old one, and is charged only for an answer.
// It also checks chat()'s fallback guard: an older Flash-Lite id that a key has no quota for ("limit: 0") still
// falls back to the newer one, as that is not a busy moment.
// Run: npm run test:server
import { served } from "./denoShim";
import "../../supabase/functions/ai-app/index.ts";
import { chat, FALLBACK_LITE } from "../../supabase/functions/_shared/llm.ts";

let failed = 0;
const check = (name: string, ok: boolean, detail?: unknown) => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`);
};
console.error = () => undefined;

const OLD = "google/gemini-2.5-flash-lite";
type Answer = { status: number; body: unknown; headers?: Record<string, string> };
const reply = (a: Answer) => new Response(JSON.stringify(a.body), { status: a.status, headers: { "content-type": "application/json", ...(a.headers ?? {}) } });
const gatewayText = (text: string): Answer => ({ status: 200, body: { choices: [{ message: { content: text } }] } });
const geminiText = (text: string): Answer => ({ status: 200, body: { candidates: [{ content: { parts: [{ text }] } }] } });
const notFound: Answer = { status: 404, body: { error: { code: 404, message: `models/${OLD.slice(7)} is not found for API version v1beta`, status: "NOT_FOUND" } } };
// What a key with no free quota for a model answers: a 429 that says "limit: 0" (it is not a busy moment).
const noQuota: Answer = {
  status: 429,
  body: { error: { code: 429, status: "RESOURCE_EXHAUSTED", message: `Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 0, model: ${OLD.slice(7)}` } },
};
const busy: Answer = { status: 429, body: { error: "rate limited" }, headers: { "retry-after": "30" } };
const outOfCredits: Answer = { status: 402, body: { error: "payment required" } };

/** Who answers what: by provider and by model (gateway ids, "google/..."). */
let world: { gateway: (model: string) => Answer; gemini: (model: string) => Answer };
let asked: string[] = [];
let charged: boolean[] = [];

globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  const body = (() => {
    try {
      return init?.body ? JSON.parse(String(init.body)) : null;
    } catch {
      return null;
    }
  })();
  if (url.endsWith("/auth/v1/user")) return reply({ status: 200, body: { id: "user-1" } });
  if (url.includes("/rest/v1/rpc/start_tool_run")) return reply({ status: 200, body: { ok: true, run_id: "run-1", credits_required: 6 } });
  if (url.includes("/rest/v1/rpc/complete_tool_run")) {
    charged.push(!!body?._success);
    return reply({ status: 200, body: { ok: true, charged: body?._success ? 6 : 0 } });
  }
  if (url.includes("/rest/v1/")) return reply({ status: 200, body: [] });
  if (url.includes("ai.gateway.lovable.dev")) {
    asked.push(`gateway ${body.model}`);
    return reply(world.gateway(body.model));
  }
  if (url.includes("generativelanguage.googleapis.com")) {
    const model = `google/${url.split("/models/")[1].split(":")[0]}`;
    asked.push(`gemini ${model}`);
    return reply(world.gemini(model));
  }
  return reply({ status: 200, body: {} });
}) as typeof fetch;

const run = async (body: Record<string, unknown>) => {
  asked = [];
  charged = [];
  const res = await served.handler!(new Request("https://fn.test/ai-app", { method: "POST", headers: { Authorization: "Bearer t" }, body: JSON.stringify(body) }));
  return { status: res.status, data: (await res.json()) as { ok?: boolean; output?: unknown; error?: string } };
};

const STORY = JSON.stringify({ title: "The Brave Little Diya", pages: [{ text: "Once upon a time…", illustration: "A small clay lamp on a windowsill" }] });
const IMG = "data:image/png;base64,iVBORw0KGgo=";
const apps: Array<{ name: string; body: Record<string, unknown>; answer: string; ok: (out: unknown) => boolean }> = [
  {
    name: "Rent Agreement (tool-60)",
    body: { tool_id: "tool-60", action: "generate", inputs: { Owner: "Suresh Verma", Tenant: "Anil Sharma", Property: "Shop 14, Indore", Rent: "25000" } },
    answer: "# Rent Agreement\n\nThis agreement is made between Suresh Verma and Anil Sharma.",
    ok: (out) => typeof out === "string" && out.includes("Rent Agreement"),
  },
  {
    name: "NDA (tool-62)",
    body: { tool_id: "tool-62", action: "generate", inputs: { "Disclosing party": "Kulkarni Softworks", "Receiving party": "Nilesh Kulkarni" } },
    answer: "# Non-Disclosure Agreement\n\nThe Receiving Party shall keep the information confidential.",
    ok: (out) => typeof out === "string" && out.includes("Non-Disclosure Agreement"),
  },
  {
    name: "OCR",
    body: { tool_id: "ocr", images: [IMG] },
    answer: "Invoice No. 42\nTotal ₹1,200",
    ok: (out) => out === "Invoice No. 42\nTotal ₹1,200",
  },
  {
    name: "StoryBook Creator",
    body: { tool_id: "storybook-creator", action: "generate", inputs: { Theme: "a brave little lamp", "Age group": "4–6 years", "Number of pages": "1" } },
    answer: STORY,
    ok: (out) => (out as { title?: string })?.title === "The Brave Little Diya",
  },
];

// The old Flash-Lite answers nowhere in every scenario: a run that still asked it would fail or show up in `asked`.
const scenarios: Array<{ name: string; gateway: (m: string, a: string) => Answer; gemini: (m: string, a: string) => Answer; want: string[] }> = [
  {
    name: "gateway answers",
    gateway: (m, a) => (m === FALLBACK_LITE ? gatewayText(a) : notFound),
    gemini: () => notFound,
    want: [`gateway ${FALLBACK_LITE}`],
  },
  {
    name: "gateway out of credits, our own Gemini key answers",
    gateway: () => outOfCredits,
    gemini: (m, a) => (m === FALLBACK_LITE ? geminiText(a) : noQuota),
    want: [`gateway ${FALLBACK_LITE}`, `gemini ${FALLBACK_LITE}`],
  },
];

for (const s of scenarios) {
  for (const app of apps) {
    world = { gateway: (m) => s.gateway(m, app.answer), gemini: (m) => s.gemini(m, app.answer) };
    const { status, data } = await run(app.body);
    const label = `${app.name}: ${s.name}`;
    check(`${label} -> answered`, status === 200 && data.ok === true && app.ok(data.output), { status, data, asked });
    check(`${label} -> asked ${FALLBACK_LITE} only`, JSON.stringify(asked) === JSON.stringify(s.want), asked);
    check(`${label} -> charged once, on success`, charged.length === 1 && charged[0] === true, charged);
  }
}

// A busy moment: the customer is told to wait, no other model is asked, and nothing is charged.
world = { gateway: () => busy, gemini: () => notFound };
for (const app of apps) {
  const { status, data } = await run(app.body);
  check(`${app.name}: busy -> busy message, not charged`,
    status === 429 && /busy/i.test(data.error ?? "") && asked.every((a) => a.endsWith(FALLBACK_LITE)) && charged.length === 1 && charged[0] === false,
    { status, data, asked, charged });
}

// chat()'s guard for an older Flash-Lite id passed in explicitly: our key's "limit: 0" for it is not "busy".
world = { gateway: (m) => (m === FALLBACK_LITE ? gatewayText("NDA text") : notFound), gemini: (m) => (m === FALLBACK_LITE ? geminiText("NDA text") : noQuota) };
asked = [];
const text = await chat([{ role: "user", content: "write an NDA" }], { model: OLD }).catch((e: Error) => `threw: ${e.message}`);
check("chat(): old Flash-Lite, key has no quota (limit: 0) -> newer Flash-Lite answers", text === "NDA text", { text, asked });
check("chat(): newer Flash-Lite asked once", asked.filter((a) => a.endsWith(FALLBACK_LITE)).length === 1, asked);

// Campaign Manager: a flyer headed "KERSAR" for Kesar Sweets is redone once and charged once (dev-site bug report,
// Dec 27 2026, batch 4); a right first answer is not asked for again.
const campaign = { tool_id: "tool-16", action: "generate", inputs: { "Business name": "Kesar Sweets", Goal: "100 orders", Offer: "10% off", Audience: "Families within 5 km" } };
const answers = ["# KERSAR SWEETS\n\n10% off at Kesar Sweets", "# KESAR SWEETS\n\n10% off at Kesar Sweets"];
world = { gateway: () => gatewayText(answers[Math.min(asked.length - 1, 1)]), gemini: () => notFound };
let c = await run(campaign);
check("Campaign Manager: misspelt business name -> redone, charged once", c.data.output === answers[1] && asked.length === 2 && charged.length === 1 && charged[0] === true, { out: c.data.output, asked, charged });
world = { gateway: () => gatewayText(answers[1]), gemini: () => notFound };
c = await run(campaign);
check("Campaign Manager: right name -> one call", c.data.output === answers[1] && asked.length === 1, asked);
world = { gateway: () => gatewayText(answers[0]), gemini: () => notFound };
c = await run(campaign);
check("Campaign Manager: still wrong after the redo -> first answer returned, not an error", c.status === 200 && c.data.output === answers[0] && asked.length === 2, asked);

if (failed) {
  console.error = console.log;
  console.log(`${failed} failed`);
  process.exit(1);
}
console.log("all ai-app Flash-Lite tests passed");
