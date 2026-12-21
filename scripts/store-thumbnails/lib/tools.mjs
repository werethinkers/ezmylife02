// Business Apps / Tools: one zoomed-in app window per tool, filled with that tool's own fields,
// sample values and results (read from src/apps/defs), or hand-written content for the older tools.
import { C, esc, inr, num, clip, cap, fmtDate, page, rng, pick, moneyNum } from "./common.mjs";
import { appWindow, tableBody, calcBody, docBody, chatBody, convertBody, editorBody, splitStage, img, fileChip, callout, kpiRow } from "./blocks.mjs";
import { PH, COUPLE, DOCTOR, SIGNATURE } from "./photos.mjs";
import { IMAGE_TOOLS } from "./image-tools.mjs";

const GROUP_ICON = [
  [/finance|account|tax|money|calculator/i, "💰"], [/legal|compliance/i, "⚖️"], [/hr|staff/i, "👥"], [/operation|inventory/i, "📦"],
  [/marketing|sales/i, "📣"], [/pdf|file/i, "📄"], [/student|teacher/i, "🎓"], [/content|writing|editor/i, "✍️"], [/research|lab|science/i, "🔬"],
  [/image|photo|blur|social/i, "🖼️"], [/id & exam/i, "🪪"], [/customer/i, "💬"], [/ai agent/i, "🤖"], [/network/i, "🤝"], [/personal/i, "🎙️"],
];
export const iconFor = (it) => (GROUP_ICON.find(([re]) => re.test(it.group)) || [0, "✦"])[1];

// ---------- helpers that read the app definitions ----------
const VERB = /^(create|make|write|generate|draft|build|get|plan|prepare|check|find|calculate|analy[sz]e|review|design|compose|turn into|format|produce|start|see|work out|show)\s+(me\s+)?(my |the |a |an |your |our )?/i;
export const docTitleOf = (it) => {
  const t = cap(String(it.def?.cta || "").replace(VERB, "").trim());
  return t && t.length > 3 && !/^(it|now|this)$/i.test(t) ? t : it.name;
};
const isLong = (v) => String(v).length > 60;
const shown = (v) => (Array.isArray(v) ? v.map((r) => (typeof r === "object" ? Object.values(r)[0] : r)).join(", ") : String(v ?? ""));
const fmtVal = (f, v) => (f?.type === "money" ? inr(v) : f?.type === "date" ? fmtDate(v) : shown(v));
/** [label, value] pairs from a definition's sample, in field order. */
const FILL = [[/business|shop|company|firm|organisation|organization/i, "Mehta Traders"], [/your name|full name|^name|employee name|candidate/i, "Anjali Mehta"], [/city|location|place/i, "Indore"], [/date/i, "2026-12-21"]];
/** The definition's sample, or one made from its own defaults and placeholders when it has none. */
function sampleOf(def) {
  if (def?.sample && Object.keys(def.sample).length) return def.sample;
  const out = {};
  for (const f of def?.fields || []) {
    const fill = FILL.find(([re]) => re.test(f.label));
    const ph = f.placeholder && String(f.placeholder).replace(/^e\.g\.?\s*/i, "").replace(/…$/, "");
    const v = f.default || ph || (f.options && f.options[Math.min(1, f.options.length - 1)]) || (fill && fill[1]);
    if (v) out[f.key] = v;
  }
  return out;
}
export function samplePairs(def, max = 8) {
  const out = [];
  const sample = sampleOf(def);
  const fields = def?.fields || [];
  for (const f of fields) {
    const v = sample[f.key];
    if (v == null || v === "" || (Array.isArray(v) && !v.length)) continue;
    const um = f.label.match(/\((days?|years?|months?|weeks?|kg|cm|hours?|minutes?|km|people|litres?)\)/i);
    const unit = f.type === "money" || f.type === "date" ? "" : /%/.test(f.label) ? "%" : um ? " " + um[1].toLowerCase() : "";
    const val = fmtVal(f, v);
    out.push([f.label.replace(/\s*\([^)]*\)\s*/g, " ").trim(), unit && /^[\d.,]+$/.test(val) ? val + unit : val, f]);
  }
  for (const [k, v] of Object.entries(sample)) if (!fields.some((f) => f.key === k) && typeof v === "string" && v) out.push([cap(k), v, null]);
  return out.slice(0, max);
}
const NAME_KEY = /^(business|name|startup|company|brand|product|piece|book|title|course|channel|event|project|shop|store|target|role|process|topic|subject|child|where|destination|exam|org)/i;
const okName = (v) => v && v.length >= 3 && v.length <= 40 && !/^[\d₹]/.test(v);
/** The value that names what the work is about (business, person, product…). */
export const subjectOf = (def) => {
  const pairs = samplePairs(def, 12);
  const free = pairs.filter(([, , f]) => !f || !["select", "chips", "number", "money", "date"].includes(f.type));
  const byKey = free.find(([, v, f]) => f && NAME_KEY.test(f.key) && okName(v));
  return (byKey || free.find(([, v]) => okName(v) && v.length >= 6) || [])[1];
};

// ---------- engines ----------
function tracker(it) {
  const d = it.def;
  const cols = d.columns.filter((c) => !c.minor);
  const money = cols.filter((c) => c.type === "money");
  const order = [...cols.filter((c) => c.type === "text").slice(0, 1), ...money.slice(-1), ...cols.filter((c) => c.type === "select").sort((x, y) => new Set(d.rows.map((r) => r[y.key])).size - new Set(d.rows.map((r) => r[x.key])).size).slice(0, 1), ...money.slice(0, -1), ...cols.filter((c) => c.type === "number"), ...cols.filter((c) => c.type === "date"), ...cols.filter((c) => c.type === "text").slice(1)];
  let use = order.slice(0, 4);
  use = cols.filter((c) => use.includes(c)); // keep the app's own order
  const pillTone = (v) => (/paid|done|received|ok|in stock|active|delivered|complete|present|resolved|closed/i.test(v) ? "g" : /overdue|spoil|expired|out of stock|bad|absent|rejected|lost|failed|high/i.test(v) ? "r" : /pending|due|low|waiting|open|progress|half|medium|partial/i.test(v) ? "y" : "p");
  const cell = (c, v) => (v == null || v === "" ? "–" : c.type === "money" ? inr(v) : c.type === "date" ? fmtDate(v) : c.type === "select" ? { pill: String(v), tone: pillTone(String(v)) } : String(v));
  const rows = d.rows.slice(0, 4).map((r) => use.map((c) => cell(c, r[c.key])));
  const kpis = (d.summary || []).map((s) => ({ l: s.label, v: s.value, tone: s.tone }));
  return appWindow(it.name, iconFor(it), `${d.rows.length} ${d.rows.length === 1 ? d.itemName : d.itemName.replace(/y$/, "ie") + "s"} logged`, tableBody({ kpis, cols: use.map((c) => ({ l: c.label, n: c.type === "money" || c.type === "number" })), rows, tones: d.tones || [] }));
}

function calc(it) {
  const d = it.def;
  const out = d.calcOut || { results: [] };
  const res = out.results || [];
  const main = res.find((r) => r.main) || res[0] || { label: "Result", value: "–" };
  const money = /₹/.test(main.value) || res.some((r) => /₹/.test(r.value));
  const split = out.split?.length ? out.split.slice(0, 3).map((s) => ({ l: s.label, v: s.value, f: money ? inr(s.value) : num(s.value) })) : null;
  return appWindow(it.name, "🧮", "Live result", calcBody({ inputs: samplePairs(d, 4).map(([l, v]) => [l, clip(v, 26)]), main: { l: main.label, v: main.value }, sub: res.filter((r) => r !== main).map((r) => [r.label, clip(r.value, 22), r.tone]), split, rows: split ? 2 : 4 }));
}

function doc(it) {
  const d = it.def;
  const pairs = samplePairs(d, 9);
  const subject = subjectOf(d);
  const short = pairs.filter(([, v]) => v !== subject);
  const fields = pairs.slice(0, 3).map(([l, v]) => [l, clip(v, 24)]);
  const rows = short.slice(fields.length - (subject ? 1 : 0)).slice(0, 5).map(([l, v]) => [clip(l, 20), clip(v, 70)]);
  const lang = d.sample?.Language || d.sample?.language;
  return appWindow(it.name, iconFor(it), "Ready", docBody({
    fields, docKicker: it.group, docTitle: docTitleOf(it), docFor: subject ? `Prepared for ${subject}` : "", docRows: rows, docLines: rows.length < 2 ? (d.steps || []).slice(0, 3) : [],
    status: clip(d.cta || "Create", 22), formats: lang && lang !== "English" ? [lang, "PDF"] : ["PDF", "Word"],
  }));
}

