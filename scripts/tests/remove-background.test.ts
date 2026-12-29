// Server tests for background removal: the single-photo function and bulk jobs, run for real under
// Node with sign-in, the run records, storage and fal.ai answered by a stub. No network, no key,
// nothing charged. What the model itself does to a photo is not tested here.
// Run: npm run test:server
import { deflateSync, inflateSync } from "node:zlib";
import { served } from "./denoShim";
import { CUTOUT_SETTINGS, photoInfo } from "../../supabase/functions/_shared/cutout.ts";
import { jpegOrientation } from "../../src/lib/uprightPhoto.ts";

let failed = 0;
let passed = 0;
const check = (name: string, ok: boolean, detail?: unknown) => {
  if (ok) passed++;
  else failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `\n      ${JSON.stringify(detail)}`}`);
};
const same = (a?: Uint8Array | null, b?: Uint8Array | null) => !!a && !!b && Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;

// ---- pictures ----
const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (b: Buffer) => {
  let c = 0xffffffff;
  for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type: string, data: Buffer) => {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc(body), body.length + 4);
  return out;
};
/** A PNG with 3 (RGB) or 4 (RGBA) channels. */
function png(w: number, h: number, channels: 3 | 4, pixel: (x: number, y: number) => number[]): Uint8Array {
  const raw = Buffer.alloc(h * (1 + w * channels));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set(pixel(x, y).slice(0, channels), y * (1 + w * channels) + 1 + x * channels);
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head.set([8, channels === 4 ? 6 : 2, 0, 0, 0], 8);
  return new Uint8Array(Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), chunk("IHDR", head), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]));
}
/** The alpha values of a PNG made by png(…, 4, …). */
function alphas(b: Uint8Array): number[] {
  const buf = Buffer.from(b);
  const at = buf.indexOf("IDAT");
  const raw = inflateSync(buf.subarray(at + 4, at + 4 + buf.readUInt32BE(at - 4)));
  const { width: w, height: h } = photoInfo(b)!;
  const out: number[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out.push(raw[y * (1 + w * 4) + 1 + x * 4 + 3]);
  return out;
}
const PHOTO = png(1200, 600, 3, (x, y) => [x & 255, y & 255, 90]);
// A soft matte: clear on the left, solid on the right, every level between.
const CUT = png(1200, 600, 4, (x) => [200, 30, 30, Math.max(0, Math.min(255, x - 400))]);
const dataUrl = (b: Uint8Array, mime = "image/png") => `data:${mime};base64,${Buffer.from(b).toString("base64")}`;

// ---- the outside world ----
const KEY = "test-only-fal-key-0123";
let keySet = true;
const deno = (globalThis as unknown as { Deno: { env: { get: (k: string) => string | undefined } } }).Deno;
const baseGet = deno.env.get;
deno.env.get = (k: string) => (k === "FAL_KEY" ? (keySet ? KEY : undefined) : baseGet(k));

type FalCall = { url: string; auth: string | null; body: Record<string, unknown> };
let falCalls: FalCall[] = [];
let gatewayCalls = 0;
let otherCalls: string[] = [];
let rpcs: Array<{ fn: string; args: Record<string, unknown> }> = [];
let writes: string[] = [];
let useQuery = "";
let openUse: "yes" | "no" | "broken" = "yes";
let uploads: Record<string, Uint8Array> = {};
interface TestJob {
  outputs: Array<{ status: string; error?: string }>;
  total_credits_charged?: number;
  [k: string]: unknown;
}
let job: TestJob = { outputs: [] };
const answerWith = (b: Uint8Array) => () => Response.json({ image: { url: dataUrl(b) } });
let fal: (init: RequestInit) => Response | Promise<Response> = answerWith(CUT);

globalThis.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
  const url = String(input instanceof Request ? input.url : input);
  const method = init.method ?? "GET";
  if (url.startsWith("https://fal.run/")) {
    falCalls.push({ url, auth: new Headers(init.headers).get("Authorization"), body: JSON.parse(String(init.body)) });
    return fal(init);
  }
  if (url.includes("ai.gateway.lovable.dev")) {
    gatewayCalls++;
    return Response.json({ choices: [{ message: { images: [{ image_url: { url: dataUrl(CUT) } }] } }] });
  }
  if (url.startsWith("https://db.test/")) {
    const path = url.slice("https://db.test".length);
    if (path === "/auth/v1/user") {
      return new Headers(init.headers).get("Authorization") === "Bearer user-token" ? Response.json({ id: "user-1" }) : new Response("", { status: 401 });
    }
    if (path.startsWith("/rest/v1/rpc/")) {
      const fn = path.slice("/rest/v1/rpc/".length);
      rpcs.push({ fn, args: JSON.parse(String(init.body)) });
      if (fn === "start_tool_run") return Response.json({ ok: true, run_id: `run-${rpcs.length}` });
      if (fn === "complete_tool_run") return Response.json({ ok: true, charged: JSON.parse(String(init.body))._success ? 31 : 0 });
      return Response.json(fn === "image_runs_affordable" ? 100 : 0);
    }
    if (method !== "GET") writes.push(`${method} ${path.split("?")[0]}`);
    if (path.startsWith("/rest/v1/tool_runs")) {
      useQuery = decodeURIComponent(path);
      return openUse === "broken" ? new Response("", { status: 500 }) : Response.json(openUse === "yes" ? [{ id: "use-1" }] : []);
    }
    if (path.startsWith("/rest/v1/bulk_jobs")) {
      if (method === "PATCH") Object.assign(job, JSON.parse(String(init.body)));
      return Response.json([job]);
    }
    if (path.startsWith("/rest/v1/tool_pricing")) return Response.json([{ tool_id: "bulk-ai-background", credit_cost: 31, is_image: true }]);
    if (path.startsWith("/rest/v1/credit_wallets")) return Response.json([{ free_balance: 0, paid_balance: 1000 }]);
    if (path.startsWith("/storage/v1/object/bulk-inputs/")) return new Response(PHOTO as BodyInit, { headers: { "Content-Type": "image/png" } });
    if (path.startsWith("/storage/v1/object/bulk-outputs/")) {
      if (method === "GET") return new Response("", { status: 404 });
      uploads[path] = new Uint8Array(await (init.body as Blob).arrayBuffer());
      return Response.json({});
    }
    return Response.json([]);
  }
  otherCalls.push(url);
  return new Response("", { status: 404 });
}) as typeof fetch;

let background: Promise<unknown> = Promise.resolve();
(globalThis as unknown as { EdgeRuntime: unknown }).EdgeRuntime = { waitUntil: (p: Promise<unknown>) => (background = Promise.all([background, p])) };

await import("../../supabase/functions/remove-background/index.ts");
const single = served.handler!;
await import("../../supabase/functions/bulk-run/index.ts");
const bulk = served.handler!;

const logged: string[] = [];
console.error = (...a: unknown[]) => void logged.push(a.join(" "));
console.warn = () => undefined;

function reset() {
  falCalls = [];
  gatewayCalls = 0;
  otherCalls = [];
  rpcs = [];
  writes = [];
  uploads = {};
  openUse = "yes";
  keySet = true;
  fal = answerWith(CUT);
}
async function click(body: Uint8Array = PHOTO, token = "user-token") {
  const r = await single(new Request("https://db.test/functions/v1/remove-background", {
    method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/octet-stream" }, body: body as BodyInit,
  }));
  const type = r.headers.get("Content-Type") ?? "";
  const bytes = new Uint8Array(await r.arrayBuffer());
  return { status: r.status, type, bytes, error: type.includes("json") ? JSON.parse(Buffer.from(bytes).toString()) : null };
}
async function runBulk(background_: string | undefined) {
  job = { id: "job-1", user_id: "user-1", tool_id: "background-remover", status: "queued", outputs: [], params: background_ ? { background: background_ } : {},
    input_manifest: [{ filename: "photo.png", storage_path: "user-1/job-1/0-photo.png", size: PHOTO.length }] };
  const r = await bulk(new Request("https://db.test/functions/v1/bulk-run", { method: "POST", headers: { Authorization: "Bearer user-token" }, body: JSON.stringify({ job_id: "job-1" }) }));
  await background;
  return r.status;
}

// ---- single photo: a good result ----
reset();
const good = await click();
check("single: a 1200x600 photo comes back as a 1200x600 PNG", good.status === 200 && photoInfo(good.bytes)?.width === 1200 && photoInfo(good.bytes)?.height === 600, good.error);
check("single: sent as octet-stream, which supabase-js gives the page as a file", good.type === "application/octet-stream", good.type);
check("single: the PNG is passed on byte for byte", same(good.bytes, CUT));
const levels = new Set(alphas(good.bytes));
check("single: the full 0-255 matte survives, soft pixels included", levels.size === 256 && alphas(good.bytes).some((a) => a > 0 && a < 255), levels.size);
check("single: exactly one request to the model", falCalls.length === 1 && gatewayCalls === 0 && otherCalls.length === 0, { falCalls: falCalls.length, gatewayCalls, otherCalls });
check("single: the full photo is sent, untouched", falCalls[0]?.body.image_url === dataUrl(PHOTO));
check("single: the key goes only in the Authorization header", falCalls[0]?.auth === `Key ${KEY}` && !JSON.stringify(falCalls[0].body).includes(KEY));
check("single: the function itself charges nothing and writes nothing", rpcs.length === 0 && writes.length === 0, { rpcs, writes });
check("single: it looks for this person's own finished use of this app", ["user_id=eq.user-1", "tool_id=eq.remove-background", "status=eq.succeeded", "finished_at=gte."].every((q) => useQuery.includes(q)), useQuery);
const singleRequest = JSON.stringify(falCalls[0]?.body);

// ---- single photo: refused before the model is called ----
const refused = async (name: string, status: number, code: string, run: () => Promise<Awaited<ReturnType<typeof click>>>) => {
  const r = await run();
  check(`refused, model not called: ${name}`, r.status === status && r.error?.error === code && !!r.error?.message && falCalls.length === 0 && gatewayCalls === 0, { status: r.status, error: r.error, calls: falCalls.length });
};
reset();
await refused("not signed in", 401, "sign_in_required", () => click(PHOTO, "anon-key"));
reset();
openUse = "no";
await refused("no paid use open", 403, "use_expired", () => click());
reset();
openUse = "broken";
await refused("the paid use can't be checked", 503, "server", () => click());
reset();
keySet = false;
await refused("the FAL_KEY secret is missing", 503, "not_configured", () => click());
reset();
await refused("not a photo", 415, "bad_type", () => click(new TextEncoder().encode("%PDF-1.7 this is not a photo at all, just some text")));
reset();
const big = new Uint8Array(20 * 1024 * 1024 + 1);
big.set(PHOTO.subarray(0, 100));
await refused("over the size limit", 413, "too_large", () => click(big));

// ---- single photo: the model fails ----
const down = async (name: string, status: number, code: string, answer: typeof fal) => {
  reset();
  fal = answer;
  const r = await click();
  const ok = r.status === status && r.error?.error === code && !!r.error?.message && falCalls.length === 1 && gatewayCalls === 0 && otherCalls.length === 0 && !JSON.stringify(r.error).includes(KEY);
  check(`clear error, no picture, no second try: ${name}`, ok, { status: r.status, error: r.error, calls: falCalls.length, gatewayCalls });
};
const says = (status: number, body: unknown = {}) => () => Response.json(body, { status });
await down("fal 500", 502, "cutout_failed", says(500));
await down("fal 504", 504, "timeout", says(504));
await down("fal busy", 429, "busy", says(429));
await down("wrong key", 503, "unavailable", says(401));
await down("fal account out of money", 503, "unavailable", says(403, { detail: "User is locked. Reason: Exhausted balance." }));
await down("photo too large for fal", 413, "too_large", says(422, { detail: [{ type: "image_too_large" }] }));
await down("photo fal can't read", 422, "bad_photo", says(422, { detail: [{ type: "image_load_error" }] }));
await down("no connection", 502, "cutout_failed", () => Promise.reject(new TypeError("network")));
await down("an answer without a picture", 502, "cutout_failed", says(200));
await down("a result of another size", 502, "cutout_failed", answerWith(png(600, 300, 4, () => [0, 0, 0, 128])));
await down("a result without transparency", 502, "cutout_failed", answerWith(PHOTO));
const realTimeout = globalThis.setTimeout;
globalThis.setTimeout = ((fn: () => void) => realTimeout(fn, 20)) as typeof setTimeout;
await down("no answer in time", 504, "timeout", (init) => new Promise((_, no) => init.signal?.addEventListener("abort", () => no(new DOMException("aborted", "AbortError")))));
globalThis.setTimeout = realTimeout;
check("the key never reaches the log", !logged.join("\n").includes(KEY));

// ---- bulk ----
for (const choice of [undefined, "transparent"]) {
  reset();
  await runBulk(choice);
  const name = `bulk (${choice ?? "no setting"})`;
  check(`${name}: the same request to the same model as a single photo`, falCalls.length === 1 && gatewayCalls === 0 && JSON.stringify(falCalls[0].body) === singleRequest, { fal: falCalls.length, gatewayCalls });
  check(`${name}: the saved PNG equals the single-photo result`, same(uploads["/storage/v1/object/bulk-outputs/user-1/job-1/items/001-photo.png"], good.bytes), Object.keys(uploads));
  const done = rpcs.filter((r) => r.fn === "complete_tool_run");
  check(`${name}: charged once, after success, at the unchanged bulk price id`, rpcs.filter((r) => r.fn === "start_tool_run" && r.args._tool_id === "bulk-ai-background").length === 1 && done.length === 1 && done[0].args._success === true, rpcs);
}
reset();
fal = says(500);
await runBulk("transparent");
const doneFail = rpcs.filter((r) => r.fn === "complete_tool_run");
check("bulk: a failed photo is reported as failed and not charged", doneFail.length === 1 && doneFail[0].args._success === false && job.outputs[0]?.status === "error" && !!job.outputs[0]?.error && job.total_credits_charged === 0, { doneFail, outputs: job.outputs });
check("bulk: no other method steps in when the model fails", falCalls.length === 1 && gatewayCalls === 0 && !Object.keys(uploads).some((u) => u.includes("/items/")), { fal: falCalls.length, gatewayCalls });
reset();
await runBulk("white");
check("bulk: a solid white background still uses the image generator, as before", falCalls.length === 0 && gatewayCalls === 1 && job.outputs[0]?.status === "ok", { fal: falCalls.length, gatewayCalls, outputs: job.outputs });

// ---- reading photo files ----
check("settings: a PNG at the photo's own size, returned in the answer", CUTOUT_SETTINGS.output_format === "png" && CUTOUT_SETTINGS.sync_mode === true);
const pad = (b: number[]) => new Uint8Array([...b, ...Array(40).fill(0)]);
const jpeg = photoInfo(pad([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 2, 0xff, 0xc4, 0, 3, 9, 0xff, 0xc2, 0, 17, 8, 0x02, 0x58, 0x04, 0xb0]));
check("size of a JPG (progressive, other tables first)", jpeg?.mime === "image/jpeg" && jpeg.width === 1200 && jpeg.height === 600, jpeg);
const riff = (kind: string, rest: number[]) => pad([...Buffer.from("RIFF"), 0, 0, 0, 0, ...Buffer.from(`WEBP${kind}`), 0, 0, 0, 0, ...rest]);
const webps = [
  photoInfo(riff("VP8X", [0, 0, 0, 0, 0xaf, 0x04, 0, 0x57, 0x02, 0])),
  photoInfo(riff("VP8 ", [0, 0, 0, 0x9d, 0x01, 0x2a, 0xb0, 0x04, 0x58, 0x02])),
  photoInfo(riff("VP8L", [0x2f, 0xaf, 0xc4, 0x95, 0x00])),
];
check("size of a WebP, all three kinds", webps.every((w) => w?.mime === "image/webp" && w.width === 1200 && w.height === 600), webps);
const exif = (order: number, little: boolean) => {
  const u16 = (n: number) => (little ? [n & 255, n >> 8] : [n >> 8, n & 255]);
  const u32 = (n: number) => (little ? [...u16(n), 0, 0] : [0, 0, ...u16(n)]);
  const tiff = [...(little ? [0x49, 0x49] : [0x4d, 0x4d]), ...u16(42), ...u32(8), ...u16(2), ...u16(0x010f), ...u16(2), ...u32(1), ...u32(0), ...u16(0x0112), ...u16(3), ...u32(1), ...u16(order), 0, 0];
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 2, 0xff, 0xe1, 0, tiff.length + 8, ...Buffer.from("Exif"), 0, 0, ...tiff, 0xff, 0xda, 0, 2]);
};
check("sideways phone photos are recognised", jpegOrientation(exif(6, true)) === 6 && jpegOrientation(exif(8, false)) === 8 && jpegOrientation(exif(1, true)) === 1);
check("photos without the note count as upright", jpegOrientation(PHOTO) === 1 && jpegOrientation(new Uint8Array([0xff, 0xd8, 0xff, 0xda])) === 1 && jpegOrientation(new Uint8Array(0)) === 1);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
