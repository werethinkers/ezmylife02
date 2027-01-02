// Payroll Engine (tool-34): the "Check this payroll" report's figures and its checks. The pay rules are in payroll.ts.
import { rupeeAmounts } from "./outputGuard.ts";
import { payOf, payTotals, type Pay, type PayRow } from "./payroll.ts";
import { inr } from "./planMoney.ts";
import { csvCells } from "./textTables.ts";

const COLUMN: Record<string, string> = { name: "Employee", salary: "Monthly salary", days: "Days present", workDays: "Working days", otHours: "OT hrs", otRate: "OT ₹/hr", advance: "Advance", deductions: "PF/ESI/other" };

/** The rows of the CSV the app sends with its report request. */
export function payRows(context: string): Pay[] {
  const lines = context.split("\n");
  const at = lines.findIndex((l) => csvCells(l).includes(COLUMN.name) && csvCells(l).includes(COLUMN.salary));
  if (at < 0) return [];
  const head = csvCells(lines[at]);
  return lines.slice(at + 1).filter((l) => l.trim()).map((l) => {
    const c = csvCells(l);
    return payOf(Object.fromEntries(Object.entries(COLUMN).map(([k, label]) => [k, c[head.indexOf(label)]])) as PayRow);
  });
}

export function payrollFacts(context: string): string {
  const rows = payRows(context);
  if (!rows.length) return "";
  const t = payTotals(rows);
  const over = rows.filter((r) => r.tooManyDays);
  // Only the first 400 rows are sent, so a longer payroll has totals for those alone.
  const part = /\(first \d+ shown\)/.test(context) ? " (for the rows shown, not the whole payroll; say so)" : "";
  return [
    `Payroll worked out in code${part}. Copy these figures exactly and give no others for the same thing:`,
    over.length ? `ERROR TO REPORT FIRST: ${over.map((r) => `${r.name} has ${r.days} days present in a month of ${r.workDays} working days`).join("; ")}. That is not possible. Pay was capped at the full month; ask the owner to correct the days before paying.` : "No one has more days present than working days.",
    "| Step | Amount |\n|---|---|",
    `| Contract salaries | ${inr(t.contract)} |`,
    `| Less: absence cut | −${inr(t.absenceCut)} |`,
    `| Earned salaries | ${inr(t.earned)} |`,
    `| Add: overtime | ${inr(t.overtime)} |`,
    `| Earned gross | ${inr(t.gross)} |`,
    `| Less: advances recovered | −${inr(t.advance)} |`,
    `| Less: PF/ESI/other | −${inr(t.deductions)} |`,
    `| Total payout | ${inr(t.net)} |`,
    "Show this table in the report as it is.",
    rows.some((r) => r.absenceCut) ? `Absence cut by person: ${rows.filter((r) => r.absenceCut).slice(0, 40).map((r) => `${r.name} ${r.days} of ${r.workDays} days, −${inr(r.absenceCut)}`).join("; ")}.` : "",
    rows.some((r) => r.overtime) ? `Overtime by person: ${rows.filter((r) => r.overtime).slice(0, 40).map((r) => `${r.name} ${inr(r.overtime)}`).join("; ")}.` : "",
    rows.some((r) => r.net <= 0) ? `Zero or negative net pay: ${rows.filter((r) => r.net <= 0).map((r) => `${r.name} ${inr(r.net)}`).join("; ")}.` : "",
  ].filter(Boolean).join("\n");
}

export function payrollProblems(md: string, context: string): string[] {
  const rows = payRows(context);
  if (!rows.length) return [];
  const t = payTotals(rows);
  const shown = rupeeAmounts(md).map((a) => a.value);
  const problems: string[] = [];
  const want: [string, number][] = [["the total payout", t.net], ["the absence cut", t.absenceCut], ["the overtime", t.overtime], ["the earned gross", t.gross]];
  for (const [what, v] of want) if (v > 0 && !shown.some((a) => Math.abs(a - v) <= 1)) problems.push(`${what} is ${inr(v)}; the report never shows it. Copy the payroll table as given`);
  for (const r of rows.filter((x) => x.tooManyDays).slice(0, 10))
    if (!md.split("\n").some((l) => r.name && l.includes(r.name) && new RegExp(`\\b${r.days}\\b`).test(l))) problems.push(`the report does not say that ${r.name} has ${r.days} days present of ${r.workDays} working days, which is not possible`);
  return problems;
}
