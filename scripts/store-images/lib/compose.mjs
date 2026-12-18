// Puts the captured screens into Play Store style pictures: public/store-images/<slug>_<n>.webp.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { frameHtml } from "./frame.mjs";
import { shot } from "./browser.mjs";
import { appCaptions, siteCaptions } from "./captions.mjs";
import { OUT } from "./paths.mjs";

async function render(item, n, opts) {
  const out = join(OUT, `${item.slug}_${n}.webp`);
  await shot(frameHtml(opts), { width: 1080, height: 1920, out });
  return out;
}

// Business apps and studios: hero, the app at work, the result, the controls, then phone + laptop.
export async function composeApp(item, dir, got) {
  const theme = item.category === "studios" ? "studios" : "tools";
  const brand = item.category === "studios" ? "EZYOURLIFE · Studio" : "EZYOURLIFE · Business app";
  const c = appCaptions(item, got);
  const has = (f) => existsSync(join(dir, `${f}.png`));
  const plan = ["hero", "work"];
  if (has("result")) plan.push("result");
  if (has("controls")) plan.push("controls");
  if (plan.length < 4 && has("how")) plan.push("how");
  if (plan.length < 4 && has("more")) plan.push("more");
  const files = [];
  for (const key of plan) files.push(await render(item, files.length + 1, { theme, brand, headline: c[key].h, sub: c[key].s, screen: join(dir, `${key}.png`) }));
  files.push(await render(item, files.length + 1, { theme, brand, layout: "both", headline: c.desk.h, sub: c.desk.s, screen: join(dir, "hero.png"), desktop: join(dir, "desk.png") }));
  return files;
}

// Websites and cards: the design, what's inside, other designs, making it, then phone + laptop.
export async function composeSite(item, dir, got) {
  const card = item.category === "cards-invites";
  const theme = !card ? "websites" : got.family === "celebration" ? "cards" : "invites";
  const brand = card ? "EZYOURLIFE · Card & invite" : "EZYOURLIFE · Website";
  const c = siteCaptions(item, got);
  const files = [];
  const one = async (key, screen) => files.push(await render(item, files.length + 1, { theme, brand, headline: c[key].h, sub: c[key].s, screen: join(dir, screen) }));
  await one("hero", "hero.png");
  if (got.result !== "same") await one("result", "result.png");
  if (got.pair) files.push(await render(item, files.length + 1, { theme, brand, layout: "pair", headline: c.pair.h, sub: c.pair.s, screen: join(dir, "theme2.png"), screen2: join(dir, "theme3.png") }));
  await one("make", "make.png");
  files.push(await render(item, files.length + 1, { theme, brand, layout: "both", headline: c.desk.h, sub: c.desk.s, screen: join(dir, "hero.png"), desktop: join(dir, "desk.png") }));
  return files;
}
