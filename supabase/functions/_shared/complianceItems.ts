// Compliance Calendar Builder: the filings each registration and business type always brings, listed here in
// code so none is dropped. Dev-site bug report, Dec 27 2026 (batch 4): a calendar for a private limited company
// with GST and a TAN left out the fourth quarter's TDS return, GSTR-9, the advance-tax instalments and the
// company's own MCA filings. The list goes into the prompt, and a result with one missing is sent back once.
// It names filings only: dates, limits and fees change, so they stay "[confirm on portal]".
// Batch 4 follow-up (Dec 29 2026): the calendar put each quarterly TDS return in the quarter's last month (Q1 in June)
// instead of the month it is due (Q1 in July), and left the company's ITR, AOC-4, MGT-7, DIR-3 KYC and GSTR-9 out of
// every month. Each yearly or quarterly filing now carries a fixed due month (DUE_MONTHS below), goes into the prompt
// with it, and counts as present only when it sits in that month of the calendar.
// No imports, so the tests run it under Node as well as Deno.

export const COMPLIANCE_APP = "compliance-calendar-builder";

/** The form's labels (scripts/flagship/data/legal.mjs); inputs reach the server keyed by them. */
const FIELD = { entity: "Business type", regs: "Registrations you have" } as const;

export interface ComplianceItem {
  /** What the prompt and the problem list call it. */
  name: string;
  /** The month or months it is due in ("July"); absent for monthly filings. */
  due?: string;
  found: (md: string) => boolean;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "May" only with its capital, so "penalties may apply" is not a month. */
const monthRe = (m: string) => m === "May" ? /\bMAY\b|\bMay\b/ : new RegExp(`\\b${m.slice(0, 3)}(${m === "September" ? "t|tember" : m.slice(3)})?\\b`, "i");

/**
 * The month a filing sits in: the line names the month, or it falls under a heading or bold line that does
 * ("### July", "**July 2027**"), or in a table row whose first cell is the month (then that month alone counts).
 */
function inMonth(md: string, filing: (l: string) => boolean, months: string[]): boolean {
  let current = "";
  for (const l of md.split("\n")) {
    const head = /^\s*(#{1,6}\s|\*\*|__)/.test(l);
    const firstCell = /^\s*\|([^|]*)\|/.exec(l)?.[1] ?? "";
    const named = MONTHS.filter((m) => monthRe(m).test(head ? l : firstCell));
    if (named.length === 1) current = named[0];
    else if (/^\s*#{1,6}\s/.test(l)) current = "";
    if (!filing(l)) continue;
    // A calendar row ("| June | Q1 TDS return, due 31 July |") sits in its first cell's month, whatever else it names.
    if (firstCell && named.length === 1) {
      if (months.includes(named[0])) return true;
      continue;
    }
    if (months.some((m) => monthRe(m).test(l))) return true;
    if (months.includes(current)) return true;
  }
  return false;
}

/** Present in the list and in its due month (or one of them). */
const dueIn = (filing: (l: string) => boolean, ...months: string[]) => (md: string) => inMonth(md, filing, months);
const re = (r: RegExp) => (l: string) => r.test(l);

const has = (re: RegExp) => (md: string) => re.test(md);
/** Both words on one line (a table row or a bullet). */
const line = (...res: RegExp[]) => (md: string) => md.split("\n").some((l) => res.every((re) => re.test(l)));

const TDS = /\b(tds|24q|26q)\b/i;
/** Quarterly TDS returns are due in the month after the quarter (Q4 two months after, in May). */
const TDS_DUE = ["July", "October", "January", "May"];
const QUARTER = [
  /\bQ1\b|first quarter|apr(il)?\s*(to|[-–—])\s*jun/i,
  /\bQ2\b|second quarter|jul(y)?\s*(to|[-–—])\s*sep/i,
  /\bQ3\b|third quarter|oct(ober)?\s*(to|[-–—])\s*dec/i,
  /\bQ4\b|fourth quarter|jan(uary)?\s*(to|[-–—])\s*mar/i,
];
/** Four instalments: numbered, or named in four places in the calendar. */
const fourAdvanceTax = (md: string) => {
  const lines = md.split("\n").filter((l) => /advance[\s-]tax/i.test(l));
  if (lines.length >= 4) return true;
  return lines.some((l) => /\b(4|four)\b[^|]{0,30}\b(instal|quarter)|\bjun\w*\b.*\bsep\w*\b.*\bdec\w*\b.*\bmar\w*\b/i.test(l));
};

const ADVANCE_TAX: ComplianceItem = { name: "advance tax: 4 instalments in the year (June, September, December, March), each in its own month", due: "June, September, December, March", found: fourAdvanceTax };
const ITR = /income[\s-]tax return|\bITR(-?\d)?\b/i;
/** A company's accounts are always audited (October); others file in July, or October when audited. */
const itr = (whose: string, audited: boolean): ComplianceItem => audited
  ? { name: `${whose} income tax return (yearly)`, due: "October", found: dueIn(re(ITR), "October") }
  : { name: `${whose} income tax return (yearly)`, due: "July, or October if the accounts are audited", found: dueIn(re(ITR), "July", "October") };
const DIN_KYC: ComplianceItem = { name: "DIR-3 KYC for each director or partner with a DIN [confirm how often on the MCA portal]", due: "September", found: dueIn(re(/\bDIR-?\s?3\b|\bDIN KYC\b/i), "September") };
const GSTR9: ComplianceItem = { name: "GSTR-9, the yearly GST return [confirm on the GST portal whether it applies at your turnover]", due: "December", found: dueIn(re(/\bGSTR-?\s?9\b/i), "December") };

function forEntity(entity: string): ComplianceItem[] {
  if (/private limited|one person/i.test(entity)) {
    const opc = /one person/i.test(entity);
    return [
      itr("the company's own", true),
      ADVANCE_TAX,
      { name: "AOC-4 (yearly accounts, MCA)", due: "October", found: dueIn(re(/\bAOC-?\s?4\b/i), "October") },
      { name: `${opc ? "MGT-7A" : "MGT-7 (or MGT-7A for a small company)"} (yearly return, MCA)`, due: "November", found: dueIn(re(/\bMGT-?\s?7A?\b/i), "November") },
      DIN_KYC,
    ];
  }
  if (/\bLLP\b/i.test(entity)) {
    return [
      itr("the LLP's own", false),
      ADVANCE_TAX,
      { name: "LLP Form 11 (yearly return, MCA)", due: "May", found: dueIn(re(/\bform[\s-]*11\b/i), "May") },
      { name: "LLP Form 8 (statement of account and solvency, MCA)", due: "October", found: dueIn(re(/\bform[\s-]*8\b/i), "October") },
      DIN_KYC,
    ];
  }
  if (/partnership/i.test(entity)) return [itr("the firm's own", false), ADVANCE_TAX];
  if (/proprietor/i.test(entity)) return [itr("the proprietor's", false), ADVANCE_TAX];
  if (/trust|ngo|section 8/i.test(entity)) return [itr("the organisation's own", false)];
  return [];
}

const forRegistration: [RegExp, ComplianceItem[]][] = [
  [/GST \(monthly\)/i, [
    { name: "GSTR-1, every month", found: has(/\bGSTR-?\s?1\b/i) },
    { name: "GSTR-3B, every month", found: has(/\bGSTR-?\s?3B\b/i) },
    GSTR9,
  ]],
  [/GST \(quarterly/i, [
    { name: "GST payment (PMT-06) for the first two months of each quarter", found: has(/\bPMT-?\s?0?6\b/i) },
    { name: "GSTR-1, every quarter", found: has(/\bGSTR-?\s?1\b/i) },
    { name: "GSTR-3B, every quarter", found: has(/\bGSTR-?\s?3B\b/i) },
    GSTR9,
  ]],
  [/GST composition/i, [
    { name: "CMP-08, every quarter", due: "the month after each quarter: July, October, January, April", found: has(/\bCMP-?\s?0?8\b/i) },
    { name: "GSTR-4, yearly", due: "April", found: dueIn(re(/\bGSTR-?\s?4\b/i), "April") },
  ]],
  [/TAN\b/i, [
    { name: "TDS deposit, every month", found: line(TDS, /deposit|payment|\bpay\b|challan/i) },
    ...QUARTER.map((q, i): ComplianceItem => ({
      name: `quarterly TDS return for Q${i + 1}${i === 3 ? " (January to March, filed after the year ends)" : ""}`,
      due: TDS_DUE[i],
      found: dueIn(line(TDS, /return|statement|24q|26q/i, q), TDS_DUE[i]),
    })),
  ]],
  [/(^|[,|]\s*)PF\b/i, [{ name: "PF contribution and return (ECR), every month", found: has(/\b(E?PF|ECR|EPFO)\b/i) }]],
  [/\bESI\b/i, [{ name: "ESI contribution, every month", found: has(/\bESIC?\b/i) }]],
  [/professional tax/i, [{ name: "professional tax payment and return", found: has(/professional tax|\bPT\b/i) }]],
];

/** Every filing this business must see in its calendar. */
export function requiredFilings(inputs: Record<string, unknown> | undefined): ComplianceItem[] {
  const regs = String(inputs?.[FIELD.regs] ?? "");
  return [...forRegistration.filter(([re]) => re.test(regs)).flatMap(([, items]) => items), ...forEntity(String(inputs?.[FIELD.entity] ?? ""))];
}

/** The list as lines for the prompt; "" when nothing is known for this business. */
export function complianceFacts(items: ComplianceItem[]): string {
  if (!items.length) return "";
  const rows = items.map((i) => `| ${i.name} | ${i.due ?? "every month"} |`).join("\n");
  return `Filings this business always has (put every one in "Filings that apply" and in the calendar under the month it is DUE; copy each filing's name and its [confirm …] note as written, as in this table, not the month its period ends; add others that fit the registrations ticked, but never drop one of these):\n| Filing | Due month (fixed) |\n|---|---|\n${rows}`;
}

/** The required filings a result left out, as an instruction for one rewrite. */
export function complianceProblems(md: string, items: ComplianceItem[]): string[] {
  const missing = items.filter((i) => !i.found(md));
  return missing.length ? [`These filings are missing from the calendar or not in the month they are due: ${missing.map((i) => (i.due ? `${i.name}, due in ${i.due}` : i.name)).join("; ")}`] : [];
}
