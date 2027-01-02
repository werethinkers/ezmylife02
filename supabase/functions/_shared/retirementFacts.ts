// Retirement Readiness Studio: what the savings grow to, the corpus needed, the gap and the extra SIP, worked out in
// code (dev-site bug report B7-16, Jan 1 2027). The model gave a ₹30,000 SIP twice its value, a ₹7.57 crore corpus
// that did not follow from its own assumptions, and said the money "lasts to 85" beside a gap.
import { rupeeAmounts } from "./outputGuard.ts";
import { FIXED, inr, num, rupeeList, rupees, sipFor } from "./planMoney.ts";

export const RETIREMENT_APP = "retirement-readiness-studio";

const FIELD = {
  age: "Current age",
  retireAge: "Retire at age",
  spend: "Monthly spending today that will continue after retiring (₹)",
  saved: "Retirement savings now (₹)",
  monthly: "Saving towards retirement each month (₹)",
  pension: "Pension or rent expected per month (₹)",
  extra: "Big costs after retiring",
} as const;

/** Assumed rates, in % a year, and the age the money has to last to. */
export const RATES = { inflation: 6, before: 12, after: 8, lifeTo: 85 } as const;

type Inputs = Record<string, unknown> | undefined;
export interface BigCost { name: string; amount: number; yearly: boolean; age: number | null }
interface Form { age: number; retireAge: number; spend: number; saved: number; monthly: number; pension: number; costs: BigCost[] }

/** "Daughter's wedding at 60 (₹15 lakh today), ₹1.5 lakh travel per year" -> one cost at 60 and one every year. */
export function bigCosts(text: string): BigCost[] {
  const out: BigCost[] = [];
  for (const part of text.split(/[;\n]|,(?!\d)|\s+and\s+(?=₹|\d|[a-z]+\s+₹)/i)) {
    const at = part.match(/\b(?:at|age)\s+(?:age\s+)?(\d{2})\b/i);
    const amount = rupeeList(part.replace(/\b(?:at|age)\s+(?:age\s+)?\d{2}\b/gi, " ").replace(/\b20\d{2}\b/g, " "))[0];
    if (!amount) continue;
    const perMonth = /(?:per|a|every|each)\s+month|monthly/i.test(part);
    const yearly = perMonth || /(?:per|a|every|each)\s+year|yearly|annual|\bp\.?a\b/i.test(part);
    const name = part.replace(/[(\s]*(?:₹|rs\.?)?\s?\d[\d,.]*\s*(?:lakhs?|lacs?|crores?|cr|l|k)?\b(?:\s*today)?[)\s]*/gi, " ").replace(/\b(?:at|age|per|a|every|each)\s+(?:year|month|age)?\s*$/i, "").replace(/\bat\s*$/i, "").trim();
    out.push({ name: name || "Big cost", amount: perMonth ? amount * 12 : amount, yearly, age: yearly ? null : at ? +at[1] : null });
  }
  return out;
}

function readForm(inputs: Inputs): Form | null {
  const age = num(inputs?.[FIELD.age]);
  const retireAge = num(inputs?.[FIELD.retireAge]);
  const spend = rupees(inputs?.[FIELD.spend]);
  if (!age || !retireAge || !spend || retireAge < age || retireAge >= RATES.lifeTo) return null;
  return { age, retireAge, spend, saved: rupees(inputs?.[FIELD.saved]) ?? 0, monthly: rupees(inputs?.[FIELD.monthly]) ?? 0, pension: rupees(inputs?.[FIELD.pension]) ?? 0, costs: bigCosts(String(inputs?.[FIELD.extra] ?? "")) };
}

const grow = (ratePct: number, years: number) => Math.pow(1 + ratePct / 100, years);
/** Savings and SIPs compound monthly; each SIP is paid at the month's end. */
const savedThen = (f: Form, months: number) => f.saved * Math.pow(1 + RATES.before / 1200, months);
const sipThen = (monthly: number, months: number) => (monthly * (Math.pow(1 + RATES.before / 1200, months) - 1)) / (RATES.before / 1200);

