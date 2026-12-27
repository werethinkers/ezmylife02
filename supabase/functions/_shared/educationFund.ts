// Child Education Fund Planner: the future cost, what the savings grow to, the gap and the monthly saving
// needed, worked out here in code instead of by the model. Dev-site bug report, Dec 27 2026 (batch 4): for
// ₹18 lakh, 12 years, ₹2 lakh saved and ₹10,000 a month the result said ₹9,436 a month was enough and showed
// a surplus, when about ₹11,700 is needed. The figures go into the prompt as fixed facts, and a result that
// disagrees with them is sent back once to be redone.
// Its only import is a file with no imports of its own, so the tests run it under Node as well as Deno.
import { rupeeAmounts } from "./outputGuard.ts";

export const EDUCATION_FUND_APP = "child-education-fund-planner";

/** The form's labels (scripts/flagship/data/money.mjs); inputs reach the server keyed by them. */
const FIELD = {
  child: "Child's name (optional) and age",
  course: "Likely course",
  todayCost: "Cost of that course today (₹), if known",
  saved: "Saved for this so far (₹)",
  monthly: "Can save per month (₹)",
  school: "Yearly school fees now (₹)",
} as const;

export const EDUCATION_INFLATION = 8;

/** Assumed yearly return: less time left means more of the money in safer, lower-return assets. */
export const assumedReturn = (years: number): number => (years >= 10 ? 12 : years >= 5 ? 10 : 7);

export interface EducationPlan {
  age: number;
  startAge: number;
  years: number;
  inflation: number;
  returns: number;
  /** null when the cost of the course today was left blank. */
  todayCost: number | null;
  saved: number;
  monthly: number;
  schoolFees: number;
  futureCost: number;
  savedGrows: number;
  gap: number;
  /** Monthly saving needed, to the nearest rupee. */
  needed: number;
  /** needed − monthly: above 0 is a shortfall, below 0 a surplus. */
  shortfall: number;
}

const toNumber = (v: unknown): number | null => {
  const t = String(v ?? "").replace(/[₹,\s]|rs\.?|inr/gi, "");
  return /^\d+(\.\d+)?$/.test(t) ? parseFloat(t) : null;
};

/** The child's age in whole years from "Aarav, 6", "6 years", "8 months", "born 2019" or "Class 4".
 *  null when there is no age, or more than one child. */
export function readAge(text: string, thisYear = new Date().getFullYear()): number | null {
  const t = text.toLowerCase();
  const born = t.match(/\b(?:born|dob|date of birth)\b[^\d]*(?:\d{1,2}[-/. ](?:\d{1,2}|[a-z]{3,9})[-/. ])?((?:19|20)\d{2})\b/);
  if (born) {
    const age = thisYear - parseInt(born[1], 10);
    return age >= 0 && age <= 30 ? age : null;
  }
  const cls = t.match(/\b(?:class|std|standard|grade)\s*(\d{1,2})\b/);
  const rest = t.replace(/\b(?:class|std|standard|grade)\s*\d{1,2}\b/g, " ");
  const months = [...rest.matchAll(/(\d{1,2})\s*(?:months?|mths?|mos?)\b/g)];
  const ages = [...rest.replace(/\d{1,2}\s*(?:months?|mths?|mos?)\b/g, " ").matchAll(/\b(\d{1,2})(?:\.\d+)?\b/g)].map((m) => parseInt(m[1], 10));
  if (ages.length === 1) return ages[0] <= 30 ? ages[0] : null;
  if (ages.length > 1) return null;
  if (months.length === 1) return Math.floor(parseInt(months[0][1], 10) / 12);
  // Class 1 is usually age 6.
  return cls ? parseInt(cls[1], 10) + 5 : null;
}

/** Undergraduate courses start at about 18; an MBA or a postgraduate course after a first degree, at about 22. */
export const courseStartAge = (course: string): number => (/\bmba\b|postgrad|master/i.test(course) ? 22 : 18);

interface Need {
  futureCost: number;
  savedGrows: number;
  gap: number;
  needed: number;
}
/** Costs grow yearly at `inflation`, savings yearly at `returns`, and the monthly saving is made at each month's
 *  end and grows at returns ÷ 12 a month. */
export function monthlyNeed(todayCost: number, saved: number, years: number, inflation: number, returns: number): Need {
  const futureCost = todayCost * (1 + inflation / 100) ** years;
  const savedGrows = saved * (1 + returns / 100) ** years;
  const gap = Math.max(0, futureCost - savedGrows);
  const needed = gap / annuity(years, returns);
  return { futureCost, savedGrows, gap, needed };
}
const annuity = (years: number, returns: number) => {
  const r = returns / 1200;
  const n = years * 12;
  return r ? ((1 + r) ** n - 1) / r : n;
};

