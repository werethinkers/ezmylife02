// Freelancer Money Studio: the salary, the buckets and the pricing check worked out in code.
// Dev-site bug report, batch 5 (Dec 29 2026, F102): the salary did not equal the personal bucket, the pricing check
// was stated twice with different totals, and work costs were added on top of a gross salary.
// One model: every payment is split into tax set-aside, work costs, savings and a personal "salary" bucket;
// salary = average income × personal share, so the two are the same number. The figures go into the prompt.
import { FIXED, inr, rupees } from "./planMoney.ts";

export const FREELANCER_APP = "freelancer-money-studio";

const FIELD = {
  income: "Income in the last 6–12 months (per month)",
  personal: "Personal spending per month (₹)",
  business: "Work costs per month (₹)",
  buffer: "Savings now (₹)",
} as const;

/** Shares set aside from each payment (a planning choice, not a tax rate: the tax is confirmed with a CA). */
export const TAX_SHARE = 20;
export const SAVINGS_SHARE = 10;
export const BILLABLE_HOURS = 100;

/** "Apr 80k, May 1.4L, Jun 30k" -> [80000, 140000, 30000]. */
export function monthlyIncomes(text: string): number[] {
  return text
    .split(/[,;\n]+/)
    .map((p) => p.replace(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\b\.?/gi, " ").trim())
    .filter((p) => /\d/.test(p))
    .map((p) => rupees(p))
    .filter((v): v is number => v !== null && v > 0);
}

export interface FreelancerFigures {
  months: number;
  average: number;
  work: number;
  workShare: number;
  personalShare: number;
  salary: number;
  spending: number;
  needed: number;
  hourly: number;
  emergency: number;
}

export function freelancerFigures(inputs: Record<string, unknown> | undefined): FreelancerFigures | null {
  const incomes = monthlyIncomes(String(inputs?.[FIELD.income] ?? ""));
  const spending = rupees(inputs?.[FIELD.personal]);
  if (!incomes.length || !spending) return null;
  const average = incomes.reduce((s, v) => s + v, 0) / incomes.length;
  const work = rupees(inputs?.[FIELD.business]) ?? 0;
  const workShare = (work / average) * 100;
  const personalShare = 100 - TAX_SHARE - SAVINGS_SHARE - workShare;
  const salary = (average * personalShare) / 100;
  // Income needed so that, after tax and savings shares and the work costs, the salary covers personal spending.
  const needed = (spending + work) / (1 - (TAX_SHARE + SAVINGS_SHARE) / 100);
  return { months: incomes.length, average, work, workShare, personalShare, salary, spending, needed, hourly: needed / BILLABLE_HOURS, emergency: 6 * (spending + work) };
}

export function freelancerFacts(inputs: Record<string, unknown> | undefined): string {
  const f = freelancerFigures(inputs);
  if (!f) return "";
  const gap = f.salary - f.spending;
  const savings = rupees(inputs?.[FIELD.buffer]);
  return [
    `Money system, ${FIXED}`,
    `Average monthly income over ${f.months} months: ${inr(f.average)}.`,
    "| Bucket | Share of each payment | At the average month |\n|---|---|---|",
    `| Tax set-aside (a planning share; confirm the real tax with a CA) | ${TAX_SHARE}% | ${inr((f.average * TAX_SHARE) / 100)} |`,
    `| Work costs | ${f.workShare.toFixed(1)}% | ${inr(f.work)} |`,
    `| Savings and emergency fund | ${SAVINGS_SHARE}% | ${inr((f.average * SAVINGS_SHARE) / 100)} |`,
    `| Personal (your salary) | ${f.personalShare.toFixed(1)}% | ${inr(f.salary)} |`,
    `Salary = average ${inr(f.average)} × ${f.personalShare.toFixed(1)}% = ${inr(f.salary)}: the salary IS the personal bucket. Work costs come out before it, so never add them on top of the salary.`,
    gap >= 0
      ? `The salary covers personal spending of ${inr(f.spending)} with ${inr(gap)} to spare.`
      : `The salary is ${inr(-gap)} short of personal spending of ${inr(f.spending)}: say so and show the two ways to close it (cut spending, or raise income to the figure below).`,
    // Batch 7 (Dec 31 2026): the routine paid ₹55,000 of spending from a ₹52,083 salary. Written as a plain step,
    // because an instruction here ("Never write a step that...") was copied into the customer's report.
    gap >= 0
      ? `Monthly routine: transfer the salary of ${inr(f.salary)} to the personal account; the ${inr(f.spending)} of spending is paid from it.`
      : `Monthly routine: transfer the salary of ${inr(f.salary)} to the personal account, and keep the month's spending within ${inr(f.salary)} by cutting ${inr(-gap)} until income rises.`,
    `Pricing check (state it once, in "Pricing check"): income needed each month = (personal spending ${inr(f.spending)} + work costs ${inr(f.work)}) ÷ (1 − ${TAX_SHARE}% tax − ${SAVINGS_SHARE}% savings) = ${inr(f.needed)}. That is the salary + tax set-aside + work costs + savings together. At ${BILLABLE_HOURS} billable hours a month (an assumption to adjust) that is ${inr(f.hourly)} an hour.`,
    `Emergency fund target: 6 months of personal spending and work costs = ${inr(f.emergency)}${savings !== null ? `; savings now ${inr(savings)}${savings < f.emergency ? `, ${inr(f.emergency - savings)} to go` : ", already there"}` : ""}.`,
  ].join("\n");
}
