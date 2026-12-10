// Deterministic Indian income tax engine: old vs new regime for a resident individual.
// Every figure here is computed in code. The LLM never does tax arithmetic: it only gets this
// module's verified JSON to explain. No imports, so both the Deno edge functions and the Vite app
// (src/apps/flagship/TaxPreview.tsx) use this one file.
//
// Scope: salary and other normal-rate income. Special-rate income (capital gains under 111A/112/112A,
// lottery winnings) and the 80G/80TTA/80TTB rules are not computed; the report says so.

export type FyId = "2026-27" | "2025-26";
export type AgeBand = "below60" | "60to79" | "80plus";
export type Regime = "new" | "old";

/** One slab: income above the previous slab's `upTo` and up to this `upTo` (null = no limit) is taxed at `rate`. */
interface Slab {
  upTo: number | null;
  rate: number;
}

export interface FyRules {
  id: FyId;
  /** As offered in the form: "FY 2026-27 (AY 2027-28)". */
  label: string;
  /** As written in the report: "Tax Year 2026-27 (FY 2026-27 / AY 2027-28)". */
  reportLabel: string;
  /** For subject lines: "Tax Year 2026-27". */
  short: string;
  /** The Act the year falls under: section citations follow it. */
  act: "1961" | "2025";
  ay: string;
  /** Where these rules come from, and anything the customer should know about the year. */
  source: string;
  note: string;
  newSlabs: Slab[];
  oldSlabs: Record<AgeBand, Slab[]>;
  standardDeduction: { new: number; old: number };
  rebate87A: { new: { maxIncome: number; max: number }; old: { maxIncome: number; max: number } };
  /** Surcharge rate once total income exceeds `over`. */
  surcharge: { over: number; rate: number }[];
  /** New regime surcharge never goes above this rate. */
  newSurchargeCap: number;
  cessRate: number;
  caps: {
    c80: number;
    ccd1b: number;
    homeLoanInterest: number;
    d80Self: number;
    d80SelfSenior: number;
    d80Parents: number;
    d80ParentsSenior: number;
    /** Employer NPS 80CCD(2), as a share of salary (the law says basic + DA; gross salary is the upper bound used here). */
    employerNpsNew: number;
    employerNpsOld: number;
  };
}

const L = 100_000;
const CR = 10_000_000;

const NEW_SLABS_2025: Slab[] = [
  { upTo: 4 * L, rate: 0 },
  { upTo: 8 * L, rate: 0.05 },
  { upTo: 12 * L, rate: 0.1 },
  { upTo: 16 * L, rate: 0.15 },
  { upTo: 20 * L, rate: 0.2 },
  { upTo: 24 * L, rate: 0.25 },
  { upTo: null, rate: 0.3 },
];
const OLD_SLABS: Record<AgeBand, Slab[]> = {
  below60: [
    { upTo: 2.5 * L, rate: 0 },
    { upTo: 5 * L, rate: 0.05 },
    { upTo: 10 * L, rate: 0.2 },
    { upTo: null, rate: 0.3 },
  ],
  "60to79": [
    { upTo: 3 * L, rate: 0 },
    { upTo: 5 * L, rate: 0.05 },
    { upTo: 10 * L, rate: 0.2 },
    { upTo: null, rate: 0.3 },
  ],
  "80plus": [
    { upTo: 5 * L, rate: 0 },
    { upTo: 10 * L, rate: 0.2 },
    { upTo: null, rate: 0.3 },
  ],
};
const COMMON = {
  oldSlabs: OLD_SLABS,
  standardDeduction: { new: 75_000, old: 50_000 },
  rebate87A: { new: { maxIncome: 12 * L, max: 60_000 }, old: { maxIncome: 5 * L, max: 12_500 } },
  surcharge: [
    { over: 50 * L, rate: 0.1 },
    { over: 1 * CR, rate: 0.15 },
    { over: 2 * CR, rate: 0.25 },
    { over: 5 * CR, rate: 0.37 },
  ],
  newSurchargeCap: 0.25,
  cessRate: 0.04,
  caps: {
    c80: 1.5 * L,
    ccd1b: 50_000,
    homeLoanInterest: 2 * L,
    d80Self: 25_000,
    d80SelfSenior: 50_000,
    d80Parents: 25_000,
    d80ParentsSenior: 50_000,
    employerNpsNew: 0.14,
    employerNpsOld: 0.1,
  },
};
const SOURCE = "https://www.incometax.gov.in/iec/foportal/help/individual/return-applicable-1";

/** Slab tables by financial year. Add a year here when the Finance Act changes the rates. */
export const TAX_YEARS: Record<FyId, FyRules> = {
  "2026-27": {
    id: "2026-27",
    label: "FY 2026-27 (AY 2027-28)",
    reportLabel: "Tax Year 2026-27 (FY 2026-27 / AY 2027-28)",
    short: "Tax Year 2026-27",
    act: "2025",
    ay: "2027-28",
    source: SOURCE,
    note:
      "From 1 April 2026 the Income-tax Act, 2025 replaces the 1961 Act; rates, slabs, rebate and limits are unchanged from the year before. Sections are cited as Income-tax Act, 2025 / 1961 Act equivalent (new regime: Sec 202 / 115BAC; Form 16 is now Form 130). Sections not yet mapped here show their 1961 Act number.",
    newSlabs: NEW_SLABS_2025,
    ...COMMON,
  },
  "2025-26": {
    id: "2025-26",
    label: "FY 2025-26 (AY 2026-27)",
    reportLabel: "FY 2025-26 (AY 2026-27)",
    short: "FY 2025-26",
    act: "1961",
    ay: "2026-27",
    source: SOURCE,
    note: "Rates as set by the Finance Act, 2025, under the Income-tax Act, 1961 (new regime: Sec 115BAC).",
    newSlabs: NEW_SLABS_2025,
    ...COMMON,
  },
};
export const DEFAULT_FY: FyId = "2026-27";
export const FY_OPTIONS = (Object.keys(TAX_YEARS) as FyId[]).map((id) => ({ id, label: TAX_YEARS[id].label }));