const pct = (text: string, re: RegExp): number | null => {
  const m = text.match(re);
  const v = m ? parseFloat(m[1] ?? m[2]) : NaN;
  return Number.isFinite(v) && v >= 0 && v <= 30 ? v : null;
};
/** "assume 10% inflation", "returns of 9%": a rate asked for in a change request. */
export const askedInflation = (t: string) => pct(t, /(\d{1,2}(?:\.\d+)?)\s*%[^.\d%]{0,25}\binflation|\binflation\b[^.\d%]{0,25}?(\d{1,2}(?:\.\d+)?)\s*%/i);
export const askedReturn = (t: string) => pct(t, /(\d{1,2}(?:\.\d+)?)\s*%[^.\d%]{0,25}\breturns?\b|\breturns?\b[^.\d%]{0,25}?(\d{1,2}(?:\.\d+)?)\s*%/i);

/** The plan's figures from the form, or null when the age, or the time left, can't be worked out. */
export function educationPlan(inputs: Record<string, unknown> | undefined, instruction = "", thisYear?: number): EducationPlan | null {
  if (!inputs) return null;
  const age = readAge(String(inputs[FIELD.child] ?? ""), thisYear);
  if (age === null) return null;
  const startAge = courseStartAge(String(inputs[FIELD.course] ?? ""));
  const years = startAge - age;
  if (years < 1) return null;
  const inflation = askedInflation(instruction) ?? EDUCATION_INFLATION;
  const returns = askedReturn(instruction) ?? assumedReturn(years);
  const todayCost = toNumber(inputs[FIELD.todayCost]) || null;
  const saved = toNumber(inputs[FIELD.saved]) ?? 0;
  const monthly = toNumber(inputs[FIELD.monthly]) ?? 0;
  const n = monthlyNeed(todayCost ?? 0, saved, years, inflation, returns);
  const needed = Math.round(n.needed);
  return {
    age, startAge, years, inflation, returns, todayCost, saved, monthly,
    schoolFees: toNumber(inputs[FIELD.school]) ?? 0,
    futureCost: Math.round(n.futureCost), savedGrows: Math.round(n.savedGrows), gap: Math.round(n.gap), needed, shortfall: needed - Math.round(monthly),
  };
}

const rs = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const standing = (short: number) => (short > 0 ? `shortfall of ${rs(short)} a month` : short < 0 ? `surplus of ${rs(-short)} a month` : "exactly enough");

/** The figures as lines for the prompt. */
export function educationFacts(p: EducationPlan): string {
  const lines = [
    `Figures worked out by the app for this plan (fixed facts: copy them exactly, show this working, and never work out a different figure for the same thing):`,
    `- Age now ${p.age}; the course starts at about age ${p.startAge}, so there are ${p.years} years left.`,
    `- Assumed: education costs rise ${p.inflation}% a year; savings earn ${p.returns}% a year (a planning assumption, not a promise).`,
  ];
  if (p.todayCost) {
    lines.push(
      `- Future cost: ${rs(p.todayCost)} × (1 + ${p.inflation}%)^${p.years} = ${rs(p.futureCost)}.`,
      `- Money already saved grows to: ${rs(p.saved)} × (1 + ${p.returns}%)^${p.years} = ${rs(p.savedGrows)}.`,
      `- Gap to build: ${rs(p.gap)}.`,
      `- Monthly Saving Needed: ${rs(p.needed)} a month for ${p.years} years (${p.years * 12} months, earning ${p.returns}% ÷ 12 each month).`,
      p.monthly ? `- They can save ${rs(p.monthly)} a month: a ${standing(p.shortfall)}.` : "- They did not say what they can save each month.",
    );
    const alt = (label: string, cost: number, saved: number, infl: number, ret: number) => {
      const a = monthlyNeed(cost, saved, p.years, infl, ret);
      const short = Math.round(a.needed) - Math.round(p.monthly);
      return `  - ${label}: future cost ${rs(a.futureCost)}, needed ${rs(a.needed)} a month${p.monthly ? ` (${standing(short)})` : ""}`;
    };
    lines.push(
      "- What-ifs (use these rows; add one only as a question for the customer to check, without a figure):",
      alt(`Costs rise ${p.inflation + 2}% a year`, p.todayCost, p.saved, p.inflation + 2, p.returns),
      alt(`Savings earn only ${p.returns - 2}% a year`, p.todayCost, p.saved, p.inflation, p.returns - 2),
      alt("A costlier course (1.5 times today's cost, such as a private college)", p.todayCost * 1.5, p.saved, p.inflation, p.returns),
      alt("A much costlier course (3 times today's cost, such as study abroad)", p.todayCost * 3, p.saved, p.inflation, p.returns),
    );
    if (p.monthly) lines.push(`  - Saving ${rs(p.monthly)} a month now and raising it 10% every year: builds ${rs(stepUp(p))} against the ${rs(p.gap)} gap`);
  } else {
    lines.push("- Today's cost was left blank. Show this range (today's cost → future cost → monthly saving needed) and say which kind of college each may fit, as an estimate to check with colleges:");
    for (const cost of [500000, 1000000, 2000000, 3000000, 5000000, 10000000]) {
      const n = monthlyNeed(cost, p.saved, p.years, p.inflation, p.returns);
      lines.push(`  - ${rs(cost)} → ${rs(n.futureCost)} → ${rs(n.needed)} a month${p.monthly ? ` (${standing(Math.round(n.needed) - Math.round(p.monthly))})` : ""}`);
    }
  }
  // School runs to about 18, whatever the course after it.
  const schoolYears = 18 - p.age;
  if (p.schoolFees && schoolYears > 0) {
    const fee = (y: number) => p.schoolFees * (1 + p.inflation / 100) ** y;
    const total = Array.from({ length: schoolYears }, (_, y) => fee(y)).reduce((a, b) => a + b, 0);
    lines.push(
      `- School fees, rising ${p.inflation}% a year: ${Array.from({ length: schoolYears }, (_, y) => `year ${y + 1} ${rs(fee(y))}`).join(", ")}. Total over ${schoolYears} years: ${rs(total)}. Pay these from yearly income, not from the college fund.`,
    );
  }
  return lines.join("\n");
}

