// Debt Freedom Planner: the payoff schedule worked out month by month in code, not by the model.
// Dev-site bug report, batch 5 (Dec 29 2026, F091): the plan's payoff months and interest were wrong. For a card of
// ₹60,000 at 36% (minimum ₹3,000), a loan of ₹1,20,000 at 12% (EMI ₹4,000) and ₹3,000 extra a month, highest
// interest first clears the card in month 13 and the loan in month 21, with about ₹29,158 of interest; paying
// only the minimums takes 36 months and about ₹56,382.
// Each month: interest = balance × rate ÷ 12 is added, every debt gets its minimum, and the extra plus the
// minimums of debts already cleared go to the debt first in the order. The figures go into the prompt as facts.
import { FIXED, inr, monthName, rupees } from "./planMoney.ts";

export const DEBT_APP = "debt-freedom-planner";

const FIELD = { debts: "Each debt: name, balance, interest rate, minimum payment", extra: "Extra you can pay each month beyond minimums (₹)", method: "Approach", lumpsum: "Lump sum available (bonus, FD) (₹)" } as const;

export interface Debt { name: string; balance: number; rate: number; min: number }

/** "Credit card A: ₹1,20,000, 42%, min ₹6,000" -> one debt; lines it can't read are skipped. */
export function readDebts(text: string): Debt[] {
  const out: Debt[] = [];
  for (const raw of String(text ?? "").split(/\n|;/)) {
    const line = raw.trim();
    if (!line) continue;
    const rate = line.match(/(\d+(?:\.\d+)?)\s*%/);
    if (!rate) continue;
    const name = (line.split(/[:\-–—]\s|,/)[0] ?? "").replace(/₹.*$/, "").trim() || `Debt ${out.length + 1}`;
    const rest = line.slice(name.length).replace(rate[0], " ");
    const amounts = [...rest.matchAll(/(?:₹|rs\.?\s*)?(\d[\d,]*(?:\.\d+)?)\s*(lakhs?|lacs?|l\b|k\b|crores?|cr\b)?/gi)]
      .map((m) => rupees(`${m[1]}${m[2] ? ` ${m[2]}` : ""}`))
      .filter((v): v is number => v !== null && v >= 100);
    if (amounts.length < 2) continue;
    out.push({ name, balance: amounts[0], rate: parseFloat(rate[1]), min: amounts[amounts.length - 1] });
  }
  return out;
}

export interface Payoff {
  months: number;
  totalInterest: number;
  /** Month each debt clears in (1 = next month), by its name; Infinity when it never clears. */
  cleared: Record<string, number>;
  order: string[];
  /** Balance of each debt at the end of each month, months 1.. */
  rows: { month: number; balances: number[]; interest: number }[];
  never: boolean;
}

const LIMIT = 600;

/** Simulates the plan. "minimums": no extra and no rolling over; otherwise the freed minimums roll over. */
export function simulate(debts: Debt[], extra: number, method: "avalanche" | "snowball" | "minimums", lumpsum = 0): Payoff {
  const bal = debts.map((d) => d.balance);
  const cleared: Record<string, number> = {};
  const rows: Payoff["rows"] = [];
  let totalInterest = 0;
  const order = () =>
    debts
      .map((d, i) => i)
      .filter((i) => bal[i] > 0.005)
      .sort((a, b) => (method === "snowball" ? bal[a] - bal[b] || debts[b].rate - debts[a].rate : debts[b].rate - debts[a].rate || bal[a] - bal[b]));
  const firstOrder = order().map((i) => debts[i].name);
  // A lump sum goes to the first debt in the order straight away, then the next.
  if (lumpsum > 0 && method !== "minimums") {
    let left = lumpsum;
    for (const i of order()) {
      const pay = Math.min(left, bal[i]);
      bal[i] -= pay;
      left -= pay;
      if (bal[i] <= 0.005) cleared[debts[i].name] = 0;
      if (left <= 0) break;
    }
  }
  const budget = debts.reduce((s, d) => s + d.min, 0) + (method === "minimums" ? 0 : extra);
  let month = 0;
  while (bal.some((b) => b > 0.005) && month < LIMIT) {
    month++;
    let interest = 0;
    for (let i = 0; i < debts.length; i++) {
      if (bal[i] <= 0.005) continue;
      const it = (bal[i] * debts[i].rate) / 1200;
      bal[i] += it;
      interest += it;
    }
    totalInterest += interest;
    let pool = method === "minimums" ? 0 : budget;
    for (let i = 0; i < debts.length; i++) {
      if (bal[i] <= 0.005) continue;
      const pay = Math.min(debts[i].min, bal[i]);
      bal[i] -= pay;
      if (method !== "minimums") pool -= pay;
    }
    if (method !== "minimums") {
      for (const i of order()) {
        if (pool <= 0.005) break;
        const pay = Math.min(pool, bal[i]);
        bal[i] -= pay;
        pool -= pay;
      }
    }
    for (let i = 0; i < debts.length; i++) if (bal[i] <= 0.005 && cleared[debts[i].name] === undefined) cleared[debts[i].name] = month;
    rows.push({ month, balances: bal.map((b) => Math.max(0, b)), interest });
  }
  const never = bal.some((b) => b > 0.005);
  for (const d of debts) if (cleared[d.name] === undefined) cleared[d.name] = Infinity;
  return { months: never ? Infinity : month, totalInterest, cleared, order: firstOrder, rows, never };
}