export interface TaxInput {
  fy?: FyId;
  age: AgeBand;
  /** Gross salary for the year, including any employer NPS contribution. 0 = not salaried. */
  salary?: number;
  /** Interest, rent, freelance or business income taxed at normal rates. */
  otherIncome?: number;
  hraExemption?: number;
  c80?: number;
  d80Self?: number;
  d80Parents?: number;
  parentsSenior?: boolean;
  homeLoanInterest?: number;
  npsOwn?: number;
  npsEmployer?: number;
  /** 80E education loan interest (old regime, no cap). */
  e80?: number;
  /** The "salary" is not from an employment (or pension), so no standard deduction in either regime. */
  noStandardDeduction?: boolean;
  /** Resident in India for the year (the default). Non-residents get no 87A rebate, and their
   *  old-regime basic exemption does not rise at 60 or 80. */
  resident?: boolean;
}

export interface Line {
  label: string;
  section?: string;
  claimed: number;
  allowed: number;
  note?: string;
}
export interface SlabRow {
  from: number;
  to: number | null;
  rate: number;
  amount: number;
  tax: number;
}
export interface RegimeResult {
  regime: Regime;
  grossIncome: number;
  standardDeduction: number;
  /** Everything allowed besides the standard deduction (HRA, 24(b), Chapter VI-A). */
  otherDeductions: number;
  /** Exemptions and deductions in the order they apply, with what was claimed and what the law allows. */
  lines: Line[];
  totalDeductions: number;
  taxableIncomeExact: number;
  /** Rounded to the nearest ₹10 (section 288A). */
  taxableIncome: number;
  slabs: SlabRow[];
  baseTax: number;
  rebate87A: number;
  marginalRelief87A: number;
  taxAfterRebate: number;
  surchargeRate: number;
  surchargeBeforeRelief: number;
  surchargeMarginalRelief: number;
  surcharge: number;
  cess: number;
  totalBeforeRounding: number;
  /** Rounded to the nearest ₹10 (section 288B). */
  totalTax: number;
  effectiveRate: number;
}
export interface Headroom {
  label: string;
  section: string;
  unused: number;
  /** How much less old-regime tax if the unused limit were used in full. */
  oldTaxSaving: number;
}
export interface TaxComparison {
  fy: { id: FyId; label: string; reportLabel: string; short: string; act: "1961" | "2025"; ay: string; source: string; note: string };
  input: Required<TaxInput>;
  new: RegimeResult;
  old: RegimeResult;
  recommended: Regime;
  savings: number;
  /** Extra old-regime deductions needed for the old regime to cost no more than the new; 0 if it already does. */
  breakEvenExtraDeductions: number;
  headroom: Headroom[];
  notes: string[];
}

// Rupee amounts are kept to the paisa until the two statutory roundings.
const r2 = (x: number) => Math.round(x * 100) / 100;
/** Nearest multiple of ₹10, ₹5 and above rounding up (sections 288A and 288B). */
export const round10 = (x: number) => Math.floor((r2(x) + 5) / 10) * 10;
const MAX_AMOUNT = 1e13; // ₹1 lakh crore: far above any real return, and still exact in a double.

/** A clean non-negative rupee amount from anything a form or a model might send. */
export function amount(v: unknown): number {
  const n = parseAmount(v);
  return n === null ? 0 : n;
}

/**
 * A rupee amount as typed: digits with optional Indian/Western commas, spaces, a leading ₹ and up to
 * any number of decimals (kept to the paisa). Blank is 0. Negative or non-numeric is null (invalid).
 */
export function parseAmount(v: unknown): number | null {
  if (v === null || v === undefined) return 0;
  if (typeof v === "number") return Number.isFinite(v) && v >= 0 ? Math.min(r2(v), MAX_AMOUNT) : null;
  const t = String(v).replace(/[\s,₹]/g, "").replace(/^(rs\.?|inr)/i, "");
  if (!t) return 0;
  if (!/^\d+(\.\d+)?$|^\.\d+$/.test(t)) return null;
  return Math.min(r2(parseFloat(t)), MAX_AMOUNT);
}

function normalise(i: TaxInput): Required<TaxInput> {
  return {
    fy: i.fy && TAX_YEARS[i.fy] ? i.fy : DEFAULT_FY,
    age: i.age === "60to79" || i.age === "80plus" ? i.age : "below60",
    salary: amount(i.salary),
    otherIncome: amount(i.otherIncome),
    hraExemption: amount(i.hraExemption),
    c80: amount(i.c80),
    d80Self: amount(i.d80Self),
    d80Parents: amount(i.d80Parents),
    parentsSenior: !!i.parentsSenior,
    homeLoanInterest: amount(i.homeLoanInterest),
    npsOwn: amount(i.npsOwn),
    npsEmployer: amount(i.npsEmployer),
    e80: amount(i.e80),
    noStandardDeduction: !!i.noStandardDeduction,
    resident: i.resident !== false,
  };
}

function slabTax(income: number, slabs: Slab[]): { rows: SlabRow[]; tax: number } {
  const rows: SlabRow[] = [];
  let from = 0;
  let tax = 0;
  for (const s of slabs) {
    const top = s.upTo ?? Infinity;
    const inSlab = Math.max(0, Math.min(income, top) - from);
    const t = r2(inSlab * s.rate);
    rows.push({ from, to: s.upTo, rate: s.rate, amount: inSlab, tax: t });
    tax += t;
    if (income <= top) break;
    from = top;
  }
  return { rows, tax: r2(tax) };
}

/** Surcharge bands for a regime, with equal neighbouring rates merged (new regime: 2 Cr and 5 Cr are both 25%). */
function surchargeBands(rules: FyRules, regime: Regime): { over: number; rate: number }[] {
  const bands: { over: number; rate: number }[] = [];
  for (const b of rules.surcharge) {
    const rate = regime === "new" ? Math.min(b.rate, rules.newSurchargeCap) : b.rate;
    if (!bands.length || bands[bands.length - 1].rate !== rate) bands.push({ over: b.over, rate });
  }
  return bands;
}

function tax87A(rules: FyRules, regime: Regime, income: number, base: number, resident: boolean) {
  if (!resident) return { rebate: 0, relief: 0 };
  const r = rules.rebate87A[regime];
  if (income <= r.maxIncome) return { rebate: Math.min(base, r.max), relief: 0 };
  // New regime marginal relief: tax may not exceed the income above the rebate limit.
  if (regime === "new") {
    const over = income - r.maxIncome;
    if (base > over) return { rebate: 0, relief: r2(base - over) };
  }
  return { rebate: 0, relief: 0 };
}

