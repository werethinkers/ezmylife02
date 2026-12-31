// Labour Law Compliance Audit: what the customer did NOT tick under "What you already have", worked out in code
// (batch 6, F121, Dec 30 2026). With 32 workers and ESI not ticked, the audit never flagged ESI.
import { chipList, num } from "./planMoney.ts";

export const LABOUR_AUDIT_APP = "labour-law-compliance-audit";

/** The choices on the form, in its order. */
export const LABOUR_HAVE = ["Shops / factory registration", "PF", "ESI", "Professional tax", "Appointment letters", "Attendance and wage registers", "Leave policy", "POSH committee", "Payslips", "Overtime records"];

export function labourGaps(inputs: Record<string, unknown> | undefined): { have: string[]; missing: string[] } {
  const ticked = chipList(inputs?.["What you already have"] ?? inputs?.have).map((s) => s.toLowerCase());
  const have = LABOUR_HAVE.filter((h) => ticked.includes(h.toLowerCase()));
  return { have, missing: LABOUR_HAVE.filter((h) => !have.includes(h)) };
}

export function labourFacts(inputs: Record<string, unknown> | undefined): string {
  const { have, missing } = labourGaps(inputs);
  const staff = num(inputs?.["Total workers"] ?? inputs?.staff);
  const contract = num(inputs?.["Of which contract / agency workers"] ?? inputs?.contract);
  const lines = [
    "The customer's own answers, read in code (use them exactly):",
    `- Workers: ${staff ?? "not given"}${contract !== null ? `, of which ${contract} contract / agency workers` : ""}.`,
    `- Ticked as already in place: ${have.length ? have.join(", ") : "nothing"}.`,
    `- NOT ticked (${missing.length}): ${missing.length ? missing.join(", ") : "none"}.`,
    "Every item NOT ticked goes in the Audit checklist with status \"Not in place\" and in Gaps ranked by risk, each with its fix. Never leave one out and never mark one as in place. Where an item may not apply to this business (it depends on the state, the sector or the headcount), still list it, with \"check if this applies to you\" and where to check, rather than dropping it.",
  ];
  return lines.join("\n");
}
