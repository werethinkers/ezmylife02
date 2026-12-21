// Websites: a sharp desktop browser showing the template's own hero (its sample business name,
// headline, offer, prices and colours), with a phone preview overlapping at the bottom right.
import { esc, clip, page, rng, pub } from "./common.mjs";
import { PH } from "./photos.mjs";

// The display faces in the catalogue, mapped to the fonts kept in the repo.
export function displayFont(stack = "") {
  if (/Cormorant|Instrument|Playfair|DM Serif|Fraunces|Rozha|Pinyon/i.test(stack)) return { f: "'Instrument Serif',serif", w: 400, ls: "-0.01em", scale: 1.12 };
  if (/Anybody|Bagel|Rubik Mono|Archivo|Syne/i.test(stack)) return { f: "Unbounded,sans-serif", w: 800, ls: "-0.03em", scale: 0.8 };
  return { f: "'Space Grotesk',sans-serif", w: 700, ls: "-0.035em", scale: 1 };
}

const PHOTO_RULES = [
  [/gym|fitness|trainer|crossfit|boxing|martial|sports|cricket|football|badminton|swim|zumba|dance/i, [PH.gym]],
  [/yoga|meditation|wellness|ayurved|spa|physio|pilates/i, [PH.yoga]],
  [/salon|beauty|makeup|mehendi|nail|bridal|parlour|barber|hair/i, [PH.salon, PH.salonShop]],
  [/boutique|fashion|saree|cloth|tailor|ethnic|jewell/i, [PH.boutique]],
  [/bak|cake|sweet|mithai|dessert|chocolate|cookie/i, [PH.bakery, PH.baker]],
  [/cafe|coffee|tea|restaurant|food|dhaba|kitchen|caterer|catering|tiffin|mess|juice|biryani|pizza/i, [PH.cafe, PH.tiffin]],
  [/clinic|doctor|dental|dentist|hospital|diagnostic|pharma|eye|skin|derma|homeopath|ortho|pediatric|gynae|vet/i, [PH.doctor]],
  [/tutor|coaching|class|school|academy|tuition|preschool|institute|teacher|library/i, [PH.tutor]],
  [/kirana|store|mart|retail|wholesale|grocery|general|stationery|hardware|optical/i, [PH.kirana]],
  [/electric|plumb|repair|appliance|carpenter|painter|pest|cleaning|service centre/i, [PH.electrician, PH.mobile]],
  [/wedding|event|decor|photograph|banquet|party|dj|tent/i, [PH.wedding, PH.party]],
  [/farm|agri|dairy|organic|vegetable|fruit|nursery|seed/i, [PH.sabzi]],
  [/startup|agency|software|digital|marketing|consult|freelanc|coworking/i, [PH.startup]],
];
const localCover = (s) => (typeof s?.cover === "string" && s.cover.startsWith("/") ? pub(s.cover.slice(1)) : null);
function photoFor(it, r) {
  const own = localCover(it.product.sample);
  if (own) return own;
  const hit = PHOTO_RULES.find(([re]) => re.test(`${it.id} ${it.name} ${it.group}`));
  if (!hit || r() < 0.35) return null; // a third of matches still get the drawn hero, so neighbours in a shelf differ
  return hit[1][Math.floor(r() * hit[1].length)];
}

/** Colours for this item: the template's own theme, with the accent varied so neighbours differ. */
function palette(it, r) {
  const th = it.product.themes.find((t) => t.id !== "signature") || it.product.themes[0];
  const c = th?.c || {};
  const accents = [c.ac || "#F472D0", c.ac2 || "#FACC15", c.ac3 || "#C8E967", "#A78BFA", "#38BDF8", "#FB923C"];
  const dark = r() < 0.45;
  const ac = accents[Math.floor(r() * accents.length)];
  return dark
    ? { bg: "#141210", sf: "#1F1B17", tx: "#F5F1E6", mu: "#B8AFA0", line: "rgba(245,241,230,.14)", ac, on: "#111", dark, th }
    : { bg: "#FAF7F0", sf: "#FFFFFF", tx: "#141414", mu: "#57534E", line: "rgba(17,17,17,.12)", ac, on: "#111", dark, th };
}

const slug = (s) => String(s).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 28);
const money = (p) => (p && /^\d/.test(String(p)) ? `₹${Number(String(p).replace(/[^0-9.]/g, "")).toLocaleString("en-IN")}` : p ? String(p) : "");

