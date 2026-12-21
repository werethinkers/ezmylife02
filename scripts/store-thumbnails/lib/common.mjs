// Shared look for every thumbnail: the dark canvas, glass panels, type and small helpers.
// Each picture is laid out at 600 × 338 CSS pixels and shot at 2x, then cut to 1200 × 675.
import { pathToFileURL } from "node:url";
import { join } from "node:path";
import { REPO, ASSETS } from "./paths.mjs";

export const W = 600;
export const H = 338;

export const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
export const fileUrl = (p) => pathToFileURL(p).href;
export const pub = (p) => fileUrl(join(REPO, "public", p));
export const asset = (p) => fileUrl(join(ASSETS, p));

/** Repeatable pseudo-random numbers from a string, so the same item always gets the same picture. */
export function rng(seed) {
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h ^= h << 13; h ^= h >>> 17; h ^= h << 5;
    return ((h >>> 0) % 100000) / 100000;
  };
}
export const pick = (r, list) => list[Math.floor(r() * list.length) % list.length];

export const inr = (n) => (Number(n) < 0 ? "−" : "") + "₹" + Math.abs(Math.round(Number(n) || 0)).toLocaleString("en-IN");
export const num = (n) => Math.round(Number(n) || 0).toLocaleString("en-IN");
export const clip = (s, n) => { s = String(s ?? "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1).replace(/[\s,;:.–-]+\S*$/, "") + "…" : s; };
export const cap = (s) => String(s ?? "").charAt(0).toUpperCase() + String(s ?? "").slice(1);
export const fmtDate = (s) => {
  const d = new Date(s);
  return isNaN(d) ? String(s) : d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};
export const fmtLongDate = (s) => {
  const d = new Date(s);
  return isNaN(d) ? String(s) : d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "long", year: "numeric" });
};

// Brand colours
export const C = {
  bg0: "#0D0D12", bg1: "#16161E", p1: "#7C3AED", p2: "#A855F7", p3: "#C084FC",
  tx: "#F4F4F6", mu: "#A1A1AA", dim: "#71717A", line: "rgba(255,255,255,0.12)",
  good: "#34D399", warn: "#FBBF24", bad: "#F87171", blue: "#60A5FA",
};

const font = (family, file, weight = "100 900", style = "normal") =>
  `@font-face{font-family:"${family}";src:url("${pub("fonts/" + file)}") format("woff2");font-weight:${weight};font-style:${style};font-display:block}`;

