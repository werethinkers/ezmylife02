// Mutual Fund Comparator: the "cost over time" table worked out in code (batch 6, F113, Dec 30 2026).
// For ₹10,000 a month over 12 years at 12% before costs, expense ratios of 0.62% and 0.98% grow to about
// ₹29.58 lakh and ₹28.89 lakh, a gap of about ₹69,000; the app said ₹35-40k and showed the same corpus for both.
// The expense ratios are read from the factsheets' text; when none can be read, a table by expense ratio is given.
import { FIXED, inr } from "./planMoney.ts";

export const FUND_COST_APP = "mutual-fund-comparator";

export const SIP_MONTHLY = 10_000;
export const GROSS_RETURN_PCT = 12;

/** Value at the end of a monthly SIP paid at the start of each month, growing at `yearlyPct` a year (compounded
 *  monthly at the matching effective rate). */
export function sipValue(monthly: number, yearlyPct: number, years: number): number {
  const n = Math.round(years * 12);
  const m = Math.pow(1 + yearlyPct / 100, 1 / 12) - 1;
  if (n <= 0) return 0;
  if (m === 0) return monthly * n;
  return monthly * ((Math.pow(1 + m, n) - 1) / m) * (1 + m);
}

/** "₹29.58 lakh" / "₹1.23 crore". */
export function lakhs(n: number): string {
  if (n >= 1e7) return `₹${(n / 1e7).toFixed(2)} crore`;
  return `₹${(n / 1e5).toFixed(2)} lakh`;
}

/** Years from "Child's education, 12 years" / "15 yrs" / "for 8 years"; null when none is written. */
export function goalYears(goal: unknown): number | null {
  const m = String(goal ?? "").match(/(\d{1,2}(?:\.\d)?)\s*(?:years?|yrs?|y\b)/i);
  const y = m ? parseFloat(m[1]) : NaN;
  return Number.isFinite(y) && y > 0 && y <= 50 ? y : null;
}

export interface FundRatio { fund: string; ratio: number }

/** Expense ratios as the factsheets' text gives them, each with the nearest fund name written before it. */
export function readExpenseRatios(context: string): FundRatio[] {
  const out: FundRatio[] = [];
  const text = String(context ?? "");
  const re = /(?:total\s+)?expense\s+ratio|\bTER\b/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    // Only the figures that belong to this mention: up to a blank line or the next fund's name.
    const after = text.slice(m.index + m[0].length, m.index + m[0].length + 140).split(/\n\s*\n|\bFund\b/)[0];
    const before = text.slice(Math.max(0, m.index - 2000), m.index);
    const names = before.match(/[A-Z][A-Za-z0-9&().' -]{2,80}\bFund\b[A-Za-z0-9() -]{0,30}/g);
    const fund = names ? names[names.length - 1].trim().replace(/\s+/g, " ") : "";
    // "Regular 1.65% | Direct 0.62%": each figure, with the plan word written just before it when there is one.
    const pr = /(direct|regular)?[^0-9%\n]{0,20}?(\d{1,2}\.\d{1,3})\s*%/gi;
    let p: RegExpExecArray | null;
    let found = 0;
    while ((p = pr.exec(after)) && found < 2) {
      const ratio = parseFloat(p[2]);
      if (!(ratio > 0 && ratio <= 3)) continue;
      found++;
      const plan = p[1] ? ` (${p[1][0].toUpperCase()}${p[1].slice(1).toLowerCase()})` : "";
      const name = `${fund || "Fund"}${plan}`;
      if (!out.some((o) => o.fund === name && o.ratio === ratio)) out.push({ fund: name, ratio });
    }
  }
  return out.slice(0, 12);
}

const row = (label: string, ratio: number, years: number, best: number) => {
  const v = sipValue(SIP_MONTHLY, GROSS_RETURN_PCT - ratio, years);
  return `| ${label} | ${ratio.toFixed(2)}% | ${(GROSS_RETURN_PCT - ratio).toFixed(2)}% | ${lakhs(v)} (${inr(v)}) | ${best - v < 1 ? "—" : inr(best - v)} |`;
};

export function fundCostFacts(inputs: Record<string, unknown> | undefined, context: string): string {
  const goal = inputs?.["Goal and years"] ?? inputs?.goal;
  const given = goalYears(goal);
  const years = given ?? 10;
  const invested = SIP_MONTHLY * Math.round(years * 12);
  const found = readExpenseRatios(context);
  const head = [
    `Cost over time (${FIXED})`,
    `₹${SIP_MONTHLY.toLocaleString("en-IN")} a month for ${years} years${given ? "" : " (no period was given, so 10 years is assumed: say so)"}, paid at the start of each month, at an assumed ${GROSS_RETURN_PCT}% a year before costs; each fund grows at ${GROSS_RETURN_PCT}% minus its own expense ratio. Total put in: ${inr(invested)}.`,
    "| Fund | Expense ratio | Return after cost | Value at the end | Less than the cheapest |",
    "|---|---|---|---|---|",
  ];
  if (found.length) {
    const best = Math.max(...found.map((f) => sipValue(SIP_MONTHLY, GROSS_RETURN_PCT - f.ratio, years)));
    const rows = found.map((f) => row(f.fund, f.ratio, years, best));
    return [
      ...head,
      ...rows,
      "Put this table in the Cost over time section as given. The expense ratios were read from the factsheets' text: if a fund's name above is unclear, match the row to the fund by its expense ratio. Funds with different expense ratios never show the same value. The gap between two funds is the difference of their values above.",
    ].join("\n");
  }
  // No ratio could be read (photos, or a layout the text lost): one row per expense ratio, to look up.
  const grid: number[] = [];
  for (let r = 5; r <= 250; r += 1) grid.push(r / 100);
  return [
    ...head.slice(0, 2),
    `The expense ratios could not be read from the text, so here is the value at the end for each expense ratio (look up each fund's own ratio from its factsheet; use the row for that exact ratio, never your own sum):`,
    "| Expense ratio | Value at the end |",
    "|---|---|",
    ...grid.map((r) => `| ${r.toFixed(2)}% | ${inr(sipValue(SIP_MONTHLY, GROSS_RETURN_PCT - r, years))} |`),
    `In the result, show only the rows for the funds compared (fund, expense ratio, return after cost, value at the end, less than the cheapest), and the gap between two funds as the difference of their values. Funds with different expense ratios never show the same value.`,
  ].join("\n");
}
