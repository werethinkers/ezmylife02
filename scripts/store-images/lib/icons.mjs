// App icons, 512 x 512 WebP: a symbol for the app on a colour for its group.
// Business apps and studios get a Lucide symbol picked from the app's name (the same icon set the site uses);
// websites and cards get their own mark from the catalogue (the emoji shown on their gallery cards).
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { REPO } from "./paths.mjs";
import { shot } from "./browser.mjs";

// First match wins. Name words → Lucide icon file name.
const RULES = [
  [/passport|visa photo|id photo|exam photo|signature|aadhaar|pan card|neet|jee|cuet|upsc|ssc|photo and sign/i, "id-card"],
  [/invoice|bill\b|billing|receipt|quotation|quote\b|estimate/i, "receipt-indian-rupee"],
  [/expense|budget|wallet|spend/i, "wallet"],
  [/calculator|emi\b|sip\b|break-even|interest|compound|margin|gst/i, "calculator"],
  [/tax|itr\b/i, "percent"],
  [/salary|payroll|payslip|commission|pay slip|wage/i, "hand-coins"],
  [/invest|retire|fund|wealth|portfolio planner|savings|money|financ|profit|cash/i, "piggy-bank"],
  [/debt|recovery|payment|credit/i, "credit-card"],
  [/contract|agreement|nda|non-disclosure|lease|rent|deed|will\b|affidavit|notice|legal|policy|terms|privacy|dpdp|compliance|licen[cs]e|trademark/i, "scale"],
  [/hire|hiring|recruit|job|resume|cv\b|interview|candidate|offer letter|career|onboard/i, "briefcase"],
  [/staff|employee|team|hr\b|attendance|leave|appraisal|performance|grievance|exit|warning letter/i, "users"],
  [/inventory|stock|warehouse|purchase order|supplier|vendor|order\b|return|delivery|shipping|dispatch/i, "package"],
  [/sales|lead|crm|customer follow|follow-up|pitch|outreach|referral|loyalty|offer\b|discount|coupon/i, "handshake"],
  [/market|campaign|ad\b|ads\b|seo|brand|launch|promo/i, "megaphone"],
  [/email|newsletter|mail/i, "mail"],
  [/review|feedback|testimonial|rating/i, "star"],
  [/whatsapp|message|chat|reply|support|ticket|faq|customer service/i, "message-circle"],
  [/social|instagram|post\b|reel|caption|hashtag|youtube|thumbnail/i, "instagram"],
  [/video|script|film|reel/i, "video"],
  [/podcast|voice|audio|speech|mic\b/i, "mic"],
  [/blur|pixelate|privacy|hide|redact/i, "eye-off"],
  [/background|remove bg|cut ?out/i, "scissors"],
  [/resize|crop|size|dpi|kb\b|compress|reduce|inch|cm\b|mm\b|pixel/i, "crop"],
  [/enhance|quality|upscale|sharpen|restore|retouch|colori[sz]e|black & white|filter|brightness|contrast/i, "wand-sparkles"],
  [/rotate|flip/i, "rotate-cw"],
  [/pdf|document|doc\b|file|merge|split|metadata|extract/i, "file-text"],
  [/startup|business plan|investor|pitch deck|idea|strategy|venture/i, "rocket"],
  [/shop|store|seller|amazon|flipkart|listing|product|catalog|e-?commerce|size chart/i, "shopping-bag"],
  [/mockup|mock-up|photo|image|picture|art\b|collage|logo|design|poster|banner|diagram|3d\b/i, "image"],
  [/quiz|test|exam|mock|question|answer|evaluat/i, "clipboard-check"],
  [/homework|study|learn|lesson|revision|notes|course|teach|student|school|college|ebook|book/i, "graduation-cap"],
  [/research|science|lab\b|experiment|chemistry|physics|biology/i, "flask-conical"],
  [/write|writer|essay|blog|copy|content|story|letter|draft|text/i, "pen-line"],
  [/translat|language/i, "languages"],
  [/report|analysis|analyt|dashboard|kpi|metric|economics|forecast|chart/i, "chart-line"],
  [/health|doctor|medical|medicine|symptom|clinic|patient|therapy/i, "stethoscope"],
  [/meal|diet|food|recipe|menu|nutrition|kitchen/i, "utensils"],
  [/fitness|workout|gym|yoga|exercise/i, "dumbbell"],
  [/baby|child|kid|parent|family|home|house|interior|furniture/i, "house"],
  [/travel|trip|itinerary/i, "plane"],
  [/plan\b|planner|schedule|calendar|timetable|routine|meeting|event/i, "calendar-check"],
  [/checklist|task|to-do|todo|sop|process/i, "list-checks"],
  [/website|site\b|web\b|landing/i, "globe"],
  [/prompt|ai\b|agent|bot|gpt|assistant|brain/i, "sparkles"],
];
const GROUP_ICON = {
  "Finance & Accounting": "receipt-indian-rupee", "HR & Staffing": "users", "Legal & Compliance": "scale", "Legal": "scale",
  "ID & Exam Photos": "id-card", "Image Tools": "image", "Photo Enhance & Retouch": "wand-sparkles", "Blur & Privacy": "eye-off",
  "Social Media Sizes": "crop", "PDF & Files": "file-text", "Operations & Inventory": "package", "Marketing & Sales": "megaphone",
  "For Students": "graduation-cap", "For Teachers": "graduation-cap", "Learning": "graduation-cap", "Content Creation": "pen-line",
  "Content": "pen-line", "Writing & Editors": "pen-line", "Calculators": "calculator", "Research": "search", "Customer Service": "message-circle",
  "AI Agent": "bot", "Lab": "flask-conical", "Modern Science": "microscope", "AI Image Generation": "sparkles",
  "Startups & Strategy": "rocket", "Online Selling": "shopping-bag", "Photos & Content": "camera", "Money & Tax": "piggy-bank",
  "Jobs & Careers": "briefcase", "Home & Family": "house", "Health": "heart-pulse", "Networking": "users", "Personal": "user-plus",
  "Sites": "globe", "Popular": "sparkles",
};
// Each pattern only matches at the start of a word, so "nda" doesn't match "Attendance".
const WORD_RULES = RULES.map(([rx, name]) => [new RegExp(`\\b(?:${rx.source})`, "i"), name]);
export function iconNameFor(item) {
  for (const [rx, name] of WORD_RULES) if (rx.test(item.name)) return name;
  return GROUP_ICON[item.group] || "sparkles";
}