const CONVERT = {
  "images-to-pdf": { inFiles: [{ n: "shop-receipt.jpg", s: "2.4 MB", e: "JPG" }, { n: "aadhaar-front.png", s: "1.1 MB", e: "PNG" }, { n: "aadhaar-back.png", s: "1.0 MB", e: "PNG" }], out: { n: "documents.pdf", s: "3 pages · A4 · 1.6 MB", e: "PDF" } },
  "pdf-to-jpg": { inFiles: [{ n: "annual-report.pdf", s: "12 pages · 8.4 MB", e: "PDF" }], out: { n: "annual-report-images.zip", s: "12 JPG pictures · 150 DPI", e: "ZIP" } },
  "merge-pdf": { inFiles: [{ n: "offer-letter.pdf", s: "2 pages", e: "PDF" }, { n: "salary-slips.pdf", s: "3 pages", e: "PDF" }, { n: "pan-card.pdf", s: "1 page", e: "PDF" }], out: { n: "joining-documents.pdf", s: "6 pages in your order · 2.2 MB", e: "PDF" } },
  "split-pdf": { inFiles: [{ n: "rental-agreement.pdf", s: "24 pages · 5.6 MB", e: "PDF" }], out: { n: "pages-1-5.pdf", s: "5 pages · 1.1 MB", e: "PDF" } },
  "rotate-pdf": { inFiles: [{ n: "scanned-bills.pdf", s: "8 pages · 2 sideways", e: "PDF" }], out: { n: "scanned-bills-rotated.pdf", s: "8 pages · all upright", e: "PDF" } },
  "pdf-to-text": { inFiles: [{ n: "court-order.pdf", s: "4 pages · 1.3 MB", e: "PDF" }], out: { n: "court-order.txt", s: "2,140 words · copy or save", e: "TXT" } },
  "heic-to-jpg": { inFiles: [{ n: "IMG_4021.HEIC", s: "3.1 MB", e: "HEIC" }, { n: "IMG_4022.HEIC", s: "2.8 MB", e: "HEIC" }, { n: "IMG_4025.HEIC", s: "3.4 MB", e: "HEIC" }], out: { n: "iphone-photos.zip", s: "3 JPG photos · 4032 × 3024", e: "ZIP" } },
  "image-to-jpg": { inFiles: [{ n: "product-shot.png", s: "4.2 MB", e: "PNG" }, { n: "banner.webp", s: "640 KB", e: "WEBP" }], out: { n: "product-shot.jpg", s: "820 KB · quality 90", e: "JPG" } },
  "image-to-webp": { inFiles: [{ n: "hero-photo.jpg", s: "2.6 MB", e: "JPG" }, { n: "logo.png", s: "380 KB", e: "PNG" }], out: { n: "hero-photo.webp", s: "410 KB · 84% smaller", e: "WEBP" } },
  "image-to-png": { inFiles: [{ n: "signature.jpg", s: "1.2 MB", e: "JPG" }], out: { n: "signature.png", s: "96 KB · lossless", e: "PNG" } },
};
function convert(it) {
  const d = it.def;
  const c = CONVERT[d.converter] || CONVERT["images-to-pdf"];
  const opts = (d.options || []).map((o) => `${o.label}: ${o.options?.[0] ?? ""}`).slice(0, 3);
  return appWindow(it.name, "📄", "In your browser", convertBody({ ...c, opts: opts.length ? opts : ["Files stay on your device"], outNote: `Done: ${d.outputLabel || "ready"}` }));
}

const CHAT_ANSWERS = {
  "advance-ai-bot": { q: "Write a polite payment reminder", a: "Hi Rakesh, a gentle reminder that invoice <b>#INV-1042</b> for <b>₹18,500</b> was due on 15 Dec. Could you share a payment date? Thank you!" },
};
function chat(it) {
  const d = it.def;
  const qa = CHAT_ANSWERS[it.id] || { q: d.suggestions?.[0] || "Help me with this", a: esc(d.welcome || it.summary) };
  return appWindow(it.name, "🤖", "Online", chatBody({ msgs: [{ me: true, t: qa.q }, { me: false, html: qa.a }], chips: (d.suggestions || []).slice(1, 4), input: "Ask anything…" }));
}

function vision(it) {
  const paper = `<div class="paper" style="left:0;top:0;width:200px;bottom:-30px;padding:14px 16px;transform:rotate(-2deg);font-family:'Space Grotesk'">
      <div style="font-size:13px;font-weight:700">SHREE GANESH TRADERS</div><div style="font-size:9.5px;color:#52525B">MG Road, Indore · GSTIN 23ABCDE1234F1Z5</div>
      <div style="height:1px;background:#D4D4D8;margin:8px 0"></div>
      ${[["Basmati rice 10 kg", "1,150"], ["Toor dal 5 kg", "720"], ["Sugar 5 kg", "245"], ["Ghee 1 L", "610"]].map(([a, b]) => `<div style="display:flex;justify-content:space-between;font-size:10.5px;padding:2.5px 0"><span>${a}</span><b>${b}</b></div>`).join("")}
      <div style="height:1px;background:#D4D4D8;margin:6px 0"></div><div style="display:flex;justify-content:space-between;font-size:12px;font-weight:700"><span>Total</span><span>₹2,725</span></div>
      <div style="position:absolute;left:10px;right:10px;top:60px;height:80px;border:2px solid ${C.p2};border-radius:6px;box-shadow:0 0 0 999px rgba(124,58,237,.06)"></div></div>`;
  const out = `<div class="glass" style="flex:1;padding:14px 16px;border-radius:14px"><div class="lbl" style="margin-bottom:8px">Extracted text</div>
      <div style="font-family:'Space Grotesk';font-size:12.5px;line-height:1.7"><b>Shree Ganesh Traders</b><br>Basmati rice 10 kg · ₹1,150<br>Toor dal 5 kg · ₹720<br>Sugar 5 kg · ₹245<br>Ghee 1 L · ₹610<br><b style="color:${C.good}">Total ₹2,725</b></div>
      <div style="display:flex;gap:6px;margin-top:10px"><span class="pill g">✓ 98% confident</span><span class="pill">Hindi · English</span></div></div>`;
  return appWindow(it.name, "🔎", "Text found", `<div style="display:flex;gap:18px;height:100%"><div style="width:210px;position:relative">${paper}</div>${out}</div>`);
}

function generator(it) {
  const prompts = {
    "image-creator": { p: "A home baker's table with cupcakes and cookies, soft morning light", style: "Photo-realistic", imgs: [[PH.baker, "50% 50%"], [PH.baker, "85% 75%"], [PH.baker, "15% 20%"]] },
  };
  if (it.id === "create-3d-images") {
    const orb = (x, y, s, a, b) => `<div class="abs" style="left:${x}px;top:${y}px;width:${s}px;height:${s}px;border-radius:50%;background:radial-gradient(circle at 32% 28%,#fff 0,${a} 18%,${b} 70%,#0b0614 100%);box-shadow:0 20px 40px rgba(0,0,0,.6)"></div>`;
    const stage = `<div class="abs" style="inset:0;background:radial-gradient(ellipse at 50% 30%,#2a1752,#0b0814 75%)"></div>
      <div class="abs" style="left:96px;top:34px;width:170px;height:170px;border-radius:50%;background:radial-gradient(circle at 34% 30%,#fff 0,#E9D5FF 10%,#A855F7 38%,#5B21B6 70%,#1E0B3A 100%);box-shadow:0 30px 60px rgba(0,0,0,.7),inset -12px -16px 40px rgba(0,0,0,.4);display:grid;place-items:center">
        <span style="font-family:'Unbounded';font-weight:800;font-size:70px;color:rgba(255,255,255,.92);text-shadow:0 6px 18px rgba(46,16,101,.8)">₹</span></div>
      ${orb(40, 150, 46, "#67E8F9", "#0E7490")}${orb(292, 40, 34, "#FDE68A", "#B45309")}${orb(300, 160, 26, "#F9A8D4", "#9D174D")}
      <div class="abs" style="left:90px;bottom:8px;width:190px;height:18px;border-radius:50%;background:rgba(0,0,0,.55);filter:blur(6px)"></div>`;
    return appWindow(it.name, "🧊", "Rendered", editorBody({ stage, settings: [{ l: "Prompt", v: "Glossy purple ₹ coin" }, { l: "Style", chips: ["3D clay", "Glass", "Metal"], on: 0 }, { l: "Lighting", v: "Soft studio, purple" }], action: "Save PNG" }));
  }
  if (it.id === "sketchflow-ai") return diagramTool(it, "flow");
  const g = prompts[it.id] || prompts["image-creator"];
  const tiles = g.imgs.map(([u, pos], i) => `<div style="position:relative;flex:${i === 0 ? 1.5 : 1};border-radius:12px;overflow:hidden;border:1px solid rgba(255,255,255,.14);${i === 0 ? "box-shadow:0 0 0 2px #A855F7" : ""}">${img(u, `background-position:${pos};${i ? "background-size:240%" : ""}`)}</div>`).join("");
  return appWindow(it.name, "🎨", "4 images made", `<div class="prompt" style="position:relative;left:0;top:0;margin-bottom:12px"><span class="spark">✦</span>${esc(g.p)}</div>
    <div style="display:flex;gap:10px;height:156px">${tiles}</div><div style="display:flex;gap:6px;margin-top:10px">${["Photo-realistic", "16:9", "HD"].map((c, i) => `<span class="pill ${i ? "" : "p"}">${c}</span>`).join("")}</div>`);
}

