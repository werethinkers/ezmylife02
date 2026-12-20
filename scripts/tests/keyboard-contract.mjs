// Run with Node 24 from the repo root. Real routes/catalogues, isolated from live accounts and models.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { runInNewContext } from "node:vm";
import { API_CATALOG } from "../../supabase/functions/_shared/apiCatalog.ts";
import { NATIVE_APPS, nativeOutput } from "../../supabase/functions/_shared/nativeApis.ts";
import { contentAi } from "../../supabase/functions/_shared/appSpecs/content-ai.ts";

const ids = [...new Set([...Object.keys(API_CATALOG), ...Object.keys(NATIVE_APPS), "promptmaster-ai"])];
const rows = [...ids, "website-only"].map(id => ({ id, name: id === "promptmaster-ai" ? "PromptMaster AI" : id.replaceAll("-", " "), category: "Test" }));
const reply = (body, status = 200) => Response.json(body, { status });
let predictions = 0, runs = 0, calls = [], modelInput, rewrite = "Could you send the quote by Friday?";
function load(name, overrides) {
  let handler;
  // Inject only test doubles at function boundaries. No credentials, storage or outbound network.
  const file = "supabase/functions/" + name + "/index.ts";
  const code = stripTypeScriptTypes(readFileSync(file, "utf8")).replace(/^import .*?;$/gm, "");
  runInNewContext(code, {
    Deno: { env: { get: () => "" }, serve: fn => { handler = fn; } },
    URL, Response, Request, console, crypto, TextEncoder, ...overrides,
  }, { filename: file });
  return handler;
}
const ai = load("ai-app", {
  billed: (_, fn) => async req => fn(req, { body: await req.json(), caller: { userId: null } }),
  APP_SPECS: contentAi, COMMON_RULES: "", json: reply, ModelError: class extends Error {},
  chat: messages => { modelInput = messages; return rewrite; },
  cacheKey: () => { throw new Error("Private rewrite entered cache"); },
});
const api = load("api", {
  API_CATALOG, NATIVE_APPS, nativeOutput, baseCors: {}, parseJson: JSON.parse,
  chat: () => { predictions++; return '{"app_id":null,"inputs":{"text":"invented"}}'; },
  startRun: () => { runs++; return { ok: true, run_id: "test" }; },
  finishRun: async () => ({ charged: 2 }), walletBalance: () => 10, ensurePrice: () => {},
  fetch: async (url, options) => {
    if (url.endsWith("/auth/v1/user")) return reply({ id: options.headers.Authorization });
    if (url.includes("/rest/v1/")) return reply(url.includes("tools_catalog?") ? rows : []);
    const body = JSON.parse(options.body);
    calls.push(body);
    if (body.tool_id === "rephrase") return ai(new Request("https://test.invalid", options));
    if (url.endsWith("/promptmaster-ai")) return reply({ text: '[{"title":"Brief","prompt":"Send the quote."}]' });
    if (url.endsWith("/ai-app")) return reply({ output: "Answer" });
    throw new Error("Unexpected dependency " + url);
  },
});
async function request(path, body, user = "test") {
  const response = await api(new Request("https://test.invalid/api/v1/" + path, {
    method: body ? "POST" : "GET", headers: { Authorization: "Bearer " + user },
    body: body ? JSON.stringify(body) : undefined,
  }));
  return response.json();
}
const plan = (id, text, user) => request("command", { app_id: id, text }, user);
const run = (id, body) => request("apps/" + id + "/run", body);
const apps = (await request("apps?q=promptmaster&runnable=true")).apps;
assert.equal(apps[0].id, "promptmaster-ai");
assert.equal(apps[0].mode, "prompt");
for (const [i, id] of ids.entries()) {
  const result = await plan(id, rows[i].name, "fixture-" + Math.floor(i / 100));
  assert.equal(result.app?.id, id, id);
  assert.deepEqual(result.inputs, {}, id);
  assert.ok(result.fields.length || result.prompt === "", id);
}
assert.equal(predictions, 0);
assert.equal(runs, 0);
assert.equal((await plan("website-only", "website only")).app, null);
assert.equal((await plan("missing", "not live")).app, null);
assert.equal((await plan("rephrase", "details")).app.id, "rephrase");
assert.equal((await plan("tool-1", "tool 1")).fields.filter(f => f.key.startsWith("item:i1:")).length, 7);
assert.equal((await plan("productvision-360", "productvision 360")).fields[0].type, "image");
const pm = await plan("promptmaster-ai", "PromptMaster AI");
assert.equal(pm.ready, false);
assert.equal(pm.missing[0].key, "prompt");
const typed = await plan("promptmaster-ai", "ask for a quote");
assert.equal(typed.inputs.prompt, "ask for a quote");
assert.equal((await run("promptmaster-ai", {})).error, "missing_prompt");
assert.equal(runs, 0);
assert.equal(JSON.parse((await run("promptmaster-ai", { inputs: typed.inputs })).text)[0].prompt, "Send the quote.");
assert.equal(calls.at(-1).keywords, "ask for a quote");
await run("promptmaster-ai", { prompt: "legacy" });
assert.equal(calls.at(-1).keywords, "legacy");
await run("advance-ai-bot", { prompt: "hello" });
assert.deepEqual(calls.at(-1).messages, [{ role: "user", content: "hello" }]);
await run("book-editor", { prompt: "Chapter 1" });
assert.equal(calls.at(-1).inputs.text, "Chapter 1");
assert.equal((await plan("ocr", "ocr")).fields[0].type, "images");
assert.equal((await run("ocr", { inputs: { images: "fake" } })).error, "invalid_images");
const image = "data:image/jpeg;base64,QQ==";
await run("ocr", { inputs: { images: image + "\n" + image } });
assert.deepEqual(calls.at(-1).images, [image, image]);
assert.equal(calls.at(-1).inputs, undefined);
const style = API_CATALOG.rephrase.fields.find(f => f.key === "style");
const swift = readFileSync("ios/App/Keyboard/KeyboardViewController.swift", "utf8");
for (const option of style.options) {
  assert.ok(swift.includes(JSON.stringify(option)));
  const result = await run("rephrase", { inputs: { text: "pls send quote शुक्रवार 👋", style: option } });
  assert.equal(result.output, rewrite);
  assert.ok(modelInput[1].content.includes(option) && modelInput[1].content.includes("शुक्रवार 👋"));
}
rewrite = " ";
assert.equal((await run("rephrase", { inputs: { text: "test" } })).ok, false);
console.log("PASS", ids.length, "bare app taps, PromptMaster, web-only, invoices, vision, chat, custom forms and", style.options.length, "rewrite styles");
