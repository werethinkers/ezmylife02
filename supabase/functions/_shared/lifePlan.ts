// Financial Life Planner: each goal's future cost and monthly SIP, the retirement corpus and the loan EMI check,
// worked out in code. Dev-site bug report, batch 5 (Dec 29 2026, F098): the plan used two different retirement
// expense figures, gave a retirement SIP with no working, grew an education goal over too few years, never said
// the SIPs added up to more than the family's surplus, and took a ₹28,000 EMI for a ₹38 lakh, 16-year loan at
// 8.6% (about ₹36,500) without a word. The figures go into the prompt as facts.
import { FIXED, emi, inr, rupeeList, rupees, sipFor } from "./planMoney.ts";

export const LIFE_PLAN_APP = "financial-life-planner";

const FIELD = {
  age: "Your age",
  income: "Take-home income per month (₹)",
  expenses: "Household spending per month (₹)",
  emis: "EMIs per month (₹)",
  emergency: "Emergency savings now (₹)",
  assets: "What you own: FDs, PF, PPF, mutual funds, shares, gold, property",
  loans: "Loans: type, balance, rate",
  family: "Family",
  insurance: "Insurance: life cover, health cover",
  goals: "Goals with year and today's cost",
} as const;

export const ASSUMED = { education: 8, general: 6, retirementSpend: 6, longReturn: 10, midReturn: 8, shortReturn: 6, pfReturn: 8, retireYears: 25, retireAge: 60 } as const;

/** Return assumed by time left: conservative, and lower as the goal gets closer. */
export const returnFor = (years: number) => (years >= 7 ? ASSUMED.longReturn : years >= 3 ? ASSUMED.midReturn : ASSUMED.shortReturn);

/** "35–44" -> 40 (the middle, said as an assumption); "65 and over" -> 67; "Under 25" -> 23. */
export function ageOf(v: string): number | null {
  const r = v.match(/(\d+)\s*[–-]\s*(\d+)/);
  if (r) return Math.round((+r[1] + +r[2]) / 2);
  if (/under\s*(\d+)/i.test(v)) return +(v.match(/\d+/)![0]) - 2;
  if (/(\d+)\s*and over/i.test(v)) return +(v.match(/\d+/)![0]) + 2;
  const n = v.match(/\d+/);
  return n ? +n[0] : null;
}

export interface GoalRow { name: string; year: number; years: number; today: number; inflation: number; future: number; ret: number; sip: number; /** Months left to save for a goal due this year (it is kept out of the monthly SIPs); null for later goals. */ monthsLeft: number | null }

/** "Elder child's engineering 2035 ₹20 lakh today" -> a goal; lines with no year or amount are skipped. */
export function readGoals(text: string, thisYear: number, monthsLeftThisYear = 12): GoalRow[] {
  const out: GoalRow[] = [];
  for (const raw of text.split(/\n|;/)) {
    const line = raw.trim();
    if (!line || /retire/i.test(line)) continue;
    const y = line.match(/\b(20\d{2})\b/);
    const amount = rupeeList(line.replace(/\b20\d{2}\b/g, " "))[0];
    if (!y || !amount) continue;
    const year = +y[1];
    const years = Math.max(0, year - thisYear);
    const inflation = /college|school|education|engineering|degree|mba|medical|study|studies|course/i.test(line) ? ASSUMED.education : ASSUMED.general;
    const future = amount * Math.pow(1 + inflation / 100, years);
    const ret = returnFor(years);
    out.push({ name: line.replace(/\b20\d{2}\b.*$/, "").replace(/[:,–-]\s*$/, "").trim() || line, year, years, today: amount, inflation, future, ret, sip: years ? sipFor(future, ret, years * 12) : 0, monthsLeft: years ? null : Math.max(1, year < thisYear ? 1 : monthsLeftThisYear) });
  }
  return out;
}

