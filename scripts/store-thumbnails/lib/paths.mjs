import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(here, "..");                 // scripts/store-thumbnails
export const REPO = resolve(ROOT, "..", "..");           // the app
export const ASSETS = join(ROOT, "assets");
export const WORK = join(ROOT, ".work");                 // scratch (git-ignored)
export const INVENTORY = join(ROOT, "inventory.json");
/** Where each category's thumbnails go: the folders the store cards already read. */
export const OUT_DIR = {
  tools: join(REPO, "public", "app-previews"),
  studios: join(REPO, "public", "app-previews"),
  websites: join(REPO, "public", "design-previews"),
  "cards-invites": join(REPO, "public", "design-previews"),
};
