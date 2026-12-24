// Dec 24, 2026: NDA, Rent Agreement and OCR (ai-app, default model gemini-2.5-flash-lite) all said
// "The AI couldn't answer just now" while apps on gemini-3.5-flash-lite answered. chat() now asks the
// newer Flash-Lite once when an older Flash-Lite gives no answer, but never when the AI is busy.
import "./denoShim";
import { chat, FALLBACK_LITE, ModelError } from "../../supabase/functions/_shared/llm.ts";

let failed = 0;
const check = (name: string, ok: boolean, detail?: unknown) => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`);
};
console.error = () => undefined;

let models: string[] = [];
let busy = false;
const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input);
  if (url.includes("/rest/v1/")) return answer(200, []);
  if (busy) return answer(429, { error: "rate limited" });
  if (url.includes("ai.gateway.lovable.dev")) {
    const model = JSON.parse(String(init?.body)).model as string;
    models.push(model);
    return model === FALLBACK_LITE ? answer(200, { choices: [{ message: { content: "NDA text" } }] }) : answer(404, { error: "model not found" });
  }
  if (url.includes("generativelanguage.googleapis.com")) {
    models.push(url.split("/models/")[1].split(":")[0]);
    return answer(404, { error: { message: "model not found" } });
  }
  return answer(200, {});
}) as typeof fetch;

const text = await chat([{ role: "user", content: "write an NDA" }], { model: "google/gemini-2.5-flash-lite" });
check("old Flash-Lite fails -> newer Flash-Lite answers", text === "NDA text", { text, models });
check("newer Flash-Lite asked once", models.filter((m) => m === FALLBACK_LITE).length === 1, models);

models = [];
try {
  await chat([{ role: "user", content: "hi" }], { model: "google/gemini-2.5-flash" });
  check("Flash (not Lite) does not fall back", false);
} catch (e) {
  check("Flash (not Lite) does not fall back", e instanceof ModelError && !models.includes(FALLBACK_LITE), models);
}

models = [];
busy = true;
try {
  await chat([{ role: "user", content: "hi" }], { model: "google/gemini-2.5-flash-lite" });
  check("busy -> no fallback", false);
} catch (e) {
  check("busy -> busy message, no fallback", e instanceof ModelError && e.status === 429, (e as Error).message);
}

process.exit(failed ? 1 : 0);
