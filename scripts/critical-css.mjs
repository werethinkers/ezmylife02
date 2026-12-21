// Lets the first screen paint without waiting for the full stylesheet (~300 KB, ~44 KB gzipped).
//
// Beasties reads the finished home page and inlines only the CSS its first screen uses (a few KB), then
// turns the stylesheet link into a non-blocking, high-priority preload (made a stylesheet on load) with a
// <noscript> fallback. Every page this build writes shares the same shell and the same stylesheet link,
// so the result for the home page is applied to all of them: one Beasties run instead of one per page.
// src/main.tsx waits for the full stylesheet before React draws, so the app itself never shows unstyled.
//
// Runs at the end of "vite build", after the pages for search are written (scripts/prerender-apps.mjs).
// Never fails a build: without Beasties installed, or on any error, pages keep the normal blocking link.
import fs from "node:fs";
import path from "node:path";

const STYLESHEET = /<link rel="stylesheet"[^>]*href="\/assets\/index-[^"]+\.css"[^>]*>/;

function htmlFiles(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) htmlFiles(p, out);
    else if (e.name.endsWith(".html")) out.push(p);
  }
  return out;
}

export async function inlineCriticalCss({ dist, log = console.log } = {}) {
  let Beasties;
  try {
    ({ default: Beasties } = await import("beasties"));
  } catch {
    log("Critical CSS skipped: the beasties package is not installed (bun add -d beasties). Pages keep the blocking stylesheet.");
    return { pages: 0 };
  }
  const homeFile = path.join(dist, "index.html");
  const home = fs.readFileSync(homeFile, "utf8");
  const link = home.match(STYLESHEET)?.[0];
  if (!link) {
    log("Critical CSS skipped: dist/index.html has no main stylesheet link.");
    return { pages: 0 };
  }

  const beasties = new Beasties({
    path: dist,
    publicPath: "/",
    preload: "swap", // <link rel="preload" as="style" onload="this.rel='stylesheet'">: fetched at high priority, never blocks paint
    noscriptFallback: true,
    pruneSource: false, // the stylesheet itself stays whole: the app needs all of it
    reduceInlineStyles: false, // leave the first-paint colours in index.html alone
    mergeStylesheets: true,
    inlineFonts: false,
    preloadFonts: false,
    compress: true,
    logLevel: "warn",
  });
  const out = await beasties.process(home);

  // Beasties writes: <style>critical</style><link rel="preload" … onload=…><noscript><link …></noscript>
  const at = out.indexOf("onload=\"this.rel='stylesheet'\"");
  const start = at < 0 ? -1 : out.lastIndexOf("<style>", at);
  const end = at < 0 ? -1 : out.indexOf("</noscript>", at);
  if (start < 0 || end < 0) {
    log("Critical CSS skipped: Beasties output had an unexpected shape.");
    return { pages: 0 };
  }
  const snippet = out.slice(start, end + "</noscript>".length);

  let pages = 0;
  for (const file of htmlFiles(dist)) {
    const html = fs.readFileSync(file, "utf8");
    if (!html.includes(link)) continue;
    fs.writeFileSync(file, html.replace(link, () => snippet));
    pages++;
  }
  const inline = snippet.length - snippet.slice(snippet.indexOf("</style>")).length;
  log(`Critical CSS: ${(inline / 1024).toFixed(1)} KB inlined, full stylesheet non-blocking on ${pages} pages.`);
  return { pages, snippet };
}