const when = (today: Date, m: number) => (m === Infinity ? "never, at these payments" : m === 0 ? "straight away, with the lump sum" : `month ${m} (${monthName(today, m)})`);

function scheduleTable(p: Payoff, debts: Debt[]): string {
  const head = `| Month | ${debts.map((d) => `${d.name} balance`).join(" | ")} | Interest that month |\n|---|${debts.map(() => "---").join("|")}|---|`;
  const pick = p.rows.filter((r) => r.month <= 12 || r.month % 3 === 0 || r.month === p.rows.length);
  return `${head}\n${pick.map((r) => `| ${r.month} | ${r.balances.map((b) => inr(b)).join(" | ")} | ${inr(r.interest)} |`).join("\n")}`;
}

function describe(label: string, p: Payoff, debts: Debt[], today: Date): string {
  return [
    `${label}: order ${p.order.join(" → ")}.`,
    ...debts.map((d) => `- ${d.name} cleared in ${when(today, p.cleared[d.name])}`),
    p.never ? "- At these payments at least one debt never clears: its minimum doesn't cover its interest." : `- Debt-free in month ${p.months} (${monthName(today, p.months)}); total interest ${inr(p.totalInterest)}`,
  ].join("\n");
}

/** The facts for the prompt; "" when the debts can't be read. */
export function debtFacts(inputs: Record<string, unknown> | undefined, today = new Date()): string {
  const debts = readDebts(String(inputs?.[FIELD.debts] ?? ""));
  if (!debts.length) return "";
  const extra = rupees(inputs?.[FIELD.extra]) ?? 0;
  const lump = rupees(inputs?.[FIELD.lumpsum]) ?? 0;
  const method = String(inputs?.[FIELD.method] ?? "");
  const both = !/highest|smallest/i.test(method) || /both/i.test(method);
  const main: "avalanche" | "snowball" = /smallest/i.test(method) && !both ? "snowball" : "avalanche";
  const base = simulate(debts, 0, "minimums");
  const plans = (both ? (["avalanche", "snowball"] as const) : [main]).map((m) => ({ m, p: simulate(debts, extra, m, lump) }));
  const name = { avalanche: "Highest interest first (avalanche)", snowball: "Smallest balance first (snowball)" };
  const first = plans[0];
  const saved = base.never ? "" : `Interest saved against minimums only: ${inr(base.totalInterest - first.p.totalInterest)} (${name[first.m]}).`;
  return [
    `Debt payoff, ${FIXED}`,
    `Method: each month interest = balance × yearly rate ÷ 12 is added; every debt gets its minimum; the extra ${inr(extra)} plus the minimum of any debt already cleared goes to the first debt in the order.${lump ? ` The lump sum ${inr(lump)} is paid at the start to the first debt in the order.` : ""} Month 1 is ${monthName(today, 1)}.`,
    `Debts read: ${debts.map((d) => `${d.name} ${inr(d.balance)} at ${d.rate}%, minimum ${inr(d.min)}`).join("; ")}.`,
    ...plans.map(({ m, p }) => describe(name[m], p, debts, today)),
    base.never ? "Minimums only: at least one debt never clears." : `Minimums only (no extra, nothing rolled over): debt-free in month ${base.months}, total interest ${inr(base.totalInterest)}.`,
    saved,
    `Month-by-month balances, ${name[first.m]} (months 1 to 12, then every third month), copy these rows as they are:\n${scheduleTable(first.p, debts)}`,
  ].filter(Boolean).join("\n\n");
}
