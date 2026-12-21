// Studios: the finished deliverable as the hero (a plan, report, resume, book, photo set…),
// with the user's own input as a small prompt pill beside it, so the change from input to result is clear.
import { C, esc, inr, clip, page, rng } from "./common.mjs";
import { img, splitStage } from "./blocks.mjs";
import { PH, COUPLE, DOCTOR } from "./photos.mjs";
import { samplePairs, subjectOf } from "./tools.mjs";

const TAB_ICON = { "Startups & Strategy": "🚀", "Marketing & Sales": "📣", "Online Selling": "🛍️", "Photos & Content": "🎬", "Money & Tax": "💰", Legal: "⚖️", "Jobs & Careers": "💼", Learning: "🎓", "Home & Family": "🏡", Health: "🌿" };
const iconOf = (it) => TAB_ICON[it.group] || "✦";

// ---------- the frame: name chip, prompt pills, the paper, a callout ----------
const nameChip = (it) => `<div class="abs" style="left:26px;top:26px;display:flex;align-items:center;gap:8px;max-width:180px"><span class="ic">${iconOf(it)}</span><span style="font-size:13px;font-weight:650;line-height:1.2">${esc(it.name)}</span></div>`;
const promptPill = (p, i = 0) => `<div class="prompt" style="left:${26 + i * 10}px;top:${86 + i * 52}px;max-width:${194 - i * 10}px"><span class="spark">${p.icon || "✦"}</span><span style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;line-height:1.3">${esc(p.t)}</span></div>`;
const calloutBox = (c) => (c ? `<div class="callout" style="left:26px;bottom:24px;max-width:190px"><div class="k">${esc(c.k)}</div><div class="v">${c.v}</div></div>` : "");
function frame(it, { paperHtml, prompts = [], callout, paperGeo = "left:212px;top:22px;width:364px;bottom:-26px" }) {
  return `${nameChip(it)}<div class="paper" style="${paperGeo}">${paperHtml}</div>${prompts.map(promptPill).join("")}${calloutBox(callout)}`;
}
const kicker = (t) => `<div style="font-size:10px;font-weight:700;letter-spacing:.09em;text-transform:uppercase;color:${C.p1};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(t)}</div>`;
const title = (t, size = 22) => `<div style="font-family:'Space Grotesk';font-size:${size}px;font-weight:700;letter-spacing:-.02em;line-height:1.12;margin-top:3px">${esc(t)}</div>`;
const sub = (t) => (t ? `<div style="font-size:11.5px;color:#52525B;margin-top:4px;line-height:1.35">${esc(t)}</div>` : "");
const rule = `<div style="height:1px;background:#E4E4E7;margin:11px 0 8px"></div>`;
const sections = (list, n = 5, start = 0) =>
  list
    .slice(start, start + n)
    .map((t, i) => `<div style="display:flex;gap:8px;align-items:flex-start;font-size:12px;line-height:1.35;padding:5px 0;border-bottom:1px solid #F0F0F2"><b style="color:${C.p1};width:18px;flex:none">${String(i + 1 + start).padStart(2, "0")}</b><span style="font-weight:550">${esc(clip(t.replace(/\s*\(.*?\)\s*/g, " "), 58))}</span></div>`)
    .join("");
const pad = (inner) => `<div style="padding:18px 20px">${inner}</div>`;

/** Short words that describe the user's input, for the prompt pills. */
function promptsOf(it, max = 2) {
  const pairs = samplePairs(it.def, 10).filter(([, v]) => v.length >= 2);
  const short = pairs.filter(([, v]) => v.length <= 44).map(([, v]) => v);
  const long = pairs.filter(([, v]) => v.length > 44).map(([, v]) => v);
  const out = [];
  if (short.length) out.push({ t: short.slice(0, 2).join(" · ") });
  if (it.def?.engine === "analyse" && it.def.upload) out.push({ icon: "📎", t: uploadName(it) });
  else if (long.length) out.push({ t: clip(long[0], 70) });
  else if (short.length > 2) out.push({ t: short.slice(2, 4).join(" · ") });
  if (!out.length) out.push({ t: clip(it.summary, 60) });
  return out.slice(0, max);
}
function uploadName(it) {
  const k = it.def.upload.kinds || [];
  const base = it.id.replace(/-(studio|analyser|analyzer|reviewer|checker|explainer|coach|decoder|lab|helper|kit|report|evaluator|finder)$/g, "");
  return k.includes("pdf") ? `${base}.pdf` : k.includes("audio") ? `${base}-recording.m4a` : k.includes("photo") ? `${base}-photo.jpg` : "Pasted notes";
}