/** Tax on `income` before surcharge (after rebate and its marginal relief). */
function taxBeforeSurcharge(rules: FyRules, regime: Regime, income: number, slabs: Slab[], resident: boolean) {
  const { rows, tax } = slabTax(income, slabs);
  const { rebate, relief } = tax87A(rules, regime, income, tax, resident);
  return { rows, base: tax, rebate, relief, after: r2(tax - rebate - relief) };
}

function computeRegime(rules: FyRules, input: Required<TaxInput>, regime: Regime, extraOldDeduction = 0): RegimeResult {
  const c = rules.caps;
  const gross = r2(input.salary + input.otherIncome);
  const lines: Line[] = [];
  const add = (label: string, claimed: number, allowed: number, section?: string, note?: string) => {
    if (claimed > 0 || allowed > 0) lines.push({ label, section, claimed, allowed, ...(note ? { note } : {}) });
    return allowed;
  };

  const std = input.noStandardDeduction ? 0 : Math.min(rules.standardDeduction[regime], input.salary);
  add("Standard deduction on salary", std, std, "16(ia)", !input.salary || input.noStandardDeduction ? "Not salaried, so none" : undefined);

  let salaryIncome = input.salary - std;
  let gti: number;
  let viaClaims: { label: string; section: string; claimed: number; cap: number; note?: string }[];

  if (regime === "new") {
    gti = Math.max(0, salaryIncome + input.otherIncome);
    const npsCap = r2(input.salary * c.employerNpsNew);
    viaClaims = [{ label: "Employer NPS contribution", section: "80CCD(2)", claimed: input.npsEmployer, cap: npsCap, note: "Up to 14% of salary" }];
    for (const [label, section, v] of [
      ["HRA exemption", "10(13A)", input.hraExemption],
      ["80C investments", "80C", input.c80],
      ["80D health insurance", "80D", input.d80Self + input.d80Parents],
      ["Home loan interest (self-occupied)", "24(b)", input.homeLoanInterest],
      ["Own NPS contribution", "80CCD(1B)", input.npsOwn],
      ["Education loan interest", "80E", input.e80],
    ] as const) {
      if (v > 0) lines.push({ label, section, claimed: v, allowed: 0, note: "Not allowed in the new regime" });
    }
  } else {
    const hra = add("HRA exemption", input.hraExemption, Math.min(input.hraExemption, Math.max(0, salaryIncome)), "10(13A)");
    salaryIncome = Math.max(0, salaryIncome - hra);
    const housing = add(
      "Home loan interest (self-occupied)",
      input.homeLoanInterest,
      // A house-property loss only offsets income that exists; the rest is carried forward, not used here.
      Math.min(input.homeLoanInterest, c.homeLoanInterest, Math.max(0, salaryIncome + input.otherIncome)),
      "24(b)",
      input.homeLoanInterest > c.homeLoanInterest ? "Capped at ₹2,00,000" : undefined,
    );
    gti = Math.max(0, salaryIncome + input.otherIncome - housing);
    // Own NPS first uses the extra ₹50,000 of 80CCD(1B); anything above that joins the 80C limit (80CCE).
    const ccd1b = Math.min(input.npsOwn, c.ccd1b);
    const npsIn80C = input.npsOwn - ccd1b;
    const senior = input.age !== "below60";
    const selfCap = senior ? c.d80SelfSenior : c.d80Self;
    const parentCap = input.parentsSenior ? c.d80ParentsSenior : c.d80Parents;
    viaClaims = [
      { label: "80C investments" + (npsIn80C > 0 ? " (incl. own NPS above ₹50,000)" : ""), section: "80C", claimed: input.c80 + npsIn80C, cap: c.c80, note: "Capped at ₹1,50,000" },
      { label: "Own NPS contribution", section: "80CCD(1B)", claimed: ccd1b, cap: c.ccd1b, note: "Capped at ₹50,000" },
      { label: "Health insurance: self and family", section: "80D", claimed: input.d80Self, cap: selfCap, note: `Capped at ${inr(selfCap)}` },
      { label: "Health insurance: parents", section: "80D", claimed: input.d80Parents, cap: parentCap, note: `Capped at ${inr(parentCap)}` },
      { label: "Employer NPS contribution", section: "80CCD(2)", claimed: input.npsEmployer, cap: r2(input.salary * c.employerNpsOld), note: "Up to 10% of salary" },
      { label: "Education loan interest", section: "80E", claimed: input.e80, cap: Infinity },
    ];
    if (extraOldDeduction > 0) viaClaims.push({ label: "Extra deductions (what-if)", section: "", claimed: extraOldDeduction, cap: Infinity });
  }

  // Chapter VI-A deductions can never take income below zero.
  let room = gti;
  for (const d of viaClaims) {
    const capped = Math.min(d.claimed, d.cap);
    const allowed = Math.min(capped, room);
    room -= allowed;
    add(d.label, d.claimed, allowed, d.section, d.claimed > d.cap ? d.note : undefined);
  }

  const taxableExact = Math.max(0, r2(room));
  const taxable = round10(taxableExact);
  const slabs = regime === "new" ? rules.newSlabs : rules.oldSlabs[input.resident ? input.age : "below60"];
  const t = taxBeforeSurcharge(rules, regime, taxable, slabs, input.resident);

  // Surcharge, then marginal relief: tax + surcharge may not rise by more than the income above the threshold.
  const bands = surchargeBands(rules, regime);
  let band = -1;
  for (let i = 0; i < bands.length; i++) if (taxable > bands[i].over) band = i;
  const rate = band >= 0 ? bands[band].rate : 0;
  const surchargeBefore = r2(t.after * rate);
  let relief = 0;
  if (band >= 0) {
    const threshold = bands[band].over;
    const rateAtThreshold = band > 0 ? bands[band - 1].rate : 0;
    const atThreshold = taxBeforeSurcharge(rules, regime, threshold, slabs, input.resident).after;
    const ceiling = atThreshold * (1 + rateAtThreshold) + (taxable - threshold);
    relief = r2(Math.min(surchargeBefore, Math.max(0, t.after + surchargeBefore - ceiling)));
  }
  const surcharge = r2(surchargeBefore - relief);
  const cess = r2((t.after + surcharge) * rules.cessRate);
  const totalBefore = r2(t.after + surcharge + cess);
  const total = round10(totalBefore);
  const totalDeductions = r2(gross - taxableExact);

  return {
    regime,
    grossIncome: gross,
    standardDeduction: std,
    otherDeductions: r2(totalDeductions - std),
    lines,
    totalDeductions,
    taxableIncomeExact: taxableExact,
    taxableIncome: taxable,
    slabs: t.rows,
    baseTax: t.base,
    rebate87A: t.rebate,
    marginalRelief87A: t.relief,
    taxAfterRebate: t.after,
    surchargeRate: rate,
    surchargeBeforeRelief: surchargeBefore,
    surchargeMarginalRelief: relief,
    surcharge,
    cess,
    totalBeforeRounding: totalBefore,
    totalTax: total,
    effectiveRate: gross > 0 ? Math.round((total / gross) * 10_000) / 100 : 0,
  };
}

