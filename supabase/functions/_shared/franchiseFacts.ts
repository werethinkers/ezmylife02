// Franchise Readiness Check: the franchisee's payback and the score's limits worked out in code.
// Dev-site bug report, batch 5 (Dec 29 2026, F101): the payback came out at 50 months where about 90 was right,
// unticked readiness items still scored well, and a two-outlet, one-year business got a strong track record.
// Payback = (setup cost + one-time franchise fee) ÷ (outlet profit − royalty − marketing fee), with the fee
// structure fixed here so the report and the payback agree. The figures go into the prompt as facts.
import { FIXED, chipList, inr, num, rupees } from "./planMoney.ts";

export const FRANCHISE_APP = "franchise-readiness-check";

const FIELD = {
  outlets: "Outlets you run now",
  years: "Years running",
  setup: "Cost to set up one outlet (₹)",
  sales: "Monthly sales of one outlet (₹)",
  profit: "Monthly profit of one outlet (₹)",
  systems: "What you already have",
  goal: "Your franchise goal",
} as const;

/** The readiness items on the form, and the area each one counts for. */
export const READINESS = [
  ["Written SOPs", "Systems and SOPs"],
  ["Trained manager who isn't the owner", "Management depth"],
  ["Central kitchen / supply", "Supply chain"],
  ["Billing software", "Technology and reporting"],
  ["Trademark filed", "Brand protection"],
  ["Brand recognised locally", "Brand strength"],
  ["Training programme", "Training"],
] as const;

export const ROYALTY_PCT = 6;
export const MARKETING_PCT = 2;

/** One-time fee: a quarter of the setup cost, rounded to ₹50,000, at least ₹2,00,000. */
export const franchiseFee = (setup: number): number => Math.max(200000, Math.round((setup * 0.25) / 50000) * 50000);

export interface FranchiseFigures {
  setup: number;
  sales: number;
  profit: number;
  fee: number;
  royalty: number;
  marketing: number;
  franchiseeProfit: number;
  /** null when the franchisee makes no profit after fees. */
  payback: number | null;
  ticked: string[];
  unticked: string[];
  trackCap: boolean;
  goalPerYear: number | null;
}

/** "25 outlets in 3 years" -> 8.3 a year; null when the goal gives no count and time. */
export function goalPerYear(goal: string): number | null {
  const n = goal.match(/(\d+)\s*(?:\+\s*)?(?:franchise\s+)?(?:outlets?|stores?|units?|franchises?|branches|locations)/i);
  const y = goal.match(/(\d+(?:\.\d+)?)\s*(years?|yrs?|months?)/i);
  if (!n || !y) return null;
  const years = /month/i.test(y[2]) ? parseFloat(y[1]) / 12 : parseFloat(y[1]);
  return years > 0 ? parseInt(n[1], 10) / years : null;
}

export function franchiseFigures(inputs: Record<string, unknown> | undefined): FranchiseFigures | null {
  const setup = rupees(inputs?.[FIELD.setup]);
  const sales = rupees(inputs?.[FIELD.sales]);
  const profit = rupees(inputs?.[FIELD.profit]);
  if (!setup || !sales || profit === null) return null;
  const fee = franchiseFee(setup);
  const royalty = (sales * ROYALTY_PCT) / 100;
  const marketing = (sales * MARKETING_PCT) / 100;
  const franchiseeProfit = profit - royalty - marketing;
  const ticked = chipList(inputs?.[FIELD.systems]);
  const outlets = num(inputs?.[FIELD.outlets]) ?? 0;
  const years = num(inputs?.[FIELD.years]);
  return {
    setup, sales, profit, fee, royalty, marketing, franchiseeProfit,
    payback: franchiseeProfit > 0 ? (setup + fee) / franchiseeProfit : null,
    ticked,
    unticked: READINESS.map(([item]) => item).filter((item) => !ticked.some((t) => t.toLowerCase() === item.toLowerCase())),
    trackCap: outlets < 3 || (years !== null && years < 2),
    goalPerYear: goalPerYear(String(inputs?.[FIELD.goal] ?? "")),
  };
}

export function franchiseFacts(inputs: Record<string, unknown> | undefined): string {
  const f = franchiseFigures(inputs);
  if (!f) return "";
  const outlets = num(inputs?.[FIELD.outlets]) ?? 0;
  const months = f.payback === null ? null : Math.round(f.payback);
  const area = (item: string) => READINESS.find(([i]) => i === item)?.[1] ?? item;
  return [
    `Franchisee economics, ${FIXED}`,
    "| Item | Amount |\n|---|---|",
    `| Setup cost of one outlet | ${inr(f.setup)} |`,
    `| One-time franchise fee (suggested: a quarter of setup cost, rounded) | ${inr(f.fee)} |`,
    `| Total investment for a franchisee | ${inr(f.setup + f.fee)} |`,
    `| Monthly sales of one outlet | ${inr(f.sales)} |`,
    `| Outlet's monthly profit before franchise fees | ${inr(f.profit)} |`,
    `| Royalty, ${ROYALTY_PCT}% of sales | ${inr(f.royalty)} |`,
    `| Marketing fee, ${MARKETING_PCT}% of sales | ${inr(f.marketing)} |`,
    `| Franchisee's monthly profit after royalty and marketing fee | ${inr(f.franchiseeProfit)} |`,
    `| Payback: ${inr(f.setup + f.fee)} ÷ ${inr(f.franchiseeProfit)} | ${months === null ? "never: the franchisee makes no profit after fees" : `${months} months`} |`,
    "",
    "Use exactly this fee structure in \"Suggested fee structure\" and this payback in \"Franchisee economics\". Explain why these levels; never quote a different fee, royalty or payback.",
    months === null || months > 36
      ? `Flag plainly that the payback ${months === null ? "never comes" : `of ${months} months is over 36 months`}: most franchisees will not buy at this level. Say what would have to change (lower setup cost, higher outlet profit, lower fees) before selling franchises.`
      : "",
    f.unticked.length
      ? `Not in place yet (not ticked on the form): ${f.unticked.join("; ")}. Score each matching area low (at most 3 out of its share) and list each as a gap to fix first: ${f.unticked.map((i) => `${i} → ${area(i)}`).join("; ")}.`
      : "",
    f.ticked.length ? `In place (ticked): ${f.ticked.join("; ")}.` : "",
    f.trackCap ? `Track record: with ${outlets} outlet(s) and ${num(inputs?.[FIELD.years]) ?? "unknown"} year(s) running, score track record and proven model at no more than 4 out of 10 (or 40% of its share): fewer than 3 outlets or under 2 years is not yet a proven model.` : "",
    f.goalPerYear !== null && outlets > 0 && f.goalPerYear > outlets * 5
      ? `The goal works out to about ${f.goalPerYear.toFixed(1)} new outlets a year, more than 5 times the ${outlets} outlet(s) run today. Flag it as very fast for the support team they have, and suggest a slower first phase.`
      : "",
    "In India there is no franchise-specific law that makes a disclosure document (FDD) compulsory. Call it a good-practice disclosure document that builds trust with franchisees, never a legal requirement.",
  ].filter((l) => l !== "").join("\n");
}