/** Money taken out at the start of each year from `retireAge` up to the last year before RATES.lifeTo. */
function withdrawals(f: Form, retireAge: number, spend = f.spend): number[] {
  return Array.from({ length: RATES.lifeTo - retireAge }, (_, k) => {
    const at = retireAge + k;
    const up = grow(RATES.inflation, at - f.age);
    // A pension or rent is taken as a fixed amount, so it covers less each year.
    let out = Math.max(0, spend * 12 * up - f.pension * 12);
    for (const c of f.costs) if (c.yearly || Math.max(retireAge, c.age ?? retireAge) === at) out += c.amount * up;
    return out;
  });
}
const corpusFor = (out: number[]) => out.reduce((s, w, k) => s + w / grow(RATES.after, k), 0);
/** The age at which `corpus` runs out; null when it lasts to RATES.lifeTo. */
function runsOut(corpus: number, out: number[], retireAge: number): number | null {
  let left = corpus;
  for (let k = 0; k < out.length; k++) {
    if (left < out[k] - 1) return retireAge + k;
    left = (left - out[k]) * (1 + RATES.after / 100);
  }
  return null;
}

export interface RetirementPlan {
  form: Form;
  months: number;
  savedThen: number;
  sipThen: number;
  projected: number;
  needed: number;
  gap: number;
  extraSip: number;
  lastsTo: number | null;
  laterAge: number | null;
  lessSpend: number;
  out: number[];
}

export function retirementPlan(inputs: Inputs): RetirementPlan | null {
  const form = readForm(inputs);
  if (!form) return null;
  const months = (form.retireAge - form.age) * 12;
  // Rounded first, so the sums shown add up to the rupee.
  const s = Math.round(savedThen(form, months));
  const m = Math.round(sipThen(form.monthly, months));
  const projected = s + m;
  const out = withdrawals(form, form.retireAge);
  const needed = Math.round(corpusFor(out));
  const gap = Math.max(0, needed - projected);
  let laterAge: number | null = null;
  for (let a = form.retireAge + 1; gap && a <= Math.min(75, RATES.lifeTo - 1); a++) {
    const mo = (a - form.age) * 12;
    if (savedThen(form, mo) + sipThen(form.monthly, mo) >= corpusFor(withdrawals(form, a))) { laterAge = a; break; }
  }
  // The monthly spending (in today's money) the projected corpus can carry.
  let lo = 0, hi = form.spend;
  if (gap) for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (corpusFor(withdrawals(form, form.retireAge, mid)) <= projected) lo = mid; else hi = mid; }
  return { form, months, savedThen: s, sipThen: m, projected, needed, gap, extraSip: gap && months ? sipFor(gap, RATES.before, months) : 0, lastsTo: runsOut(projected, out, form.retireAge), laterAge, lessSpend: gap ? Math.floor(lo / 100) * 100 : form.spend, out };
}

