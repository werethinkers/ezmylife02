// Makes the Play Store style pictures in public/store-images from the app running on this computer.
//   node make.mjs                         websites and cards & invites (the default)
//   node make.mjs tools,studios           other categories: tools, studios, websites, cards-invites, or all
//   node make.mjs --only gym-website,diwali   just these items (by slug)
//   node make.mjs --redo                  make items again even if they are already done
//   node make.mjs --icons                 make the icons again too (they are kept by default)
//   node make.mjs --base http://localhost:8080   use a dev server you already started
//   node make.mjs --jobs 2                how many items at once (default 2)
//   node make.mjs --index                 only rewrite src/data/storeImages.ts from the files
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { REPO, OUT, WORK } from "./lib/paths.mjs";
import { closeBrowser } from "./lib/browser.mjs";
import { captureApp } from "./lib/capture-app.mjs";
import { captureSite } from "./lib/capture-site.mjs";
import { composeApp, composeSite } from "./lib/compose.mjs";
import { makeIcon } from "./lib/icons.mjs";
import { writeIndex } from "./lib/index-file.mjs";

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const value = (name, def) => { const i = args.indexOf(`--${name}`); return i >= 0 && args[i + 1] ? args[i + 1] : def; };
const ALL = ["tools", "studios", "websites", "cards-invites"];

if (flag("index")) { console.log(`storeImages.ts lists ${writeIndex()} items`); process.exit(0); }

const catArg = args.find((a) => !a.startsWith("--") && !args[args.indexOf(a) - 1]?.startsWith("--")) || "websites,cards-invites";
const cats = catArg === "all" ? ALL : catArg.split(",");
for (const c of cats) if (!ALL.includes(c)) { console.error(`Unknown category "${c}". Use: ${ALL.join(", ")} or all`); process.exit(1); }
const only = value("only", "") ? new Set(value("only", "").split(",")) : null;
const jobs = Math.max(1, Number(value("jobs", 2)));
const redo = flag("redo");

const inv = JSON.parse(readFileSync(join(OUT, "inventory.json"), "utf8")).items;
const DONE = join(WORK, "done");
mkdirSync(DONE, { recursive: true });
const items = inv.filter((i) => cats.includes(i.category) && (!only || only.has(i.slug)));
const todo = items.filter((i) => redo || only || !existsSync(join(DONE, `${i.slug}.json`)));
console.log(`${todo.length} to make (${items.length - todo.length} already done) in ${cats.join(", ")}`);

// The app's own dev server, started here unless --base is given.
let server = null;
let base = value("base", "");
if (!base) {
  base = "http://127.0.0.1:5199";
  const vite = join(REPO, "node_modules", "vite", "bin", "vite.js");
  if (!existsSync(vite)) { console.error("The app's packages are missing. In the project folder run:  npm install --no-package-lock"); process.exit(1); }
  server = spawn(process.execPath, [vite, "--port", "5199", "--strictPort", "--host", "127.0.0.1"], { cwd: REPO, stdio: "ignore" });
  let up = false;
  for (let t = 0; t < 90 && !up; t++) { await new Promise((r) => setTimeout(r, 1000)); up = await fetch(base).then((r) => r.ok, () => false); }
  if (!up) { console.error("The dev server did not start on port 5199."); server.kill(); process.exit(1); }
}
const stop = () => { try { server?.kill(); } catch { /* already gone */ } };
process.on("SIGINT", () => { stop(); process.exit(130); });

const limit = (pr, ms, what) => Promise.race([pr, new Promise((_, no) => setTimeout(() => no(new Error(`${what} took too long`)), ms))]);
const failed = [];
let next = 0, count = 0;
async function worker() {
  while (next < todo.length) {
    const item = todo[next++];
    const dir = join(WORK, "raw", item.slug);
    try {
      rmSync(dir, { recursive: true, force: true });
      const site = item.category === "websites" || item.category === "cards-invites";
      const got = site ? await limit(captureSite(base, item, dir), 240000, "capture") : await limit(captureApp(base, item, dir), 240000, "capture");
      const files = site ? await limit(composeSite(item, dir, got), 180000, "pictures") : await limit(composeApp(item, dir, got), 180000, "pictures");
      for (let n = files.length + 1; n <= 9; n++) rmSync(join(OUT, `${item.slug}_${n}.webp`), { force: true });
      const icon = join(OUT, `${item.slug}_icon.webp`);
      if (flag("icons") || !existsSync(icon)) await makeIcon(item, icon, site ? got.glyph : null);
      writeFileSync(join(DONE, `${item.slug}.json`), JSON.stringify({ id: item.id, pictures: files.length, got }));
      console.log(`${++count}/${todo.length} ok   ${item.slug} (${files.length} pictures)`);
    } catch (e) {
      failed.push(item.slug);
      console.log(`${++count}/${todo.length} FAIL ${item.slug}: ${String(e?.message || e).slice(0, 160)}`);
    }
  }
}
try {
  await Promise.all(Array.from({ length: jobs }, worker));
} finally {
  await closeBrowser();
  stop();
}
console.log(`storeImages.ts lists ${writeIndex()} items`);
if (failed.length) {
  writeFileSync(join(WORK, "failed.txt"), failed.join("\n") + "\n");
  console.log(`${failed.length} failed. Run again to retry them:  node make.mjs --only ${failed.join(",")}`);
} else console.log("All done.");