// ---------- special deliverables ----------
function resumeStudio(it) {
  const paper = pad(`${title("Priya Sharma", 24)}${sub("Product Analyst · Bengaluru · priya.s@mail.com")}${rule}
    ${kicker("Experience")}<div style="font-size:12.5px;font-weight:650;margin-top:5px">Data Analyst, Meesho <span style="color:#71717A;font-weight:500">· 2023–now</span></div>
    ${["Built 14 Tableau dashboards used by 60+ category managers", "Ran 22 A/B tests; checkout change lifted conversion 3.4%", "Cut weekly report time from 6 hours to 40 minutes"].map((b) => `<div style="font-size:11.5px;line-height:1.4;margin-top:4px;padding-left:12px;position:relative"><span style="position:absolute;left:0;color:${C.p1}">•</span>${b}</div>`).join("")}
    <div style="margin-top:10px">${kicker("Skills")}</div><div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:6px">${["SQL", "Python", "A/B testing", "Tableau", "Stakeholders"].map((s) => `<span style="font-size:11px;font-weight:600;padding:3px 8px;border-radius:6px;background:#F3E8FF;color:#6B21A8">${s}</span>`).join("")}</div>`);
  return frame(it, { paperHtml: paper, prompts: [{ t: "Product Analyst, Razorpay · 1–3 years" }, { icon: "📎", t: "my-resume.pdf + job description" }], callout: { k: "ATS match", v: `<span style="color:${C.good}">96%</span> <span style="font-size:13px;color:#C4B5FD">from 61%</span>` } });
}
function taxRegime(it) {
  const bars = [["Old regime", 248560, "#A1A1AA"], ["New regime", 205920, C.p1]];
  const paper = pad(`${kicker("FY 2026-27 · Salary ₹18.5 lakh")}${title("Old vs new regime")}${rule}
    ${bars.map(([l, v, c]) => `<div style="margin:9px 0"><div style="display:flex;justify-content:space-between;font-size:12.5px;font-weight:650"><span>${l}</span><span>${inr(v)}</span></div><div style="height:22px;border-radius:6px;background:#F4F4F5;margin-top:5px"><div style="width:${(v / 260000) * 100}%;height:100%;border-radius:6px;background:${c}"></div></div></div>`).join("")}
    <table style="width:100%;border-collapse:collapse;font-size:11.5px;margin-top:8px"><tr style="font-size:9.5px;color:#71717A"><td></td><td style="text-align:right">OLD</td><td style="text-align:right">NEW</td></tr>${[["Deductions used", "₹5,55,000", "₹75,000"], ["Taxable income", "₹13,40,000", "₹17,75,000"], ["Tax + cess", "₹2,48,560", "₹2,05,920"]].map((r, i) => `<tr style="border-top:1px solid #E4E4E7;${i === 2 ? "font-weight:700" : ""}"><td style="padding:5px 0;color:#52525B">${r[0]}</td><td style="text-align:right">${r[1]}</td><td style="text-align:right;color:${C.p1}">${r[2]}</td></tr>`).join("")}</table>`);
  return frame(it, { paperHtml: paper, prompts: [{ t: "Salary ₹18,50,000 · HRA · 80C · home loan" }, { icon: "📎", t: "form-16.pdf" }], callout: { k: "New regime saves", v: `<span style="color:${C.good}">₹42,640</span>` } });
}
function headshot(it, restore) {
  const doc = DOCTOR.bg.replace("520px", "560px").replace("-100px -40px", "-150px -50px");
  const before = restore
    ? `<div class="abs" style="inset:0;${COUPLE.bg.replace("372px", "426px")};filter:grayscale(1) sepia(.6) contrast(.7) brightness(.95) blur(1.3px)"></div><div class="abs" style="inset:0;background:repeating-linear-gradient(115deg,transparent 0 46px,rgba(255,255,255,.22) 46px 47px),repeating-linear-gradient(20deg,transparent 0 80px,rgba(255,255,255,.14) 80px 81px)"></div>`
    : `<div class="abs" style="inset:0;${doc};filter:saturate(.7) brightness(.82)"></div>`;
  const after = restore
    ? `<div class="abs" style="inset:0;${COUPLE.bg.replace("372px", "426px")};filter:saturate(1.12) contrast(1.05)"></div>`
    : `<div class="abs" style="inset:0;background:radial-gradient(ellipse at 50% 30%,#475569,#0F172A)"></div><div class="abs" style="inset:0;${doc};-webkit-mask-image:radial-gradient(ellipse 30% 60% at 52% 50%,#000 68%,transparent 88%);filter:contrast(1.06) brightness(1.06) saturate(1.05)"></div>`;
  return `<div class="win" style="left:200px;top:22px;width:376px;height:294px">${splitStage(before, after, { labels: restore ? ["Old photo", "Restored"] : ["Your selfie", "Studio headshot"] })}</div>
    ${nameChip(it)}${promptPill({ icon: restore ? "🖼️" : "📷", t: restore ? "Fix cracks, sharpen, add colour" : "Chartered accountant · navy blazer · grey backdrop" })}
    ${calloutBox({ k: restore ? "Restored" : "Looks made", v: restore ? "In colour" : "8 styles" })}`;
}

