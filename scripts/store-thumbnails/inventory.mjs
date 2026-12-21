// Reads every store item from the app's own code and writes:
//   inventory.json     the list: category, id, name, group, and the thumbnail file it gets
//   .work/items.json   everything the templates draw from (fields, sample values, results, themes)
// The app's data files are bundled with esbuild; outside packages (React, icons…) are replaced by
// harmless stand-ins, since only the plain data is read.
import * as esbuild from "esbuild";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { INVENTORY, OUT_DIR, REPO, WORK } from "./lib/paths.mjs";

const ENTRY = `
import { toolsDatabase } from "@/data/toolsDatabase";
import { CATALOG_GROUPS } from "@/data/catalog";
import { STUDIO_TABS } from "@/data/studios";
import { CATALOG, CATEGORIES } from "@/instant/catalog";
import { GROUPS } from "@/instant/catalog/groups";
import { APP_GROUPS } from "@/apps/defs/groups";
const safe = (f) => { try { return f(); } catch (e) { return null; } };
function defData(d) {
  if (!d) return null;
  const o = { engine: d.engine, intro: d.intro, steps: d.steps, cta: d.cta, youGet: d.youGet, sample: d.sample, note: d.note };
  if (d.fields) o.fields = d.fields.map((f) => ({ key: f.key, label: f.label, type: f.type, placeholder: f.placeholder, options: f.options && f.options.slice(0, 8), default: f.default, columns: f.columns && f.columns.map((c) => c.label), defaultRows: f.defaultRows }));
  if (d.engine === "calc") o.calcOut = safe(() => d.calc(d.sample));
  if (d.engine === "tracker") {
    o.itemName = d.itemName;
    o.columns = d.columns.map((c) => ({ key: c.key, label: c.label, type: c.type, minor: !!c.minor }));
    o.rows = d.sample.map((r, i) => { const row = { ...r, id: "r" + i }; for (const c of d.columns) if (c.computed) row[c.key] = safe(() => c.computed(row)); return row; });
    o.summary = d.summary ? safe(() => d.summary(o.rows)) : null;
    o.tones = d.rowTone ? o.rows.map((r) => safe(() => d.rowTone(r)) || null) : null;
  }
  if (d.engine === "chat") { o.welcome = d.welcome; o.suggestions = d.suggestions; }
  if (d.engine === "image") { o.promptPlaceholder = d.promptPlaceholder; o.styles = d.styles; o.ideas = d.ideas; }
  if (d.engine === "vision") { o.mode = d.mode; }
  if (d.engine === "convert") { o.converter = d.converter; o.acceptLabel = d.acceptLabel; o.outputLabel = d.outputLabel; o.options = d.options && d.options.map((f) => ({ label: f.label, options: f.options })); }
  if (d.engine === "preset") { o.exam = d.exam; o.items = d.items; }
  if (d.engine === "studio") { o.variants = d.variants; o.photo = d.photo; }
  if (d.engine === "analyse") o.upload = d.upload && { label: d.upload.label, kinds: d.upload.kinds };
  if (d.engine === "coach") o.suggestions = d.suggestions;
  if (d.pages) o.pages = d.pages;
  return o;
}
const defs = {};
for (const g of Object.values(APP_GROUPS)) Object.assign(defs, g);
const studioIds = new Set(STUDIO_TABS.flatMap((t) => t.ids));
const studioTab = {};
for (const t of STUDIO_TABS) for (const id of t.ids) studioTab[id] = t.label;
const items = [];
const seen = new Set();
for (const t of [...toolsDatabase, ...Object.values(CATALOG_GROUPS).flat()]) {
  if (seen.has(t.id) || !t.isLive) continue;
  seen.add(t.id);
  const studio = studioIds.has(t.id);
  items.push({ category: studio ? "studios" : "tools", id: t.id, name: t.name, group: studio ? studioTab[t.id] : t.category,
    summary: t.description, route: t.dedicatedRoute || "/tool/" + t.id, def: defData(defs[t.id]) });
}
const groupName = {};
for (const gs of Object.values(GROUPS)) for (const g of gs) for (const id of g.ids) groupName[id] = g.name;
const catName = Object.fromEntries(CATEGORIES.map((c) => [c.id, c.name]));
const CARD_CATS = new Set(["celebrations", "festivals", "events"]);
for (const p of CATALOG) {
  items.push({ category: CARD_CATS.has(p.category) ? "cards-invites" : "websites", id: p.id, name: p.name, group: groupName[p.id] || catName[p.category] || "",
    summary: p.tagline, route: "/make/" + p.id,
    product: { family: p.family, category: p.category, tagline: p.tagline, description: p.description, glyph: p.glyph, seasonal: p.seasonal,
      themes: p.themes.slice(0, 5).map((t) => ({ id: t.id, name: t.name, dark: t.dark, s: t.s, c: t.c, f: t.f })),
      sample: p.sample, titleField: p.titleField, opts: p.opts } });
}
module.exports = items;
`;

// Packages outside the app's own source become a stand-in that answers every property and call.
const STUB = `const pr=new Proxy({},{get:(t,k)=>k==='then'?undefined:p});const h={get:(t,k)=>k==='__esModule'?false:(k===Symbol.toPrimitive?()=>'':(k==='then'?undefined:p)),apply:()=>p,construct:()=>p,getPrototypeOf:()=>pr};const p=new Proxy(function(){},h);module.exports=p;`;
const stub = {
  name: "stub",
  setup(b) {
    b.onResolve({ filter: /^[^./]/ }, (a) => (a.path.startsWith("node:") || a.path.startsWith("@/") ? undefined : { path: a.path, namespace: "stub" }));
    b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: STUB, loader: "js" }));
  },
};

mkdirSync(WORK, { recursive: true });
const out = join(WORK, "inventory-bundle.cjs");
await esbuild.build({
  stdin: { contents: ENTRY, resolveDir: REPO, loader: "js" },
  bundle: true, platform: "node", format: "cjs", outfile: out, logLevel: "error",
  alias: { "@": join(REPO, "src") }, plugins: [stub],
  loader: { ".css": "empty", ".png": "empty", ".jpg": "empty", ".jpeg": "empty", ".svg": "empty", ".webp": "empty", ".mp3": "empty" },
});
const items = createRequire(import.meta.url)(out);

const ORDER = ["tools", "studios", "websites", "cards-invites"];
items.sort((a, b) => ORDER.indexOf(a.category) - ORDER.indexOf(b.category));
const counts = Object.fromEntries(ORDER.map((c) => [c, items.filter((i) => i.category === c).length]));
const rel = (i) => join(OUT_DIR[i.category], `${i.id}.webp`).slice(REPO.length + 1).replace(/\\/g, "/");
writeFileSync(join(WORK, "items.json"), JSON.stringify(items));
writeFileSync(INVENTORY, JSON.stringify({
  generated: new Date().toISOString().slice(0, 10),
  source: "src/data/toolsDatabase.ts, src/data/catalog, src/data/studios.ts, src/apps/defs, src/instant/catalog",
  counts, total: items.length,
  items: items.map((i, n) => ({ no: n + 1, category: i.category, id: i.id, name: i.name, group: i.group, file: rel(i) })),
}, null, 1) + "\n");
console.log(`${items.length} items: ${ORDER.map((c) => `${counts[c]} ${c}`).join(", ")}`);
