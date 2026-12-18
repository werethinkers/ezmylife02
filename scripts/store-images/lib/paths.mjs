// Folders the script uses, worked out from where it sits, so it runs the same on Windows, Mac and Linux.
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
export const HERE = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const REPO = resolve(HERE, "..", "..");
export const OUT = join(REPO, "public", "store-images");
export const WORK = join(HERE, ".work");