function preset(it) {
  const d = it.def;
  const photo = d.items.find((x) => x.mode === "photo") || d.items[0];
  const sign = d.items.find((x) => x.mode === "ink");
  const size = (x) => (x.width ? `${x.width} × ${x.height} px` : x.outW ? `${x.outW} × ${x.outH} px` : "");
  const kb = (x) => (x.minKB || x.maxKB ? `${x.minKB ?? 0}–${x.maxKB} KB` : "");
  const checks = [size(photo) && `Photo ${size(photo)}`, kb(photo) && `Photo ${kb(photo)}`, photo.background || "Face centred, both ears", sign ? `Signature ${kb(sign) || size(sign)}`.trim() : "Ready to upload", "Ready to upload"].filter((c) => c && !/^(Photo|Signature)\s*$/.test(c)).slice(0, 4);
  const face = `<div style="width:132px;height:170px;border-radius:8px;overflow:hidden;position:relative;border:3px solid #fff;box-shadow:0 14px 30px rgba(0,0,0,.6)"><div class="photo abs" style="inset:0;background-image:url('${PH.doctor}');background-size:560px auto;background-position:-242px -58px"></div></div>`;
  return appWindow(it.name, "🪪", d.exam.length > 26 ? "Within every limit" : d.exam, `<div style="display:flex;gap:18px;height:100%">
      <div style="display:flex;flex-direction:column;align-items:center;gap:8px">${face}<span class="pill p">${esc(size(photo) || "Exact size")}</span></div>
      <div style="flex:1;display:flex;flex-direction:column;gap:9px">
        <div class="lbl">${esc(clip(d.exam, 40))}</div>
        ${checks.map((c) => `<div style="display:flex;gap:9px;align-items:center;font-size:13.5px;font-weight:600"><span class="check">✓</span>${esc(c)}</div>`).join("")}
        ${sign ? `<div style="background:#fff;border-radius:8px;height:54px;width:180px;padding:4px 10px;margin-top:4px">${SIGNATURE()}</div>` : ""}
      </div></div>`);
}

// ---------- older tools and custom screens, written by hand ----------
const invoicePaper = `<div class="paper" style="left:0;top:0;right:0;bottom:-40px;padding:16px 18px;font-size:11.5px">
  <div style="display:flex;justify-content:space-between;align-items:flex-start"><div><div style="font-size:10px;font-weight:700;letter-spacing:.08em;color:${C.p1}">TAX INVOICE</div><div style="font-family:'Space Grotesk';font-size:19px;font-weight:700">INV-2026-042</div></div>
  <div style="text-align:right;font-size:10.5px;color:#52525B">Bill to<br><b style="color:#18181B;font-size:11.5px">Mehta Traders, Indore</b></div></div>
  <table style="width:100%;border-collapse:collapse;margin-top:10px"><tr style="font-size:9.5px;color:#71717A;text-align:left"><th style="font-weight:600;padding:4px 0">ITEM</th><th style="font-weight:600;text-align:right">QTY</th><th style="font-weight:600;text-align:right">AMOUNT</th></tr>
  ${[["Website design", 1, "25,000"], ["Logo and brand kit", 1, "8,000"], ["Hosting, 1 year", 1, "4,500"]].map(([a, q, b]) => `<tr style="border-top:1px solid #E4E4E7"><td style="padding:5px 0">${a}</td><td style="text-align:right">${q}</td><td style="text-align:right;font-weight:600">₹${b}</td></tr>`).join("")}</table>
  <div style="margin-left:auto;width:170px;margin-top:6px">${[["CGST 9%", "₹3,375"], ["SGST 9%", "₹3,375"]].map(([a, b]) => `<div style="display:flex;justify-content:space-between;color:#52525B;padding:2px 0"><span>${a}</span><span>${b}</span></div>`).join("")}
  <div style="display:flex;justify-content:space-between;font-weight:700;font-size:14px;border-top:2px solid #18181B;margin-top:4px;padding-top:5px"><span>Total</span><span>₹44,250</span></div></div></div>`;

const formCol = (pairs, btn) => `<div style="width:178px;display:flex;flex-direction:column;gap:8px">${pairs.map(([l, v]) => `<div class="field"><div class="l">${esc(l)}</div><div class="v">${esc(v)}</div></div>`).join("")}${btn ? `<div class="btn">${esc(btn)}</div>` : ""}</div>`;
const paperDoc = ({ kicker, title, sub, rows = [], items = [], extra = "" }) => `<div class="paper" style="left:0;top:0;right:0;bottom:-40px;padding:16px 18px">
  <div style="font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:${C.p1}">${esc(kicker)}</div>
  <div style="font-family:'Space Grotesk';font-size:20px;font-weight:700;letter-spacing:-.02em;line-height:1.15;margin-top:3px">${esc(title)}</div>
  ${sub ? `<div style="font-size:11.5px;color:#52525B;margin-top:3px">${esc(sub)}</div>` : ""}<div style="height:1px;background:#E4E4E7;margin:10px 0 6px"></div>
  ${rows.map(([l, v]) => `<div style="display:flex;gap:10px;font-size:11.5px;padding:4px 0;border-bottom:1px dashed #E4E4E7"><span style="color:#71717A;width:90px;flex:none">${esc(l)}</span><b style="font-weight:600">${esc(v)}</b></div>`).join("")}
  ${items.map((t, i) => `<div style="font-size:11.5px;margin-top:6px;display:flex;gap:7px"><b style="color:${C.p1}">${i + 1}.</b><span style="font-weight:550">${esc(t)}</span></div>`).join("")}${extra}</div>`;
const formAndPaper = (pairs, btn, paper) => `<div style="display:flex;gap:16px;height:100%">${formCol(pairs, btn)}<div style="flex:1;position:relative">${paper}</div></div>`;

function diagramTool(it, kind) {
  const node = (x, y, t, main, w = 122) => `<div class="abs" style="left:${x}px;top:${y}px;width:${w}px;padding:8px 10px;border-radius:10px;text-align:center;font-size:12px;font-weight:600;${main ? `background:linear-gradient(135deg,${C.p1},${C.p2});box-shadow:0 0 24px rgba(168,85,247,.5);font-size:13.5px` : "background:#1D1D27;border:1px solid rgba(255,255,255,.16)"}">${esc(t)}</div>`;
  const svg = (paths) => `<svg class="abs" style="inset:0" width="560" height="280"><g stroke="rgba(192,132,252,.7)" stroke-width="1.6" fill="none">${paths}</g></svg>`;
  if (kind === "flow")
    return appWindow(it.name, "🔀", "Diagram ready", `<div style="position:relative;height:100%">${svg('<path d="M90 36 V70"/><path d="M90 108 V138"/><path d="M150 158 H230"/><path d="M90 178 V206"/><path d="M290 178 V206 H160"/>')}
      ${node(30, 6, "Order received", true)}${node(30, 72, "Check stock")}${node(30, 140, "In stock?")}${node(232, 140, "Ask supplier")}${node(30, 208, "Pack & ship")}<span class="pill g abs" style="left:156px;top:146px">No</span><span class="pill p abs" style="left:96px;top:184px;height:18px">Yes</span>
      <div class="prompt" style="right:30px;top:20px;max-width:200px"><span class="spark">✦</span>Order flow for my shop</div></div>`);
  const map = { "mind-map-maker": ["Photosynthesis", ["Light reaction", "Dark reaction", "Chlorophyll", "Factors"]], "bhed-prabhed": ["Indian Constitution", ["Preamble", "Fundamental Rights", "DPSP", "Parliament"]], "smart-diagram-ai": ["Product launch", ["Research", "Design", "Marketing", "Sales"]] };
  const [root, kids] = map[it.id] || [it.name, ["Idea", "Plan", "Build", "Share"]];
  const pos = [[18, 20], [372, 20], [18, 196], [372, 196]];
  return appWindow(it.name, "🧠", "4 branches", `<div style="position:relative;height:100%">${svg(pos.map(([x, y]) => `<path d="M270 128 C ${x > 200 ? 340 : 200} 128, ${x > 200 ? 360 : 180} ${y + 16}, ${x > 200 ? x : x + 122} ${y + 16}"/>`).join(""))}
    ${node(196, 108, root, true, 150)}${kids.map((k, i) => node(pos[i][0], pos[i][1], k, false, 122)).join("")}
    ${[["Chloroplast", 58, 64], ["ATP + NADPH", 386, 64]].filter(() => it.id === "mind-map-maker").map(([t, x, y]) => `<span class="pill abs" style="left:${x}px;top:${y}px">${t}</span>`).join("")}</div>`);
}

const STUDENT = {
  "quiz-maker": "quiz", quiz: "quiz", "grade-calculator": "grade", "study-planner": "plan", "exam-scheduler": "plan", "flashcard-maker": "flash",
  "assignment-tracker": "assign", "bibliography-generator": "biblio", "lesson-planner": "lesson",
};

