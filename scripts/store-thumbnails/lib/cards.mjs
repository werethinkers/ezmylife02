// Cards & invites: one large front-facing card with its own words, date and artwork,
// and two small colour swatches beside it for the card's other looks.
import { esc, clip, page, rng, pub, fmtLongDate } from "./common.mjs";

// [background from, background to, ink, accent, muted]
const LOOK = {
  maroon: ["#6B0F1A", "#2A0508", "#FDF3E1", "#F5C26B", "#E9C9A0"],
  ivory: ["#FBF6EE", "#F1E6D2", "#3F2D20", "#B8862B", "#7A6552"],
  emerald: ["#065F46", "#022C22", "#ECFDF5", "#FCD34D", "#A7F3D0"],
  pine: ["#14532D", "#052E16", "#F0FDF4", "#F43F5E", "#BBF7D0"],
  midnight: ["#1E1B4B", "#0B1026", "#EEF2FF", "#FBBF24", "#C7D2FE"],
  rose: ["#881337", "#4C0519", "#FFF1F2", "#FDA4AF", "#FECDD3"],
  blush: ["#FFF1F2", "#FCE7F3", "#831843", "#DB2777", "#9D4B6E"],
  saffron: ["#FFF7ED", "#FFEDD5", "#7C2D12", "#EA580C", "#9A5B3D"],
  sky: ["#F0F9FF", "#E0F2FE", "#0C4A6E", "#0284C7", "#3B6E8F"],
  sun: ["#FEFCE8", "#FEF3C7", "#713F12", "#CA8A04", "#8A6A2B"],
  sage: ["#F0FDF4", "#DCFCE7", "#14532D", "#16A34A", "#3F6B4F"],
  lilac: ["#F5F3FF", "#EDE9FE", "#4C1D95", "#7C3AED", "#6D5A9C"],
  ink: ["#18181B", "#09090B", "#FAFAFA", "#A78BFA", "#A1A1AA"],
  charcoal: ["#27272A", "#18181B", "#F4F4F5", "#FCD34D", "#A1A1AA"],
  navy: ["#172554", "#0B1229", "#EFF6FF", "#FACC15", "#BFDBFE"],
  pastel: ["#EFF6FF", "#FCE7F3", "#1E3A8A", "#EC4899", "#64748B"],
  terracotta: ["#FFF7ED", "#FED7AA", "#7C2D12", "#C2410C", "#9A5B3D"],
  magenta: ["#701A75", "#3B0764", "#FDF4FF", "#FDE047", "#F5D0FE"],
};
const BY_ID = {
  diwali: "maroon", dhanteras: "maroon", govardhan: "saffron", "bhai-dooj": "maroon", "veer-nirvan": "ivory", "puja-invite": "maroon",
  holi: "blush", "raksha-bandhan": "saffron", christmas: "pine", "new-year": "midnight", eid: "emerald", "independence-day": "saffron",
  "republic-day": "navy", "womens-day": "blush", "ganesh-chaturthi": "saffron", navratri: "magenta", "makar-sankranti": "sky", "pongal-onam": "sun",
  "mahavir-jayanti": "ivory", kshamavani: "ivory", gurpurab: "saffron",
  wedding: "ivory", engagement: "rose", "save-the-date": "ivory", "birthday-party": "lilac", "baby-shower": "pastel", "naming-ceremony": "pastel",
  housewarming: "terracotta", "corporate-event": "ink", workshop: "ink", meetup: "charcoal", "college-fest": "magenta", "store-opening": "maroon",
  "product-launch": "midnight", conference: "navy",
  "birthday-surprise": "lilac", anniversary: "rose", valentine: "rose", proposal: "midnight", friendship: "sun", "thank-you": "sage",
  congratulations: "navy", farewell: "sky", retirement: "terracotta", graduation: "navy", "mothers-day": "blush", "fathers-day": "navy",
  "teachers-day": "sage", "baby-announcement": "pastel", "get-well-soon": "sun", sorry: "lilac", tribute: "charcoal",
};
const SWATCH = ["maroon", "ivory", "emerald", "midnight", "rose", "sage", "navy", "lilac", "terracotta", "sky"];

