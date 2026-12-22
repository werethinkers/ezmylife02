// Loads the app data files (TypeScript, with the "@/…" alias) into Node for the launch scripts.
// Uses Vite's own loader, so nothing extra needs installing.
import { createServer } from "vite";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

/** Loads files through Vite's SSR loader one after another (see loadApps for why not in parallel). */
async function loadInOrder(server, files) {
  const mods = [];
  for (const f of files) mods.push(await server.ssrLoadModule("/" + f));
  return mods;
}

export async function loadApps() {
  const server = await createServer({
    root: ROOT,
    configFile: false,
    logLevel: "error",
    appType: "custom",
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
    resolve: { alias: { "@": path.join(ROOT, "src") } },
  });
  try {
    // One at a time, never in parallel: Vite's SSR loader hands out a module's export object before the module has
    // finished running, so two parallel loads that reach the same file by different paths (e.g. "./catalog" and
    // "/src/data/catalog/index.ts") can see it half-built — that made the build fail at random with
    // "Cannot convert undefined or null to object" in src/data/toolsDatabase.ts.
    const [registry, prices, specs, db, goals, catalog, seo, placements, detail] = await loadInOrder(server, [
      "src/apps/registry.ts",
      "src/apps/prices.ts",
      "supabase/functions/_shared/appSpecs.ts",
      "src/data/toolsDatabase.ts",
      "src/data/goals.ts",
      "src/data/catalog/index.ts",
      "src/lib/appSeo.ts",
      "src/data/placements.ts",
      "src/lib/appDetail.ts",
    ]);
    // Older apps are plain screens listed in one map; read its keys from the file text.
    const native = fs.readFileSync(path.join(ROOT, "src/components/tools/NativeToolRenderer.tsx"), "utf8");
    const block = native.slice(native.indexOf("const nativeTools"), native.indexOf("\n};", native.indexOf("const nativeTools")));
    const nativeIds = new Set([...block.matchAll(/^\s*"([^"]+)":/gm)].map((m) => m[1]));
    return {
      APPS: registry.APPS,
      APP_GROUPS: registry.APP_GROUPS,
      DEFAULT_PRICES: prices.DEFAULT_PRICES,
      PRICE_GROUPS: prices.PRICE_GROUPS,
      BROWSER_ONLY: prices.BROWSER_ONLY,
      USAGE_GATED: prices.USAGE_GATED,
      REMOVED_APPS: prices.REMOVED_APPS,
      priceIdFor: prices.priceIdFor,
      APP_SPECS: specs.APP_SPECS,
      SPEC_GROUPS: specs.SPEC_GROUPS,
      catalogue: db.toolsDatabase,
      CATALOG_GROUPS: catalog.CATALOG_GROUPS,
      CATEGORY_INFO: goals.CATEGORY_INFO,
      GOALS: goals.GOALS,
      KIND_TEXT: goals.KIND_TEXT,
      KIND_BY_ENGINE: goals.KIND_BY_ENGINE,
      categoryInfo: goals.categoryInfo,
      registerCategories: goals.registerCategories,
      giveGetFor: goals.giveGetFor,
      APP_GIVE_GET: goals.APP_GIVE_GET,
      nativeIds,
      seo,
      appDetail: detail.appDetail,
      PLACEMENT_IDS: placements.PLACEMENT_IDS,
    };
  } finally {
    await server.close();
  }
}

/** The price a page shows for an app, in credits, or undefined when the code has no default. */
export function displayPrice(d, id) {
  const p = d.DEFAULT_PRICES[d.priceIdFor(id)] ?? d.DEFAULT_PRICES[id];
  if (p) return p;
  return d.BROWSER_ONLY.has(id) ? 1 : undefined;
}

/** Loads any of the site's TypeScript files into Node, keyed by path. */
export async function loadModules(files) {
  const server = await createServer({
    root: ROOT,
    configFile: false,
    logLevel: "error",
    appType: "custom",
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
    resolve: { alias: { "@": path.join(ROOT, "src") } },
  });
  try {
    const mods = await loadInOrder(server, files);
    return Object.fromEntries(files.map((f, i) => [f, mods[i]]));
  } finally {
    await server.close();
  }
}

/** Where an app's page lives: its own page when it has one (dedicatedRoute), else /tool/<id>. */
export const hrefOf = (app) => app.dedicatedRoute ?? `/tool/${encodeURIComponent(app.id)}`;

/**
 * Live apps from outside developers (ids "dev-*"). They exist only in the database, not in the
 * catalogue files, so the build reads them with the public key to give each its own page and sitemap
 * entry. Never fails a build: on any problem it warns and returns [] (the apps still work, they just
 * miss this build's sitemap).
 */
let devAppsOnce;
export function loadLiveDevApps(opts) {
  devAppsOnce ??= fetchLiveDevApps(opts);
  return devAppsOnce;
}

async function fetchLiveDevApps({ log = console.warn } = {}) {
  const env = { ...readDotEnv(), ...process.env };
  // Same public fallbacks as src/integrations/supabase/client.ts.
  const url = (env.VITE_SUPABASE_URL || "https://cmwnjexfpcfpoeyemxhb.supabase.co").replace(/\/+$/, "");
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_0d1Osr0mqhLIlJHUW-nJqQ_g65tRdbr";
  try {
    const res = await fetch(`${url}/rest/v1/tools_catalog?select=id,name,description,category,tool_types&is_live=eq.true&id=like.dev-*&order=id`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rows = await res.json();
    return rows
      .filter((r) => typeof r.id === "string" && /^dev-[a-z0-9-]+$/.test(r.id) && r.name)
      .map((r) => ({ id: r.id, name: r.name, description: r.description ?? "", category: r.category ?? "", toolType: r.tool_types ?? [], isLive: true, source: "developer" }));
  } catch (e) {
    log(`Developer apps not read for the sitemap (${e.message}); they still work, and join the sitemap at the next build.`);
    return [];
  }
}

function readDotEnv() {
  try {
    const text = fs.readFileSync(path.join(ROOT, ".env"), "utf8");
    return Object.fromEntries([...text.matchAll(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"\r\n]*)"?\s*$/gm)].map((m) => [m[1], m[2]]));
  } catch {
    return {};
  }
}
