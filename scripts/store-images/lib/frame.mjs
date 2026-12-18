// Play Store style frame: gradient, caption, device with a real screen inside. 1080x1920.
// Layouts: "phone" (one phone, whole device in view), "both" (laptop and phone), "pair" (two phones side by side).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { REPO } from "./paths.mjs";
const font = (n) => "data:font/woff2;base64," + readFileSync(join(REPO, "public", "fonts", n)).toString("base64");
const FONTS = `
@font-face{font-family:SG;src:url(${font("space-grotesk-latin-wght-normal.woff2")}) format("woff2");font-weight:300 700}
@font-face{font-family:InterX;src:url(${font("inter-latin-wght-normal.woff2")}) format("woff2");font-weight:100 900}
@font-face{font-family:HindX;src:url(${font("hind-devanagari-500-normal.woff2")}) format("woff2");font-weight:400 600;unicode-range:U+0900-097F}`;
export const THEME = {
  tools: ["#1e1b4b", "#3730a3", "#2563eb", "#93c5fd"],
  studios: ["#2e1065", "#6d28d9", "#c026d3", "#f0abfc"],
  websites: ["#042f2e", "#0f766e", "#0ea5e9", "#a5f3fc"],
  cards: ["#7f1d1d", "#e11d48", "#fb7185", "#fecdd3"],
  invites: ["#450a0a", "#9f1239", "#b45309", "#fde68a"],
};
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const uri = (p) => (p.startsWith("data:") ? p : "data:image/png;base64," + readFileSync(p).toString("base64"));
export function frameHtml({ theme, headline, sub, brand, screen, screen2, desktop, layout = "phone", chip }) {
  const [a, b, c, d] = THEME[theme];
  const phone = (src, w, extra = "") => `<div class="phone" style="width:${w}px;--s:${w / 760};border-radius:${96 * w / 760}px;padding:${22 * w / 760}px;${extra}"><div class="scr"><div class="sb"><span>9:41</span><span class="cam"></span><span class="ic">▂▄▆ ◔</span></div><img src="${uri(src)}"></div></div>`;
  let device;
  if (layout === "both") {
    device = `<div class="both"><div class="laptop"><div class="lid"><img src="${uri(desktop)}"></div><div class="base"></div></div>${phone(screen, 270, "position:absolute;right:40px;bottom:20px")}</div>`;
  } else if (layout === "pair") {
    device = `<div class="pair">${phone(screen, 470, "transform:rotate(-4deg)")}${phone(screen2, 470, "transform:rotate(4deg) translateY(60px)")}</div>`;
  } else device = `<div class="dev">${phone(screen, 580)}</div>`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>${FONTS}
*{box-sizing:border-box;margin:0}
html,body{width:1080px;height:1920px;overflow:hidden}
body{font-family:InterX,HindX,sans-serif;background:linear-gradient(160deg,${a} 0%,${b} 45%,${c} 100%);position:relative;color:#fff}
.blob{position:absolute;border-radius:50%;filter:blur(90px);opacity:.45}
.cap{position:absolute;top:110px;left:80px;right:80px;text-align:center}
.brand{display:inline-flex;align-items:center;gap:12px;font:600 30px SG;letter-spacing:.02em;opacity:.9;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.25);padding:10px 26px;border-radius:999px}
h1{font:700 92px/1.04 SG;letter-spacing:-.02em;margin-top:34px;text-wrap:balance}
p.sub{font:500 38px/1.3 InterX,HindX;margin-top:24px;color:${d};text-wrap:balance}
.dev{position:absolute;left:50%;transform:translateX(-50%);top:540px}
.phone{background:#0b0b0f;border-radius:96px;padding:22px;box-shadow:0 60px 120px rgba(0,0,0,.45),0 0 0 3px #2a2a33 inset}
.scr{position:relative;border-radius:calc(76px*var(--s));overflow:hidden;background:#0a0a0c;aspect-ratio:390/908;display:flex;flex-direction:column}
.sb{flex:0 0 auto;height:7%;display:flex;align-items:center;justify-content:space-between;padding:0 11% 0 12%;color:#fff;font:600 3.4cqw InterX,HindX;container-type:normal;position:relative}
.sb span{font-size:calc(26px*var(--s))}.sb .ic{font-size:calc(20px*var(--s));letter-spacing:2px}
.scr img{display:block;width:100%;flex:1 1 auto;min-height:0;object-fit:cover;object-position:top}
.cam{position:absolute;top:50%;left:50%;width:calc(26px*var(--s));height:calc(26px*var(--s));margin:calc(-13px*var(--s)) 0 0 calc(-13px*var(--s));border-radius:50%;background:#000;box-shadow:0 0 0 3px #1c1c22}
.pair{position:absolute;left:0;right:0;top:560px;display:flex;justify-content:center;gap:24px}
.both{position:absolute;left:40px;right:40px;top:580px;height:1220px}
.laptop{position:absolute;left:0;right:0;top:120px}
.lid{background:#0b0b0f;border-radius:30px 30px 0 0;padding:18px;box-shadow:0 50px 100px rgba(0,0,0,.4)}
.lid img{display:block;width:100%;aspect-ratio:16/10;object-fit:cover;object-position:top;border-radius:8px;background:#fff}
.base{height:34px;margin:0 -30px;background:linear-gradient(#d4d4d8,#a1a1aa);border-radius:0 0 26px 26px}
.chip{position:absolute;z-index:5;background:#fff;color:#18181b;font:600 34px InterX,HindX;padding:22px 32px;border-radius:28px;box-shadow:0 24px 60px rgba(0,0,0,.35);display:flex;gap:16px;align-items:center}
.chip i{font-style:normal;display:inline-grid;place-items:center;width:52px;height:52px;border-radius:16px;background:${c};color:#fff;font:700 30px SG}
</style></head><body>
<div class="blob" style="width:700px;height:700px;left:-250px;top:-150px;background:${d}"></div>
<div class="blob" style="width:800px;height:800px;right:-300px;bottom:-200px;background:${c}"></div>
<div class="cap"><span class="brand">${esc(brand)}</span><h1>${esc(headline)}</h1>${sub ? `<p class="sub">${esc(sub)}</p>` : ""}</div>
${device}
${chip ? `<div class="chip" style="${chip.pos}"><i>${esc(chip.icon)}</i>${esc(chip.text)}</div>` : ""}
</body></html>`;
}
