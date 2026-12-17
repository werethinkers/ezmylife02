// Checks that no built page can flash its plain-text placeholder before the app loads.
//
// The build writes each public page's text into <div id="root"> as <main data-static> (scripts/prerender-*.mjs),
// for search engines and browsers without JavaScript. index.html hides #root > [data-static] while the app
// loads, shows it after 4s in case the app never starts, and shows it at once when JavaScript is off.
// This fails if a built page has a placeholder without data-static, or is missing any of those rules.
//
// Runs after every "npm run build" (the "postbuild" script). By hand: node scripts/check-placeholder.mjs [dist]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.resolve(ROOT, process.argv[2] ?? "dist");

const HIDE = /#root\s*>\s*\[data-static\]\s*\{[^}]*visibility:\s*hidden[^}]*animation:[^};]*\bez-static-reveal\b[^}]*\}/;
const REVEAL = /@keyframes\s+ez-static-reveal\s*\{[^{}]*\{[^}]*visibility:\s*visible[^}]*\}\s*\}/;
const NO_JS = /<noscript>\s*<style>[^<]*#root\s*>\s*\[data-static\]\s*\{[^}]*visibility:\s*visible[^}]*animation:\s*none[^}]*\}[^<]*<\/style>\s*<\/noscript>/;
const HAS_STATIC = /\sdata-static(?=[\s>=])/;

function htmlFiles(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) htmlFiles(p, out);
    else if (e.name.endsWith(".html")) out.push(p);
  }
  return out;
}

/** The problems with one page, or [] if it has no placeholder or a correct one. */
export function placeholderProblems(html) {
  const open = /<div id="root"[^>]*>/.exec(html);
  if (!open) return [];
  const after = html.slice(open.index + open[0].length);
  const inside = after.slice(0, after.search(/<\/body>/i) < 0 ? undefined : after.search(/<\/body>/i));
  const first = /^\s*<([a-zA-Z][\w-]*)[^>]*>/.exec(inside);
  if (!first || /^\s*<\/div>/.test(inside)) return []; // empty #root: nothing to flash

  const problems = [];
  if (!HAS_STATIC.test(first[0])) problems.push(`placeholder <${first[1]}> in #root has no data-static`);
  const firstAt = inside.indexOf(first[0].trimStart());
  for (const m of inside.matchAll(/<main\b[^>]*>/g)) {
    if (m.index !== firstAt && !HAS_STATIC.test(m[0])) problems.push("a <main> in #root has no data-static");
  }
  const head = html.slice(0, Math.max(0, html.search(/<\/head>/i)));
  if (!HIDE.test(head)) problems.push("<head> lacks the rule hiding #root > [data-static] (visibility: hidden + ez-static-reveal animation)");
  if (!REVEAL.test(head)) problems.push("<head> lacks @keyframes ez-static-reveal (the 4s fallback)");
  if (!NO_JS.test(head)) problems.push("<head> lacks the <noscript> style showing the placeholder without JavaScript");
  return [...new Set(problems)];
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!fs.existsSync(dist)) {
    console.error(`check-placeholder: ${path.relative(ROOT, dist) || dist} not found. Run the build first.`);
    process.exit(1);
  }
  const files = htmlFiles(dist);
  let withPlaceholder = 0;
  const failures = [];
  for (const file of files) {
    const html = fs.readFileSync(file, "utf8");
    if (/<div id="root"[^>]*>\s*<[a-zA-Z]/.test(html)) withPlaceholder++;
    const problems = placeholderProblems(html);
    if (problems.length) failures.push([path.relative(dist, file), problems]);
  }
  if (failures.length) {
    console.error(`check-placeholder: ${failures.length} of ${files.length} built pages can flash plain text before the app loads:`);
    for (const [file, problems] of failures.slice(0, 20)) console.error(`  ${file}: ${problems.join("; ")}`);
    if (failures.length > 20) console.error(`  ...and ${failures.length - 20} more`);
    console.error("Placeholders are written by scripts/prerender-apps.mjs and scripts/prerender-pages.mjs; the rules live in index.html.");
    process.exit(1);
  }
  console.log(`check-placeholder: ${withPlaceholder} pages with a placeholder, all hidden until the app loads (${files.length} HTML files checked).`);
}