export interface Retirement { age: number; retireAge: number; years: number; monthlyToday: number; monthlyThen: number; corpus: number; pfToday: number; pfThen: number; gap: number; sip: number }

export function retirement(goals: string, ageField: string, assets: string): Retirement | null {
  const line = goals.split(/\n|;/).find((l) => /retire/i.test(l));
  if (!line) return null;
  const at = line.match(/retire\w*\s*(?:at|by)?\s*(\d{2})\b/i);
  const age = ageOf(ageField);
  const monthlyToday = rupeeList(line.replace(/retire\w*\s*(?:at|by)?\s*\d{2}\b/i, " "))[0];
  if (!at || !age || !monthlyToday) return null;
  const retireAge = +at[1];
  const years = Math.max(1, retireAge - age);
  const monthlyThen = monthlyToday * Math.pow(1 + ASSUMED.retirementSpend / 100, years);
  const corpus = monthlyThen * 12 * ASSUMED.retireYears;
  // EPF, PPF and NPS already saved count for retirement, grown at the PF rate.
  const pfToday = [...assets.matchAll(/\b(E?PF|PPF|NPS)\b[^,;\n]*/gi)].reduce((s, m) => s + (rupeeList(m[0])[0] ?? 0), 0);
  const pfThen = pfToday * Math.pow(1 + ASSUMED.pfReturn / 100, years);
  const gap = Math.max(0, corpus - pfThen);
  return { age, retireAge, years, monthlyToday, monthlyThen, corpus, pfToday, pfThen, gap, sip: sipFor(gap, returnFor(years), years * 12) };
}

/** "Employer health cover ₹5 lakh, term plan ₹50 lakh" -> the life and health cover in rupees; null where none is written. */
export function readCover(text: string): { life: number | null; health: number | null } {
  const out: { life: number | null; health: number | null } = { life: null, health: null };
  let kind: "life" | "health" | null = null;
  for (const part of text.split(/[;\n+]|,(?!\d)|\s+(?:and|aur)\s+/i)) {
    if (/health|medical|mediclaim|hospital|floater|top-?up/i.test(part)) kind = "health";
    else if (/\bterm\b|life|\blic\b|endowment|\bulip\b/i.test(part)) kind = "life";
    else if (/premium/i.test(part)) continue;
    const amount = Math.max(0, ...rupeeList(part));
    if (kind && amount) out[kind] = (out[kind] ?? 0) + amount;
  }
  return out;
}

export interface LifeCover { yearly: number; years: number; retireAge: number; assumedAge: boolean; need: number; life: number; lifeGiven: boolean; health: number | null; gap: number }

/** Life cover by income replacement: take-home for every working year left. null when income or age is missing. */
export function lifeCover(inputs: Record<string, unknown> | undefined): LifeCover | null {
  const income = rupees(inputs?.[FIELD.income]);
  const age = ageOf(String(inputs?.[FIELD.age] ?? ""));
  if (!income || !age) return null;
  const at = String(inputs?.[FIELD.goals] ?? "").match(/retire\w*\s*(?:at|by)?\s*(\d{2})\b/i);
  const retireAge = at ? +at[1] : ASSUMED.retireAge;
  const years = Math.max(0, retireAge - age);
  const cover = readCover(String(inputs?.[FIELD.insurance] ?? ""));
  const need = income * 12 * years;
  const life = cover.life ?? 0;
  return { yearly: income * 12, years, retireAge, assumedAge: !at, need, life, lifeGiven: cover.life !== null, health: cover.health, gap: Math.max(0, need - life) };
}

/** "Home loan ₹38 lakh at 8.6%, 16 years left" -> the EMI it needs; null when a part is missing. */
export function loanEmi(text: string): { balance: number; rate: number; years: number; emi: number } | null {
  const rate = text.match(/(\d+(?:\.\d+)?)\s*%/);
  const yrs = text.match(/(\d+(?:\.\d+)?)\s*(?:years?|yrs?)/i);
  const balance = rupeeList(text.replace(/\d+(?:\.\d+)?\s*%/, " "))[0];
  if (!rate || !yrs || !balance) return null;
  return { balance, rate: +rate[1], years: +yrs[1], emi: emi(balance, +rate[1], Math.round(+yrs[1] * 12)) };
}

