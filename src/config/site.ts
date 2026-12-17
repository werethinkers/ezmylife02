/**
 * How many apps the site says it has, everywhere: page titles, meta descriptions, hero copy,
 * the pre-rendered pages (scripts/prerender-pages.mjs) and the MCP help text.
 *
 * Count live apps in the store (tools_catalog rows with is_live), round down to the nearest 5 and
 * add "+". Raise it when apps go live; the build warns when the catalogue files say more apps are
 * live than this, which usually means a catalogue migration has not been applied yet.
 * This file has no imports so build scripts and edge functions can read it too.
 */
export const APP_COUNT = "425+";