function breakEven(rules: FyRules, input: Required<TaxInput>, newTotal: number, oldTotal: number): number {
  if (oldTotal <= newTotal) return 0;
  let lo = 0;
  let hi = Math.max(1, input.salary + input.otherIncome);
  for (let i = 0; i < 60 && hi - lo > 1; i++) {
    const mid = Math.floor((lo + hi) / 2);
    if (computeRegime(rules, input, "old", mid).totalTax <= newTotal) hi = mid;
    else lo = mid;
  }
  // Up to the next ₹10, never down: a rounded-down figure could fall just short of breaking even.
  return Math.ceil(hi / 10) * 10;
}

export function compareRegimes(raw: TaxInput): TaxComparison {
  const input = normalise(raw);
  const rules = TAX_YEARS[input.fy];
  const n = computeRegime(rules, input, "new");
  const o = computeRegime(rules, input, "old");
  const recommended: Regime = o.totalTax < n.totalTax ? "old" : "new";
  const c = rules.caps;

  const ownNpsIn1B = Math.min(input.npsOwn, c.ccd1b);
  const senior = input.age !== "below60";
  const headroomSpec: [string, string, number, keyof Required<TaxInput>, number][] = [
    ["80C investments", "80C", c.c80 - Math.min(c.c80, input.c80 + Math.max(0, input.npsOwn - c.ccd1b)), "c80", 0],
    ["Own NPS", "80CCD(1B)", c.ccd1b - ownNpsIn1B, "npsOwn", 0],
    ["Health insurance: self and family", "80D", (senior ? c.d80SelfSenior : c.d80Self) - Math.min(input.d80Self, senior ? c.d80SelfSenior : c.d80Self), "d80Self", 0],
    ["Health insurance: parents", "80D", (input.parentsSenior ? c.d80ParentsSenior : c.d80Parents) - Math.min(input.d80Parents, input.parentsSenior ? c.d80ParentsSenior : c.d80Parents), "d80Parents", 0],
  ];
  const headroom: Headroom[] = headroomSpec
    .filter(([, , unused]) => unused > 0)
    .map(([label, section, unused, key]) => {
      // 80C headroom with own NPS above ₹50,000 is filled through c80; plain extra own NPS goes through npsOwn.
      const bumped = { ...input, [key]: (input[key] as number) + unused };
      const after = computeRegime(rules, bumped, "old").totalTax;
      return { label, section, unused, oldTaxSaving: Math.max(0, o.totalTax - after) };
    });

  const notes: string[] = [];
  if (input.salary === 0) notes.push("No salary entered, so no standard deduction applies in either regime.");
  else if (input.noStandardDeduction) notes.push("Marked as not salaried, so no standard deduction is applied in either regime.");
  if (!input.resident) notes.push("Non-resident for the year: no rebate under section 87A, and the old-regime basic exemption stays at ₹2,50,000 whatever the age.");
  if (o.surchargeRate > 0 || n.surchargeRate > 0) notes.push("Surcharge applies because taxable income is above ₹50 lakh.");
  if (input.npsEmployer > 0) notes.push("Employer NPS (80CCD(2)) is capped at a share of basic pay plus DA; gross salary is used as the upper limit here.");

  return {
    fy: { id: rules.id, label: rules.label, reportLabel: rules.reportLabel, short: rules.short, act: rules.act, ay: rules.ay, source: rules.source, note: rules.note },
    input,
    new: n,
    old: o,
    recommended,
    savings: Math.abs(o.totalTax - n.totalTax),
    breakEvenExtraDeductions: breakEven(rules, input, n.totalTax, o.totalTax),
    headroom,
    notes,
  };
}

// ---------- The form (scripts/flagship/data/money.mjs must use these same keys and labels) ----------

export const TAX_FORM = {
  fy: "Financial year",
  age: "Age",
  salary: "Gross salary for the year (₹)",
  other: "Other income: interest, rent, freelance, business (₹)",
  hra: "HRA exemption you can claim (₹)",
  c80: "80C investments: PF, PPF, ELSS, life cover, tuition (₹)",
  d80: "80D health insurance: self and family (₹)",
  d80Parents: "80D health insurance: parents (₹)",
  parentsAge: "Parents' age",
  homeInterest: "Home loan interest, self-occupied house (₹)",
  npsOwn: "Own NPS u/s 80CCD(1B) (₹)",
  npsEmployer: "Employer NPS u/s 80CCD(2) (₹)",
  e80: "Education loan interest, 80E (₹)",
  noStd: "Not salaried",
  nonResident: "Non-resident",
  name: "Your name (for the employer letter)",
  employer: "Employer / company name",
  empId: "Employee ID",
} as const;
export type TaxFormKey = keyof typeof TAX_FORM;
export const AGE_OPTIONS = ["Below 60", "60 to 79", "80 and above"];
export const PARENTS_AGE_OPTIONS = ["Below 60", "60 or above"];

/** The numeric fields a form or a document reading can fill. */
export const TAX_AMOUNT_KEYS = ["salary", "other", "hra", "c80", "d80", "d80Parents", "homeInterest", "npsOwn", "npsEmployer", "e80"] as const;

// Match "FY 2025-26" (or a bare "2025-26"), never the AY inside another year's label.
const fyFrom = (v: string): FyId | undefined =>
  (Object.keys(TAX_YEARS) as FyId[]).find((id) => v === TAX_YEARS[id].label || v.trim() === id || new RegExp(`FY\\s*${id}`, "i").test(v));
const ageFrom = (v: string): AgeBand => (/80/.test(v) ? "80plus" : /^\s*60\s*(to|-|–)\s*79/i.test(v) || v === "60to79" ? "60to79" : "below60");

