// Shared model calls. Order (as chosen by the owner): Lovable AI gateway first, then the
// project's own Gemini keys (DB table gemini_api_keys, then GEMINI_API_KEY_1..10 env vars).
// No remote imports, so it type-checks offline.

import { BLOCK_REASONS, CANT_WORK_MESSAGE, chatVerdict, imageVerdict, readRefusal, retryableBusy, type Refusal } from "./providerBusy.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY") ?? "";
const GATEWAY = "https://ai.gateway.lovable.dev/v1/chat/completions";
const GEMINI = "https://generativelanguage.googleapis.com/v1beta/models";
/** Longest an image may take in all, across every provider (the platform stops a function at 150 s). */
const IMAGE_BUDGET_MS = 110_000;
/** An error as text for the logs, with any API key taken out (Deno's fetch errors include the URL, and our
 *  Gemini URLs carry ?key=…). */
const safeError = (e: unknown) => String(e).replace(/([?&]key=)[^&\s)"']+/gi, "$1[hidden]").slice(0, 300);
/** A provider that asks us to wait this long or less is tried once more before giving up. */
const SHORT_WAIT_S = 8;
/** The Flash-Lite model that text calls fall back to when an older Flash-Lite gives no answer (see chat). */
export const FALLBACK_LITE = "google/gemini-3.5-flash-lite";

export class ModelError extends Error {
  status: number;
  /** Machine-readable reason a caller can switch on (e.g. to show a tool-specific message),
   *  separate from `message`, which is already safe to show the user as-is. */
  code?: "safety_block" | "invalid_request" | "busy" | "empty" | "timeout";
  /** Seconds the provider asked us to wait before trying again, when it said. */
  retryAfter?: number;
  constructor(status: number, message: string, code?: ModelError["code"], retryAfter?: number) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

export type Part = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };
export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string | Part[];
}

async function geminiKeys(): Promise<string[]> {
  const keys: string[] = [];
  try {
    const r = await fetch(
      `${SUPABASE_URL}/rest/v1/gemini_api_keys?is_active=eq.true&select=key_value&order=failure_count.asc,last_used_at.asc.nullsfirst`,
      { headers: { apikey: SERVICE_ROLE, Authorization: `Bearer ${SERVICE_ROLE}` } },
    );
    if (r.ok) for (const row of (await r.json()) as Array<{ key_value: string }>) keys.push(row.key_value);
  } catch {
    /* table unavailable */
  }
  for (let i = 1; i <= 10; i++) {
    const k = Deno.env.get(`GEMINI_API_KEY_${i}`);
    if (k) keys.push(k);
  }
  return Array.from(new Set(keys));
}

function toGeminiContents(messages: ChatMessage[]) {
  const system = messages.filter((m) => m.role === "system").map((m) => (typeof m.content === "string" ? m.content : "")).join("\n\n");
  const contents = messages
    .filter((m) => m.role !== "system")
    .map((m) => {
      const parts = (typeof m.content === "string" ? [{ type: "text", text: m.content } as Part] : m.content).map((p) => {
        if (p.type === "text") return { text: p.text };
        const match = p.image_url.url.match(/^data:([^;]+);base64,(.*)$/);
        return match ? { inlineData: { mimeType: match[1], data: match[2] } } : { text: p.image_url.url };
      });
      return { role: m.role === "assistant" ? "model" : "user", parts };
    });
  return { system, contents };
}

/** Flash and Flash-Lite answer well without "thinking"; Pro and the image models cannot turn it off. */
const canSkipThinking = (model: string) => /flash/.test(model) && !/image/.test(model);
/** Gemini 3.x replaced the numeric thinkingBudget with a thinkingLevel enum ("minimal"|"low"|"medium"|"high");
 * sending the old thinkingBudget field to a 3.x model is a 400 INVALID_ARGUMENT. 2.x and earlier keep thinkingBudget. */
const isGemini3 = (model: string) => /^gemini-3/.test(model);

export interface ChatOptions {
  model?: string; // gateway id, e.g. "google/gemini-3.5-flash-lite"
  maxTokens?: number;
  json?: boolean;
  temperature?: number;
}

