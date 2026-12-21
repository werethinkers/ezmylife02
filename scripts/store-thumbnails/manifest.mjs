// Lists every thumbnail in src/data/previewManifest.ts and points the cards at the WebP files.
//   node manifest.mjs            rewrite the two id lists from the .webp files in the two folders
//   node manifest.mjs --clean    also delete each tool's and studio's old .jpg/.png picture once its .webp exists
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { INVENTORY, REPO } from "./lib/paths.mjs";

const inv = JSON.parse(readFileSync(INVENTORY, "utf8")).items;
const has = (i) => existsSync(join(REPO, i.file));
const app = inv.filter((i) => (i.category === "tools" || i.category === "studios") && has(i)).map((i) => i.id).sort();
const design = inv.filter((i) => (i.category === "websites" || i.category === "cards-invites") && has(i)).map((i) => i.id).sort();

const file = join(REPO, "src/data/previewManifest.ts");
let src = readFileSync(file, "utf8");
const list = (ids) => ids.map((id) => `  ${JSON.stringify(id)},`).join("\n");
src = src.replace(/(?:^\/\/[^\n]*\n)*export const APP_PREVIEW_IDS: ReadonlySet<string> = new Set\(\[\n[\s\S]*?\n\]\);/m,
  `// Card thumbnails: one 16:9 WebP (1200 × 675) per item, made by scripts/store-thumbnails from each app's
// own fields, sample values and results. Tools and studios live in public/app-previews/<id>.webp,
// websites and cards in public/design-previews/<id>.webp. Rewritten by \`node manifest.mjs\` there.
// An id listed here shows that picture first; any other app keeps the preview saved for it in the catalogue.
export const APP_PREVIEW_IDS: ReadonlySet<string> = new Set([\n${list(app)}\n]);`);
src = src.replace(/(?:^\/\/[^\n]*\n)*export const DESIGN_PREVIEW_IDS: ReadonlySet<string> = new Set\(\[\n[\s\S]*?\n\]\);/m,
  `// 16:9 thumbnails of websites and cards, in public/design-previews/<product id>.webp.\nexport const DESIGN_PREVIEW_IDS: ReadonlySet<string> = new Set([\n${list(design)}\n]);`);
src = src.replace("(APP_PREVIEW_IDS.has(id) ? `/app-previews/${id}.jpg`", "(APP_PREVIEW_IDS.has(id) ? `/app-previews/${id}.webp`").replace("(DESIGN_PREVIEW_IDS.has(id) ? `/design-previews/${id}.jpg`", "(DESIGN_PREVIEW_IDS.has(id) ? `/design-previews/${id}.webp`");
writeFileSync(file, src);
console.log(`previewManifest.ts: ${app.length} tools and studios, ${design.length} websites and cards`);

if (process.argv.includes("--clean")) {
  let n = 0;
  for (const dir of ["app-previews"]) { // design-previews keeps its phone-shaped .jpg pictures for the home page rail
    const d = join(REPO, "public", dir);
    for (const f of readdirSync(d)) {
      const m = f.match(/^(.+)\.(jpe?g|png)$/i);
      if (m && existsSync(join(d, `${m[1]}.webp`))) { rmSync(join(d, f)); n++; }
    }
  }
  console.log(`Deleted ${n} old pictures that now have a .webp`);
}
