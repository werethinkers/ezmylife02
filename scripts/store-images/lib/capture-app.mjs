// Real screens of one business app or studio, captured from the app running locally.
import { openPage as open, CLEAN_CSS as CSS, sleep as wait } from "./browser.mjs";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { REPO } from "./paths.mjs";
const PHOTO = join(REPO, "public", "sample-photos", "salon.jpg");
async function settle(p) {
  await wait(1200);
  await p.keyboard.press("Escape").catch(() => {});
  await p.addStyleTag({ content: CSS }).catch(() => {});
  await wait(300);
}
const clickText = (p, rx) => p.evaluate((src) => {
  const re = new RegExp(src, "i");
  const b = [...document.querySelectorAll("button,[role=button],summary")].find((x) => re.test(x.textContent.trim()) && x.getBoundingClientRect().width > 0 && !x.disabled);
  if (b) { b.scrollIntoView({ block: "center" }); b.click(); return true; } return false;
}, rx.source);
// Positions of the parts of the app, measured in the page.
const measure = (p) => p.evaluate(() => {
  const top = (el) => el.getBoundingClientRect().top + window.scrollY;
  const vis = (el) => { const r = el.getBoundingClientRect(); return r.width > 30 && r.height > 8 && getComputedStyle(el).visibility !== "hidden"; };
  const own = (el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim();
  const main = document.querySelector("main") || document.body;
  const all = [...main.querySelectorAll("*")];
  // The app area ends where the "next you may need" / "about" sections start.
  const endEl = all.find((e) => /^(Next, you may need|About |Questions about|Works well with)/i.test(own(e)) && vis(e));
  const end = endEl ? top(endEl) : 1e9;
  const inApp = (e) => top(e) < end;
  const inputs = [...main.querySelectorAll("input:not([type=hidden]):not([type=file]),textarea,select")].filter((e) => vis(e) && inApp(e));
  const ctrls = [...main.querySelectorAll("select,[role=radiogroup],[role=radio],[role=switch],[role=tab],input[type=range],input[type=checkbox]")].filter((e) => vis(e) && inApp(e));
  const resRx = /^(Your answer|Your result|Your results|Result|Results|Subtotal|Total|Your plan|Your document|Output|Preview|Done|Compressed|Resized|Your photo|Your file|Before|After)\b/i;
  const res = all.find((e) => own(e).length < 40 && resRx.test(own(e)) && vis(e) && inApp(e) && (!inputs.length || top(e) > top(inputs[0]) - 50));
  const get = all.find((e) => /^What you (get|will get|'ll get)/i.test(own(e)) && vis(e));
  const file = !!main.querySelector("input[type=file]");
  return { firstInput: inputs.length ? top(inputs[0]) : null, n: inputs.length, ctrl: ctrls.length ? top(ctrls[0]) : null, res: res ? top(res) : null, get: get ? top(get) : null, end: end < 1e9 ? end : null, file, h: document.documentElement.scrollHeight };
});
const at = async (p, y, path) => { await p.keyboard.press("Escape").catch(() => {}); await p.addStyleTag({ content: CSS }).catch(() => {}); await p.evaluate((y) => window.scrollTo(0, Math.max(0, y)), y); await wait(450); await p.screenshot({ path }); };
export async function captureApp(base, item, dir) {
  const openPage = (path, o) => open(base, path, o);
  mkdirSync(dir, { recursive: true });
  const got = {};
  // 1. what it does (promo page)
  // The app's promo page when it has one (apps with their own page have one too), else the app itself.
  let p = await openPage(`/promo/${item.id}`);
  await settle(p);
  const hasPromo = await p.evaluate(() => /See what it does/i.test(document.body.innerText));
  if (!hasPromo) { await p.close(); p = await openPage(item.route); await settle(p); }
  got.promo = hasPromo ? 1 : 0;
  await p.screenshot({ path: join(dir, "hero.png") }); got.hero = 1;
  const gg = await p.evaluate(() => {
    const own = (el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim();
    const pick = (rx) => { const h = [...document.querySelectorAll("*")].find((e) => rx.test(own(e))); if (!h) return null; const box = h.parentElement; const t = box ? [...box.querySelectorAll("li,p,span")].map((e) => e.textContent.trim()).filter((s) => s && !rx.test(s) && s.length < 120) : []; return t[0] || null; };
    const hy = [...document.querySelectorAll("h2,h3")].find((e) => /^How it works/i.test(e.textContent.trim()));
    return { give: pick(/^What you give$/i), get: pick(/^What you get$/i), how: hy ? hy.getBoundingClientRect().top + window.scrollY : null };
  });
  got.give = gg.give; got.get = gg.get;
  if (gg.how != null) { await at(p, gg.how - 100, join(dir, "how.png")); got.how = 1; }
  await p.close();
  // 2-4. the app
  p = await openPage(item.route, { paid: item.id });
  await settle(p);
  let m = await measure(p);
  if (m.file) {
    const inp = await p.$("main input[type=file]") || await p.$("input[type=file]");
    if (inp) { try { await inp.uploadFile(PHOTO); got.upload = 1; await wait(4000); } catch {} }
  }
  if (await clickText(p, /^(Fill in an example|Load sample data|Try an example|Use sample|Use an example|Load example|Try with sample)/)) { got.example = 1; await wait(2500); }
  await p.keyboard.press("Escape").catch(() => {});
  m = await measure(p); got.m = m;
  // Apps that open with a sign-in screen: show what the promo page says instead of the sign-in.
  const gated = m.n === 0 && (await p.evaluate(() => /Sign up free|Welcome back|Sign in to use/i.test(document.body.innerText.slice(0, 4000))));
  if (gated && hasPromo) {
    await p.close();
    p = await openPage(`/promo/${item.id}`);
    await settle(p);
    const y = await p.evaluate(() => { const e = [...document.querySelectorAll("h2,h3,p,span,div")].find((x) => x.children.length < 3 && /^About this (app|studio)/i.test(x.textContent.trim())); return e ? e.getBoundingClientRect().top + window.scrollY : null; });
    await at(p, (y ?? 900) - 100, join(dir, "work.png")); got.work = "promo"; got.gated = 1;
    m = { ...m, ctrl: null, res: null, n: 0 };
  } else { await at(p, (m.firstInput ?? 260) - 230, join(dir, "work.png")); got.work = 1; }
  if (m.res != null) { await at(p, m.res - 140, join(dir, "result.png")); got.result = "app"; }
  if (m.ctrl != null && Math.abs(m.ctrl - (m.firstInput ?? 0)) > 350 && (m.res == null || Math.abs(m.ctrl - m.res) > 300)) { await at(p, m.ctrl - 260, join(dir, "controls.png")); got.controls = "options"; }
  else if (m.n > 6) { await at(p, (m.firstInput ?? 0) + 560, join(dir, "controls.png")); got.controls = "more"; }
  // A worked example the app keeps under "See an example".
  if (!got.result && !got.gated && (await clickText(p, /^See an example/))) {
    await wait(1200);
    const y = await p.evaluate(() => { const e = [...document.querySelectorAll("button,summary")].find((x) => /^See an example/i.test(x.textContent.trim())); return e ? e.getBoundingClientRect().top + window.scrollY : null; });
    if (y != null) { await at(p, y - 120, join(dir, "result.png")); got.result = "example"; }
  }
  // Studios and step-by-step apps: the next step.
  if (!got.controls && !got.gated && (await clickText(p, /^Next\b/))) {
    await wait(1200); m = await measure(p);
    await at(p, (m.firstInput ?? 260) - 300, join(dir, "controls.png")); got.controls = "step2";
  }
  if (!got.result && !got.gated && m.get != null) { await at(p, m.get - 120, join(dir, "result.png")); got.result = "whatyouget"; }
  await p.close();
  if (!got.result) {
    // What the promo page shows under "Preview & sample outputs" / "What you get".
    p = await openPage(item.route.startsWith("/tool/") ? `/promo/${item.id}` : item.route);
    await settle(p);
    const y = await p.evaluate(() => { const e = [...document.querySelectorAll("h2,h3,p,span,div")].find((x) => x.children.length < 3 && /^(Preview & sample outputs|What you get|You get)/i.test(x.textContent.trim())); return e ? e.getBoundingClientRect().top + window.scrollY : null; });
    if (y != null) { await at(p, y - 100, join(dir, "result.png")); got.result = "promo"; }
    await p.close();
  }
  // Little else to show: one more screen further down the app.
  if (!got.result && !got.controls && !got.how && !got.gated) {
    p = await openPage(item.route, { paid: item.id });
    await settle(p);
    const h = await p.evaluate(() => document.documentElement.scrollHeight);
    if (h > 1500) { await at(p, Math.min(1400, h - 844), join(dir, "more.png")); got.more = 1; }
    await p.close();
  }
  // 5. on a laptop
  p = await openPage(got.gated ? `/promo/${item.id}` : item.route, { width: 1440, height: 900, scale: 1, paid: item.id });
  await settle(p);
  if (got.example) { await clickText(p, /^Fill in an example/); await wait(1500); await p.evaluate(() => window.scrollTo(0, 0)); await wait(300); }
  await p.screenshot({ path: join(dir, "desk.png") }); got.desk = 1;
  await p.close();
  delete got.m.h;
  return got;
}
