// Saves the original LinkedIn profile pictures of the approved TiE attendees into the repo.
//   node scripts/tie-save-photos.mjs
// Reads the photo URL of each person from src/data/tie/people.json, downloads the original bytes
// to public/tie/photos/<handle>.<ext>, and records the extension in src/data/tie/photos.json.
// Needs outbound access to media.licdn.com. Safe to re-run: files already saved are skipped.
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const people = JSON.parse(fs.readFileSync(path.join(root, "src/data/tie/people.json"), "utf8"));
const outDir = path.join(root, "public/tie/photos");
const mapFile = path.join(root, "src/data/tie/photos.json");
fs.mkdirSync(outDir, { recursive: true });
const saved = fs.existsSync(mapFile) ? JSON.parse(fs.readFileSync(mapFile, "utf8")) : {};

const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };
const todo = people.filter((p) => p.ph && !(saved[p.h] && fs.existsSync(path.join(outDir, `${p.h}.${saved[p.h]}`))));
console.log(`${people.filter((p) => p.ph).length} photos listed, ${todo.length} to download`);

let done = 0, failed = [];
async function one(p) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(p.ph, { headers: { "user-agent": "Mozilla/5.0" } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const type = (res.headers.get("content-type") || "").split(";")[0].trim();
      const ext = EXT[type] || "jpg";
      fs.writeFileSync(path.join(outDir, `${p.h}.${ext}`), Buffer.from(await res.arrayBuffer()));
      saved[p.h] = ext;
      return;
    } catch (e) {
      if (attempt === 3) failed.push(`${p.h}: ${e.message}`);
      else await new Promise((r) => setTimeout(r, 800 * attempt));
    }
  }
}
const queue = [...todo];
await Promise.all(Array.from({ length: 6 }, async () => {
  while (queue.length) { await one(queue.shift()); if (++done % 50 === 0) console.log(`${done}/${todo.length}`); }
}));
fs.writeFileSync(mapFile, JSON.stringify(Object.fromEntries(Object.entries(saved).sort()), null, 0));
console.log(`saved ${Object.keys(saved).length}, failed ${failed.length}`);
if (failed.length) { console.log(failed.slice(0, 20).join("\n")); process.exitCode = 1; }