function photoSet(it) {
  const LOOKS = { "lifestyle-scene-generator": ["Warm living room", "Sage and plants", "Evening lamps", "Terracotta wall"], "home-interior-designer": ["Warm minimal", "Sage calm", "Navy evening", "Desert tones"], "jewellery-shot-studio": ["On model", "Earring close-up", "Necklace detail", "Styled look"], "catalogue-photo-studio": ["White background", "Three-quarter angle", "Soft colour", "Fabric close-up"] };
  const looks = LOOKS[it.id] || (it.def?.variants || []).map((v) => v.label);
  const crops = {
    "jewellery-shot-studio": [PH.couple, ["31% 42%", "260%"], ["31% 37%", "520%"], ["35% 50%", "420%"], ["30% 60%", "cover"]],
    "food-menu-photo-studio": [PH.baker, ["50% 50%", "cover"], ["84% 72%", "260%"], ["72% 38%", "300%"], ["30% 70%", "260%"]],
    "virtual-model-try-on": [PH.gym, ["50% 30%", "cover"], ["52% 40%", "210%"], ["50% 72%", "230%"], ["30% 30%", "160%"]],
    "property-photo-enhancer": [PH.yoga, ["50% 50%", "cover"], ["85% 40%", "230%"], ["20% 72%", "230%"], ["50% 90%", "200%"]],
  };
  const cell = (i, inner, extra = "") => `<div style="position:relative;border-radius:10px;overflow:hidden;${i === 0 ? "grid-row:span 2;box-shadow:0 0 0 2px #A855F7" : ""};${extra}">${inner}<span class="pill abs" style="left:7px;bottom:7px;background:rgba(0,0,0,.72);height:19px;font-size:9.5px;max-width:92%;overflow:hidden">${esc(clip(looks[i] || ["Main image", "Angle", "Detail", "Lifestyle"][i], 22))}</span></div>`;
  let grid;
  if (crops[it.id]) {
    const [u, ...ps] = crops[it.id];
    const filt = it.id === "property-photo-enhancer" ? ["brightness(1.08) saturate(1.15)", "", "", ""] : ["", "", "", ""];
    grid = ps.map(([pos, size], i) => cell(i, `<div class="abs" style="inset:0;background-image:url('${u}');background-size:${size};background-position:${pos};filter:${filt[i] || "none"}"></div>`)).join("");
  } else if (it.id === "lifestyle-scene-generator" || it.id === "home-interior-designer") {
    const rooms = [["#E8DCC8", "#C9B48F", "#8B6B43", "🪴"], ["#C9D6C3", "#9FB394", "#5B6E50", "🌿"], ["#2E3A55", "#4A5878", "#1C2333", "🪔"], ["#E7B9A0", "#C98E6C", "#7A4A30", "🌵"]];
    grid = rooms.map(([wall, floor, frame, plant], i) => cell(i, `<div class="abs" style="inset:0;background:linear-gradient(180deg,${wall} 0 66%,${floor} 66%)"></div><div class="abs" style="left:14%;top:12%;width:26%;height:24%;border:3px solid ${frame};background:linear-gradient(135deg,#F8FAFC,#CBD5E1)"></div><div class="abs" style="right:12%;top:10%;width:20%;height:30%;border-radius:40px 40px 0 0;background:linear-gradient(180deg,#FEF9C3,#FDE68A);box-shadow:inset 0 0 0 3px ${frame}"></div><div class="abs" style="right:4%;bottom:26%;font-size:${i ? 22 : 34}px">${plant}</div><img src="${PH.sofaCut}" style="position:absolute;left:9%;bottom:16%;width:78%">`)).join("");
  } else if (it.id === "poster-and-flyer-studio") {
    grid = [PH.cafe, PH.baker, PH.bakery, PH.party].map((u, i) => cell(i, `${img(u)}<div class="abs" style="inset:0;background:linear-gradient(180deg,transparent 25%,rgba(0,0,0,.82))"></div><div class="abs" style="left:10px;right:10px;bottom:32px;font-family:'Unbounded';font-weight:800;font-size:${i ? 12 : 20}px;line-height:1.05;color:#fff">GRAND<br>OPENING<br><span style="color:#FACC15">SUN · 4 PM</span></div>`)).join("");
  } else {
    const bgs = ["#FFFFFF", "#F5F5F4", "linear-gradient(160deg,#FDF4FF,#E9D5FF)", "#F4F1EC"];
    grid = [0, 1, 2, 3].map((i) => cell(i, `<img src="${PH.sofaCut}" style="position:absolute;left:${i === 3 ? "-40%" : i === 0 ? "-14%" : "8%"};top:50%;width:${i === 3 ? "210%" : i === 0 ? "128%" : "84%"};transform:translateY(-50%) ${i === 1 ? "perspective(300px) rotateY(-24deg)" : ""}">`, `background:${bgs[i]}`)).join("");
  }
  const input = { "catalogue-photo-studio": "Curved 3-seater sofa · bouclé fabric", "jewellery-shot-studio": "Gold jhumkas and choker · on model", "virtual-model-try-on": "Kurta set · size M · studio light", "lifestyle-scene-generator": "Curved sofa · sunlit living room", "home-interior-designer": "My living room · warm, minimal" }[it.id] || promptsOf(it, 1)[0]?.t || it.name;
  return `<div class="abs" style="left:212px;top:22px;width:366px;height:296px;display:grid;grid-template-columns:1.35fr 1fr 1fr;grid-template-rows:1fr 1fr;gap:8px">${grid}</div>
    ${nameChip(it)}${promptPill({ icon: "📷", t: clip(input, 60) })}${calloutBox({ k: "From one photo", v: `${Math.max(4, (it.def?.variants || []).length)} images` })}`;
}