/** Reads the form, whether it arrives keyed by field key (API) or by field label (the app). */
export function readTaxForm(inputs: Record<string, unknown> | undefined): {
  values: Partial<Record<TaxFormKey, string>>;
  entered: boolean;
  /** Amount fields holding a negative or non-numeric value. */
  invalid: TaxFormKey[];
} {
  const values: Partial<Record<TaxFormKey, string>> = {};
  for (const [key, label] of Object.entries(TAX_FORM) as [TaxFormKey, string][]) {
    const v = inputs?.[key] ?? inputs?.[label];
    if (v !== undefined && v !== null && String(v).trim()) values[key] = String(v).trim();
  }
  const invalid = TAX_AMOUNT_KEYS.filter((k) => parseAmount(values[k]) === null);
  return { values, entered: TAX_AMOUNT_KEYS.some((k) => amount(values[k]) > 0), invalid };
}

/** Why an amount field is invalid, in words, or null if it is fine (blank is fine). */
export function amountError(v: unknown): string | null {
  if (parseAmount(v) !== null) return null;
  return /^\s*-/.test(String(v)) ? "Can't be negative." : "Enter a number, like 50000 or 50000.50.";
}

export function taxInputFromForm(values: Partial<Record<TaxFormKey, string>>): TaxInput {
  return {
    fy: fyFrom(values.fy ?? ""),
    age: ageFrom(values.age ?? ""),
    salary: amount(values.salary),
    otherIncome: amount(values.other),
    hraExemption: amount(values.hra),
    c80: amount(values.c80),
    d80Self: amount(values.d80),
    d80Parents: amount(values.d80Parents),
    parentsSenior: /60 or above/i.test(values.parentsAge ?? ""),
    homeLoanInterest: amount(values.homeInterest),
    npsOwn: amount(values.npsOwn),
    npsEmployer: amount(values.npsEmployer),
    e80: amount(values.e80),
    noStandardDeduction: !!values.noStd && !/^(no|false|0)$/i.test(values.noStd),
    resident: !(values.nonResident && !/^(no|false|0)$/i.test(values.nonResident)),
  };
}

/** Who the employer letter is from, as typed in the form. */
export const letterPartyFromForm = (values: Partial<Record<TaxFormKey, string>>): LetterParty => ({
  name: values.name,
  employer: values.employer,
  employeeId: values.empId,
});

/**
 * Exempt HRA under section 10(13A) and rule 2A, for the whole year: the least of the HRA received,
 * rent paid minus 10% of salary, and 50% (metro) or 40% (other cities) of salary, where salary is
 * basic + DA. Never below zero.
 */
export function hraExemption(i: { basicDa: number; hraReceived: number; rentPaid: number; metro: boolean }) {
  const basicDa = amount(i.basicDa);
  const received = amount(i.hraReceived);
  const rentOver = Math.max(0, r2(amount(i.rentPaid) - basicDa * 0.1));
  const share = r2(basicDa * (i.metro ? 0.5 : 0.4));
  const exempt = Math.max(0, Math.min(received, rentOver, share));
  return { exempt: r2(exempt), received, rentOver, share, taxable: r2(received - exempt) };
}

/** Live hints for the form: where an entered amount goes over what the calculation will allow. */
export function taxCapHints(values: Partial<Record<TaxFormKey, string>>): Partial<Record<TaxFormKey, string>> {
  const fy = TAX_YEARS[fyFrom(values.fy ?? "") ?? DEFAULT_FY];
  const c = fy.caps;
  const i = taxInputFromForm(values);
  const senior = i.age !== "below60";
  const out: Partial<Record<TaxFormKey, string>> = {};
  if ((i.c80 ?? 0) > c.c80) out.c80 = `Capped at ${inr(c.c80)} in the calculation.`;
  if ((i.homeLoanInterest ?? 0) > c.homeLoanInterest) out.homeInterest = `Self-occupied cap is ${inr(c.homeLoanInterest)}.`;
  if ((i.npsOwn ?? 0) > c.ccd1b) out.npsOwn = `${inr(c.ccd1b)} counts under 80CCD(1B); the rest joins the ${inr(c.c80)} 80C limit.`;
  const selfCap = senior ? c.d80SelfSenior : c.d80Self;
  if ((i.d80Self ?? 0) > selfCap) out.d80 = `Capped at ${inr(selfCap)} for ${senior ? "a senior citizen" : "your age"}.`;
  const parentCap = i.parentsSenior ? c.d80ParentsSenior : c.d80Parents;
  if ((i.d80Parents ?? 0) > parentCap) out.d80Parents = `Capped at ${inr(parentCap)}${i.parentsSenior ? " for senior-citizen parents" : " (₹50,000 if a parent is 60 or above)"}.`;
  if ((i.salary ?? 0) > 0 && (i.npsEmployer ?? 0) > (i.salary ?? 0) * c.employerNpsOld) {
    out.npsEmployer = `Above 10% of salary: the old regime allows up to 10% and the new up to 14% of basic + DA.`;
  }
  if ((i.hraExemption ?? 0) > (i.salary ?? 0)) out.hra = "More than your salary: only up to your salary counts.";
  return out;
}

/** The standard deduction each regime will apply, for the read-only badge. */
export function standardDeductionFor(values: Partial<Record<TaxFormKey, string>>) {
  const fy = TAX_YEARS[fyFrom(values.fy ?? "") ?? DEFAULT_FY];
  const i = taxInputFromForm(values);
  const salary = i.salary ?? 0;
  if (!salary || i.noStandardDeduction) return null;
  return { old: Math.min(fy.standardDeduction.old, salary), new: Math.min(fy.standardDeduction.new, salary) };
}

// ---------- Formatting: deterministic Markdown for the report and the live preview ----------

const INR = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const INR2 = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
/** ₹ with Indian digit grouping, whole rupees. */
export const inr = (n: number) => `₹${INR.format(Math.round(n))}`;
/** ₹ to the paisa, for lines before the statutory rounding. */
const inrExact = (n: number) => `₹${INR2.format(n)}`;
const pct = (r: number) => `${Math.round(r * 1000) / 10}%`;

function slabLabel(s: SlabRow) {
  return s.to === null ? `Above ${inr(s.from)}` : `${inr(s.from === 0 ? 0 : s.from + 1)} – ${inr(s.to)}`;
}

export const REGIME_NAME: Record<Regime, string> = { new: "New regime", old: "Old regime" };

