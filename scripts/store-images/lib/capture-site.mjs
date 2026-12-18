// Real screens of one website or card design, drawn by capture.html with the design's own sample content,
// plus the /make page where people build their own.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { openPage, sleep, clean } from "./browser.mjs";

const CAP = "/scripts/store-images/capture.html";
const SETTLE = 3500; // designs fade in and load their fonts and photos

const clickFirst = (p, src) => p.evaluate((src) => {
  const re = new RegExp(src, "i");
  const b = [...document.querySelectorAll("button,[role=button]")].find((x) => re.test(x.textContent.trim()) && x.getBoundingClientRect().width > 0);
  if (b) { b.click(); return b.textContent.trim().slice(0, 40); }
  return null;
}, src);

// The second tab of a design's own top menu ("Membership plans", "Menu"), if it has one.
const clickSecondTab = (p) => p.evaluate(() => {
  const near = [...document.querySelectorAll("button,[role=tab],a")].filter((b) => {
    const r = b.getBoundingClientRect();
    const t = b.textContent.trim();
    return r.top < 160 && r.width > 20 && t && t.length < 24 && !/whatsapp|call|open/i.test(t);
  });
  const home = near.findIndex((b) => /^home$/i.test(b.textContent.trim()));
  const tab = home >= 0 ? near[home + 1] : null;
  if (tab) { tab.click(); return tab.textContent.trim(); }
  return null;
});

export async function captureSite(base, item, dir) {
  mkdirSync(dir, { recursive: true });
  const got = {};
  const url = (q) => `${CAP}?id=${encodeURIComponent(item.id)}${q || ""}`;

  const log = (m) => process.env.EZ_DEBUG && console.log(item.slug, m);
  // 1. the signature design, as people first see it
  let p = await openPage(base, url());
  await sleep(SETTLE);
  const meta = await p.evaluate(() => window.__meta);
  if (!meta) { await p.close(); throw new Error(`no design found for ${item.id}`); }
  got.family = meta.family; got.glyph = meta.glyph; got.themes = meta.themes.length; got.steps = meta.steps; got.tagline = meta.tagline;
  await p.screenshot({ path: join(dir, "hero.png") });

  log("2. what");
  // 2. what's inside: open the card, or the website's next page, or further down
  const opened = await clickFirst(p, "^(Tap to open|Open your|Open the|Tap here)");
  const tab = opened ? null : await clickSecondTab(p);
  if (opened || tab) {
    await sleep(SETTLE);
    if (opened) await p.evaluate(() => window.scrollTo(0, 0));
    got.result = opened ? "opened" : `tab:${tab}`;
  } else {
    const h = await p.evaluate(() => document.documentElement.scrollHeight);
    await p.evaluate((y) => window.scrollTo(0, y), Math.min(Math.round(844 * 0.85), Math.max(0, h - 844)));
    await sleep(1500);
    got.result = h > 1000 ? "scrolled" : "same";
  }
  await p.screenshot({ path: join(dir, "result.png") });
  await p.close();

  log("3. two");
  // 3. two more designs, side by side: picked to look as different as possible from the first and each other
  if (meta.themes.length > 2) {
    const [first, ...rest] = meta.themes;
    const a = rest.find((t) => t.dark !== first.dark) ?? rest.find((t) => t.s !== first.s) ?? rest[0];
    const b = rest.find((t) => t !== a && t.s !== a.s && t.s !== first.s && t.dark !== a.dark)
      ?? rest.find((t) => t !== a && t.s !== a.s && t.s !== first.s) ?? rest.find((t) => t !== a);
    for (const [t, name] of [[a, "theme2"], [b, "theme3"]]) {
      p = await openPage(base, url(`&theme=${encodeURIComponent(t.id)}`));
      await sleep(SETTLE);
      await p.screenshot({ path: join(dir, `${name}.png`) });
      await p.close();
    }
    got.pair = [a.id, b.id];
  }

  log("4. making");
  // 4. making it: the /make page with its steps and live preview
  p = await openPage(base, item.route);
  await sleep(2500);
  await clean(p);
  await sleep(300);
  await p.screenshot({ path: join(dir, "make.png") });
  await p.close();

  log("5. on a");
  // 5. on a laptop
  p = await openPage(base, url(), { width: 1440, height: 900, scale: 1 });
  await sleep(SETTLE);
  await p.screenshot({ path: join(dir, "desk.png") });
  await p.close();
  return got;
}
