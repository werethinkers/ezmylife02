// Compliance Calendar Builder: the filings each registration and business type always brings, listed here in
// code so none is dropped. Dev-site bug report, Dec 27 2026 (batch 4): a calendar for a private limited company
// with GST and a TAN left out the fourth quarter's TDS return, GSTR-9, the advance-tax instalments and the
// company's own MCA filings. The list goes into the prompt, and a result with one missing is sent back once.
// It names filings only: dates, limits and fees change, so they stay "[confirm on portal]".
// No imports, so the tests run it under Node as well as Deno.

export const COMPLIANCE_APP = "compliance-calendar-builder";

/** The form's labels (scripts/flagship/data/legal.mjs); inputs reach the server keyed by them. */
const FIELD = { entity: "Business type", regs: "Registrations you have" } as const;

export interface ComplianceItem {
  /** What the prompt and the problem list call it. */
  name: string;
  found: (md: string) => boolean;
}

const has = (re: RegExp) => (md: string) => re.test(md);
/** Both words on one line (a table row or a bullet). */
const line = (...res: RegExp[]) => (md: string) => md.split("\n").some((l) => res.every((re) => re.test(l)));

const TDS = /\b(tds|24q|26q)\b/i;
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

const ADVANCE_TAX: ComplianceItem = { name: "advance tax: 4 instalments in the year (June, September, December, March), each in its own month", found: fourAdvanceTax };
const itr = (whose: string): ComplianceItem => ({ name: `${whose} income tax return (yearly)`, found: has(/income[\s-]tax return|\bITR\b/i) });
const DIN_KYC: ComplianceItem = { name: "DIR-3 KYC for each director or partner with a DIN (say to confirm on the MCA portal how often it is due)", found: has(/\bDIR-?\s?3\b|\bDIN KYC\b/i) };

function forEntity(entity: string): ComplianceItem[] {
  if (/private limited|one person/i.test(entity)) {
    const opc = /one person/i.test(entity);
    return [
      itr("the company's own"),
      ADVANCE_TAX,
      { name: "AOC-4 (yearly accounts, MCA)", found: has(/\bAOC-?\s?4\b/i) },
      { name: `${opc ? "MGT-7A" : "MGT-7 (or MGT-7A for a small company)"} (yearly return, MCA)`, found: has(/\bMGT-?\s?7A?\b/i) },
      DIN_KYC,
    ];
  }
  if (/\bLLP\b/i.test(entity)) {
    return [
      itr("the LLP's own"),
      ADVANCE_TAX,
      { name: "LLP Form 11 (yearly return, MCA)", found: has(/\bform[\s-]*11\b/i) },
      { name: "LLP Form 8 (statement of account and solvency, MCA)", found: has(/\bform[\s-]*8\b/i) },
      DIN_KYC,
    ];
  }
  if (/partnership/i.test(entity)) return [itr("the firm's own"), ADVANCE_TAX];
  if (/proprietor/i.test(entity)) return [itr("the proprietor's"), ADVANCE_TAX];
  if (/trust|ngo|section 8/i.test(entity)) return [itr("the organisation's own")];
  return [];
}

const forRegistration: [RegExp, ComplianceItem[]][] = [
  [/GST \(monthly\)/i, [
    { name: "GSTR-1, every month", found: has(/\bGSTR-?\s?1\b/i) },
    { name: "GSTR-3B, every month", found: has(/\bGSTR-?\s?3B\b/i) },
    { name: "GSTR-9, the yearly GST return (say to confirm on the GST portal whether it applies at their turnover)", found: has(/\bGSTR-?\s?9\b/i) },
  ]],
  [/GST \(quarterly/i, [
    { name: "GST payment (PMT-06) for the first two months of each quarter", found: has(/\bPMT-?\s?0?6\b/i) },
    { name: "GSTR-1, every quarter", found: has(/\bGSTR-?\s?1\b/i) },
    { name: "GSTR-3B, every quarter", found: has(/\bGSTR-?\s?3B\b/i) },
    { name: "GSTR-9, the yearly GST return (say to confirm on the GST portal whether it applies at their turnover)", found: has(/\bGSTR-?\s?9\b/i) },
  ]],
  [/GST composition/i, [
    { name: "CMP-08, every quarter", found: has(/\bCMP-?\s?0?8\b/i) },
    { name: "GSTR-4, yearly", found: has(/\bGSTR-?\s?4\b/i) },
  ]],
  [/TAN\b/i, [
    { name: "TDS deposit, every month", found: line(TDS, /deposit|payment|\bpay\b|challan/i) },
    ...QUARTER.map((q, i): ComplianceItem => ({ name: `quarterly TDS return for Q${i + 1}${i === 3 ? " (January to March, filed after the year ends)" : ""}`, found: line(TDS, /return|statement|24q|26q/i, q) })),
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
  return `Filings this business always has (put every one in "Filings that apply" and in its month or months in the calendar; add others that fit the registrations ticked, but never drop one of these):\n${items.map((i) => `- ${i.name}`).join("\n")}`;
}

/** The required filings a result left out, as an instruction for one rewrite. */
export function complianceProblems(md: string, items: ComplianceItem[]): string[] {
  const missing = items.filter((i) => !i.found(md));
  return missing.length ? [`These filings are missing from the calendar: ${missing.map((i) => i.name).join("; ")}`] : [];
}