// A Lucide icon's drawing, read from the app's own lucide-react package.
const cache = new Map();
function lucideSvg(name) {
  if (cache.has(name)) return cache.get(name);
  const file = join(REPO, "node_modules", "lucide-react", "dist", "esm", "icons", `${name}.js`);
  if (!existsSync(file)) return null;
  const src = readFileSync(file, "utf8");
  const alias = src.match(/export \{ default \} from '\.\/([\w-]+)\.js'/);
  if (alias) return lucideSvg(alias[1]);
  if (!src.includes("createLucideIcon(")) return null;
  const body = src.slice(src.indexOf("[", src.indexOf("createLucideIcon(")), src.lastIndexOf("]") + 1);
  const nodes = JSON.parse(body.replace(/(\w+):/g, '"$1":').replace(/,\s*([}\]])/g, "$1"));
  const inner = nodes.map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).filter(([k]) => k !== "key").map(([k, v]) => `${k}="${v}"`).join(" ")}/>`).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
  cache.set(name, svg);
  return svg;
}

// Two-colour backgrounds; each group gets one, so neighbours in a list look different.
const PALETTE = [
  ["#312e81", "#2563eb"], ["#4c1d95", "#c026d3"], ["#134e4a", "#0ea5e9"], ["#9f1239", "#fb7185"], ["#7c2d12", "#f59e0b"],
  ["#14532d", "#22c55e"], ["#1e3a8a", "#06b6d4"], ["#581c87", "#6366f1"], ["#831843", "#a855f7"], ["#0c4a6e", "#10b981"],
];
const hash = (s) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

export function iconHtml(item, glyph) {
  const [a, b] = PALETTE[hash(item.group || item.category) % PALETTE.length];
  const svg = glyph ? null : lucideSvg(iconNameFor(item));
  const mark = glyph
    ? `<div class="g">${glyph}</div>`
    : svg ? `<div class="s">${svg}</div>`
      : `<div class="t">${item.name.replace(/[^A-Za-z0-9 ]/g, " ").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase()}</div>`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
*{margin:0;box-sizing:border-box}html,body{width:512px;height:512px;overflow:hidden}
body{background:radial-gradient(120% 120% at 20% 10%,rgba(255,255,255,.28),rgba(255,255,255,0) 55%),linear-gradient(145deg,${a},${b});display:grid;place-items:center;font-family:system-ui,sans-serif}
.s{width:250px;height:250px;filter:drop-shadow(0 10px 24px rgba(0,0,0,.28))}.s svg{width:100%;height:100%}
.g{font-size:250px;line-height:1;filter:drop-shadow(0 12px 26px rgba(0,0,0,.3));font-family:"Noto Color Emoji","Segoe UI Emoji","Apple Color Emoji",sans-serif}
.t{font:800 190px/1 system-ui,sans-serif;color:#fff;letter-spacing:-.04em}
</style></head><body>${mark}</body></html>`;
}

export async function makeIcon(item, out, glyph) {
  await shot(iconHtml(item, glyph), { width: 512, height: 512, out });
  return out;
}