/** A busy provider is retried by itself only while this much time is left of the first call's start (the platform
 *  stops a function at 150 s, and a flagship run can make several calls). */
const CHAT_RETRY_WINDOW_MS = 70_000;
const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms));

/** One non-streaming completion. Returns the text.
 *  `askedAgain` and `retried` are for its own second tries: an empty answer is asked once more in other words, and a
 *  busy moment (429/503) is tried once more after a short wait, before the customer sees any message (batch 6, F115). */
export async function chat(messages: ChatMessage[], opts: ChatOptions = {}, askedAgain = false, retried = false, startedAt = Date.now()): Promise<string> {
  const model = opts.model ?? "google/gemini-3.5-flash-lite";
  const refusals: Refusal[] = [];
  // Why an empty answer stopped, when it was a content decision (RECITATION from quoted lyrics, a safety stop).
  let blocked: string | null = null;
  // The gateway answered but with no text (Gemini does this when a reply would repeat published text, or runs out
  // of room). Retest Dec 29 (F070-R, F102-R): that empty answer, followed by our own keys' refusals, reached the
  // customer as "The AI is busy" on every try. It is asked once more in other words, and reported as what it is.
  let empty = false;

  if (LOVABLE_API_KEY) {
    try {
      const send = (noThinking: boolean) =>
        fetch(GATEWAY, {
          method: "POST",
          headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            model,
            messages,
            max_tokens: opts.maxTokens,
            temperature: opts.temperature,
            ...(opts.json ? { response_format: { type: "json_object" } } : {}),
            ...(noThinking ? { reasoning_effort: "none" } : {}),
          }),
        });
      // 2.5 Flash "thinks" by default and the hidden reasoning tokens are billed as output, often
      // more than the answer itself. Turn it off as on our own keys below; if the gateway rejects
      // the setting, send the request again without it rather than failing.
      const noThinking = canSkipThinking(model);
      let r = await send(noThinking);
      if (noThinking && r.status === 400) r = await send(false);
      if (r.ok) {
        const data = await r.json();
        const text = data?.choices?.[0]?.message?.content;
        if (typeof text === "string" && text.trim()) return text;
        empty = true;
        const finish = String(data?.choices?.[0]?.finish_reason ?? data?.choices?.[0]?.native_finish_reason ?? "");
        if (BLOCK_REASONS.has(finish)) blocked = finish;
        console.error(`[chat] gateway answered with no text (${model}, finish: ${finish || "not given"})`);
      } else {
        const text = await r.text().catch(() => "");
        console.error(`[chat] gateway request failed (${r.status}): ${text.slice(0, 500)}`);
        refusals.push(readRefusal(r.status, r.headers.get("retry-after"), text));
      }
    } catch (e) {
      console.error(`[chat] gateway request error: ${safeError(e)}`);
      refusals.push({ status: 0 });
    }
  }

  const { system, contents } = toGeminiContents(messages);
  const geminiModel = model.replace(/^google\//, "");
  // Flash / Flash-Lite answer well without "thinking"; turning it down avoids paying for hidden
  // reasoning tokens on our own keys. (Pro models cannot turn it off.) The exact field changed
  // between generations, so build it once per model rather than per request.
  const thinkingOff = canSkipThinking(geminiModel) ? (isGemini3(geminiModel) ? { thinkingLevel: "low" } : { thinkingBudget: 0 }) : null;
  for (const key of await geminiKeys()) {
    const send = (withThinking: boolean) =>
      fetch(`${GEMINI}/${geminiModel}:generateContent?key=${key}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents,
          ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
          generationConfig: {
            maxOutputTokens: opts.maxTokens,
            temperature: opts.temperature,
            ...(opts.json ? { responseMimeType: "application/json" } : {}),
            ...(withThinking && thinkingOff ? { thinkingConfig: thinkingOff } : {}),
          },
        }),
      });
    try {
      let r = await send(true);
      // This model/API version didn't accept thinkingOff's exact field — retry once without it
      // rather than burning every key on a request that was never going to succeed.
      if (thinkingOff && r.status === 400) r = await send(false);
      if (r.ok) {
        const data = await r.json();
        const text = (data?.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? "").join("");
        if (text.trim()) return text;
        empty = true;
        const finish = String(data?.candidates?.[0]?.finishReason ?? data?.promptFeedback?.blockReason ?? "");
        if (BLOCK_REASONS.has(finish)) blocked = finish;
        console.error(`[chat] Gemini answered with no text (${geminiModel}, finish: ${finish || "not given"})`);
      } else {
        const text = await r.text().catch(() => "");
        console.error(`[chat] Gemini request failed (${r.status}): ${text.slice(0, 500)}`);
        refusals.push(readRefusal(r.status, r.headers.get("retry-after"), text));
      }
    } catch (e) {
      console.error(`[chat] Gemini request error: ${safeError(e)}`);
      refusals.push({ status: 0 });
    }
  }
  // A Flash-Lite model that no provider will serve (retired, or not on this key) fails every app that
  // leans on the default, while the newer Flash-Lite still answers. Unless the providers said "busy"
  // or "too slow", ask the newer Flash-Lite once before telling the customer it couldn't answer.
  // A 429 that says "limit: 0" (noQuota) is a key with no quota for this model, not a busy moment:
  // it is how a model can be switched off on our own keys, so it never stops the fallback (chatVerdict
  // reads it the same way, which is why such a key ended in "The AI couldn't answer just now").
  const busyOrSlow = refusals.some((r) => !r.noQuota && (r.status === 429 || r.status === 504));
  if (model !== FALLBACK_LITE && /flash-lite/.test(model) && !busyOrSlow) {
    console.error(`[chat] ${model} gave no answer; trying ${FALLBACK_LITE} once`);
    return chat(messages, { ...opts, model: FALLBACK_LITE }, askedAgain, retried, startedAt);
  }
  if (empty && !askedAgain) {
    console.error(`[chat] ${model} gave an empty answer${blocked ? ` (${blocked})` : ""}; asking once more in other words`);
    const nudge: ChatMessage = {
      role: "user",
      content: `Your last answer came back empty. Write the whole answer now, in your own words: never repeat published text word for word${blocked ? "; quote at most a few words of any lyrics, article or other published text the user gave, and describe the rest instead" : ""}. Keep it within the length you have.`,
    };
    return chat([...messages, nudge], opts, true, retried, startedAt);
  }
  if (empty && blocked) throw new ModelError(422, CANT_WORK_MESSAGE, "safety_block");
  if (empty) {
    throw new ModelError(502, "The AI gave an empty answer to this request twice. Please try again; if it keeps happening, change the wording of your answers a little. You were not charged.", "empty");
  }
  // Busy for a moment (the Newsletter, Labour Law, Import-Export and PDF Profile apps all worked on an immediate
  // retry, batch 6 F115): wait the short time asked, or 2 s, and try once more before saying so.
  const wait = retried ? null : retryableBusy(refusals);
  if (wait !== null && Date.now() - startedAt + wait * 1000 < CHAT_RETRY_WINDOW_MS) {
    console.error(`[chat] ${model} busy; trying once more in ${wait}s`);
    await sleep(wait * 1000);
    return chat(messages, opts, askedAgain, true, startedAt);
  }
  const v = chatVerdict(refusals);
  throw new ModelError(v.status, v.message, v.status === 429 ? "busy" : v.status === 504 ? "timeout" : undefined, v.retryAfter);
}

/** Parses a JSON object out of model text (tolerates code fences / surrounding prose). */
export function parseJson<T = unknown>(text: string): T {
  const cleaned = text.replace(/```(?:json)?/g, "").trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const m = cleaned.match(/[[{][\s\S]*[\]}]/);
    if (m) {
      try {
        return JSON.parse(m[0]) as T;
      } catch {
        /* unreadable: fall through to the plain message below */
      }
    }
    throw new ModelError(502, "The AI returned an unreadable result. You were not charged.");
  }
}

