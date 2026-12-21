// Makes the 16:9 WebP card thumbnails (1200 × 675) for every store item.
//   node make.mjs                          every item (runs the inventory first if needed)
//   node make.mjs tools,studios            only these categories: tools, studios, websites, cards-invites
//   node make.mjs --only tool-1,diwali     only these ids
//   node make.mjs --out ./samples          write somewhere else (for a look before the full run)
//   node make.mjs --jobs 4                 pages at once (default 4)
//   node make.mjs --inventory              read the items from the code again first
// Set CHROME_PATH to use a Chrome or Edge you already have instead of Playwright's own.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";
import sharp from "sharp";
import { INVENTORY, OUT_DIR, REPO, ROOT, WORK } from "./lib/paths.mjs";
import { makeTiny } from "./lib/photos.mjs";
import { toolHtml } from "./lib/tools.mjs";
import { studioHtml } from "./lib/studios.mjs";
import { websiteHtml } from "./lib/websites.mjs";
import { cardHtml } from "./lib/cards.mjs";

const args = process.argv.slice(2);
const flag = (n) => args.includes(`--${n}`);
const value = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const ALL = ["tools", "studios", "websites", "cards-invites"];
const catArg = args.find((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--")) || "all";
const cats = catArg === "all" ? ALL : catArg.split(",");
const only = value("only", "") ? new Set(value("only", "").split(",")) : null;
const outArg = value("out", "");
const jobs = Math.max(1, Number(value("jobs", 4)));

if (flag("inventory") || !existsSync(join(WORK, "items.json")) || !existsSync(INVENTORY)) execFileSync(process.execPath, [join(ROOT, "inventory.mjs")], { stdio: "inherit" });
const items = JSON.parse(readFileSync(join(WORK, "items.json"), "utf8")).filter((i) => cats.includes(i.category) && (!only || only.has(i.id)));
if (only) for (const id of only) if (!items.some((i) => i.id === id)) console.log(`Not found: ${id}`);

export function htmlFor(it) {
  if (it.category === "tools") return toolHtml(it) ?? studioHtml(it);
  if (it.category === "studios") return studioHtml(it) ?? toolHtml(it);
  if (it.category === "websites") return websiteHtml(it);
  return cardHtml(it);
}

await makeTiny(sharp, REPO);
mkdirSync(join(WORK, "html"), { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ["--no-sandbox", "--font-render-hinting=none", "--allow-file-access-from-files"] });
const ctx = await browser.newContext({ viewport: { width: 600, height: 338 }, deviceScaleFactor: 2 });
console.log(`${items.length} thumbnails to make`);
const failed = [];
let next = 0, done = 0;
async function worker() {
  const pg = await ctx.newPage();
  while (next < items.length) {
    const it = items[next++];
    try {
      const html = htmlFor(it);
      const file = join(WORK, "html", `${it.id}.html`);
      writeFileSync(file, html);
      await pg.goto("file://" + file, { waitUntil: "load" });
      await pg.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].map((im) => (im.complete ? 0 : new Promise((r) => { im.onload = im.onerror = r; }))));
      });
      const png = await pg.screenshot({ clip: { x: 0, y: 0, width: 600, height: 338 } });
      const dir = outArg || OUT_DIR[it.category];
      mkdirSync(dir, { recursive: true });
      await sharp(png).extract({ left: 0, top: 0, width: 1200, height: 675 }).webp({ quality: 88, effort: 5, smartSubsample: true }).toFile(join(dir, `${it.id}.webp`));
      console.log(`${++done}/${items.length} ok   ${it.category}/${it.id}`);
    } catch (e) {
      failed.push(it.id);
      console.log(`${++done}/${items.length} FAIL ${it.id}: ${String(e?.stack || e).split("\n").slice(0, 2).join(" ")}`);
    }
  }
  await pg.close();
}
await Promise.all(Array.from({ length: Math.min(jobs, items.length || 1) }, worker));
await browser.close();
if (failed.length) console.log(`\n${failed.length} failed. Retry with:\n  node make.mjs --only ${failed.join(",")}`);
else console.log("\nAll done.");