function creativeSet(it) {
  // Studio-engine items that make a designed piece rather than photos.
  const cover = (t, a, b, rot) => `<div style="position:relative;flex:1;border-radius:4px 8px 8px 4px;overflow:hidden;background:linear-gradient(170deg,${a},${b});box-shadow:0 18px 34px rgba(0,0,0,.55),inset 5px 0 0 rgba(0,0,0,.25);padding:14px;color:#fff;transform:rotate(${rot}deg)">${t}</div>`;
  let hero = "";
  let count = "3 options";
  if (it.id === "book-cover-designer") {
    const sp = samplePairs(it.def, 4).map(([, v]) => v);
    const bt = esc(clip(sp[0] || "The Last Train to Shimla", 34)), au = esc(String(sp[1] || "Ananya Rao").toUpperCase());
    hero = `<div style="display:flex;gap:14px;height:100%;padding:14px 6px">${[["#7C2D12", "#1C1917", "#FDBA74", "Instrument Serif", 25, ""], ["#1E1B4B", "#4C1D95", "#C4B5FD", "Space Grotesk", 19, "font-weight:700;letter-spacing:-.02em;text-transform:uppercase"], ["#134E4A", "#022C22", "#5EEAD4", "Instrument Serif", 24, "font-style:italic"]].map(([a, b, c, f, size, extra], i) => cover(`<div style="font-size:8.5px;letter-spacing:.2em;color:${c}">A NOVEL</div><div style="font-family:'${f}';font-size:${size}px;line-height:1;margin-top:8px;${extra}">${bt}</div><div style="width:28px;height:2px;background:${c};margin-top:10px"></div><div style="position:absolute;left:14px;bottom:12px;font-size:9px;letter-spacing:.14em;color:${c}">${au}</div>`, a, b, [-2, 1, 3][i])).join("")}</div>`;
  } else if (it.id === "comic-maker") {
    hero = `<div style="display:grid;grid-template-columns:1.2fr 1fr;grid-template-rows:1fr 1fr;gap:6px;height:100%;background:#111;padding:6px;border-radius:8px">${[["🦸‍♀️", "#FDE68A", "Not on my watch!"], ["🦹", "#BFDBFE", "The vault is mine!"], ["💥", "#FECACA", "KA-POW!"]].map(([e, bg, t], i) => `<div style="position:relative;background:${bg};${i === 0 ? "grid-row:span 2" : ""};display:grid;place-items:center;font-size:${i === 0 ? 96 : 56}px;border-radius:3px">${e}<span style="position:absolute;left:8px;top:8px;background:#fff;color:#111;border:2px solid #111;border-radius:12px;padding:4px 8px;font-size:12px;font-weight:800;font-family:'Space Grotesk'">${t}</span></div>`).join("")}</div>`;
    count = "12 panels";
  } else if (it.id === "merchandise-mockup-studio")
    hero = `<div style="display:flex;gap:26px;height:100%;align-items:center;justify-content:center;background:linear-gradient(160deg,#F5F5F4,#D6D3D1);border-radius:10px"><div style="width:156px;height:176px;position:relative"><div style="position:absolute;inset:22px 22px 0;background:#18181B;border-radius:20px 20px 8px 8px"></div><div style="position:absolute;left:0;top:22px;width:46px;height:66px;background:#18181B;border-radius:14px;transform:rotate(24deg)"></div><div style="position:absolute;right:0;top:22px;width:46px;height:66px;background:#18181B;border-radius:14px;transform:rotate(-24deg)"></div><div style="position:absolute;left:50%;top:74px;transform:translateX(-50%);font-family:'Unbounded';font-weight:800;color:#FDE68A;font-size:17px;text-align:center;line-height:1">MITTI<br><span style="font-size:8px;color:#fff;letter-spacing:.24em">HOME</span></div></div><div style="width:92px;height:104px;border-radius:8px 8px 14px 14px;background:#fff;box-shadow:inset -12px 0 0 #E4E4E7,0 12px 22px rgba(0,0,0,.18);display:grid;place-items:center;font-family:'Unbounded';font-weight:800;color:#C2410C;font-size:14px;position:relative">MITTI<span style="position:absolute;right:-24px;top:26px;width:28px;height:42px;border:8px solid #fff;border-left:0;border-radius:0 16px 16px 0"></span></div></div>`;
  else if (it.id === "packaging-design-studio")
    hero = `<div style="display:flex;gap:30px;height:100%;align-items:center;justify-content:center;background:linear-gradient(160deg,#FFFBEB,#FDE68A);border-radius:10px"><div style="width:132px;height:184px;border-radius:8px;background:linear-gradient(160deg,#FEF3C7,#FCD34D);box-shadow:22px 8px 0 -2px #D97706,0 22px 34px rgba(0,0,0,.22);padding:16px;color:#78350F"><div style="font-size:9px;letter-spacing:.2em">PURE · A2</div><div style="font-family:'Instrument Serif';font-size:36px;line-height:.9;margin-top:8px">Desi Ghee</div><div style="font-size:30px;margin-top:10px">🐄</div><div style="font-size:10px;font-weight:700;margin-top:6px">500 ml · Bilona method</div></div></div>`;
  else if (it.id === "car-listing-studio") {
    hero = `<div style="height:100%;border-radius:10px;overflow:hidden;position:relative;background:linear-gradient(180deg,#E5E7EB,#9CA3AF 62%,#D1D5DB 62%,#F3F4F6)"><div class="abs" style="left:50%;top:50%;transform:translate(-50%,-46%) scaleX(-1);font-size:150px;filter:drop-shadow(0 18px 14px rgba(0,0,0,.35))">🚙</div><div class="abs" style="left:12px;top:12px;background:#fff;color:#111;border-radius:10px;padding:9px 13px;box-shadow:0 6px 18px rgba(0,0,0,.2)"><div style="font-weight:800;font-size:14px">Hyundai Creta SX 2021</div><div style="font-size:11px;color:#52525B">32,000 km · Diesel · 1st owner</div><div style="font-weight:800;font-size:17px;color:${C.p1};margin-top:2px">₹13.8 lakh</div></div><span class="pill p abs" style="right:10px;bottom:10px;background:rgba(76,29,149,.9)">Studio backdrop</span></div>`;
    count = "6 photos";
  } else if (it.id === "old-photo-restoration") return headshot(it, true);
  else return null;
  return `<div class="abs" style="left:212px;top:24px;width:364px;height:290px">${hero}</div>${nameChip(it)}${promptPill({ t: clip(promptsOf(it, 1)[0]?.t || it.summary, 60) })}${calloutBox({ k: "Designs made", v: count })}`;
}