export function lifeFacts(inputs: Record<string, unknown> | undefined, today = new Date()): string {
  const thisYear = today.getUTCFullYear();
  const goalsText = String(inputs?.[FIELD.goals] ?? "");
  const goals = readGoals(goalsText, thisYear, 12 - today.getUTCMonth());
  const dueNow = goals.filter((g) => g.monthsLeft !== null);
  const ret = retirement(goalsText, String(inputs?.[FIELD.age] ?? ""), String(inputs?.[FIELD.assets] ?? ""));
  const income = rupees(inputs?.[FIELD.income]);
  const spend = rupees(inputs?.[FIELD.expenses]) ?? 0;
  const emis = rupees(inputs?.[FIELD.emis]) ?? 0;
  if (!goals.length && !ret && !income) return "";
  const surplus = income ? income - spend - emis : null;
  const loanText = String(inputs?.[FIELD.loans] ?? "");
  const loans = loanText.split(/\n|;/).map(loanEmi).filter((l): l is NonNullable<ReturnType<typeof loanEmi>> => !!l);
  const loanTotal = loans.reduce((s, l) => s + l.emi, 0);
  const totalSip = goals.reduce((s, g) => s + g.sip, 0) + (ret?.sip ?? 0);
  const lines: string[] = [
    `Goal figures, ${FIXED}`,
    `Assumptions (put them in the assumptions table at the top): education costs rise ${ASSUMED.education}% a year, other goals ${ASSUMED.general}%, retirement spending ${ASSUMED.retirementSpend}%; returns ${ASSUMED.longReturn}% for 7+ years, ${ASSUMED.midReturn}% for 3–7 years, ${ASSUMED.shortReturn}% under 3 years; EPF/PPF/NPS grow at ${ASSUMED.pfReturn}%. Years are counted from ${thisYear} to the goal year in full.`,
  ];
  const emergency = rupees(inputs?.[FIELD.emergency]);
  // Retest Dec 29: the net worth table left the emergency savings out.
  if (emergency) lines.push(`Net worth: count the emergency savings of ${inr(emergency)} as an asset (cash) in the net worth table, alongside everything listed under what they own.`);
  if (surplus !== null) lines.push(`Monthly surplus: take-home ${inr(income!)} − spending ${inr(spend)} − EMIs ${inr(emis)} = ${inr(surplus)}.`);
  if (goals.length) {
    lines.push("| Goal | Year | Years | Today's cost | Inflation | Future cost | Return assumed | Monthly SIP needed |\n|---|---|---|---|---|---|---|---|");
    for (const g of goals) lines.push(`| ${g.name} | ${g.year} | ${g.years} | ${inr(g.today)} | ${g.inflation}% | ${inr(g.future)} | ${g.monthsLeft === null ? `${g.ret}% | ${inr(g.sip)}` : `none | ${g.year < thisYear ? "Date has passed: not a SIP" : "Due this year: not a SIP"}`} |`);
    // B7 follow-up (Jan 1 2027): a car due in 2027 was given 0 years and a ₹10,00,000 monthly SIP.
    for (const g of dueNow) lines.push(g.year < thisYear ? `${g.name} is dated ${g.year}, which has passed: say so, ask for the new year, and leave it out of the monthly SIP total.` : `${g.name} is due this year: it is a lump sum of ${inr(g.today)}, not a long-term SIP. Say so and show it on its own line: pay it from money already saved, or put aside ${inr(g.today / g.monthsLeft!)} a month for the ${g.monthsLeft} month${g.monthsLeft === 1 ? "" : "s"} left. It is not part of the monthly SIP total below.`);
    lines.push("Use this table as the Goals table (add the column for money already set aside only where the customer said which money is for which goal). The SIPs are before counting money already set aside.");
  }
  if (ret) {
    lines.push(
      `Retirement (use this one spending figure everywhere): age taken as ${ret.age}${/[–-]/.test(String(inputs?.[FIELD.age] ?? "")) ? " (the middle of the range given; say so)" : ""}, retiring at ${ret.retireAge}, ${ret.years} years away. Spending ${inr(ret.monthlyToday)} a month today = ${inr(ret.monthlyToday)} × 1.${String(ASSUMED.retirementSpend).padStart(2, "0")}^${ret.years} = ${inr(ret.monthlyThen)} a month at retirement. Corpus for ${ASSUMED.retireYears} years of that spending: ${inr(ret.monthlyThen)} × 12 × ${ASSUMED.retireYears} = ${inr(ret.corpus)}.` +
        (ret.pfToday ? ` EPF/PPF/NPS today ${inr(ret.pfToday)} grows to ${inr(ret.pfThen)}, leaving ${inr(ret.gap)} to build.` : "") +
        ` Monthly SIP needed at ${returnFor(ret.years)}%: ${inr(ret.sip)}. Show this working in "Retirement estimate".`,
    );
  }
  if (surplus !== null && totalSip > 0) {
    const over = goals.filter((g) => g.sip > surplus).map((g) => g.name);
    if (ret && ret.sip > surplus) over.push("Retirement");
    lines.push(`All goal SIPs together${dueNow.length ? ` (without ${dueNow.map((g) => g.name).join(", ")}, due this year or earlier)` : ""}: ${inr(totalSip)} a month against a surplus of ${inr(surplus)}.${totalSip > surplus ? ` That is ${inr(totalSip - surplus)} more than the surplus: say so plainly and show which goals to delay, shrink or fund later.` : ""}${over.length ? ` Each of these needs more than the whole surplus on its own: ${over.join(", ")}.` : ""}`);
  }
  // Batch 7 (Dec 31 2026): the insurance check promised the cover needed and the gap but gave neither, and wrote
  // ₹50 lakh of cover as ₹50,000,000.
  const cover = lifeCover(inputs);
  if (cover) {
    const family = String(inputs?.[FIELD.family] ?? "").trim();
    lines.push(
      `Life cover by income replacement (show this in "Insurance check" as a table: cover needed, cover now, gap): take-home ${inr(income!)} × 12 = ${inr(cover.yearly)} a year × ${cover.years} working years left to ${cover.retireAge}${cover.assumedAge ? " (an assumed retirement age; say so)" : ""} = ${inr(cover.need)} needed. Life cover now: ${cover.lifeGiven ? inr(cover.life) : `${inr(0)} (none was listed; ask them to check)`}. Gap: ${inr(cover.gap)}${cover.gap ? "" : ", so the cover is enough by this method"}. Assumption to state: growth on the payout is taken to match rises in income. The EMIs are paid out of this income, so the loans are not added again.` +
        (cover.years === 0 ? " They are at or past retirement, so there is no income left to replace." : "") +
        (!family || /\bsingle\b|unmarried|no dependents?/i.test(family) ? " Say that life cover matters only if someone depends on their income." : ""),
    );
    if (cover.health) lines.push(`Health cover now: ${inr(cover.health)}.`);
  }
  for (const l of loans) {
    lines.push(`Loan check: ${inr(l.balance)} at ${l.rate}% over ${l.years} years needs an EMI of about ${inr(l.emi)}.`);
  }
  if (loans.length && emis && Math.abs(loanTotal - emis) / loanTotal > 0.15) {
    lines.push(`The EMIs given (${inr(emis)} a month) don't match the loans listed (about ${inr(loanTotal)} a month). Point this out and ask them to check the balance, rate, years left or EMI; use their EMI figure in the cash flow.`);
  }
  return lines.join("\n");
}