/** Income-tax Act, 2025 section for each 1961 Act section the report cites (as published with the new Act). */
export const SECTION_2025: Record<string, string> = {
  "115BAC": "202",
  "16(ia)": "19",
  "87A": "156",
  "80C": "123",
  "80D": "126",
  "80CCD(1B)": "124",
  "80CCD(2)": "124",
};
/** "Sec 156 / 87A" for a year under the 2025 Act, "Sec 87A" under the 1961 Act. */
export const sec = (fy: { act: "1961" | "2025" }, s1961: string) =>
  fy.act === "2025" && SECTION_2025[s1961] ? `Sec ${SECTION_2025[s1961]} / ${s1961}` : `Sec ${s1961}`;
/** What the employer's annual salary TDS certificate is called that year. */
export const form16Name = (fy: { act: "1961" | "2025" }) => (fy.act === "2025" ? "Form 130 (Form 16)" : "Form 16");
export const REGIME_TITLE: Record<Regime, string> = { new: "New Tax Regime", old: "Old Tax Regime" };

/** The one-line verdict shown at the top of the live preview and the report. */
export function verdict(c: TaxComparison): { same: boolean; headline: string; rates: string } {
  const rates = `Effective tax rate: Old Regime ${c.old.effectiveRate}% · New Regime ${c.new.effectiveRate}%`;
  if (c.savings === 0 && c.new.totalTax === 0) return { same: true, headline: "₹0 tax under both regimes (Tie)", rates };
  if (c.savings === 0) return { same: true, headline: "Both regimes result in identical tax", rates };
  return { same: false, headline: `Recommended: ${REGIME_TITLE[c.recommended]} — You save ${inr(c.savings)}/year`, rates };
}

const minus = (n: number) => (n > 0 ? `−${inrExact(n)}` : "₹0");

/** Deductions by section across both regimes, for the detail table. */
const DETAIL: { section: string; label: string }[] = [
  { section: "10(13A)", label: "HRA exemption" },
  { section: "24(b)", label: "Home loan interest, self-occupied" },
  { section: "80C", label: "80C investments" },
  { section: "80CCD(1B)", label: "Own NPS" },
  { section: "80D", label: "Health insurance" },
  { section: "80CCD(2)", label: "Employer NPS" },
  { section: "80E", label: "Education loan interest" },
];

function detailTable(c: TaxComparison, winner: Regime | null): string {
  const cite = (s: string) => sec(c.fy, s);
  const cell = (r: RegimeResult, section: string) => {
    const ls = r.lines.filter((l) => l.section === section);
    const allowed = r2(ls.reduce((n, l) => n + l.allowed, 0));
    if (allowed > 0) return minus(allowed);
    return ls.some((l) => l.claimed > 0 && l.note === "Not allowed in the new regime") ? "Not allowed" : "₹0";
  };
  const rows = DETAIL.filter((d) => [...c.old.lines, ...c.new.lines].some((l) => l.section === d.section && l.claimed > 0)).map((d) => {
    const notes = [...new Set(c.old.lines.filter((l) => l.section === d.section && l.note && l.allowed < l.claimed && l.note !== "Not allowed in the new regime").map((l) => l.note!.toLowerCase()))];
    return `| ${d.label} (${cite(d.section)})${notes.length ? `, ${notes.join("; ")}` : ""} | ${cell(c.old, d.section)} | ${cell(c.new, d.section)} |`;
  });
  if (!rows.length) return "";
  return [
    "### Other deductions in detail",
    [`| Deduction | ${head("old", winner)} | ${head("new", winner)} |`, "| --- | ---: | ---: |", ...rows, `| **Total other deductions** | **${minus(c.old.otherDeductions)}** | **${minus(c.new.otherDeductions)}** |`].join("\n"),
  ].join("\n\n");
}

const head = (r: Regime, winner: Regime | null) => `${r === "old" ? "Old Regime" : "New Regime"}${winner === r ? " ✓" : ""}`;

function slabTable(r: RegimeResult, title: string): string {
  const rows = r.slabs.map((s) => `| ${slabLabel(s)} | ${pct(s.rate)} | ${inr(s.amount)} | ${inrExact(s.tax)} |`);
  return [`**${title}**`, ["| Slab | Rate | Income in slab | Tax |", "| --- | ---: | ---: | ---: |", ...rows, `| **Total slab tax** | | | **${inrExact(r.baseTax)}** |`].join("\n")].join("\n\n");
}

/** The single side-by-side table. Every row is always shown, ₹0 included, so the sums can be checked. */
export function comparisonTable(c: TaxComparison): string {
  const winner = c.savings > 0 ? c.recommended : null;
  const o = c.old;
  const n = c.new;
  const row = (label: string, a: string, b: string) => `| ${label} | ${a} | ${b} |`;
  const both = (f: (r: RegimeResult) => string) => [f(o), f(n)] as const;
  const surcharge = (r: RegimeResult) => (r.surchargeBeforeRelief > 0 ? `${inrExact(r.surchargeBeforeRelief)} (${pct(r.surchargeRate)})` : "₹0");
  const total = (r: Regime) => `**${inr(c[r].totalTax)}**`;
  const rows = [
    `| Line item | ${head("old", winner)} | ${head("new", winner)} |`,
    "| --- | ---: | ---: |",
    row("Gross income", ...both((r) => inr(r.grossIncome))),
    row(`Standard deduction (${sec(c.fy, "16(ia)")})`, ...both((r) => minus(r.standardDeduction))),
    row("Other deductions (80C, HRA, 80D, 24(b), NPS)", ...both((r) => minus(r.otherDeductions))),
    row("Net taxable income (rounded u/s 288A)", ...both((r) => inr(r.taxableIncome))),
    row("Base slab tax (slab by slab below)", ...both((r) => inrExact(r.baseTax))),
    row(`Rebate (${sec(c.fy, "87A")})`, ...both((r) => minus(r.rebate87A))),
    ...(o.marginalRelief87A > 0 || n.marginalRelief87A > 0 ? [row("Marginal relief on the rebate", ...both((r) => minus(r.marginalRelief87A)))] : []),
    row("Surcharge", ...both(surcharge)),
    ...(o.surchargeMarginalRelief > 0 || n.surchargeMarginalRelief > 0 ? [row("Marginal relief on surcharge", ...both((r) => minus(r.surchargeMarginalRelief)))] : []),
    row("Health & education cess (4%)", ...both((r) => inrExact(r.cess))),
    row("**Total tax payable (rounded u/s 288B)**", total("old"), total("new")),
  ];
  return rows.join("\n");
}