// ---------- visual blocks inside a plan or report ----------
function chartBlock(r, kind) {
  if (kind === "trip") {
    const days = [["Day 1", "Kochi: Fort Kochi walk, Chinese nets at sunset"], ["Day 2", "Drive to Munnar (4 hrs), tea museum"], ["Day 3", "Eravikulam park by buggy, Mattupetty"], ["Day 4", "Alleppey houseboat, lunch on board"]];
    return days.map(([d, t]) => `<div style="display:flex;gap:10px;align-items:flex-start;padding:4px 0"><span style="font-size:10px;font-weight:800;color:#fff;background:${C.p1};border-radius:5px;padding:2px 6px;flex:none;margin-top:1px">${d}</span><span style="font-size:12px;font-weight:550;line-height:1.35">${t}</span></div>`).join("");
  }
  if (kind === "meal") {
    const rows = [["Mon", "Poha + sprouts", "2 roti, dal, bhindi", "Paneer tikka, salad"], ["Tue", "Besan chilla", "Rajma, ½ katori rice", "Lauki soup, 1 roti"], ["Wed", "Oats upma", "Chole, 2 roti", "Moong dal khichdi"]];
    return `<table style="width:100%;border-collapse:collapse;font-size:11px"><tr style="color:#71717A;font-size:9.5px;text-align:left"><th></th><th>BREAKFAST</th><th>LUNCH</th><th>DINNER</th></tr>${rows.map((rw) => `<tr style="border-top:1px solid #E4E4E7">${rw.map((c, i) => `<td style="padding:6px 4px;${i ? "" : "font-weight:700;color:" + C.p1}">${c}</td>`).join("")}</tr>`).join("")}</table><div style="font-size:11px;margin-top:6px;color:#52525B"><b style="color:#18181B">1,450 kcal</b> · 72 g protein a day</div>`;
  }
  if (kind === "workout") {
    const d = [["Mon", "Push", "Bench 4×8, overhead press 3×10"], ["Wed", "Pull", "Rows 4×10, pull-ups 3×6"], ["Fri", "Legs", "Squat 4×8, Romanian deadlift 3×10"]];
    return d.map(([a, b, c]) => `<div style="display:flex;gap:10px;align-items:center;padding:6px 0;border-bottom:1px solid #F0F0F2"><b style="width:30px;color:${C.p1};font-size:12px">${a}</b><span style="font-size:10.5px;font-weight:700;background:#F3E8FF;color:#6B21A8;border-radius:5px;padding:2px 6px">${b}</span><span style="font-size:12px;font-weight:550">${c}</span></div>`).join("");
  }
  if (kind === "money") {
    const v = Array.from({ length: 10 }, (_, i) => 14 + i * 8.5 + Math.round(r() * 6));
    return `<div style="display:flex;justify-content:space-between;font-size:10px;font-weight:600;color:#71717A;margin-bottom:6px"><span>GROWTH, YEAR BY YEAR</span><span style="color:${C.p1}">On track</span></div><div style="display:flex;align-items:flex-end;gap:5px;height:72px">${v.map((x, i) => `<div style="flex:1;height:${x}%;border-radius:3px 3px 0 0;background:${i === v.length - 1 ? C.p1 : "#DDD6FE"}"></div>`).join("")}</div>`;
  }
  if (kind === "deck")
    return `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px">${["Problem", "Solution", "Market", "Traction", "Team", "The ask"].map((t, i) => `<div style="aspect-ratio:16/10;border-radius:5px;padding:6px;background:${i === 3 ? `linear-gradient(135deg,${C.p1},${C.p2})` : "#F4F4F5"};color:${i === 3 ? "#fff" : "#18181B"};font-size:9.5px;font-weight:700;position:relative">${String(i + 1).padStart(2, "0")} ${t}${i === 3 ? `<div style="position:absolute;left:6px;right:6px;bottom:5px;display:flex;align-items:flex-end;gap:2px;height:18px">${[30, 45, 60, 100].map((h) => `<span style="flex:1;height:${h}%;background:rgba(255,255,255,.85);border-radius:1px"></span>`).join("")}</div>` : ""}</div>`).join("")}</div>`;
  if (kind === "brand")
    return `<div style="display:flex;gap:6px">${["#B45309", "#FDE68A", "#7C2D12", "#F5F5F4", "#1C1917"].map((c) => `<div style="flex:1"><div style="height:38px;border-radius:6px;background:${c};border:1px solid #E4E4E7"></div><div style="font-size:9.5px;font-weight:600;margin-top:3px;color:#52525B">${c}</div></div>`).join("")}</div><div style="display:flex;align-items:baseline;gap:10px;margin-top:8px"><span style="font-family:'Instrument Serif';font-size:30px">Mitti</span><span style="font-size:11px;color:#52525B">Instrument Serif + Inter</span></div>`;
  if (kind === "calendar") {
    const due = { 7: "TDS", 11: "GSTR-1", 15: "PF", 20: "GSTR-3B" };
    return `<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:3px">${Array.from({ length: 21 }, (_, i) => i + 1).map((d) => `<div style="height:25px;border-radius:4px;font-size:9.5px;padding:2px 3px;background:${due[d] ? "#F3E8FF" : "#F8F8F9"};color:${due[d] ? "#6B21A8" : "#71717A"};font-weight:${due[d] ? 700 : 500}">${d}${due[d] ? `<div style="font-size:7.5px;line-height:1">${due[d]}</div>` : ""}</div>`).join("")}</div>`;
  }
  return "";
}
function scoreRing(score, of, label, color = C.p1) {
  const pct = Number(score) / of;
  return `<div style="display:flex;align-items:center;gap:10px;flex:none"><div style="width:62px;height:62px;border-radius:50%;background:conic-gradient(${color} 0 ${pct * 100}%,#EDE9FE 0);display:grid;place-items:center"><div style="width:47px;height:47px;border-radius:50%;background:#FBFAF8;display:grid;place-items:center;font-family:'Space Grotesk';font-weight:700;font-size:17px">${score}</div></div>${label ? `<div><div style="font-size:9.5px;font-weight:700;letter-spacing:.08em;color:#71717A;text-transform:uppercase">${esc(label)}</div><div style="font-size:12px;font-weight:650;margin-top:2px">out of ${of}</div></div>` : ""}</div>`;
}

