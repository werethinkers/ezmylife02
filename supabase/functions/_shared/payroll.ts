// Payroll Engine (tool-34): one way of working out pay, used by the app's table and cards and by the "Check this
// payroll" report (dev-site bug report B7-02, Jan 1 2027: 30 days present of 26 was accepted, the report's payout
// did not add up, and "Gross salaries" showed contract pay). The browser runs this file too, so it has no imports:
// the report's facts and checks are in payrollReport.ts.


export const PAYROLL_APP = "tool-34";
const STANDARD_DAYS = 26;
const n = (v: unknown) => {
  const x = parseFloat(String(v ?? "").replace(/[₹,\s]/g, ""));
  return isFinite(x) ? x : 0;
};

export interface PayRow { name?: unknown; salary?: unknown; days?: unknown; workDays?: unknown; otHours?: unknown; otRate?: unknown; advance?: unknown; deductions?: unknown; [other: string]: unknown }
export interface Pay { name: string; contract: number; days: number; workDays: number; tooManyDays: boolean; absenceCut: number; earned: number; overtime: number; gross: number; advance: number; deductions: number; net: number }

/** Pay for one employee. Days above the working days earn no more than the full month; blank days mean full attendance. */
export function payOf(r: PayRow): Pay {
  const contract = n(r.salary);
  const workDays = n(r.workDays) || STANDARD_DAYS;
  const days = String(r.days ?? "").trim() === "" ? workDays : n(r.days);
  const earned = Math.round(contract * Math.min(1, Math.max(0, days) / workDays));
  const overtime = Math.round(n(r.otHours) * n(r.otRate));
  const gross = earned + overtime;
  const advance = Math.round(n(r.advance)), deductions = Math.round(n(r.deductions));
  return { name: String(r.name ?? "").trim(), contract, days, workDays, tooManyDays: days > workDays, absenceCut: Math.round(contract) - earned, earned, overtime, gross, advance, deductions, net: gross - advance - deductions };
}

/** Why a row can't be saved, or null. */
export const payRowError = (r: PayRow): string | null => {
  const p = payOf(r);
  return p.tooManyDays ? `Days present (${p.days}) can't be more than working days (${p.workDays}). Put extra days in as overtime hours.` : null;
};

export function payTotals(rows: Pay[]) {
  const sum = (k: "contract" | "absenceCut" | "earned" | "overtime" | "gross" | "advance" | "deductions" | "net") => rows.reduce((s, r) => s + r[k], 0);
  return { contract: sum("contract"), absenceCut: sum("absenceCut"), earned: sum("earned"), overtime: sum("overtime"), gross: sum("gross"), advance: sum("advance"), deductions: sum("deductions"), net: sum("net") };
}