/** What the monthly saving builds when it is raised 10% at the end of every year. */
function stepUp(p: EducationPlan): number {
  const r = p.returns / 1200;
  let sum = 0;
  for (let m = 0; m < p.years * 12; m++) sum = sum * (1 + r) + p.monthly * 1.1 ** Math.floor(m / 12);
  return sum;
}

const NEEDED_ROW = /\b(monthly\s+(saving|savings|sip|investment|contribution|amount)s?\s+(needed|required)|(needed|required)\s+(monthly|per month|every month)|(saving|savings|sip)\s+(needed|required)\s+(per|a|each|every)\s+month)\b/i;

/** What in a result disagrees with the plan's figures, as instructions for one rewrite. */
export function educationProblems(md: string, p: EducationPlan): string[] {
  const problems: string[] = [];
  if (/\bpre-?\s?retire(ment|e)?\b/i.test(md)) problems.push('This is a plan for a child\'s education: remove "pre-retirement" and call those years "close to college"');
  if (!p.todayCost) return problems;
  const near = (v: number, want: number, tol = 0) => Math.abs(v - want) <= Math.max(tol, 60, want * 0.01);
  const need = `Monthly Saving Needed is ${rs(p.needed)}`;
  // What-ifs and school fees have monthly figures and shortfalls of their own.
  const own = md.split(/^(?=##\s)/m).filter((s) => !/^##[^\n]*(what[\s-]?if|scenario|school)/i.test(s)).join("\n");
  if (p.needed > 0 && !rupeeAmounts(own).some((a) => near(a.value, p.needed, a.tolerance))) problems.push(`${need}; the result never shows it`);
  if (!rupeeAmounts(own).some((a) => near(a.value, p.futureCost, a.tolerance))) problems.push(`The future cost is ${rs(p.futureCost)}; the result never shows it`);
  for (const line of own.split("\n")) {
    if (/\b(if|instead|at \d+(\.\d+)?%|raise|rais(e|ing) it)\b/i.test(line) && !/^\s*\|/.test(line)) continue;
    const short = `"${line.trim().replace(/\s+/g, " ").slice(0, 100)}"`;
    const m = line.match(NEEDED_ROW);
    if (m) {
      const after = rupeeAmounts(line.slice((m.index ?? 0) + m[0].length))[0];
      if (after && !near(after.value, p.needed, after.tolerance)) problems.push(`${short} is wrong: ${need}`);
    }
    if (!p.monthly) continue;
    const said = (re: RegExp) => {
      const at = line.match(re);
      return at ? rupeeAmounts(line.slice(at.index ?? 0))[0] : undefined;
    };
    const surplus = said(/\b(surplus|extra left|more than (you need|enough))\b/i);
    if (surplus && p.shortfall > 0 && !/\b(no|not a|without)\s+surplus\b/i.test(line) && !/shortfall/i.test(line)) problems.push(`${short} is wrong: saving ${rs(p.monthly)} a month leaves a ${standing(p.shortfall)}, not a surplus`);
    const deficit = said(/\bshortfall\b/i);
    if (deficit && p.shortfall < 0 && !/\bno\s+shortfall\b/i.test(line) && !/surplus/i.test(line)) problems.push(`${short} is wrong: saving ${rs(p.monthly)} a month leaves a ${standing(p.shortfall)}, not a shortfall`);
    if (deficit && p.shortfall > 0 && /month/i.test(line) && !near(deficit.value, p.shortfall, deficit.tolerance) && !near(deficit.value, p.gap, deficit.tolerance)) problems.push(`${short} is wrong: the shortfall is ${rs(p.shortfall)} a month`);
  }
  return [...new Set(problems)].slice(0, 6);
}