/** The calculated sections of the report, in Markdown. Every number in them comes from `c`. */
export function renderCalculation(c: TaxComparison): string {
  const v = verdict(c);
  const winner = c.savings > 0 ? c.recommended : null;
  const breakEvenText =
    c.recommended === "old" || c.savings === 0
      ? "The old regime already costs no more than the new one with your deductions."
      : `The old regime would need **${inr(c.breakEvenExtraDeductions)}** more in allowed deductions (beyond what you entered) to cost no more than the new regime's **${inr(c.new.totalTax)}**.`;
  const headroom = c.headroom.length
    ? ["| Unused limit | Room left | Old-regime tax saved if used |", "| --- | ---: | ---: |", ...c.headroom.map((h) => `| ${h.label} (${sec(c.fy, h.section)}) | ${inr(h.unused)} | ${inr(h.oldTaxSaving)} |`)].join("\n")
    : "";
  return [
    `# Income tax: old vs new regime, ${c.fy.reportLabel}`,
    `> **${v.headline}**  \n> ${v.rates} · Total tax: Old Regime ${inr(c.old.totalTax)} · New Regime ${inr(c.new.totalTax)}`,
    `## Side-by-side comparison`,
    comparisonTable(c),
    `*Before rounding: net taxable income Old Regime ${inrExact(c.old.taxableIncomeExact)}, New Regime ${inrExact(c.new.taxableIncomeExact)}; total tax Old Regime ${inrExact(c.old.totalBeforeRounding)}, New Regime ${inrExact(c.new.totalBeforeRounding)}. Worked out exactly from your numbers for ${c.fy.reportLabel}, as ${c.input.resident ? "a resident" : "a non-resident"} individual (${ageLabel(c.input.age)}). ${c.fy.note} Confirm on ${c.fy.source}.*`,
    detailTable(c, winner),
    `### Slab-by-slab breakdown`,
    slabTable(c.old, c.input.resident ? `Old Regime (age ${ageLabel(c.input.age)})` : "Old Regime (non-resident)"),
    slabTable(c.new, "New Regime"),
    `## Break-even: deductions needed for the old regime to win`,
    breakEvenText,
    headroom,
    c.notes.length ? c.notes.map((n) => `- ${n}`).join("\n") : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** Who the declaration letter is from. Free text from the form, made safe to put in Markdown. */
export interface LetterParty {
  name?: string;
  employer?: string;
  employeeId?: string;
}
const cleanText = (v: string | undefined) => (v ?? "").replace(/[[\]{}|#>*_`₹\\\r\n]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
const BLANK = "……………………………";

/** A ready-to-sign letter telling the employer which regime to use for TDS on salary. Written in code. */
export function renderDeclarationLetter(c: TaxComparison, who: LetterParty): string {
  const name = cleanText(who.name) || BLANK;
  const employer = cleanText(who.employer) || BLANK;
  const id = cleanText(who.employeeId);
  const regime = c.recommended === "old" && c.savings > 0 ? "old" : "new";
  const fy = c.fy.short;
  const body =
    regime === "new"
      ? `For ${c.fy.reportLabel}, I choose the **new tax regime** (the default regime, ${sec(c.fy, "115BAC")}) for the deduction of tax at source (TDS) from my salary. Please do not apply old-regime deductions for me this year.`
      : `For ${c.fy.reportLabel}, I choose the **old tax regime** for the deduction of tax at source (TDS) from my salary. I will submit proof of the deductions I claim (rent receipts for HRA, 80C and 80D receipts, the home loan interest certificate and NPS statements) by the date you set.`;
  return [
    `## Declaration letter for your employer`,
    `To  \nThe HR / Payroll Department  \n${employer}`,
    `**Subject: Choice of tax regime for TDS on salary, ${fy}**`,
    `I, ${name}${id ? ` (Employee ID ${id})` : ""}, write to inform you of my choice of tax regime.`,
    body,
    "I understand this choice is for TDS during the year, and that as a salaried individual I can make my final choice when I file my income tax return.",
    `Name: ${name}  \nPAN: ${BLANK}  \nSignature: ${BLANK}  \nDate: ${BLANK}`,
  ].join("\n\n");
}

export const ageLabel = (a: AgeBand) => (a === "below60" ? "below 60" : a === "60to79" ? "60 to 79" : "80 and above");

/** Every rupee figure the report may mention: computed results, entered amounts and the year's rules. */
export function verifiedAmounts(c: TaxComparison): number[] {
  const out = new Set<number>();
  const push = (v: unknown) => {
    if (typeof v === "number" && Number.isFinite(v) && v > 0) {
      out.add(r2(v));
      out.add(Math.round(v));
    }
  };
  const walk = (v: unknown) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
    else push(v);
  };
  walk({ new: c.new, old: c.old, input: c.input, savings: c.savings, breakEven: c.breakEvenExtraDeductions, headroom: c.headroom });
  const rules = TAX_YEARS[c.fy.id];
  walk({ ...rules, newSlabs: rules.newSlabs.map((s) => s.upTo), oldSlabs: Object.values(rules.oldSlabs).flat().map((s) => s.upTo) });
  // Slab starts as people write them ("₹4,00,001"), and the ₹7.5 lakh employer retirement contribution limit.
  for (const s of [...rules.newSlabs, ...Object.values(rules.oldSlabs).flat()]) if (s.upTo) push(s.upTo + 1);
  push(7.5 * L);
  // Per-section sums shown in the deductions detail table (80D self + parents, 80C incl. own NPS).
  for (const r of [c.old, c.new]) {
    const bySection = new Map<string, number>();
    for (const l of r.lines) if (l.section) bySection.set(l.section, (bySection.get(l.section) ?? 0) + l.allowed);
    bySection.forEach(push);
  }
  return [...out];
}

/** The compact facts the commentary model is allowed to use. */
export function commentaryFacts(c: TaxComparison) {
  const brief = (r: RegimeResult) => ({
    taxableIncome: r.taxableIncome,
    totalTax: r.totalTax,
    effectiveRatePercent: r.effectiveRate,
    deductionsAllowed: r.lines.filter((l) => l.allowed > 0).map((l) => ({ item: l.label, section: l.section ? sec(c.fy, l.section) : undefined, amount: l.allowed })),
    notAllowed: r.lines.filter((l) => l.allowed === 0 && l.claimed > 0).map((l) => l.label),
    rebate87A: r.rebate87A,
    surcharge: r.surcharge,
    cess: r.cess,
  });
  return {
    financialYear: c.fy.reportLabel,
    act: c.fy.act === "2025" ? "Income-tax Act, 2025 (cite as: 2025 section / 1961 equivalent)" : "Income-tax Act, 1961",
    sectionCitations: Object.fromEntries(["115BAC", "16(ia)", "87A", "80C", "80D", "80CCD(1B)", "80CCD(2)", "10(13A)", "24(b)", "80E"].map((x) => [x, sec(c.fy, x)])),
    salaryCertificate: form16Name(c.fy),
    age: ageLabel(c.input.age),
    residentialStatus: c.input.resident ? "Resident" : "Non-resident",
    salaried: c.input.salary > 0 && !c.input.noStandardDeduction,
    standardDeductionApplied: { oldRegime: c.old.standardDeduction, newRegime: c.new.standardDeduction },
    grossIncome: c.new.grossIncome,
    newRegime: brief(c.new),
    oldRegime: brief(c.old),
    recommended: c.savings === 0 ? "Either (identical tax)" : REGIME_TITLE[c.recommended],
    verdict: verdict(c).headline,
    savings: c.savings,
    oldRegimeExtraDeductionsToBreakEven: c.breakEvenExtraDeductions,
    unusedOldRegimeLimits: c.headroom.map((h) => ({ ...h, section: sec(c.fy, h.section) })),
    notes: c.notes,
  };
}

/**
 * Reads the final totals and the verdict back out of a finished report and compares them with the
 * engine's result. Returns what does not match (empty when the report agrees with `c`).
 */
export function reportMismatches(md: string, c: TaxComparison): string[] {
  const problems: string[] = [];
  const money = (t: string) => Number(t.replace(/[^\d.]/g, ""));
  const totalRow = md.split("\n").find((l) => /^\|\s*\*\*Total tax payable/.test(l));
  const cells = totalRow?.split("|").map((x) => x.trim()).filter(Boolean) ?? [];
  if (cells.length < 3) problems.push("final tax row missing");
  else {
    if (money(cells[1]) !== c.old.totalTax) problems.push(`old regime total ${cells[1]} ≠ ${inr(c.old.totalTax)}`);
    if (money(cells[2]) !== c.new.totalTax) problems.push(`new regime total ${cells[2]} ≠ ${inr(c.new.totalTax)}`);
  }
  const v = verdict(c).headline;
  const first = md.split("\n").find((l) => l.startsWith(">"));
  if (!first?.includes(v)) problems.push(`verdict is not "${v}"`);
  // Every figure is a number, and only the selected year is named.
  if (/\bNaN\b|Infinity|undefined/.test(md)) problems.push("a figure is not a number");
  if (![c.old.totalTax, c.new.totalTax, c.savings].every(Number.isFinite)) problems.push("totals are not finite");
  for (const other of Object.values(TAX_YEARS).filter((y) => y.id !== c.fy.id)) {
    const mention = new RegExp(`(FY|Tax Year)\\s*${other.id}|AY\\s*${other.ay}`, "i").exec(md);
    if (mention) problems.push(`mentions another year (${mention[0]})`);
  }
  if (/no standard deduction (was |has been )?entered|standard deduction (was |is )?not entered/i.test(md)) problems.push("says no standard deduction was entered");
  // Nothing anywhere may recommend the other regime.
  const other = c.savings === 0 ? null : c.recommended === "new" ? "old" : "new";
  if (other && new RegExp(`recommend\\w*[:\\s]+(the\\s+)?${other}\\s+(tax\\s+)?regime`, "i").test(md)) problems.push(`report recommends the ${other} regime`);
  return problems;
}

/** Salary typed as an explicit 0 with no other income: a real answer (₹0 under both), not an empty form. */
export function explicitZeroIncome(values: Partial<Record<TaxFormKey, string>>): boolean {
  const typed = (values.salary ?? "").trim();
  return typed !== "" && parseAmount(typed) === 0 && (parseAmount(values.other ?? "") ?? 1) === 0;
}

/**
 * The WhatsApp message for a finished report: verdict, both totals, savings and the key deductions,
 * read from the report's own code-rendered sections (so it also works for a report reopened from history).
 * Null when `md` is not one of these reports.
 */
export function taxWhatsAppSummary(md: string): string | null {
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  const title = lines.find((l) => l.startsWith("# Income tax: old vs new regime, "));
  const headline = lines.find((l) => l.startsWith("> **"))?.replace(/^>\s*\*\*|\*\*\s*$/g, "").trim();
  const row = (start: RegExp) => {
    const l = lines.find((x) => start.test(x));
    return l ? l.split("|").map((c) => c.replace(/\*\*/g, "").trim()).filter(Boolean) : null;
  };
  const total = row(/^\|\s*\*\*Total tax payable/);
  if (!title || !headline || !total || total.length < 3) return null;
  const year = title.replace("# Income tax: old vs new regime, ", "");
  const std = row(/^\|\s*Standard deduction/);
  const saves = /You save (₹[\d,]+)\/year/.exec(headline)?.[1] ?? "₹0";
  // Deductions actually allowed in the old regime, from the detail table.
  const start = lines.findIndex((l) => l.startsWith("| Deduction |"));
  const detail: string[] = [];
  for (let i = start + 2; start >= 0 && i < lines.length && lines[i].startsWith("|"); i++) {
    const cells = lines[i].split("|").map((c) => c.replace(/\*\*/g, "").trim()).filter(Boolean);
    if (/^Total/.test(cells[0]) || !/₹[1-9]/.test(cells[1] ?? "")) continue;
    detail.push(`• ${cells[0].replace(/,\s.*$/, "")}: ${cells[1].replace("−", "")}`);
  }
  return [
    "*Income tax: Old vs New regime*",
    year,
    "",
    `*${headline}*`,
    "",
    `Old Regime tax: ${total[1]}`,
    `New Regime tax: ${total[2]}`,
    `Annual savings: ${saves}`,
    ...(std && std.length >= 3 ? ["", `Standard deduction: ${std[1].replace("−", "")} (Old) / ${std[2].replace("−", "")} (New)`] : []),
    ...(detail.length ? ["", "*Key deductions (Old Regime)*", ...detail] : []),
    "",
    "Worked out exactly from your numbers. Made with ezyourlife.com",
  ].join("\n");
}