const fill = (s, sample) => String(s || "").replace(/\{(\w+)\}/g, (_, k) => sample[k] ?? "");
const time12 = (t) => { if (!t) return ""; const [h, m] = t.split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };

function cardFace(it, L) {
  const p = it.product, s = p.sample, o = p.opts || {};
  const [a, b, ink, ac, mu] = L;
  const cover = typeof s.cover === "string" && s.cover.startsWith("/") ? pub(s.cover.slice(1)) : null;
  const glyph = o.emblem || p.glyph || "✦";
  const ornament = `<div style="position:absolute;inset:9px;border:1px solid ${ac}88;border-radius:9px"></div><div style="position:absolute;inset:13px;border:1px solid ${ac}44;border-radius:7px"></div>`;
  const art = cover
    ? `<div style="width:100px;height:100px;margin:0 auto;border-radius:52px 52px 10px 10px;background:url('${cover}') center 30%/cover;box-shadow:0 0 0 3px ${ac}"></div>`
    : p.family === "event" ? `<div style="width:66px;height:66px;margin:0 auto;border-radius:50%;display:grid;place-items:center;font-size:36px;background:radial-gradient(circle,${ac}55,${ac}11 70%);box-shadow:0 0 0 1px ${ac}66">${glyph}</div>`
    : `<div style="width:84px;height:84px;margin:6px auto 0;border-radius:50%;display:grid;place-items:center;font-size:46px;background:radial-gradient(circle,${ac}55,${ac}11 70%);box-shadow:0 0 0 1px ${ac}66">${glyph}</div>`;
  let body;
  if (p.family === "event") {
    const date = fmtLongDate(s.date);
    body = `<div style="font-size:8.5px;letter-spacing:.2em;text-transform:uppercase;color:${mu};margin-top:${cover ? 10 : 12}px">${esc(clip(o.kicker || s.tagline, 34))}</div>
      <div style="font-family:'Instrument Serif';font-size:${String(s.hosts).length > 18 ? 24 : 29}px;line-height:1;margin-top:5px;color:${ink}">${esc(clip(s.hosts, 30))}</div>
      <div style="font-size:10.5px;font-style:italic;font-family:'Instrument Serif';color:${ac};margin-top:5px;font-size:15px">${esc(clip(s.tagline, 32))}</div>
      <div style="width:40px;height:1px;background:${ac};margin:7px auto"></div>
      <div style="font-size:10.5px;font-weight:700;color:${ink}">${esc(date)}${s.time ? ` · ${time12(s.time)}` : ""}</div>
      <div style="font-size:9.5px;color:${mu};margin-top:2px">${esc(clip(s.venue, 36))}</div>
      <div style="display:inline-block;margin-top:8px;font-size:9px;font-weight:800;letter-spacing:.04em;padding:6px 12px;border-radius:99px;background:${ac};color:${a}">${esc(o.rsvpWord || "RSVP")}</div>`;
  } else {
    const greet = fill(o.greeting || p.name, s);
    const msg = clip(String(s.message || "").split("\n")[0], 92);
    const from = s.sender ? `— ${s.sender}` : "";
    const extra = s.achievement ? `<div style="font-size:10px;font-weight:700;color:${ac};margin-top:5px">${esc(s.achievement)}</div>` : s.life_dates ? `<div style="font-size:10px;font-weight:700;color:${ac};margin-top:5px">${esc(s.life_dates)}</div>` : s.age ? `<div style="font-family:'Instrument Serif';font-size:20px;color:${ac};margin-top:2px">${esc(s.age)}</div>` : "";
    body = `${p.family === "celebration" && s.recipient && !/\{recipient\}/.test(o.greeting || "") ? `<div style="font-size:9px;letter-spacing:.2em;text-transform:uppercase;color:${mu};margin-top:12px">For ${esc(s.recipient)}</div>` : `<div style="height:12px"></div>`}
      <div style="font-family:'Instrument Serif';font-size:${greet.length > 22 ? 24 : 30}px;line-height:1.02;margin-top:5px;color:${ink}">${esc(clip(greet, 36))}</div>${extra}
      <div style="width:40px;height:1px;background:${ac};margin:9px auto"></div>
      <div style="font-family:'Instrument Serif';font-style:italic;font-size:13px;line-height:1.3;color:${ink};opacity:.92;padding:0 6px">${esc(msg)}</div>
      <div style="font-size:9.5px;font-weight:700;color:${mu};margin-top:7px">${esc(from)}</div>`;
  }
  return `<div style="position:absolute;inset:0;border-radius:14px;background:linear-gradient(165deg,${a},${b});overflow:hidden;text-align:center;padding:${p.family === "event" ? 20 : 24}px 20px 0;color:${ink}">${ornament}${art}${body}</div>`;
}