const KIND = [
  [/trip|pilgrimage/i, "trip"], [/meal-plan|diabetes/i, "meal"], [/fitness/i, "workout"],
  [/retire|financial-life|child-education|debt|home-buying|nri|freelancer-money|side-income|kids-money|financial-health|esop|cash-flow/i, "money"],
  [/^pitch-deck-builder$/, "deck"], [/brand-identity/i, "brand"],
  [/compliance-calendar|labour-law|gst-reconciliation/i, "calendar"],
];
const BOOK = /virasat|story-book|grandparents|family-tree|babys-first|love-story|tribute|recipe-book|letters-to|memoir|farewell|village-roots|pet-life|ebook|screenplay|thesis/i;

function bookDeliverable(it) {
  const r = rng(it.id);
  const subject = subjectOf(it.def) || it.name;
  const chapters = (it.def?.youGet || []).slice(0, 5);
  const palettes = [["#7C2D12", "#431407", "#FDBA74"], ["#1E3A8A", "#172554", "#93C5FD"], ["#14532D", "#052E16", "#86EFAC"], ["#701A75", "#3B0764", "#F0ABFC"], ["#78350F", "#451A03", "#FDE68A"]];
  const [a, b, c] = palettes[Math.floor(r() * palettes.length)];
  const family = !/ebook|screenplay|thesis/.test(it.id);
  const coverTitle = clip(it.name.replace(/\s+(studio|builder|maker|writer)$/i, ""), 28);
  return `<div class="abs" style="left:214px;top:34px;width:176px;height:258px;border-radius:4px 10px 10px 4px;background:linear-gradient(165deg,${a},${b});box-shadow:0 30px 60px rgba(0,0,0,.6),inset 6px 0 0 rgba(0,0,0,.25);padding:20px 18px;color:#fff;transform:rotate(-3deg);z-index:2">
      <div style="font-size:9px;letter-spacing:.24em;color:${c}">${family ? "A FAMILY BOOK" : it.id === "screenplay-studio" ? "SCREENPLAY" : "YOUR BOOK"}</div><div style="font-family:'Instrument Serif';font-size:31px;line-height:.95;margin-top:10px">${esc(coverTitle)}</div>
      <div style="width:40px;height:2px;background:${c};margin:14px 0"></div><div style="font-size:12px;color:${c};font-weight:600;line-height:1.3">${esc(clip(subject, 34))}</div>
      <div style="position:absolute;left:18px;bottom:14px;font-size:30px">${pickGlyph(it)}</div></div>
    <div class="paper" style="left:366px;top:50px;width:210px;bottom:-26px;padding:16px 16px 16px 30px">${kicker("Contents")}${chapters.map((t, i) => `<div style="display:flex;gap:7px;font-size:11.5px;line-height:1.35;padding:5px 0;border-bottom:1px solid #F0F0F2"><b style="color:${C.p1};font-family:'Instrument Serif';font-size:15px;line-height:1.1">${i + 1}</b><span style="font-weight:550">${esc(clip(t, 44))}</span></div>`).join("")}</div>
    ${nameChip(it)}${promptPill({ icon: "🎙️", t: it.def?.engine === "interview" ? "Answer out loud or type, in any language" : clip(promptsOf(it, 1)[0]?.t || "", 50) })}
    ${calloutBox({ k: family ? "Your family book" : "Ready to share", v: `${10 + Math.floor(r() * 9)} chapters` })}`;
}
function pickGlyph(it) {
  const g = [[/recipe/, "🍲"], [/baby/, "🍼"], [/love/, "💞"], [/pet/, "🐾"], [/tree|roots|village/, "🌳"], [/tribute|memorial|farewell/, "🕯️"], [/letters/, "✉️"], [/screenplay/, "🎬"], [/thesis/, "🎓"], [/virasat|grandparents/, "🪔"]];
  return (g.find(([re]) => re.test(it.id)) || [0, "📖"])[1];
}