/** Reads width/height straight out of a PNG's IHDR chunk (bytes 16-23), so a caller asking for a
 *  specific aspect ratio can confirm what actually came back without a decode library. Returns
 *  null for anything that isn't a PNG (nothing here currently requests a non-PNG output). */
function pngDimensions(base64: string): { width: number; height: number } | null {
  try {
    const bytes = Uint8Array.from(atob(base64.slice(0, 40)), (c) => c.charCodeAt(0));
    if (bytes.length < 24 || bytes[12] !== 0x49 || bytes[13] !== 0x48 || bytes[14] !== 0x44 || bytes[15] !== 0x52) return null; // not "IHDR"
    const view = new DataView(bytes.buffer);
    return { width: view.getUint32(16), height: view.getUint32(20) };
  } catch {
    return null;
  }
}

/** Generates (or edits, when images are given) one image. Returns a data: URL.
 *  aspectRatio (e.g. "16:9", "9:16", "4:3", "3:4", "1:1") is sent as generationConfig.imageConfig.
 *  aspectRatio on the direct Gemini call — confirmed against Google's own Gemini API reference
 *  (ai.google.dev/api/generate-content), not the Vertex AI docs, which is a related but separate
 *  API — on the chance that path is reachable. In practice this project's own Gemini keys have no
 *  image-generation quota (free tier, limit 0), so the gateway below is the path that actually
 *  works, and its own aspect-ratio passthrough is undocumented either way — a requested ratio is
 *  not currently guaranteed; see the note where ai-app/index.ts calls this.
 *  Pass skipGateway:true to go straight to the Gemini API (bypasses the Lovable gateway).
 *  Use this when the model is not supported by the gateway (e.g. gemini-3.1-flash-lite-image). */
