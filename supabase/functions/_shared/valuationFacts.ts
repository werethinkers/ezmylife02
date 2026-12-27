// Business Valuation Estimator: each method's value, the range and the midpoint, worked out here in code from
// the form's revenue, profit and growth instead of by the model. Dev-site bug report, Dec 27 2026 (batch 4): a
// result worked out ₹9.02 crore in its table and then gave ₹4.16 crore as an "Adjusted" value with no working.
// The figures go into the prompt as fixed facts, and a result that disagrees with them is sent back once.
// Its only import is a file with no imports of its own, so the tests run it under Node as well as Deno.
import { rupeeAmounts } from "./outputGuard.ts";

export const VALUATION_APP = "business-valuation-estimator";

/** The form's labels (scripts/flagship/data/business.mjs); inputs reach the server keyed by them. */
const FIELD = {
  revenue: "Last year revenue (₹)",
  profit: "Last year net profit or EBITDA (₹)",
  growth: "Expected yearly growth (%)",
} as const;

const DISCOUNT = 20;
const TERMINAL_GROWTH = 5;
const YEARS = 5;
/** Growth above this is not carried through all five years: it eases down to FADE_TO by year 5. */
const FAST_GROWTH = 30;
const FADE_TO = 10;
const DEFAULT_GROWTH = 10;

type Band = [low: number, mid: number, high: number];
/** Planning multiples for a small private Indian business, by how fast it grows. Assumptions, not market data. */
const profitMultiple = (g: number): Band => (g < 10 ? [3, 4, 5] : g <= 25 ? [4, 5, 6] : [6, 7.5, 9]);
const revenueMultiple = (g: number): Band => (g < 10 ? [0.4, 0.6, 0.8] : g <= 25 ? [0.7, 1, 1.3] : [1.2, 1.8, 2.4]);

export interface DcfYear {
  year: number;
  growth: number;
  cash: number;
  factor: number;
  present: number;
}
export interface Method {
  key: "earnings" | "dcf" | "revenue";
  name: string;
  value: number;
}
export interface Valuation {
  revenue: number;
  profit: number;
  growth: number;
  growthGiven: boolean;
  methods: Method[];
  dcf: { years: DcfYear[]; sum: number; terminal: number; terminalPresent: number; value: number } | null;
  low: number;
  high: number;
  midpoint: number;
}

const toNumber = (v: unknown): number | null => {
  const t = String(v ?? "").replace(/[₹,%\s]|rs\.?|inr/gi, "");
  return /^-?\d+(\.\d+)?$/.test(t) ? parseFloat(t) : null;
};

/** The three values from the form, or null when neither revenue nor profit was given (they may be in the
 *  uploaded statements, which only the model reads). */
export function valuation(inputs: Record<string, unknown> | undefined): Valuation | null {
  const revenue = Math.max(0, toNumber(inputs?.[FIELD.revenue]) ?? 0);
  const profit = toNumber(inputs?.[FIELD.profit]) ?? 0;
  if (!revenue && profit <= 0) return null;
  const given = toNumber(inputs?.[FIELD.growth]);
  const growth = given ?? DEFAULT_GROWTH;
  const methods: Method[] = [];
  let dcf: Valuation["dcf"] = null;
  if (profit > 0) {
    methods.push({ key: "earnings", name: "Method 1 (earnings multiple)", value: Math.round(profit * profitMultiple(growth)[1]) });
    const years: DcfYear[] = [];
    let cash = profit;
    for (let y = 1; y <= YEARS; y++) {
      const g = growth > FAST_GROWTH ? growth - ((growth - FADE_TO) * (y - 1)) / (YEARS - 1) : growth;
      cash *= 1 + g / 100;
      const factor = 1 / (1 + DISCOUNT / 100) ** y;
      years.push({ year: y, growth: Math.round(g * 10) / 10, cash, factor, present: cash * factor });
    }
    const sum = years.reduce((a, y) => a + y.present, 0);
    const terminal = (cash * (1 + TERMINAL_GROWTH / 100)) / ((DISCOUNT - TERMINAL_GROWTH) / 100);
    const terminalPresent = terminal * years[YEARS - 1].factor;
    dcf = { years, sum, terminal, terminalPresent, value: Math.round(sum + terminalPresent) };
    methods.push({ key: "dcf", name: "Method 2 (discounted cash flow)", value: dcf.value });
  }
  if (revenue) methods.push({ key: "revenue", name: "Method 3 (revenue multiple)", value: Math.round(revenue * revenueMultiple(growth)[1]) });
  const values = methods.map((m) => m.value);
  const low = Math.min(...values);
  const high = Math.max(...values);
  return { revenue, profit, growth, growthGiven: given !== null, methods, dcf, low, high, midpoint: Math.round((low + high) / 2) };
}