export function retirementFacts(inputs: Inputs): string {
  const p = retirementPlan(inputs);
  if (!p) return "";
  const f = p.form;
  const years = p.out.length;
  const up = grow(RATES.inflation, f.retireAge - f.age);
  const sum = (from: number, to: number) => p.out.slice(from, to).reduce((a, b) => a + b, 0);
  const b1 = Math.min(p.projected, sum(0, 3));
  const b2 = Math.min(p.projected - b1, sum(3, 8));
  const part = (c: BigCost) => {
    const at = Math.max(f.retireAge, c.age ?? f.retireAge);
    return c.yearly
      ? `${c.name}: ${inr(c.amount)} a year today = ${inr(c.amount * up)} in the first year of retirement, rising ${RATES.inflation}% a year`
      : `${c.name}: ${inr(c.amount)} today = ${inr(c.amount * grow(RATES.inflation, at - f.age))} at ${at}${c.age === null ? " (no age given, so taken at retirement; say so)" : ""}`;
  };
  return [
    `Retirement figures, ${FIXED}`,
    `Assumptions (put them in the Assumptions table; they are assumptions, not promises): inflation ${RATES.inflation}% a year; return before retiring ${RATES.before}% a year, compounded monthly; return after retiring ${RATES.after}% a year; the money has to last to age ${RATES.lifeTo}, which is ${years} years.`,
    `Savings now: ${inr(f.saved)} × (1 + ${RATES.before}%/12)^${p.months} = ${inr(p.savedThen)} at ${f.retireAge}.`,
    `Monthly saving: ${inr(f.monthly)} a month for ${p.months} months grows to ${inr(p.sipThen)}.`,
    `Where they will reach on the current path: ${inr(p.savedThen)} + ${inr(p.sipThen)} = ${inr(p.projected)}.`,
    `Spending: ${inr(f.spend)} a month today = ${inr(f.spend * up)} a month at ${f.retireAge}${f.pension ? `, less the pension or rent of ${inr(f.pension)} a month (taken as a fixed amount)` : ""}.`,
    ...f.costs.map((c) => `Big cost, already counted in the corpus needed: ${part(c)}.`),
    `Corpus needed at ${f.retireAge}: ${inr(p.needed)}. It is the sum of each year's withdrawal up to ${RATES.lifeTo} (spending${f.costs.length ? " and the big costs above" : ""}), each brought back to age ${f.retireAge} at ${RATES.after}%. First year's withdrawal: ${inr(p.out[0])}.`,
    p.gap
      ? `Gap: ${inr(p.needed)} − ${inr(p.projected)} = ${inr(p.gap)}. They are not on track. Extra monthly saving to close it: ${inr(p.extraSip)}, so ${inr(f.monthly + p.extraSip)} a month in all.`
      : `No gap: the current path is ${inr(p.projected - p.needed)} more than the corpus needed. They are on track; the "Gap" section says so, and "Three ways" becomes three ways to stay on track.`,
    p.gap ? `Three ways to close the gap: (1) save ${inr(p.extraSip)} more a month; (2) ${p.laterAge ? `retire at ${p.laterAge} instead of ${f.retireAge}, keeping the same monthly saving` : `retiring later alone does not close it by 75: say so`}; (3) spend ${inr(p.lessSpend)} a month in today's money instead of ${inr(f.spend)}.` : "",
    p.lastsTo !== null
      ? `How long the money lasts: on the current path it runs out at about age ${p.lastsTo}. It reaches ${RATES.lifeTo} only if the gap is closed: wherever the result says the money lasts to ${RATES.lifeTo}, the same sentence says "if you close the gap".`
      : `How long the money lasts: on the current path it lasts to ${RATES.lifeTo}.`,
    `Withdrawal buckets from the projected ${inr(p.projected)}: years 1–3 in cash and deposits ${inr(b1)}; years 4–8 in debt and hybrid types ${inr(b2)}; the rest, ${inr(p.projected - b1 - b2)}, in growth types for later years.`,
  ].filter(Boolean).join("\n");
}

const LASTS = new RegExp(`\\blast\\w*\\b[^.\\n|]{0,50}\\b${RATES.lifeTo}\\b|\\b(?:till|until|to|beyond|up to)\\s+(?:age\\s+|the age of\\s+)?${RATES.lifeTo}\\b[^.\\n|]{0,40}\\blast`, "i");

export function retirementProblems(md: string, inputs: Inputs): string[] {
  const p = retirementPlan(inputs);
  if (!p) return [];
  const shown = rupeeAmounts(md);
  const has = (n: number) => shown.some((a) => Math.abs(a.value - n) <= Math.max(1, a.tolerance));
  const problems: string[] = [];
  const want: [string, number][] = [["the savings at retirement", p.savedThen], ["the monthly saving at retirement", p.sipThen], ["the projected corpus", p.projected], ["the corpus needed", p.needed]];
  if (p.gap) want.push(["the gap", p.gap], ["the extra monthly saving", p.extraSip]);
  for (const [what, n] of want) if (n > 0 && !has(n)) problems.push(`${what} is ${inr(n)} (worked out in code); the result never shows it: use it and remove any other figure for the same thing`);
  if (p.lastsTo !== null)
    for (const s of md.split(/(?<=[.!?])\s+|\n/))
      if (LASTS.test(s) && !/\bif\b|\bonce\b|\bonly\b|\bnot\b|n['’]t\b|after (?:you )?clos|needs? to|has to|must|assum|short/i.test(s)) {
        problems.push(`"${s.trim().slice(0, 100)}" says the money lasts to ${RATES.lifeTo}, but on the current path it runs out at about ${p.lastsTo}: say that`);
        break;
      }
  return problems;
}