function special(it) {
  const r = rng(it.id);
  const W = (status, body, tone, icon) => appWindow(it.name, icon || iconFor(it), status, body, tone);
  switch (it.id) {
    case "tool-1": return W("GST ready", formAndPaper([["Client", "Mehta Traders"], ["Client GSTIN", "23AAKFM4521K1Z2"], ["Invoice date", "21 Dec 2026"], ["Due in", "15 days"]], "↓ Download PDF", invoicePaper));
    case "tool-2": return W("Synced today", tableBody({ kpis: [{ l: "Spent this month", v: "₹48,320" }, { l: "Biggest", v: "Rent ₹18,000" }, { l: "Leaks found", v: "3", tone: "warn" }], cols: [{ l: "Date" }, { l: "Expense" }, { l: "Category" }, { l: "Amount", n: 1 }], rows: [["21 Dec", "Diesel for van", { pill: "Transport", tone: "p" }, "₹2,400"], ["20 Dec", "Tea & snacks", { pill: "Staff", tone: "y" }, "₹640"], ["19 Dec", "Packing tape", { pill: "Supplies", tone: "p" }, "₹1,150"], ["18 Dec", "Electricity bill", { pill: "Utilities", tone: "g" }, "₹6,830"]], tones: [null, "warn"] }));
    case "tool-3": return W("Live result", calcBody({ inputs: [["Selling price", "₹1,200"], ["Product cost", "₹640"], ["Packing + shipping", "₹95"], ["Platform fee", "15%"]], main: { l: "True margin", v: "25.4%" }, sub: [["Profit per sale", "₹305", "good"], ["Hidden costs", "₹255", "warn"]], split: [{ l: "Product", v: 640 }, { l: "Hidden", v: 255 }, { l: "Profit", v: 305 }], rows: 2 }), "g", "🧮");
    case "tool-4": return W("For December", calcBody({ inputs: [["Sales this month", "₹6,80,000"], ["GST rate", "18%"], ["Input tax credit", "₹54,200"], ["TDS deducted", "₹6,800"]], main: { l: "GST to pay", v: "₹68,200" }, sub: [["Output GST", "₹1,22,400"], ["Due by", "20 Jan", "warn"]], split: [{ l: "Credit used", v: 54200 }, { l: "To pay", v: 68200 }], rows: 2 }), "g", "🧮");
    case "tool-6": return W("Ready to sign", formAndPaper([["Service", "Website and SEO"], ["Client", "Mehta Traders"], ["Fee", "₹45,000 + GST"], ["Term", "6 months"]], "✦ Draft agreement", paperDoc({ kicker: "Service agreement", title: "Bright Pixel Studio × Mehta Traders", sub: "Indore · signed 21 December 2026", items: ["Scope of work and deliverables", "Fees: ₹45,000 + GST, 50% upfront", "Timeline: 6 months from signing", "Confidentiality and IP ownership", "Termination with 30 days' notice"] })));
    case "tool-22": return W("PO sent", formAndPaper([["Supplier", "Agrawal Packaging"], ["Deliver by", "28 Dec 2026"], ["Payment", "30 days credit"]], "✦ Make order", paperDoc({ kicker: "Purchase order", title: "PO-0183", sub: "Agrawal Packaging, Sanwer Road", extra: `<table style="width:100%;border-collapse:collapse;font-size:11.5px;margin-top:4px">${[["Corrugated box 12×10", "500", "₹9,000"], ["Bubble wrap roll", "20", "₹3,600"], ["Brown tape 2 in", "60", "₹2,100"]].map(([a, b, c]) => `<tr style="border-bottom:1px solid #E4E4E7"><td style="padding:5px 0">${a}</td><td style="text-align:right">${b}</td><td style="text-align:right;font-weight:600">${c}</td></tr>`).join("")}<tr><td style="padding:6px 0;font-weight:700">Total</td><td></td><td style="text-align:right;font-weight:700;font-size:13px">₹14,700</td></tr></table>` })));
    case "tool-28": return W("Ready to post", formAndPaper([["Role", "Sales Executive"], ["Location", "Indore, on-site"], ["Salary", "₹22,000–28,000"], ["Experience", "1–3 years"]], "✦ Write job post", paperDoc({ kicker: "We're hiring", title: "Sales Executive", sub: "Mehta Traders · Indore · Full time", rows: [["Salary", "₹22,000–28,000 a month + incentive"], ["Timings", "10 am – 7 pm, Mon to Sat"]], items: ["Visit retailers and take orders", "Hit a monthly target of ₹6 lakh", "Two-wheeler and smartphone needed"] })));
    case "tool-30": return W("FY 2026-27", calcBody({ inputs: [["Annual CTC", "₹6,00,000"], ["Basic pay", "50% of CTC"], ["Tax regime", "New regime"], ["State", "Madhya Pradesh"]], main: { l: "In-hand every month", v: "₹42,350" }, sub: [["PF (employee)", "₹3,000"], ["Income tax", "₹1,250"]], split: [{ l: "In hand", v: 42350 }, { l: "PF", v: 3000 }, { l: "Tax + PT", v: 1458 }], rows: 2 }), "g", "🧮");
    case "emi-calculator": return W("Live result", calcBody({ inputs: [["Loan amount", "₹25,00,000"], ["Interest rate", "8.5% a year"], ["Tenure", "20 years"], ["Loan type", "Home loan"]], main: { l: "Monthly EMI", v: "₹21,696" }, sub: [["Total interest", "₹27,07,040", "warn"], ["Total payable", "₹52,07,040"]], split: [{ l: "Principal", v: 2500000 }, { l: "Interest", v: 2707040 }], rows: 2 }), "g", "🧮");
    case "grade-calculator": return W("Semester 5", tableBody({ kpis: [{ l: "SGPA", v: "8.62" }, { l: "CGPA", v: "8.41", tone: "good" }, { l: "Credits", v: "22" }], cols: [{ l: "Subject" }, { l: "Credits", n: 1 }, { l: "Grade" }, { l: "Points", n: 1 }], rows: [["Data Structures", "4", { pill: "A+", tone: "g" }, "36"], ["DBMS", "4", { pill: "A", tone: "g" }, "32"], ["Operating Systems", "3", { pill: "B+", tone: "p" }, "21"], ["Maths III", "4", { pill: "A", tone: "g" }, "32"]] }), "g", "🎓");
    case "google-business-kit": return W("12 keywords", `<div style="display:flex;gap:16px;height:100%"><div class="glass" style="width:220px;padding:14px;border-radius:14px">
        <div style="display:flex;gap:10px;align-items:center"><div class="photo" style="width:46px;height:46px;border-radius:10px;background-image:url('${PH.bakery}')"></div><div><div style="font-weight:700;font-size:14px">Sweet Crumbs Bakery</div><div style="font-size:11.5px;color:${C.warn}">★★★★★ <span class="mu">4.8 · 312 reviews</span></div></div></div>
        <div style="font-size:11.5px;margin-top:10px" class="mu">Bakery · Vijay Nagar, Indore<br><span style="color:${C.good}">Open now</span> · Closes 10 pm</div>
        <div style="display:flex;gap:6px;margin-top:12px"><span class="pill p">Call</span><span class="pill">Directions</span><span class="pill">Website</span></div></div>
        <div style="flex:1"><div class="lbl" style="margin-bottom:8px">Local keywords</div>${[["eggless cake Vijay Nagar", 2400, 92], ["bakery near me Indore", 9900, 78], ["birthday cake home delivery", 5400, 64], ["custom photo cake Indore", 1300, 48]].map(([k, v, w]) => `<div style="margin-bottom:9px"><div style="display:flex;justify-content:space-between;font-size:12.5px;font-weight:600"><span>${k}</span><span class="mu">${num(v)}/mo</span></div><div style="height:5px;border-radius:3px;background:rgba(255,255,255,.08);margin-top:4px"><div style="width:${w}%;height:100%;border-radius:3px;background:linear-gradient(90deg,${C.p1},${C.p2})"></div></div></div>`).join("")}</div></div>`, "g", "📍");
    case "speedy-notebook": case "rich-editor": return W(it.id === "rich-editor" ? "Saved" : "Synced", textEditor(it.id), "g", "📝");
    case "wrong-written-words": return W("6 fixes", `<div class="glass" style="padding:16px 18px;border-radius:14px;font-size:15px;line-height:1.9">Dear Sir, I am <s style="color:${C.bad}">writting</s> <b style="color:${C.good}">writing</b> to <s style="color:${C.bad}">recieve</s> <b style="color:${C.good}">receive</b> the <s style="color:${C.bad}">payement</s> <b style="color:${C.good}">payment</b> for the <s style="color:${C.bad}">recent</s> order. It was <s style="color:${C.bad}">definately</s> <b style="color:${C.good}">definitely</b> delivered on time, as <s style="color:${C.bad}">agreed</s>…</div>
        <div style="display:flex;gap:8px;margin-top:12px"><span class="pill g">✓ 6 spellings fixed</span><span class="pill">English (India)</span><span class="pill p">Accept all</span></div>`, "g", "✍️");
    case "promptmaster-ai": return W("Score 94", `<div style="display:flex;gap:16px;height:100%"><div class="glass" style="flex:1;padding:14px 16px;border-radius:14px;font-size:12.5px;line-height:1.6">
        ${[["Role", "You are a senior chartered accountant in India."], ["Task", "Explain GST input credit to a kirana owner."], ["Format", "5 bullet points, Hinglish, under 120 words."], ["Avoid", "Legal jargon and section numbers."]].map(([k, v]) => `<div style="margin-bottom:8px"><span class="pill p" style="height:20px;font-size:10px">${k}</span><div style="margin-top:3px;font-weight:550">${v}</div></div>`).join("")}</div>
        <div style="width:150px;display:flex;flex-direction:column;gap:10px"><div class="glass" style="padding:12px;border-radius:14px;text-align:center"><div class="lbl">Prompt score</div><div class="big grad" style="font-size:40px">94</div><div class="mu" style="font-size:11px">Clear · specific</div></div><div class="btn">✦ Improve</div><div class="btn" style="background:rgba(255,255,255,.08);box-shadow:none">☆ Save</div></div></div>`, "g", "🤖");
    case "startup-analyser": return W("VC report", reportBars("Investment score", "7.8", "/10", [["Market size", 86], ["Team", 74], ["Traction", 68], ["Moat", 55]], "KhetiMitra · Seed round"), "g", "🚀");
    case "meet-nudge": return W("Live event", tableBody({ kpis: [{ l: "Contacts collected", v: "48" }, { l: "Follow-ups due", v: "12", tone: "warn" }, { l: "Replies", v: "31", tone: "good" }], cols: [{ l: "Name" }, { l: "Company" }, { l: "Met at" }, { l: "Status" }], rows: [["Ananya Rao", "Pixel Labs", "Startup Mixer", { pill: "Nudged", tone: "g" }], ["Vikram Shah", "Shah Exports", "Startup Mixer", { pill: "Due today", tone: "y" }], ["Neha Joshi", "GreenBox", "Startup Mixer", { pill: "Replied", tone: "g" }]] }), "g", "🤝");
    case "virasat": return W("Recording", podcast("Papa's Story", "Chapter 3 · The first shop in Sarafa, 1978", ["Growing up in Ujjain", "Moving to Indore", "The first shop", "Marrying Maa"]), "r", "🎙️");
    case "productvision-360": return W("6 angles", productGrid(["White background", "Three-quarter", "In the room", "Close-up"]), "g", "📸");
    case "furniture-sheets": return W("Sheet ready", editorBody({ stage: splitStage(img(PH.sofa, "background-size:cover;background-position:50% 55%"), img(PH.sofa.replace("sofa-photo.jpg", "sofa-sheet-light.jpg"), "background-size:cover;background-position:50% 50%;background-color:#fff"), { labels: ["Your photo", "Design sheet"] }), settings: [{ l: "Item", v: "3-seater curved sofa" }, { l: "Overall size", v: "2,400 × 950 × 780 mm" }, { l: "Views", chips: ["Front", "Side", "Exploded"], on: 2 }], action: "Download sheet" }), "g", "🛋️");
    case "mail-brain": return W("Inbox read", tableBody({ kpis: [{ l: "Mails read today", v: "64" }, { l: "Tasks found", v: "7", tone: "warn" }, { l: "Replies drafted", v: "5", tone: "good" }], cols: [{ l: "From" }, { l: "Summary" }, { l: "Action" }], rows: [["HDFC Bank", "Credit card bill ₹12,480 due 28 Dec", { pill: "Reminder", tone: "y" }], ["Rohan (client)", "Wants the logo files by Friday", { pill: "Task", tone: "p" }], ["GST portal", "GSTR-3B filed for November", { pill: "Done", tone: "g" }]] }), "g", "📬");
    case "html-editor": return W("Live preview", `<div style="display:flex;gap:12px;height:100%"><div class="glass" style="flex:1;padding:12px 14px;border-radius:12px;font-family:ui-monospace,'DejaVu Sans Mono',monospace;font-size:11.5px;line-height:1.75;background:#0E0E14">
        <span style="color:#F472B6">&lt;section</span> <span style="color:#93C5FD">class</span>=<span style="color:#86EFAC">"hero"</span><span style="color:#F472B6">&gt;</span><br>&nbsp;&nbsp;<span style="color:#F472B6">&lt;h1&gt;</span>Fresh bakes daily<span style="color:#F472B6">&lt;/h1&gt;</span><br>&nbsp;&nbsp;<span style="color:#F472B6">&lt;p&gt;</span>Eggless cakes in Indore<span style="color:#F472B6">&lt;/p&gt;</span><br>&nbsp;&nbsp;<span style="color:#F472B6">&lt;a</span> <span style="color:#93C5FD">href</span>=<span style="color:#86EFAC">"#order"</span><span style="color:#F472B6">&gt;</span>Order now<span style="color:#F472B6">&lt;/a&gt;</span><br><span style="color:#F472B6">&lt;/section&gt;</span></div>
        <div style="width:210px;border-radius:12px;overflow:hidden;background:#FFF7ED;color:#431407;padding:16px;position:relative"><div style="font-family:'Instrument Serif';font-size:30px;line-height:1">Fresh bakes daily</div><div style="font-size:12px;margin-top:6px">Eggless cakes in Indore</div><div style="display:inline-block;margin-top:12px;background:#EA580C;color:#fff;font-weight:700;font-size:12px;padding:8px 14px;border-radius:8px">Order now</div></div></div>`, "g", "</>");
    case "book-editor": case "book-editor-html": return W("Chapter 4 of 12", bookPage(), "g", "📖");
    case "storybook-creator": return W("12 pages", storyPage(), "g", "📚");
    case "dictionary-extractor-ai": return W("86 words found", tableBody({ cols: [{ l: "Word" }, { l: "Type" }, { l: "Meaning" }, { l: "Hindi" }], rows: [["Ubiquitous", { pill: "adj", tone: "p" }, "Found everywhere", "सर्वव्यापी"], ["Mitigate", { pill: "verb", tone: "p" }, "Make less severe", "कम करना"], ["Candid", { pill: "adj", tone: "p" }, "Honest and direct", "स्पष्टवादी"], ["Frugal", { pill: "adj", tone: "p" }, "Careful with money", "मितव्ययी"]] }), "g", "📘");
    case "pdf-profile-extractor": return W("Profile found", `<div style="display:flex;gap:16px;height:100%">${fileChip("Priya_Sharma_CV.pdf", "2 pages · 340 KB", "PDF", "align-self:flex-start;width:200px")}<div class="glass" style="flex:1;padding:14px 16px;border-radius:14px">${[["Name", "Priya Sharma"], ["Role", "Product Designer, 5 yrs"], ["Email", "priya.s@mail.com"], ["Skills", "Figma, UX research, Prototyping"], ["Education", "NID Ahmedabad, 2020"]].map(([l, v]) => `<div style="display:flex;gap:12px;font-size:12.5px;padding:6px 0;border-bottom:1px solid rgba(255,255,255,.07)"><span class="mu" style="width:76px">${l}</span><b style="font-weight:600">${v}</b></div>`).join("")}</div></div>`, "g", "📄");
    case "pdf-metadata-ai-analyst": return W("Analysed", tableBody({ kpis: [{ l: "Pages", v: "18" }, { l: "Created", v: "12 Mar 2024" }, { l: "Risk", v: "Edited later", tone: "warn" }], cols: [{ l: "Field" }, { l: "Value" }], rows: [["Author", "R. Kulkarni"], ["Producer", "Microsoft Word 2019"], ["Modified", "02 Nov 2026, 11:42 pm"], ["Fonts", "Calibri, Arial (embedded)"]], tones: [null, null, "warn"] }), "g", "🔍");
    case "pdf-chart-image-extractor": return W("9 items found", `<div style="display:flex;gap:16px;height:100%">${fileChip("market-report-2026.pdf", "36 pages · 9.8 MB", "PDF", "align-self:flex-start;width:190px")}<div style="flex:1;display:grid;grid-template-columns:1fr 1fr;gap:10px">${miniChart("bar")}${miniChart("line")}${miniChart("pie")}<div class="glass" style="border-radius:12px;overflow:hidden;position:relative">${img(PH.startup)}</div></div></div>`, "g", "📊");
    case "soul-mirror": return W("Johari window", `<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;height:216px">${[["Open", "Friendly, Reliable, Funny", C.good], ["Blind spot", "Impatient, Talks fast", C.warn], ["Hidden", "Anxious before talks", C.blue], ["Unknown", "Leadership in crisis", C.p3]].map(([t, v, c]) => `<div class="glass" style="padding:12px 14px;border-radius:12px;border-color:${c}55"><div style="font-size:11px;font-weight:700;color:${c};text-transform:uppercase;letter-spacing:.06em">${t}</div><div style="font-size:14px;font-weight:600;margin-top:6px;line-height:1.4">${v}</div></div>`).join("")}</div>`, "g", "🪞");
    case "ai-data-analysis": return W("Insights ready", `<div style="display:flex;gap:14px;height:100%"><div class="glass" style="flex:1;padding:14px;border-radius:14px"><div class="lbl">Monthly sales · 2026</div><div class="big" style="font-size:24px;margin:2px 0 10px">₹18.4 lakh <span style="font-size:13px;color:${C.good}">▲ 22%</span></div>${barChart([42, 55, 48, 61, 58, 72, 69, 84, 79, 92, 88, 100], ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"])}</div>
        <div style="width:170px;display:flex;flex-direction:column;gap:8px">${["Diwali month sold 2.1× a normal month", "Tuesday is the slowest day", "Top 5 items bring 61% of sales"].map((t) => `<div class="glass" style="padding:9px 11px;border-radius:11px;font-size:12px;font-weight:550;line-height:1.35"><span style="color:${C.p3}">✦</span> ${t}</div>`).join("")}</div></div>`, "g", "📈");
    case "interactive-videos": return W("Quiz at 2:14", `<div style="position:relative;height:216px;border-radius:12px;overflow:hidden">${img(PH.tutor)}<div class="abs" style="inset:0;background:linear-gradient(180deg,transparent 40%,rgba(0,0,0,.75))"></div>
        <div class="glass abs" style="left:50%;top:20px;width:250px;margin-left:-125px;padding:12px;background:rgba(18,18,26,.92)"><div style="font-size:13px;font-weight:650">Which gas do plants release?</div>${["Carbon dioxide", "Oxygen", "Nitrogen"].map((o, i) => `<div style="margin-top:6px;padding:6px 10px;border-radius:8px;font-size:12px;${i === 1 ? "background:rgba(52,211,153,.18);border:1px solid rgba(52,211,153,.5)" : "border:1px solid rgba(255,255,255,.12)"}">${i === 1 ? "✓ " : ""}${o}</div>`).join("")}</div>
        <div class="abs" style="left:14px;right:14px;bottom:14px;display:flex;align-items:center;gap:10px"><span style="font-size:14px">▶</span><div style="flex:1;height:4px;border-radius:2px;background:rgba(255,255,255,.25)"><div style="width:38%;height:100%;background:${C.p2};border-radius:2px"></div></div><span style="font-size:11px">2:14 / 5:40</span></div></div>`, "y", "🎬");
    case "social-post-generator": return W("3 posts ready", socialPost(it), "g", "📱");
    case "caption-generator": return W("5 captions", `<div style="display:flex;gap:16px;height:100%"><div style="width:170px;border-radius:12px;overflow:hidden;position:relative">${img(PH.baker)}</div><div style="flex:1;display:flex;flex-direction:column;gap:8px">${["Fresh out of the oven and straight into your heart 🧁", "Saturday mornings smell like vanilla here ☕", "Made with love, eaten in seconds. Order by 6 pm!"].map((t, i) => `<div class="glass" style="padding:10px 12px;border-radius:12px;font-size:13px;font-weight:550;${i === 0 ? "border-color:rgba(168,85,247,.55);background:rgba(124,58,237,.16)" : ""}">${t}</div>`).join("")}<div style="display:flex;gap:6px"><span class="pill p">Warm</span><span class="pill">Funny</span><span class="pill">Hinglish</span></div></div></div>`, "g", "💬");
    case "hashtag-generator": return W("30 hashtags", `<div class="lbl" style="margin-bottom:10px">For: home bakery in Indore</div><div style="display:flex;flex-wrap:wrap;gap:8px">${[["#indorefoodie", "High"], ["#homebaker", "High"], ["#eggleescakes", "Mid"], ["#indorebakery", "Mid"], ["#cupcakesofinstagram", "High"], ["#vijaynagarindore", "Low"], ["#bakingfromscratch", "Mid"], ["#customcakesindia", "Mid"], ["#mpfood", "Low"]].map(([t, p]) => `<span class="pill" style="height:30px;font-size:13px;padding:0 12px">${t.replace("eggleescakes", "egglesscakes")} <span style="font-size:10px;color:${p === "High" ? C.good : p === "Mid" ? C.warn : C.mu}">● ${p}</span></span>`).join("")}</div><div style="display:flex;gap:8px;margin-top:16px"><div class="btn">⧉ Copy all 30</div><span class="pill g" style="height:32px">Reach mix: 10 high · 12 mid · 8 low</span></div>`, "g", "#");
    case "content-idea-generator": return W("20 ideas", tableBody({ cols: [{ l: "Idea" }, { l: "Hook" }, { l: "Format" }], rows: [["Cake fails we fixed", "\"This cake almost ruined a wedding…\"", { pill: "Reel", tone: "p" }], ["Price of a ₹999 cake", "\"Where your ₹999 actually goes\"", { pill: "Carousel", tone: "p" }], ["Eggless vs regular", "\"Can you tell the difference?\"", { pill: "Reel", tone: "p" }], ["Day in my kitchen", "\"4 am, 12 orders, 1 oven\"", { pill: "Story", tone: "y" }]] }), "g", "💡");
    case "video-script-writer": return W("60-second reel", tableBody({ cols: [{ l: "Time", w: 70 }, { l: "Scene" }, { l: "Voice-over" }], rows: [["0:00", "Close-up of frosting", "\"Stop scrolling, this is our bestseller\""], ["0:05", "Mixing batter", "\"Eggless, made fresh every morning\""], ["0:20", "Box with ribbon", "\"Delivered across Indore in 2 hours\""], ["0:50", "Logo + phone", "\"Order on WhatsApp now\""]] }), "g", "🎬");
    case "content-workflow": return W("This week", kanban(), "g", "🗂️");
    case "thumbnail-maker": return W("3 designs", `<div style="position:relative;height:216px;border-radius:12px;overflow:hidden;border:1px solid rgba(255,255,255,.15)">${img(PH.gym, "background-position:50% 30%")}<div class="abs" style="inset:0;background:linear-gradient(90deg,rgba(0,0,0,.85),rgba(0,0,0,.1) 70%)"></div>
        <div class="abs" style="left:18px;top:30px;font-family:'Unbounded';font-weight:800;font-size:34px;line-height:1.02;color:#fff;text-transform:uppercase">30 days<br><span style="color:#FACC15">no excuses</span></div><span class="abs pill" style="left:18px;bottom:16px;background:#EF4444;border-color:#EF4444;font-weight:800">NEW</span><span class="abs pill" style="right:12px;bottom:12px;background:rgba(0,0,0,.8)">12:48</span></div>`, "g", "🖼️");
    case "video-maker": return W("Video ready", `<div style="position:relative;height:150px;border-radius:12px;overflow:hidden">${img(PH.cafe)}<div class="abs" style="left:14px;bottom:12px;font-family:'Unbounded';font-weight:700;font-size:20px;color:#fff;text-shadow:0 2px 10px rgba(0,0,0,.7)">Grand opening this Sunday</div><span class="abs" style="left:50%;top:50%;width:44px;height:44px;margin:-22px;border-radius:50%;background:rgba(255,255,255,.9);color:#000;display:grid;place-items:center">▶</span></div>
        <div style="display:flex;gap:6px;margin-top:10px">${[PH.cafe, PH.baker, PH.bakery, PH.tiffin, PH.kirana].map((u, i) => `<div style="flex:1;height:44px;border-radius:8px;overflow:hidden;position:relative;${i === 0 ? "box-shadow:0 0 0 2px #A855F7" : ""}">${img(u)}</div>`).join("")}</div><div style="display:flex;gap:6px;margin-top:8px"><span class="pill p">0:30 · 9:16</span><span class="pill">Music: Upbeat</span><span class="pill">Hindi voice</span></div>`, "g", "🎞️");
  }
  if (STUDENT[it.id]) return studentTool(it, STUDENT[it.id], W);
  return null;
}

function textEditor(id) {
  return `<div style="display:flex;gap:6px;margin-bottom:10px">${["B", "I", "U", "H1", "H2", "•", "1.", "🔗"].map((t) => `<span class="pill" style="width:30px;justify-content:center;padding:0">${t}</span>`).join("")}<span style="flex:1"></span><span class="pill p">✦ Rephrase</span></div>
    <div class="glass" style="padding:14px 18px;border-radius:12px;position:relative;height:178px">
      <div style="font-family:'Space Grotesk';font-size:20px;font-weight:700">Q3 review: what worked</div>
      <div style="font-size:13px;line-height:1.65;margin-top:6px">Sales grew <b>22%</b> after we moved delivery to <span style="background:rgba(168,85,247,.35);border-radius:3px;padding:0 2px">two hours across Indore</span>. Repeat orders now make up <b>41%</b> of revenue.</div>
      <div style="font-size:13px;line-height:1.65;margin-top:6px">• Keep the Tuesday combo offer<br>• Hire one more rider before Diwali</div>
      <div class="abs glass" style="right:14px;top:66px;padding:8px 10px;border-radius:10px;background:rgba(30,20,50,.96);font-size:11.5px;width:180px;border-color:rgba(168,85,247,.5)"><span style="color:${C.p3}">✦ ${id === "rich-editor" ? "Shorter" : "Shortcut /del"}</span><br>${id === "rich-editor" ? "2-hour delivery anywhere in Indore" : "→ 2-hour delivery anywhere in Indore"}</div></div>`;
}

export function barChart(vals, labels, h = 104, hl = -1) {
  const max = Math.max(...vals);
  return `<div style="display:flex;align-items:flex-end;gap:6px;height:${h}px">${vals
    .map((v, i) => `<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;height:100%;justify-content:flex-end"><div style="width:100%;height:${(v / max) * (h - 18)}px;border-radius:4px 4px 2px 2px;background:${i === (hl < 0 ? vals.length - 1 : hl) ? `linear-gradient(180deg,${C.p3},${C.p1})` : "rgba(168,85,247,.35)"}"></div><span style="font-size:9.5px" class="mu">${labels?.[i] ?? ""}</span></div>`)
    .join("")}</div>`;
}
function miniChart(kind) {
  const inner =
    kind === "bar" ? barChart([30, 52, 44, 70, 62], ["", "", "", "", ""], 70, 3)
      : kind === "line" ? `<svg viewBox="0 0 160 70" style="width:100%;height:70px"><polyline fill="none" stroke="${C.p3}" stroke-width="3" points="0,60 30,48 60,52 90,30 120,34 160,10"/><polyline fill="none" stroke="${C.good}" stroke-width="2" stroke-dasharray="4 4" points="0,64 40,58 80,50 120,46 160,38"/></svg>`
        : `<div style="width:70px;height:70px;border-radius:50%;margin:0 auto;background:conic-gradient(${C.p2} 0 46%,${C.good} 0 72%,${C.warn} 0 88%,${C.blue} 0)"></div>`;
  return `<div class="glass" style="border-radius:12px;padding:10px 12px"><div style="font-size:10.5px;font-weight:600;margin-bottom:6px" class="mu">${{ bar: "Fig 2 · Sales by region", line: "Fig 4 · Growth vs plan", pie: "Fig 7 · Market share" }[kind]}</div>${inner}</div>`;
}
function reportBars(label, score, of, bars, sub) {
  return `<div style="display:flex;gap:16px;height:100%"><div class="glass" style="width:178px;padding:16px;border-radius:14px;text-align:center;background:linear-gradient(160deg,rgba(124,58,237,.25),rgba(255,255,255,.03));border-color:rgba(168,85,247,.45)">
    <div class="lbl" style="color:#C4B5FD">${esc(label)}</div><div class="big grad" style="font-size:50px;line-height:1.1;margin-top:8px">${esc(score)}<span style="font-size:20px">${esc(of)}</span></div><div class="mu" style="font-size:11.5px;margin-top:6px">${esc(sub)}</div><span class="pill g" style="margin-top:12px">Worth a meeting</span></div>
    <div class="glass" style="flex:1;padding:14px 16px;border-radius:14px">${bars.map(([l, v]) => `<div style="margin-bottom:12px"><div style="display:flex;justify-content:space-between;font-size:13px;font-weight:600"><span>${esc(l)}</span><span>${v}</span></div><div style="height:7px;border-radius:4px;background:rgba(255,255,255,.08);margin-top:5px"><div style="width:${v}%;height:100%;border-radius:4px;background:${v > 70 ? `linear-gradient(90deg,#10B981,${C.good})` : v > 60 ? `linear-gradient(90deg,${C.p1},${C.p2})` : `linear-gradient(90deg,#D97706,${C.warn})`}"></div></div></div>`).join("")}</div></div>`;
}
function podcast(title, sub, chapters) {
  const wave = Array.from({ length: 46 }, (_, i) => 6 + Math.abs(Math.sin(i * 0.7) * 22 + Math.sin(i * 1.9) * 12));
  return `<div style="display:flex;gap:16px;height:100%"><div class="glass" style="flex:1;padding:16px;border-radius:14px"><div class="lbl">${esc(title)}</div><div style="font-size:15px;font-weight:650;margin-top:4px">${esc(sub)}</div>
    <div style="display:flex;align-items:center;gap:2.5px;height:70px;margin:16px 0">${wave.map((h, i) => `<span style="width:4px;height:${h}px;border-radius:2px;background:${i < 30 ? C.p2 : "rgba(255,255,255,.2)"}"></span>`).join("")}</div>
    <div style="display:flex;align-items:center;gap:12px"><span class="ic" style="width:36px;height:36px;border-radius:50%;font-size:14px">❚❚</span><span class="mu" style="font-size:12px">14:22 / 23:05</span><span class="pill r">● Rec</span></div></div>
    <div style="width:160px;display:flex;flex-direction:column;gap:7px"><div class="lbl">Chapters</div>${chapters.map((c, i) => `<div style="font-size:12.5px;font-weight:600;padding:7px 10px;border-radius:9px;${i === 2 ? "background:rgba(124,58,237,.25);border:1px solid rgba(168,85,247,.5)" : "border:1px solid rgba(255,255,255,.08)"}">${i + 1}. ${esc(c)}</div>`).join("")}</div></div>`;
}
function productGrid(labels) {
  const bgs = ["#FFFFFF", "linear-gradient(160deg,#F5F5F4,#D6D3D1)", "", "#F4F1EC"];
  return `<div style="display:grid;grid-template-columns:1.3fr 1fr 1fr;grid-template-rows:1fr 1fr;gap:10px;height:226px">${labels
    .map((l, i) => {
      const inner = i === 2 ? img(PH.yoga, "background-position:30% 70%") + `<img src="${PH.sofaCut}" style="position:absolute;left:8%;bottom:10%;width:84%">`
        : i === 3 ? `<img src="${PH.sofaCut}" style="position:absolute;left:-40%;top:-10%;width:220%">`
          : `<img src="${PH.sofaCut}" style="position:absolute;left:8%;top:50%;width:84%;transform:translateY(-50%) ${i === 1 ? "perspective(300px) rotateY(-22deg)" : ""}">`;
      return `<div style="position:relative;border-radius:12px;overflow:hidden;${i === 0 ? "grid-row:span 2;box-shadow:0 0 0 2px #A855F7" : ""};background:${bgs[i] || "#222"}">${inner}<span class="pill abs" style="left:8px;bottom:8px;background:rgba(0,0,0,.72);height:20px;font-size:10px">${esc(l)}</span></div>`;
    })
    .join("")}</div>`;
}
function bookPage() {
  return `<div style="display:flex;gap:14px;height:100%;justify-content:center"><div class="paper" style="position:relative;width:240px;height:250px;padding:20px 22px;border-radius:4px 10px 10px 4px">
    <div style="font-size:10px;letter-spacing:.2em;color:#A1A1AA;text-align:center">CHAPTER FOUR</div><div style="font-family:'Instrument Serif';font-size:30px;text-align:center;line-height:1.05;margin-top:6px">The Monsoon Shop</div>
    <div style="font-family:'Instrument Serif';font-size:13.5px;line-height:1.5;margin-top:12px;text-align:justify"><span style="float:left;font-size:42px;line-height:.85;margin:4px 6px 0 0;color:${C.p1}">T</span>he rain came early that year, and with it came the first customers to Papa's little shop on Sarafa lane. He had painted the board himself.</div></div>
    <div style="width:150px;display:flex;flex-direction:column;gap:8px">${[["Trim size", "5.5 × 8.5 in"], ["Font", "Garamond 11 pt"], ["Pages", "184"]].map(([l, v]) => `<div class="field"><div class="l">${l}</div><div class="v">${v}</div></div>`).join("")}<div class="btn">↓ Print PDF</div></div></div>`;
}
function storyPage() {
  return `<div style="display:flex;height:216px;border-radius:12px;overflow:hidden;box-shadow:0 14px 34px rgba(0,0,0,.5)"><div style="flex:1;background:linear-gradient(160deg,#FDE68A,#F9A8D4);display:grid;place-items:center;position:relative"><span style="font-size:96px">🐘</span><span class="abs" style="left:16px;top:16px;font-size:34px">☁️</span><span class="abs" style="right:20px;top:26px;font-size:30px">🌙</span></div>
    <div style="flex:1;background:#FFFBF5;color:#3F2D20;padding:20px 22px"><div style="font-size:10px;letter-spacing:.14em;color:#B45309">PAGE 4</div><div style="font-family:'Instrument Serif';font-size:26px;line-height:1.05;margin-top:4px">Motu finds the moon</div><div style="font-family:'Instrument Serif';font-size:15px;line-height:1.45;margin-top:10px">Motu the little elephant stretched his trunk as high as it would go. "Just a little more," he whispered to the moon.</div></div></div>`;
}
function kanban() {
  const cols = [["Idea", ["Diwali gift hampers", "Customer story"]], ["Script", ["Cake fails reel"]], ["Shoot", ["Kitchen tour"]], ["Posted", ["Eggless vs regular"]]];
  return `<div style="display:flex;gap:10px;height:100%">${cols.map(([t, cards], i) => `<div style="flex:1;border-radius:12px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.07);padding:10px"><div class="lbl" style="margin-bottom:8px">${t} <span style="color:${C.p3}">${cards.length}</span></div>${cards.map((c) => `<div class="glass" style="padding:9px 10px;border-radius:10px;font-size:12px;font-weight:600;margin-bottom:7px">${c}<div style="margin-top:6px"><span class="pill ${i === 3 ? "g" : "p"}" style="height:18px;font-size:9.5px">${i === 3 ? "4.2k views" : "Reel"}</span></div></div>`).join("")}</div>`).join("")}</div>`;
}
function socialPost(it) {
  return `<div style="display:flex;gap:16px;height:100%"><div style="width:220px;border-radius:12px;overflow:hidden;background:#fff;color:#111;box-shadow:0 14px 30px rgba(0,0,0,.5)">
    <div style="display:flex;align-items:center;gap:8px;padding:8px 10px;font-size:12px;font-weight:700"><span style="width:22px;height:22px;border-radius:50%;background:linear-gradient(45deg,#F59E0B,#EC4899)"></span>sweetcrumbs.indore</div><div style="height:140px;position:relative">${img(PH.baker)}</div>
    <div style="padding:8px 10px;font-size:11.5px;line-height:1.4"><b>♥ 1,284 likes</b><br>Weekend special: 6 cupcakes for ₹349 🧁 Order on WhatsApp!</div></div>
    <div style="flex:1;display:flex;flex-direction:column;gap:8px"><div class="lbl">Platform</div><div style="display:flex;gap:6px"><span class="pill p">Instagram</span><span class="pill">Facebook</span><span class="pill">LinkedIn</span></div><div class="lbl" style="margin-top:6px">Best time</div><div style="font-size:15px;font-weight:650">Saturday, 11:30 am</div><div class="btn" style="margin-top:6px">⧉ Copy post</div></div></div>`;
}
function studentTool(it, kind, W) {
  if (kind === "quiz")
    return W("Question 4 of 10", `<div style="display:flex;gap:16px;height:100%"><div class="glass" style="flex:1;padding:16px;border-radius:14px"><div class="lbl">Physics · Laws of motion</div><div style="font-size:17px;font-weight:650;margin:6px 0 12px">What is the SI unit of force?</div>
      ${["Joule", "Newton", "Pascal", "Watt"].map((o, i) => `<div style="display:flex;gap:10px;align-items:center;padding:8px 12px;border-radius:10px;margin-bottom:7px;font-size:13.5px;font-weight:600;${i === 1 ? "background:rgba(52,211,153,.16);border:1px solid rgba(52,211,153,.55)" : "border:1px solid rgba(255,255,255,.1)"}"><span style="width:22px;height:22px;border-radius:6px;display:grid;place-items:center;font-size:11px;background:${i === 1 ? C.good : "rgba(255,255,255,.08)"};color:${i === 1 ? "#052e16" : "#fff"}">${"ABCD"[i]}</span>${o}${i === 1 ? '<span style="margin-left:auto;color:#6EE7B7">✓ Correct</span>' : ""}</div>`).join("")}</div>
      <div style="width:130px;display:flex;flex-direction:column;gap:10px"><div class="glass" style="padding:12px;border-radius:14px;text-align:center"><div class="lbl">Score</div><div class="big grad" style="font-size:36px">3/3</div></div><div class="glass" style="padding:12px;border-radius:14px;text-align:center"><div class="lbl">Time</div><div class="big" style="font-size:22px">0:42</div></div></div></div>`, "g", "❓");
  if (kind === "grade") return null;
  if (kind === "plan") {
    const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const slots = [["Physics", "Maths", "Chem", "Physics", "Maths", "Mock test"], ["Maths", "Bio", "Physics", "Chem", "Revision", "Analysis"]];
    const col = { Physics: C.p2, Maths: C.blue, Chem: C.good, Bio: C.warn, "Mock test": "#F472B6", Revision: C.p3, Analysis: "#94A3B8" };
    return W(it.id === "exam-scheduler" ? "Exam in 24 days" : "This week", `<div style="display:grid;grid-template-columns:52px repeat(6,1fr);gap:6px">${["", ...days].map((d) => `<div class="lbl" style="text-align:center">${d}</div>`).join("")}
      ${slots.map((row, ri) => `<div class="mu" style="font-size:11px;padding-top:12px">${ri ? "6–8 pm" : "7–9 am"}</div>${row.map((s) => `<div style="height:64px;border-radius:10px;padding:8px;font-size:12px;font-weight:650;background:${col[s]}26;border:1px solid ${col[s]}88">${s}<div style="font-size:10px;font-weight:500;opacity:.8;margin-top:3px">2 hrs</div></div>`).join("")}`).join("")}</div>
      <div style="display:flex;gap:8px;margin-top:12px"><span class="pill p">JEE Main · 22 Jan</span><span class="pill g">On track: 68% syllabus</span></div>`, "y", "🗓️");
  }
  if (kind === "flash")
    return W("Card 12 of 40", `<div style="display:flex;gap:18px;align-items:center;height:100%;padding-bottom:20px"><div class="glass" style="flex:1;height:190px;border-radius:16px;display:grid;place-items:center;text-align:center;padding:20px"><div><div class="lbl">Front</div><div style="font-size:22px;font-weight:700;margin-top:8px">What is the powerhouse of the cell?</div></div></div>
      <div style="flex:1;height:190px;border-radius:16px;display:grid;place-items:center;text-align:center;padding:20px;background:linear-gradient(160deg,${C.p1},${C.p2});box-shadow:0 20px 40px rgba(124,58,237,.4)"><div><div class="lbl" style="color:#EDE9FE">Back</div><div class="big" style="font-size:30px;margin-top:6px">Mitochondria</div><div style="font-size:12px;margin-top:6px;color:#EDE9FE">Makes ATP by cellular respiration</div></div></div></div>
      <div class="abs" style="left:18px;bottom:44px;display:flex;gap:8px"><span class="pill r">Again</span><span class="pill y">Hard</span><span class="pill g">Easy · next in 4 days</span></div>`, "g", "🃏");
  if (kind === "assign")
    return W("3 due this week", tableBody({ kpis: [{ l: "Due this week", v: "3", tone: "warn" }, { l: "Submitted", v: "14", tone: "good" }, { l: "Overdue", v: "1", tone: "bad" }], cols: [{ l: "Assignment" }, { l: "Subject" }, { l: "Due" }, { l: "Status" }], rows: [["Lab report 6", "Chemistry", "Tomorrow", { pill: "In progress", tone: "y" }], ["Essay: Climate", "English", "24 Dec", { pill: "Not started", tone: "p" }], ["Problem set 9", "Maths", "19 Dec", { pill: "Overdue", tone: "r" }]], tones: [null, null, "bad"] }), "y", "📚");
  if (kind === "biblio")
    return W("APA 7th", `<div style="display:flex;gap:6px;margin-bottom:12px">${["APA", "MLA", "Chicago", "Harvard"].map((s, i) => `<span class="pill ${i ? "" : "p"}">${s}</span>`).join("")}</div>${[["Sharma, R., & Gupta, P. (2024).", " Climate change and Indian agriculture.", " Journal of Environmental Studies, 12(3), 45–61."], ["World Bank. (2023).", " India development update: Navigating the storm.", " World Bank Group."]].map(([a, t, b]) => `<div class="glass" style="padding:12px 14px;border-radius:12px;font-size:13px;line-height:1.55;margin-bottom:9px;padding-left:34px;text-indent:-20px">${a}<i>${t}</i>${b}</div>`).join("")}<div class="btn">⧉ Copy 2 references</div>`, "g", "📑");
  if (kind === "lesson")
    return W("Class 7 · Science", formAndPaper([["Topic", "Nutrition in plants"], ["Class", "Class 7"], ["Duration", "40 minutes"], ["Board", "CBSE"]], "✦ Make lesson plan", paperDoc({ kicker: "Lesson plan", title: "Nutrition in plants", sub: "Class 7 · 40 minutes · CBSE", rows: [["Objective", "Explain photosynthesis"], ["Materials", "Leaf, iodine, chart"]], items: ["Warm-up question (5 min)", "Leaf starch test demo (15 min)", "Group activity and quiz (15 min)"] })), "g", "👩‍🏫");
  return null;
}

export function toolHtml(it) {
  const s = special(it);
  if (s) return page(s);
  if (IMAGE_TOOLS[it.id]) return page(IMAGE_TOOLS[it.id](it));
  if (["smart-diagram-ai", "mind-map-maker", "bhed-prabhed"].includes(it.id)) return page(diagramTool(it, "map"));
  const e = it.def?.engine;
  if (e === "tracker") return page(tracker(it));
  if (e === "calc") return page(calc(it));
  if (e === "doc") return page(doc(it));
  if (e === "convert") return page(convert(it));
  if (e === "chat") return page(chat(it));
  if (e === "vision") return page(vision(it));
  if (e === "image") return page(generator(it));
  if (e === "preset") return page(preset(it));
  if (e) return null; // studio-style engines are drawn by studios.mjs
  throw new Error(`No layout for tool ${it.id}`);
}