function heroVisual(it, pal, photo, w, h) {
  const s = it.product.sample;
  const svc = (s.services || []).find((x) => x.price) || (s.items || [])[0];
  const card = svc ? `<div style="position:absolute;left:-18px;bottom:14px;background:${pal.sf};color:${pal.tx};border:1px solid ${pal.line};border-radius:10px;padding:7px 10px;box-shadow:0 10px 24px rgba(0,0,0,.25);max-width:150px"><div style="font-size:8.5px;color:${pal.mu};font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(clip(svc.name, 24))}</div><div style="font-size:14px;font-weight:800;font-family:'Space Grotesk'">${esc(money(svc.price))}</div></div>` : "";
  const rating = s.rating ? `<div style="position:absolute;left:8px;top:8px;background:rgba(255,255,255,.95);color:#111;border-radius:99px;padding:3px 8px;font-size:9px;font-weight:700;white-space:nowrap">★ ${esc(s.rating)} · ${esc(s.reviews_count || "120")} reviews</div>` : "";
  if (photo) return `<div style="position:relative;flex:none;width:${w}px;height:${h}px;border-radius:12px;background:url('${photo}') center/cover">${rating}${card}</div>`;
  return `<div style="position:relative;flex:none;width:${w}px;height:${h}px;border-radius:12px;background:radial-gradient(circle at 72% 28%,${pal.ac}66,transparent 62%),linear-gradient(150deg,${pal.ac}33,${pal.dark ? "#2A241E" : "#EFE7DA"})">
    <div style="position:absolute;inset:0;border-radius:12px;background-image:radial-gradient(${pal.dark ? "rgba(255,255,255,.08)" : "rgba(0,0,0,.07)"} 1.2px,transparent 1.3px);background-size:14px 14px"></div>
    <div style="position:absolute;left:54%;top:44%;transform:translate(-50%,-50%);width:${Math.round(h * 0.6)}px;height:${Math.round(h * 0.6)}px;border-radius:50%;background:${pal.ac};display:grid;place-items:center;font-size:${Math.round(h * 0.32)}px;box-shadow:0 14px 30px rgba(0,0,0,.22)">${it.product.glyph || "✦"}</div>${rating}${card}</div>`;
}

function businessHero(it, pal, photo) {
  const s = it.product.sample, o = it.product.opts || {};
  const df = displayFont(pal.th?.f?.d);
  const name = String(s[it.product.titleField] || s.name || it.name);
  const cta = clip(o.leadButton || `${o.heroVerb || "Book"} now`, 22);
  const where = [s.area, s.city].filter(Boolean).join(", ");
  const services = (s.services || []).filter((x) => x.name).slice(0, 3);
  const nav = `<div style="display:flex;align-items:center;gap:9px;padding:9px 16px;border-bottom:1px solid ${pal.line}"><span style="width:20px;height:20px;border-radius:6px;background:${pal.tx};color:${pal.bg};display:grid;place-items:center;font-size:10px;font-weight:800">${esc(name[0])}</span><b style="font-size:11px;white-space:nowrap">${esc(clip(name, 24))}</b><span style="flex:1"></span>${[clip(o.servicesTitle || "Services", 16), "Gallery", "Contact"].map((l) => `<span style="font-size:9.5px;color:${pal.mu};font-weight:600;white-space:nowrap">${esc(l)}</span>`).join("")}<span style="font-size:9.5px;font-weight:800;background:${pal.ac};color:${pal.on};border-radius:7px;padding:5px 9px;white-space:nowrap">${esc(clip(o.bar || cta, 18))}</span></div>`;
  const hero = `<div style="display:flex;gap:16px;padding:16px 16px 12px;align-items:center">
      <div style="flex:1;min-width:0">
        <div style="font-size:9px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:${pal.mu};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(where || it.group)}</div>
        <div style="font-family:${df.f};font-weight:${df.w};letter-spacing:${df.ls};font-size:${Math.round(28 * df.scale)}px;line-height:1.02;margin-top:6px">${esc(clip(name, 30))}</div>
        <div style="font-size:11px;line-height:1.4;color:${pal.mu};margin-top:7px">${esc(clip(s.tagline || it.product.tagline, 64))}</div>
        <div style="display:flex;gap:6px;margin-top:11px"><span style="font-size:10px;font-weight:800;background:${pal.ac};color:${pal.on};border-radius:8px;padding:7px 11px;white-space:nowrap">${esc(cta)}</span><span style="font-size:10px;font-weight:800;background:#25D366;color:#06301A;border-radius:8px;padding:7px 11px">WhatsApp</span></div>
      </div>${heroVisual(it, pal, photo, 176, 136)}</div>`;
  const strip = services.length ? `<div style="padding:0 16px"><div style="font-size:9px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:${pal.mu};margin-bottom:5px">${esc(clip(o.servicesTitle || "Services", 30))}</div><div style="display:flex;gap:8px">${services.map((x) => `<div style="flex:1;min-width:0;border:1px solid ${pal.line};background:${pal.sf};border-radius:9px;padding:7px 9px"><div style="font-size:9.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(x.name)}</div><div style="font-size:11.5px;font-weight:800;margin-top:1px">${x.price ? esc(money(x.price)) : "Ask us"}</div></div>`).join("")}</div></div>` : "";
  return nav + hero + strip;
}