export function cardHtml(it) {
  const r = rng(it.id);
  const key = BY_ID[it.id] || SWATCH[Math.floor(r() * SWATCH.length)];
  const L = LOOK[key];
  const others = SWATCH.filter((k) => k !== key);
  const sw = [others[Math.floor(r() * others.length)], others[Math.floor(r() * others.length) % others.length]].filter((v, i, x) => x.indexOf(v) === i);
  if (sw.length < 2) sw.push(others.find((k) => k !== sw[0]));
  const names = (it.product.themes || []).filter((t) => t.id !== "signature").map((t) => t.name);
  const swatch = (k, i) => {
    const [a, b, , ac] = LOOK[k];
    return `<div class="glass" style="position:absolute;left:${452 + i * 14}px;top:${92 + i * 96}px;width:112px;padding:9px;border-radius:14px;transform:rotate(${i ? 4 : -3}deg)">
      <div style="height:54px;border-radius:9px;background:linear-gradient(165deg,${a},${b});position:relative;overflow:hidden"><div style="position:absolute;inset:5px;border:1px solid ${ac}88;border-radius:6px"></div><div style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);font-family:'Instrument Serif';font-size:16px;color:${ac}">Aa</div></div>
      <div style="display:flex;align-items:center;gap:6px;margin-top:7px;font-size:11px;font-weight:600"><span style="width:10px;height:10px;border-radius:50%;background:${ac};box-shadow:0 0 0 2px ${a}"></span>${esc(names[i + 1] || ["Classic", "Modern"][i])}</div></div>`;
  };
  const back = `<div style="position:absolute;left:214px;top:30px;width:212px;height:290px;border-radius:14px;background:linear-gradient(165deg,${LOOK[sw[0]][0]},${LOOK[sw[0]][1]});transform:rotate(7deg);opacity:.5;box-shadow:0 20px 40px rgba(0,0,0,.5)"></div>`;
  const front = `<div style="position:absolute;left:194px;top:20px;width:214px;height:300px;border-radius:14px;box-shadow:0 34px 70px rgba(0,0,0,.65),0 0 0 1px rgba(255,255,255,.18),0 0 90px rgba(124,58,237,.3)">${cardFace(it, L)}</div>`;
  const kind = it.product.family === "event" ? "Invitation" : it.product.family === "festival" ? "Festival greeting" : "Card";
  const o = it.product.opts || {};
  const opening = { envelope: "Opens like a letter", gift: "Opens like a gift", heart: "Opens with a heart", star: "Opens with a sparkle", candle: "Opens with a candle" }[o.opening];
  const features = it.product.family === "event"
    ? [it.product.sample.rsvp_form ? "RSVP on WhatsApp" : "Countdown to the day", it.product.sample.address ? "Venue map" : "Share on WhatsApp"]
    : it.product.family === "festival" ? [clip(o.tap || "Tap to celebrate", 28), o.langs ? "In 8 languages" : "Share on WhatsApp"]
      : [opening || "Opens like a gift", o.music && o.music !== "none" ? "With music" : "Photo memories"];
  const left = `<div class="abs" style="left:26px;top:26px;width:156px"><div style="font-size:30px">${esc(it.product.glyph || "✦")}</div><div style="font-size:15px;font-weight:700;margin-top:6px;line-height:1.2">${esc(it.name)}</div><div style="font-size:11.5px;margin-top:3px" class="mu">${esc(kind)}</div></div>
    <div class="abs" style="left:26px;bottom:26px;display:flex;flex-direction:column;gap:7px">${features.map((f) => `<span class="pill p" style="width:fit-content">✓ ${esc(f)}</span>`).join("")}</div>`;
  return page(`${left}${back}${front}${sw.slice(0, 2).map(swatch).join("")}`);
}