export async function image(prompt: string, inputImages: string[] = [], model = "google/gemini-2.5-flash-image", aspectRatio?: string, skipGateway = false): Promise<string> {
  const content: Part[] = [{ type: "text", text: prompt }, ...inputImages.map((url) => ({ type: "image_url", image_url: { url } }) as Part)];
  // Every refusal is kept (not just the last one): our own Gemini keys have no image quota
  // ("limit: 0"), so their 429 used to hide the gateway's real reason for failing.
  const refusals: Refusal[] = [];
  // Stay well inside the edge function's time limit, so a slow provider ends in a clear message
  // (and no charge) instead of the platform killing the request.
  const deadline = Date.now() + IMAGE_BUDGET_MS;
  const signal = () => AbortSignal.timeout(Math.max(1000, deadline - Date.now()));
  const timedOut = (e: unknown) => e instanceof DOMException && (e.name === "TimeoutError" || e.name === "AbortError");

  const viaGateway = async (): Promise<string | null> => {
    if (skipGateway || !LOVABLE_API_KEY || Date.now() >= deadline) return null;
    try {
      const r = await fetch(GATEWAY, {
        method: "POST",
        headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model, modalities: ["image", "text"], messages: [{ role: "user", content }] }),
        signal: signal(),
      });
      if (r.ok) {
        const data = await r.json();
        const url = data?.choices?.[0]?.message?.images?.[0]?.image_url?.url;
        if (typeof url === "string" && url.startsWith("data:")) return url;
        console.error("[image] gateway returned no image");
        refusals.push({ status: 502 });
        return null;
      }
      const text = await r.text().catch(() => "");
      console.error(`[image] gateway request failed (${r.status}, retry-after ${r.headers.get("retry-after") ?? "none"}): ${text.slice(0, 1000)}`);
      // 402 = the gateway's own AI credits are used up: not a busy moment, retrying won't help.
      refusals.push(r.status === 402 ? { status: 402, noQuota: true } : readRefusal(r.status, r.headers.get("retry-after"), text));
    } catch (e) {
      console.error(`[image] gateway request error: ${safeError(e)}`);
      refusals.push({ status: 0, timeout: timedOut(e) });
    }
    return null;
  };

  const first = await viaGateway();
  if (first) return first;

  // Gemini reports a refusal two ways: the whole prompt is blocked before any candidate is made
  // (promptFeedback.blockReason) or one candidate is made but stops short of an image
  // (candidates[0].finishReason). Either way it is a content decision, not a flaky key or a
  // transient outage, so it's thrown immediately instead of being retried on every other key.
  // IMAGE_OTHER/OTHER are left out on purpose — forum reports describe those as a flaky upstream
  // bug on Google's side, not a safety verdict, so mislabelling them as a content block would be
  // actively wrong.
  const SAFETY_REASONS = new Set(["SAFETY", "PROHIBITED_CONTENT", "IMAGE_PROHIBITED_CONTENT", "IMAGE_SAFETY", "RECITATION", "IMAGE_RECITATION", "SPII", "BLOCKLIST"]);

  const { contents } = toGeminiContents([{ role: "user", content }]);
  const geminiModel = model.replace(/^google\//, "");
  for (const key of await geminiKeys()) {
    if (Date.now() >= deadline) {
      refusals.push({ status: 0, timeout: true });
      break;
    }
    let data: Record<string, unknown>;
    try {
      const r = await fetch(`${GEMINI}/${geminiModel}:generateContent?key=${key}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents, generationConfig: { responseModalities: ["IMAGE", "TEXT"], ...(aspectRatio ? { imageConfig: { aspectRatio } } : {}) } }),
        signal: signal(),
      });
      if (!r.ok) {
        const errBody = await r.text().catch(() => "");
        console.error(`[image] Gemini request failed (${r.status}): ${errBody.slice(0, 1000)}`);
        // An invalid aspect ratio, a malformed/too-large reference image, etc.: another key
        // would get the exact same 400, so this is surfaced straight away instead of retried.
        if (r.status === 400) throw new ModelError(400, "That request wasn't valid — check the prompt, reference image or aspect ratio and try again. You were not charged.", "invalid_request");
        refusals.push(readRefusal(r.status, r.headers.get("retry-after"), errBody));
        continue;
      }
      data = await r.json();
    } catch (e) {
      if (e instanceof ModelError) throw e;
      console.error(`[image] Gemini request error: ${safeError(e)}`);
      refusals.push({ status: 0, timeout: timedOut(e) });
      continue; // network error etc. on this key: try the next one
    }
    const candidate = (data.candidates as Record<string, unknown>[] | undefined)?.[0];
    const candContent = candidate?.content as { parts?: Record<string, unknown>[] } | undefined;
    for (const p of candContent?.parts ?? []) {
      const inline = (p.inline_data ?? p.inlineData) as { data?: string; mime_type?: string; mimeType?: string } | undefined;
      if (inline?.data) {
        const mime = inline.mime_type ?? inline.mimeType ?? "image/png";
        if (aspectRatio && mime === "image/png") {
          const dims = pngDimensions(inline.data);
          console.log(`[image] requested aspect ${aspectRatio}; returned ${dims ? `${dims.width}x${dims.height}` : "unknown"} px`);
        }
        return `data:${mime};base64,${inline.data}`;
      }
    }
    const promptFeedback = data.promptFeedback as Record<string, unknown> | undefined;
    const blockReason = promptFeedback?.blockReason as string | undefined;
    const finishReason = candidate?.finishReason as string | undefined;
    const reason = blockReason ?? finishReason;
    console.error("[image] Gemini returned no image:", JSON.stringify({ blockReason, finishReason, safetyRatings: candidate?.safetyRatings ?? promptFeedback?.safetyRatings }).slice(0, 1000));
    if (reason && SAFETY_REASONS.has(reason)) {
      throw new ModelError(422, "That image couldn't be generated because of the AI's safety filters. Try describing it differently.", "safety_block");
    }
    refusals.push({ status: 502 });
  }

  // A provider that asked for only a short wait gets one more try after that wait.
  let v = imageVerdict(refusals);
  if (v.status === 429 && (v.retryAfter ?? 99) <= SHORT_WAIT_S && deadline - Date.now() > (v.retryAfter! + 30) * 1000) {
    await new Promise((res) => setTimeout(res, v.retryAfter! * 1000));
    const again = await viaGateway();
    if (again) return again;
    v = imageVerdict(refusals);
  }
  console.error(`[image] failed: ${JSON.stringify(refusals)} -> ${v.status}`);
  throw new ModelError(v.status, v.message, v.status === 429 ? "busy" : undefined, v.retryAfter);
}
