// Rewrites src/data/storeImages.ts from the files in public/store-images, and marks each item's status in inventory.json.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { OUT, REPO } from "./paths.mjs";

export function writeIndex() {
  const invPath = join(OUT, "inventory.json");
  const inv = JSON.parse(readFileSync(invPath, "utf8"));
  const files = new Set(readdirSync(OUT));
  const lines = [];
  for (const it of inv.items) {
    const shots = [];
    for (let n = 1; files.has(`${it.slug}_${n}.webp`); n++) shots.push(`/store-images/${it.slug}_${n}.webp`);
    const icon = files.has(`${it.slug}_icon.webp`) ? `/store-images/${it.slug}_icon.webp` : undefined;
    it.images_planned = shots.length || null;
    it.status = shots.length ? "done" : icon ? "icon only" : "not started";
    if (!shots.length && !icon) continue;
    lines.push(`  ${JSON.stringify(it.id)}: { ${icon ? `icon: ${JSON.stringify(icon)}, ` : ""}screenshots: ${JSON.stringify(shots)} },`);
  }
  writeFileSync(invPath, JSON.stringify(inv, null, 2) + "\n");
  const ts = `// Play Store-style pictures for each item: an icon and 4-6 portrait screenshots, all WebP.
// Files live in public/store-images/ as <slug>_icon.webp and <slug>_1.webp, <slug>_2.webp ...
// Written by scripts/store-images (node make.mjs); run it again after adding pictures instead of editing by hand.
export type StoreImages = { icon?: string; screenshots: string[] };
export const STORE_IMAGES: Readonly<Record<string, StoreImages>> = {
${lines.join("\n")}
};

export const storeImagesFor = (id: string): StoreImages | undefined => STORE_IMAGES[id];
`;
  writeFileSync(join(REPO, "src", "data", "storeImages.ts"), ts);
  return lines.length;
}