function coachDeliverable(it) {
  const r = rng(it.id);
  const subject = subjectOf(it.def) || `${docName(it)} session`;
  const skills = (it.def?.youGet || []).slice(1, 4).map((t) => clip(t.replace(/^(a |an |the |your )/i, ""), 34));
  const score = (7 + Math.round(r() * 20) / 10).toFixed(1);
  const quote = { "investor-q-a-rehearsal": "Clear CAC payback: 4 months on village operators.", "mock-interview-coach": "Strong STAR answer on the payments retry outage." }[it.id] || "Clear structure, real numbers and a confident close.";
  const paper = pad(`${kicker("Session scorecard")}${title(clip(subject, 36), 19)}${rule}
    <div style="display:flex;gap:12px;align-items:center">${scoreRing(score, 10, "")}<div style="flex:1;font-size:11.5px;line-height:1.4;padding:8px 10px;border-radius:8px;background:#F5F3FF;color:#4C1D95"><b>Best answer:</b> ${esc(quote)}</div></div>
    <div style="margin-top:8px">${skills.map((s) => { const v = 55 + Math.round(r() * 40); return `<div style="margin-top:7px"><div style="display:flex;justify-content:space-between;gap:8px;font-size:11.5px;font-weight:600"><span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(s)}</span><span>${(v / 10).toFixed(1)}</span></div><div style="height:6px;border-radius:3px;background:#F4F4F5;margin-top:3px"><div style="width:${v}%;height:100%;border-radius:3px;background:${v > 80 ? "#10B981" : v > 65 ? C.p1 : "#F59E0B"}"></div></div></div>`; }).join("")}</div>`);
  const pills = [{ icon: "🎙️", t: clip(samplePairs(it.def, 3).map(([, v]) => v).filter((v) => v.length < 40).slice(0, 2).join(" · ") || it.summary, 60) }, { icon: "💬", t: `${it.def?.turns || 12} rounds, typed or spoken` }];
  return frame(it, { paperHtml: paper, prompts: pills, callout: { k: "Session score", v: `${score}<span style="font-size:14px;color:#C4B5FD">/10</span>` } });
}

