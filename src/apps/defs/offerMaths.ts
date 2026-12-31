// Figures for Offer Generator (tool-12) and Loyalty Program (tool-17) worked out in code (batch 6, Dec 30 2026).
// F116: "Offer 3 at ₹500" gave a 25.4% margin (right: (500 − 360) ÷ 500 = 28%), and "28 Oct – 2 Nov" with no year
// became dates in 2026 that had already passed. F110: the loyalty reward cost was claimed "capped at 3%" with no
// working, and the launch plan had phases dated before today.

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const monthOf = (w: string) => MONTHS.indexOf(w.slice(0, 3).toLowerCase());
const rs = (n: number) => `₹${(Math.round(n * 100) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const pct = (n: number) => `${(Math.round(n * 10) / 10).toFixed(1)}%`;

const MONTH_RE = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";

const fmt = (d: Date) => `${d.getDate()} ${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`;
const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/**
 * "Diwali, 28 Oct – 2 Nov" / "1–5 Nov" / "15 Aug" with no year -> the next time those dates come round
 * ("28 October 2027 – 2 November 2027" when today is 30 December 2026). Null when a year is written or no date
 * can be read.
 */
export function futureDates(text: string, today = new Date()): string | null {
  const t = String(text ?? "");
  if (!t.trim() || /\b(19|20)\d{2}\b/.test(t)) return null;
  const now = dayStart(today);
  let start: { d: number; m: number } | null = null;
  let end: { d: number; m: number } | null = null;
  const range = t.match(new RegExp(`(\\d{1,2})(?:st|nd|rd|th)?\\s*${MONTH_RE}?\\s*(?:–|—|-|to|till|until)\\s*(\\d{1,2})(?:st|nd|rd|th)?\\s*${MONTH_RE}`, "i"));
  if (range) {
    const m2 = monthOf(range[4]);
    const m1 = range[2] ? monthOf(range[2]) : m2;
    start = { d: +range[1], m: m1 };
    end = { d: +range[3], m: m2 };
  } else {
    const one = t.match(new RegExp(`(\\d{1,2})(?:st|nd|rd|th)?\\s*${MONTH_RE}\\b`, "i"));
    if (!one) return null;
    start = { d: +one[1], m: monthOf(one[2]) };
  }
  if (start.m < 0 || (end && end.m < 0)) return null;
  const build = (y: number) => {
    const s = new Date(y, start!.m, start!.d);
    const e = end ? new Date(end.m < start!.m ? y + 1 : y, end.m, end.d) : s;
    return { s, e };
  };
  let { s, e } = build(now.getFullYear());
  if (e < now) ({ s, e } = build(now.getFullYear() + 1));
  if (s.getDate() !== start.d || (end && e.getDate() !== end.d)) return null; // 31 Feb and the like
  return end ? `${fmt(s)} – ${fmt(e)}` : fmt(s);
}

interface OfferRow { label: string; price: number }

/** One line per common offer: price per unit, discount, profit and margin, each worked out from the price and cost. */
export function offerTable(price: number, cost: number): string {
  if (!(price > 0)) return "";
  const rows: OfferRow[] = [];
  for (const p of [5, 10, 15, 20, 25, 30, 40, 50]) rows.push({ label: `${p}% off`, price: price * (1 - p / 100) });
  // Round offer prices, as shops write them: every ₹10, ₹50 or ₹100 below the price, down to the cost.
  const step = price <= 200 ? 10 : price <= 2000 ? 50 : price <= 20000 ? 500 : 1000;
  for (let x = Math.floor((price - 1) / step) * step, n = 0; x > 0 && n < 6; x -= step, n++) rows.push({ label: `Offer price ${rs(x)}`, price: x });
  rows.push({ label: "Buy 2, get 1 free (price per unit)", price: (price * 2) / 3 });
  rows.push({ label: "Buy 1, get 1 free (price per unit)", price: price / 2 });
  const line = (r: OfferRow) => {
    const off = price - r.price;
    const profit = cost > 0 ? r.price - cost : null;
    return `| ${r.label} | ${rs(r.price)} | ${rs(off)} (${pct((off / price) * 100)}) | ${profit === null ? "cost not given" : rs(profit)} | ${profit === null ? "—" : pct((profit / r.price) * 100)} |`;
  };
  return [
    `Worked out in code from the price ${rs(price)}${cost > 0 ? ` and cost ${rs(cost)}` : ""} (use these figures exactly; never recompute or round them differently):`,
    "| Offer | Price per unit | Discount (% of your price) | Profit per unit | Margin (% of offer price) |",
    "|---|---|---|---|---|",
    line({ label: "No offer (your price)", price }),
    ...rows.map(line),
    "Formula for any other offer: discount = your price − offer price; profit = offer price − cost; margin % = profit ÷ offer price × 100. Show this working for an offer not in the table.",
  ].join("\n");
}

/** "6 January 2027": the earliest a loyalty programme can launch, 7 days after today. */
export function earliestLaunch(today = new Date()): string {
  const d = dayStart(today);
  d.setDate(d.getDate() + 7);
  return fmt(d);
}

/** What the reward budget means per average bill, worked out in code. */
export function rewardBudget(bill: number, budgetPct: number): string {
  if (!(bill > 0) || !(budgetPct > 0)) return "";
  return `${budgetPct}% of an average bill of ${rs(bill)} = ${rs((bill * budgetPct) / 100)} of reward cost per bill`;
}