function menuHero(it, pal, photo) {
  const s = it.product.sample, o = it.product.opts || {};
  const df = displayFont(pal.th?.f?.d);
  const items = (s.items || []).slice(0, 4);
  return `<div style="display:flex;align-items:center;gap:8px;padding:9px 16px;border-bottom:1px solid ${pal.line}"><b style="font-size:11px">${esc(clip(s.name, 22))}</b><span style="flex:1"></span>${(o.categories || []).slice(0, 4).map((c, i) => `<span style="font-size:9.5px;font-weight:700;padding:4px 8px;border-radius:99px;white-space:nowrap;${i ? `color:${pal.mu}` : `background:${pal.ac};color:${pal.on}`}">${esc(c)}</span>`).join("")}</div>
    <div style="display:flex;gap:16px;padding:14px 16px">
      <div style="flex:1;min-width:0"><div style="font-family:${df.f};font-weight:${df.w};letter-spacing:${df.ls};font-size:${Math.round(25 * df.scale)}px;line-height:1.02">${esc(clip(s.name, 26))}</div><div style="font-size:10.5px;color:${pal.mu};margin:5px 0 8px">${esc(clip(s.tagline, 46))}</div>
      ${items.map((x) => `<div style="display:flex;align-items:center;gap:8px;padding:5px 0;border-bottom:1px dashed ${pal.line}">${o.diet ? `<span style="width:10px;height:10px;flex:none;border:1.5px solid ${x.diet === "Veg" ? "#16A34A" : "#DC2626"};display:grid;place-items:center"><span style="width:4px;height:4px;border-radius:50%;background:${x.diet === "Veg" ? "#16A34A" : "#DC2626"}"></span></span>` : ""}<span style="font-size:10.5px;font-weight:700;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(x.name)}</span><span style="font-size:10.5px;font-weight:800">${esc(money(x.price))}</span><span style="font-size:8.5px;font-weight:800;border:1px solid ${pal.tx};border-radius:5px;padding:1px 6px">ADD</span></div>`).join("")}</div>
      ${heroVisual(it, pal, photo, 150, 176)}</div>`;
}

function profileHero(it, pal) {
  const s = it.product.sample, o = it.product.opts || {};
  const df = displayFont(pal.th?.f?.d);
  const skills = String(s.skills || "").split(/,\s*/).filter(Boolean).slice(0, 4);
  const exp = (s.experience || s.projects || []).slice(0, 2);
  const initials = String(s.name).split(" ").map((w) => w[0]).join("").slice(0, 2);
  return `<div style="display:flex;align-items:center;gap:8px;padding:9px 16px;border-bottom:1px solid ${pal.line}"><b style="font-size:11px">${esc(s.name)}</b><span style="flex:1"></span>${["About", "Work", "Contact"].map((l) => `<span style="font-size:9.5px;color:${pal.mu};font-weight:600">${l}</span>`).join("")}</div>
    <div style="display:flex;gap:18px;padding:18px 18px 12px">
      <div style="width:100px;height:100px;border-radius:50%;flex:none;background:${pal.ac};display:grid;place-items:center;font-family:${df.f};font-weight:${df.w};font-size:38px;color:${pal.on};box-shadow:0 0 0 4px ${pal.sf},0 0 0 5px ${pal.line}">${esc(initials)}</div>
      <div style="flex:1;min-width:0"><div style="font-family:${df.f};font-weight:${df.w};letter-spacing:${df.ls};font-size:${Math.round(27 * df.scale)}px;line-height:1.02">${esc(s.name)}</div><div style="font-size:11px;font-weight:700;margin-top:4px">${esc(clip(s.title, 44))}${s.company ? ` · ${esc(s.company)}` : ""}</div><div style="font-size:10.5px;color:${pal.mu};margin-top:5px;line-height:1.4">${esc(clip(s.about, 96))}</div>
      <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:8px">${(skills.length ? skills : (s.links || []).map((l) => l.label).slice(0, 3)).map((x) => `<span style="font-size:9.5px;font-weight:700;border:1px solid ${pal.line};background:${pal.sf};border-radius:99px;padding:3px 8px">${esc(x)}</span>`).join("")}</div>
      <div style="display:flex;gap:6px;margin-top:10px"><span style="font-size:10px;font-weight:800;background:${pal.ac};color:${pal.on};border-radius:8px;padding:7px 11px">${esc(o.cta || "Contact me")}</span><span style="font-size:10px;font-weight:800;background:#25D366;color:#06301A;border-radius:8px;padding:7px 11px">WhatsApp</span></div></div></div>
    ${exp.length ? `<div style="display:flex;gap:8px;padding:0 18px">${exp.map((x) => `<div style="flex:1;min-width:0;border:1px solid ${pal.line};background:${pal.sf};border-radius:9px;padding:7px 9px"><div style="font-size:10px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(x.role || x.title)}</div><div style="font-size:9px;color:${pal.mu};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc([x.org, x.period].filter(Boolean).join(" · ") || x.note)}</div></div>`).join("")}</div>` : ""}`;
}

function phone(it, pal, photo) {
  const s = it.product.sample, o = it.product.opts || {};
  const df = displayFont(pal.th?.f?.d);
  const name = String(s[it.product.titleField] || s.name || it.name);
  const top = photo ? `<div style="height:98px;background:url('${photo}') center/cover"></div>` : `<div style="height:98px;display:grid;place-items:center;font-size:42px;background:linear-gradient(150deg,${pal.ac}77,${pal.dark ? "#2A241E" : "#EFE7DA"})">${it.product.glyph || "✦"}</div>`;
  return `<div style="position:absolute;right:20px;bottom:-16px;width:120px;height:240px;border-radius:22px;background:#0B0B0F;padding:5px;box-shadow:0 24px 50px rgba(0,0,0,.7),0 0 0 1px rgba(255,255,255,.2)">
    <div style="width:100%;height:100%;border-radius:17px;overflow:hidden;background:${pal.bg};color:${pal.tx};position:relative">${top}
      <div style="padding:9px 10px"><div style="font-family:${df.f};font-weight:${df.w};letter-spacing:${df.ls};font-size:${Math.round(15 * df.scale)}px;line-height:1.05">${esc(clip(name, 26))}</div>
      <div style="font-size:8px;color:${pal.mu};margin-top:4px;line-height:1.35">${esc(clip(s.tagline || s.title || it.product.tagline, 50))}</div>
      <div style="margin-top:8px;font-size:8.5px;font-weight:800;background:${pal.ac};color:${pal.on};border-radius:7px;padding:6px 0;text-align:center">${esc(clip(o.leadButton || o.cta || (it.product.family === "menu" ? "Order now" : "Book now"), 18))}</div>
      <div style="margin-top:5px;font-size:8.5px;font-weight:800;background:#25D366;color:#06301A;border-radius:7px;padding:6px 0;text-align:center">WhatsApp</div></div>
      <div style="position:absolute;top:5px;left:50%;width:34px;height:9px;margin-left:-17px;border-radius:6px;background:#0B0B0F"></div></div></div>`;
}