const rs = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
/** "₹4,60,12,345 (₹4.60 crore)" */
const both = (n: number) => (n >= 1e7 ? `${rs(n)} (₹${(n / 1e7).toFixed(2)} crore)` : n >= 1e5 ? `${rs(n)} (₹${(n / 1e5).toFixed(2)} lakh)` : rs(n));

/** The figures as lines for the prompt. */
export function valuationFacts(v: Valuation): string {
  const band = (b: Band, base: number) => `low ${b[0]}x = ${rs(base * b[0])}, middle ${b[1]}x = ${rs(base * b[1])}, high ${b[2]}x = ${rs(base * b[2])}`;
  const lines = [
    "Valuation figures worked out by the app from the customer's numbers (fixed facts: copy them exactly, show this working, and never give another value, or an \"adjusted\" one, for the same thing):",
    `- Growth used: ${v.growth}% a year${v.growthGiven ? " (as given)" : " (assumed, because none was given)"}. All multiples and rates below are assumptions for a small private business, not market data; label them so.`,
  ];
  if (v.dcf) {
    lines.push(
      `- Method 1, earnings multiple on ${rs(v.profit)}: ${band(profitMultiple(v.growth), v.profit)}. Value used: the middle, ${both(v.methods[0].value)}.`,
      `- Method 2, discounted cash flow, ${YEARS} years, discount rate ${DISCOUNT}%, long-term growth ${TERMINAL_GROWTH}%:`,
      ...v.dcf.years.map((y) => `  - Year ${y.year}: growth ${y.growth}%, cash flow ${rs(y.cash)}, discount factor ${y.factor.toFixed(4)}, value today ${rs(y.present)}`),
      `  - Sum of the ${YEARS} years: ${rs(v.dcf.sum)}`,
      `  - Terminal value: ${rs(v.dcf.years[YEARS - 1].cash)} × ${(1 + TERMINAL_GROWTH / 100).toFixed(2)} ÷ (${DISCOUNT}% − ${TERMINAL_GROWTH}%) = ${rs(v.dcf.terminal)}; value today ${rs(v.dcf.terminalPresent)}`,
      `  - Value used: ${both(v.dcf.value)}.`,
      "  - Say plainly that the profit or EBITDA figure stands in for free cash flow, because tax, new equipment and working capital were not given, so this method reads high.",
    );
  } else {
    lines.push("- Methods 1 and 2 (earnings multiple, discounted cash flow): not worked out, because no profit was given or the business makes a loss. Say so in those sections; give no value there.");
  }
  if (v.revenue) lines.push(`- Method 3, revenue multiple on ${rs(v.revenue)}: ${band(revenueMultiple(v.growth), v.revenue)}. Value used: the middle, ${both(v.methods[v.methods.length - 1].value)}.`);
  else lines.push("- Method 3 (revenue multiple): not worked out, because no revenue was given. Say so; give no value there.");
  lines.push(
    v.methods.length > 1
      ? `- Range: ${both(v.low)} to ${both(v.high)}, the lowest and highest of the values used above. Midpoint: (${rs(v.low)} + ${rs(v.high)}) ÷ 2 = ${both(v.midpoint)}.`
      : `- Only one method could be worked out, so its low and high are the range and ${both(v.midpoint)} is the midpoint.`,
    "- Asset value: no asset figures were asked for in the form. Give one only if an uploaded balance sheet shows total assets and total liabilities, as assets − liabilities with both figures shown; it does not change the range above.",
  );
  return lines.join("\n");
}

/** What in a result disagrees with the figures, as instructions for one rewrite. */
export function valuationProblems(md: string, v: Valuation): string[] {
  const problems: string[] = [];
  const near = (a: { value: number; tolerance: number }, want: number) => Math.abs(a.value - want) <= Math.max(a.tolerance, want * 0.006);
  const all = rupeeAmounts(md);
  for (const m of v.methods) if (!all.some((a) => near(a, m.value))) problems.push(`${m.name} comes to ${both(m.value)}; the result never shows it`);
  if (!all.some((a) => near(a, v.midpoint))) problems.push(`The midpoint is ${both(v.midpoint)}; the result never shows it`);
  for (const line of md.split("\n")) {
    const said = `"${line.trim().replace(/\s+/g, " ").slice(0, 100)}"`;
    // An "adjusted" value is fine only when the same line shows how it was adjusted.
    const adj = line.match(/\badjusted\b/i);
    if (adj && rupeeAmounts(line.slice(adj.index ?? 0)).length && !/[×✕*÷/+−]\s*[₹\d(]/.test(line)) problems.push(`${said} gives an "adjusted" figure with no working: use the method's own value`);
    const mid = line.match(/\bmid-?\s?point\b/i);
    if (mid) {
      const after = rupeeAmounts(line.slice(mid.index ?? 0));
      if (after.length && !after.some((a) => near(a, v.midpoint))) problems.push(`${said} is wrong: the midpoint is ${both(v.midpoint)}`);
    }
  }
  return [...new Set(problems)].slice(0, 6);
}