function analyseDeliverable(it) {
  const r = rng(it.id);
  const subject = subjectOf(it.def);
  const items = (it.def?.youGet || []).slice(0, 5);
  const score = 58 + Math.round(r() * 34);
  const tones = [["Fix first", "#FEE2E2", "#B91C1C"], ["Watch", "#FEF3C7", "#B45309"], ["Strong", "#DCFCE7", "#15803D"], ["Next step", "#EDE9FE", "#6D28D9"]];
  const paper = pad(`<div style="display:flex;justify-content:space-between;gap:12px;align-items:flex-start"><div style="min-width:0">${kicker("Report")}${title(clip(subject || it.name, 30), 19)}${sub(clip(it.def?.intro || "", 70))}</div>${scoreRing(score, 100, "")}</div>${rule}
    ${items.map((t, i) => { const [l, bg, fg] = tones[(i + Math.floor(r() * 4)) % 4]; return `<div style="display:flex;gap:9px;align-items:center;padding:5px 0;border-bottom:1px solid #F0F0F2"><span style="font-size:9px;font-weight:800;padding:2px 0;border-radius:5px;background:${bg};color:${fg};width:56px;text-align:center;flex:none">${l}</span><span style="font-size:12px;font-weight:550;line-height:1.3">${esc(clip(t.replace(/\s*\(.*?\)\s*/g, " "), 52))}</span></div>`; }).join("")}`);
  return frame(it, { paperHtml: paper, prompts: promptsOf(it, 2), callout: { k: "Score", v: `${score}<span style="font-size:14px;color:#C4B5FD">/100</span>` } });
}

function planDeliverable(it) {
  const r = rng(it.id);
  const d = it.def || {};
  const kind = (KIND.find(([re]) => re.test(it.id)) || [0, ""])[1];
  const subject = subjectOf(d) || it.name;
  const youGet = d.youGet || [];
  const block = chartBlock(r, kind);
  const label = d.engine === "pack" ? "Pack" : d.engine === "interview" ? "Manual" : "Plan";
  const meta = samplePairs(d, 8).map(([, v]) => v).filter((v) => v !== subject && v.length < 34).slice(0, 2).join(" · ");
  const paper = pad(`${kicker(`${label} · ${docName(it)}`)}${title(clip(subject, 36), 21)}${sub(clip(meta, 64))}${rule}
    ${block ? `${block}<div style="margin-top:6px">${sections(youGet, 2)}</div>` : sections(youGet, 6)}`);
  return frame(it, { paperHtml: paper, prompts: promptsOf(it, 2), callout: { k: d.engine === "pack" ? "In the pack" : "Ready", v: `${youGet.length} parts <span style="font-size:14px;color:${C.good}">✓</span>` } });
}
const docName = (it) => it.name.replace(/\s+(studio|builder|maker|planner|kit|lab|generator|writer)$/i, "") || it.name;

export function studioHtml(it) {
  const id = it.id;
  if (id === "resume-studio") return page(resumeStudio(it));
  if (id === "income-tax-regime-planner") return page(taxRegime(it));
  if (id === "ai-headshot-studio") return page(headshot(it, false));
  const e = it.def?.engine;
  if (e === "studio") return page(creativeSet(it) || photoSet(it));
  if (BOOK.test(id)) return page(bookDeliverable(it));
  if (e === "coach") return page(coachDeliverable(it));
  if (e === "analyse") return page(analyseDeliverable(it));
  if (e === "plan" || e === "pack" || e === "interview") return page(planDeliverable(it));
  return null;
}