export function websiteHtml(it) {
  const r = rng(it.id);
  const pal = palette(it, r);
  const fam = it.product.family;
  const photo = fam === "profile" ? null : photoFor(it, r);
  const name = String(it.product.sample[it.product.titleField] || it.product.sample.name || it.name);
  const body = fam === "menu" ? menuHero(it, pal, photo) : fam === "profile" ? profileHero(it, pal) : businessHero(it, pal, photo);
  const browser = `<div style="position:absolute;left:26px;top:22px;width:486px;height:304px;border-radius:12px;overflow:hidden;background:${pal.bg};color:${pal.tx};box-shadow:0 30px 70px rgba(0,0,0,.6),0 0 0 1px rgba(255,255,255,.14),0 0 90px rgba(124,58,237,.28)">
      <div style="display:flex;align-items:center;gap:6px;height:28px;padding:0 10px;background:#1B1B22;border-bottom:1px solid rgba(255,255,255,.08)"><span style="width:8px;height:8px;border-radius:50%;background:#FF5F57"></span><span style="width:8px;height:8px;border-radius:50%;background:#FEBC2E"></span><span style="width:8px;height:8px;border-radius:50%;background:#28C840"></span>
        <div style="flex:1;margin:0 60px;height:17px;border-radius:6px;background:#2A2A33;color:#C4C4CC;font-size:9px;display:flex;align-items:center;justify-content:center;gap:4px;white-space:nowrap">🔒 ezyourlife.com/s/${esc(slug(name))}</div></div>
      ${body}</div>`;
  return page(`${browser}${phone(it, pal, photo)}`);
}
