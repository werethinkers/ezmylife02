// Starts one headless Chrome, opens pages of the locally running app, and saves pictures.
import { existsSync, readFileSync } from "node:fs";
import sharp from "sharp";

let puppeteer;
try { puppeteer = (await import("puppeteer")).default; } catch { puppeteer = (await import("puppeteer-core")).default; }

let browser;
// CHROME_PATH picks another Chrome or Edge. CHROME_ARGS adds launch flags (space separated).
export async function getBrowser() {
  if (browser) return browser;
  const extra = (process.env.CHROME_ARGS || "").split(" ").filter(Boolean);
  const opts = { headless: true, args: ["--font-render-hinting=none", "--hide-scrollbars", ...extra] };
  if (process.env.CHROME_PATH) opts.executablePath = process.env.CHROME_PATH;
  browser = await puppeteer.launch(opts);
  return browser;
}
export async function closeBrowser() { if (browser) await browser.close(); browser = null; }

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Saves an HTML string as a picture. A ".webp" name is saved as WebP.
export async function shot(html, { width, height, scale = 1, out }) {
  const b = await getBrowser();
  const p = await b.newPage();
  try {
    await p.setViewport({ width, height, deviceScaleFactor: scale });
    await p.setContent(html, { waitUntil: "load", timeout: 60000 });
    await p.evaluate(async () => {
      await Promise.all(["500 38px InterX", "600 34px InterX", "700 92px SG"].map((f) => document.fonts.load(f).catch(() => null)));
      await document.fonts.ready;
    });
    const buf = await p.screenshot({ type: "png" });
    if (out?.endsWith(".webp")) await sharp(buf).webp({ quality: 82 }).toFile(out);
    else if (out) await sharp(buf).toFile(out);
    return buf;
  } finally { await p.close(); }
}

// Optional stand-in database answers for testing without Supabase (EZ_MOCK = path to a JSON file of table rows).
const MOCK = process.env.EZ_MOCK && existsSync(process.env.EZ_MOCK) ? JSON.parse(readFileSync(process.env.EZ_MOCK, "utf8")) : null;
function mockAnswer(url, headers) {
  const u = new URL(url);
  const m = u.pathname.match(/\/rest\/v1\/([^/?]+)/);
  let rows = (m && MOCK[m[1]]) || [];
  for (const [k, v] of u.searchParams) {
    if (v.startsWith("eq.")) rows = rows.filter((r) => String(r[k]) === v.slice(3));
    if (v.startsWith("in.(")) { const set = new Set(v.slice(4, -1).split(",").map((s) => s.replace(/"/g, ""))); rows = rows.filter((r) => set.has(String(r[k]))); }
  }
  if ((headers.accept || "").includes("vnd.pgrst.object")) {
    return rows.length ? { status: 200, body: JSON.stringify(rows[0]) } : { status: 406, body: JSON.stringify({ code: "PGRST116", message: "no rows" }) };
  }
  return { status: 200, body: JSON.stringify(rows) };
}

// Visits are not counted: analytics requests are dropped.
const SKIP = /googletagmanager|google-analytics|clarity\.ms|facebook\.net|doubleclick|hotjar|posthog/;

// Opens a page of the app. `paid` opens that app without the "sign in to use" step, for 30 minutes, in this browser only.
export async function openPage(base, path, { width = 390, height = 844, scale = 2, paid = null } = {}) {
  const b = await getBrowser();
  const p = await b.newPage();
  await p.setViewport({ width, height, deviceScaleFactor: scale });
  await p.setRequestInterception(true);
  p.on("request", (r) => {
    const url = r.url();
    if (SKIP.test(url)) return r.abort();
    if (MOCK && url.includes(".supabase.co")) {
      const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
      if (r.method() === "OPTIONS") return r.respond({ status: 204, headers: cors });
      if (url.includes("/rest/v1/") && r.method() === "GET") { const a = mockAnswer(url, r.headers()); return r.respond({ status: a.status, contentType: "application/json", headers: cors, body: a.body }); }
      return r.respond({ status: 200, contentType: "application/json", headers: cors, body: "[]" });
    }
    return r.continue();
  });
  await p.evaluateOnNewDocument((paid) => {
    try {
      localStorage.setItem("ez.onboarding.done", "1");
      localStorage.setItem("ez.guide.off", "1");
      if (paid) sessionStorage.setItem("ez.use." + paid, String(Date.now()));
    } catch { /* storage blocked */ }
  }, paid);
  try { await p.goto(base + path, { waitUntil: "networkidle2", timeout: 60000 }); } catch { /* slow page: take what loaded */ }
  return p;
}

// Hides pop-ups, cookie notes and toasts, and stops animations, so pictures are clean.
export const CLEAN_CSS = `[role=dialog],[role=alertdialog],body>div[data-state=open].fixed,body>div.fixed.inset-0[data-state],[data-sonner-toaster]{display:none!important}
*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition:none!important;caret-color:transparent!important}`;
export async function clean(p) {
  await p.keyboard.press("Escape").catch(() => {});
  await p.addStyleTag({ content: CLEAN_CSS }).catch(() => {});
}
// Scrolls to y and saves the visible screen as PNG.
export async function at(p, y, out) {
  await clean(p);
  await p.evaluate((y) => window.scrollTo(0, Math.max(0, y)), y);
  await sleep(500);
  await p.screenshot({ path: out, type: "png" });
}