export const BASE_CSS = `
${font("Inter", "inter-latin-wght-normal.woff2")}
${font("Inter", "inter-latin-ext-wght-normal.woff2")}
${font("Space Grotesk", "space-grotesk-latin-wght-normal.woff2", "300 700")}
${font("Space Grotesk", "space-grotesk-latin-ext-wght-normal.woff2", "300 700")}
${font("Instrument Serif", "instrument-serif-latin-400-normal.woff2", "400")}
${font("Instrument Serif", "instrument-serif-latin-400-italic.woff2", "400", "italic")}
${font("Unbounded", "unbounded-latin-500-normal.woff2", "500")}
${font("Unbounded", "unbounded-latin-700-normal.woff2", "700")}
${font("Unbounded", "unbounded-latin-800-normal.woff2", "800")}
${font("Hind", "hind-devanagari-600-normal.woff2", "600")}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:${W}px;height:${H}px;overflow:hidden;background:${C.bg0}}
body{font-family:Inter,"Noto Color Emoji",sans-serif;color:${C.tx};-webkit-font-smoothing:antialiased;font-feature-settings:"tnum" 1,"cv11" 1;letter-spacing:-0.01em}
.cv{position:relative;width:${W}px;height:${H}px;overflow:hidden;
  background:
    radial-gradient(ellipse 55% 75% at 70% 42%, rgba(124,58,237,.34), transparent 70%),
    radial-gradient(ellipse 38% 50% at 8% 108%, rgba(168,85,247,.18), transparent 70%),
    linear-gradient(155deg, ${C.bg0} 0%, ${C.bg1} 100%)}
.cv::before{content:"";position:absolute;inset:0;
  background-image:linear-gradient(rgba(255,255,255,.035) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.035) 1px,transparent 1px);
  background-size:30px 30px;-webkit-mask-image:radial-gradient(ellipse 80% 80% at 60% 40%,#000 30%,transparent 80%)}
.abs{position:absolute}
.glass{background:linear-gradient(180deg,rgba(255,255,255,.075),rgba(255,255,255,.03));border:1px solid ${C.line};border-radius:14px;
  box-shadow:0 24px 60px rgba(0,0,0,.5),inset 0 1px 0 rgba(255,255,255,.06)}
.solid{background:#15151D;border:1px solid ${C.line};border-radius:14px;box-shadow:0 24px 60px rgba(0,0,0,.55),0 0 0 1px rgba(0,0,0,.3)}
.win{position:absolute;overflow:hidden;background:linear-gradient(180deg,#191922,#121219);border:1px solid ${C.line};border-radius:16px;
  box-shadow:0 30px 70px rgba(0,0,0,.6),0 0 80px rgba(124,58,237,.18),inset 0 1px 0 rgba(255,255,255,.07)}
.wh{display:flex;align-items:center;gap:9px;height:44px;padding:0 16px;border-bottom:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.025)}
.wh b{font-size:14px;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ic{width:24px;height:24px;border-radius:7px;display:grid;place-items:center;font-size:13px;flex:none;
  background:linear-gradient(135deg,${C.p1},${C.p2});box-shadow:0 0 14px rgba(168,85,247,.45)}
.pill{display:inline-flex;align-items:center;gap:5px;height:22px;padding:0 9px;border-radius:99px;font-size:11px;font-weight:600;white-space:nowrap;
  border:1px solid ${C.line};background:rgba(255,255,255,.05);color:${C.tx}}
.pill.p{background:rgba(168,85,247,.16);border-color:rgba(168,85,247,.45);color:#E9D5FF}
.pill.g{background:rgba(52,211,153,.13);border-color:rgba(52,211,153,.4);color:#A7F3D0}
.pill.y{background:rgba(251,191,36,.13);border-color:rgba(251,191,36,.4);color:#FDE68A}
.pill.r{background:rgba(248,113,113,.13);border-color:rgba(248,113,113,.4);color:#FECACA}
.dot{width:7px;height:7px;border-radius:50%;background:${C.good};box-shadow:0 0 8px ${C.good}}
.mu{color:${C.mu}}
.lbl{font-size:11px;font-weight:600;color:${C.mu};text-transform:uppercase;letter-spacing:.06em}
.big{font-family:"Space Grotesk",Inter,sans-serif;font-weight:700;letter-spacing:-0.03em}
.grad{background:linear-gradient(90deg,#F5F3FF,#D8B4FE);-webkit-background-clip:text;background-clip:text;color:transparent}
.tbl{width:100%;border-collapse:collapse;font-size:13px}
.tbl th{font-size:10.5px;font-weight:600;color:${C.mu};text-transform:uppercase;letter-spacing:.05em;text-align:left;padding:0 10px 8px;white-space:nowrap}
.tbl td{padding:9px 10px;border-top:1px solid rgba(255,255,255,.07);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:180px}
.tbl td.n,.tbl th.n{text-align:right}
.callout{position:absolute;padding:12px 15px;border-radius:14px;background:linear-gradient(160deg,rgba(40,24,70,.96),rgba(22,18,34,.96));
  border:1px solid rgba(168,85,247,.5);box-shadow:0 18px 44px rgba(0,0,0,.6),0 0 40px rgba(124,58,237,.35)}
.callout .k{font-size:10.5px;font-weight:600;color:#C4B5FD;text-transform:uppercase;letter-spacing:.06em}
.callout .v{font-family:"Space Grotesk",Inter,sans-serif;font-size:26px;font-weight:700;letter-spacing:-0.03em;line-height:1.1;margin-top:3px}
.field{border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.04);border-radius:9px;padding:6px 10px}
.field .l{font-size:10px;color:${C.mu};font-weight:600}
.field .v{font-size:13px;font-weight:600;margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:32px;padding:0 14px;border-radius:9px;font-size:12.5px;font-weight:650;
  background:linear-gradient(135deg,${C.p1},${C.p2});box-shadow:0 6px 20px rgba(124,58,237,.45);color:#fff;white-space:nowrap}
.paper{position:absolute;background:#FBFAF8;color:#18181B;border-radius:10px;box-shadow:0 30px 70px rgba(0,0,0,.6),0 0 0 1px rgba(255,255,255,.2),0 0 90px rgba(124,58,237,.25);overflow:hidden}
.prompt{position:absolute;display:flex;align-items:center;gap:8px;padding:9px 13px;border-radius:12px;font-size:12.5px;font-weight:550;
  background:rgba(22,22,30,.92);border:1px solid rgba(255,255,255,.14);box-shadow:0 14px 34px rgba(0,0,0,.5)}
.prompt .spark{color:${C.p3};font-size:14px}
.photo{background-size:cover;background-position:center}
.check{display:inline-grid;place-items:center;width:16px;height:16px;border-radius:50%;background:rgba(52,211,153,.18);color:${C.good};font-size:10px;font-weight:800;flex:none}
`;

/** A whole picture: the dark canvas around whatever the template draws. */
export const page = (inner, extraCss = "") =>
  `<!doctype html><html><head><meta charset="utf-8"><style>${BASE_CSS}${extraCss}</style></head><body><div class="cv">${inner}</div></body></html>`;

/** The app window header: icon, name and a status pill. */
export const header = (name, icon, status = "", tone = "g") =>
  `<div class="wh"><span class="ic">${icon}</span><b>${esc(name)}</b><span style="flex:1"></span>${
    status ? `<span class="pill ${tone}">${tone === "g" ? '<span class="dot"></span>' : ""}${esc(status)}</span>` : ""
  }</div>`;

export const callout = (k, v, pos = "right:22px;bottom:22px", extra = "") =>
  `<div class="callout" style="${pos}"><div class="k">${esc(k)}</div><div class="v">${v}</div>${extra}</div>`;

/** Splits a money string like "₹1,63,676" or number into a value for bars. */
export const moneyNum = (s) => Number(String(s ?? "").replace(/[^0-9.-]/g, "")) || 0;
