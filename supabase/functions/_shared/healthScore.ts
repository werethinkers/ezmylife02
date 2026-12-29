// Financial Health Check-up: the six area scores and the total out of 100 worked out in code.
// Dev-site bug report, batch 5 (Dec 29 2026, F097): the area scores added up to 23 out of 60, but the report said
// 45 out of 100 (23 ÷ 60 × 100 = 38). It also counted "None / not needed" life cover as a gap.
// The scores go into the prompt as facts; the model explains them.
import { FIXED, inr, rupees } from "./planMoney.ts";

export const HEALTH_CHECK_APP = "financial-health-check-up";

const FIELD = {
  income: "Take-home per month (₹)",
  save: "Saved or invested per month (₹)",
  emi: "EMIs and card payments per month (₹)",
  emergency: "Emergency fund covers",
  health: "Health insurance",
  life: "Life cover (term)",
  will: "Will and nominations",
  track: "Do you track spending?",
  cardDebt: "Credit card balance carried over?",
} as const;

export interface Area { name: string; score: number; why: string }

const pct = (a: number, b: number) => (b > 0 ? (a / b) * 100 : 0);

export function healthScores(inputs: Record<string, unknown> | undefined): { areas: Area[]; total: number } | null {
  const income = rupees(inputs?.[FIELD.income]);
  if (!income) return null;
  const v = (k: keyof typeof FIELD) => String(inputs?.[FIELD[k]] ?? "");
  const save = rupees(inputs?.[FIELD.save]);
  const emi = rupees(inputs?.[FIELD.emi]) ?? 0;
  const areas: Area[] = [];

  const rate = save === null ? null : pct(save, income);
  const saving = rate === null ? 0 : rate >= 30 ? 10 : rate >= 20 ? 8 : rate >= 10 ? 6 : rate >= 5 ? 4 : rate > 0 ? 2 : 0;
  areas.push({ name: "Saving", score: saving, why: rate === null ? "monthly saving not given" : `saves ${inr(save!)} of ${inr(income)}, ${rate.toFixed(0)}% (30%+ = 10, 20%+ = 8, 10%+ = 6, 5%+ = 4, under 5% = 2)` });

  const load = pct(emi, income);
  let debt = load <= 10 ? 10 : load <= 20 ? 8 : load <= 30 ? 6 : load <= 40 ? 4 : load <= 50 ? 2 : 0;
  const card = v("cardDebt");
  const cardCut = /every/i.test(card) ? 4 : /sometimes/i.test(card) ? 2 : 0;
  debt = Math.max(0, debt - cardCut);
  areas.push({ name: "Debt", score: debt, why: `EMIs and card payments ${inr(emi)}, ${load.toFixed(0)}% of take-home${cardCut ? `; card balance carried over ${card.toLowerCase()} (−${cardCut})` : ""}` });

  const em = v("emergency");
  const emergency = /6\+/.test(em) ? 10 : /3.6/.test(em) ? 8 : /1.3/.test(em) ? 5 : /under 1/i.test(em) ? 2 : 0;
  areas.push({ name: "Emergency fund", score: emergency, why: em ? `covers ${em.toLowerCase()} (6+ months = 10, 3–6 = 8, 1–3 = 5, under 1 = 2, nothing = 0)` : "not given" });

  const h = v("health");
  const health = /top-up/i.test(h) ? 10 : /own policy/i.test(h) ? 7 : /employer/i.test(h) ? 3 : 0;
  const l = v("life");
  const lifeScore = /over 10/i.test(l) ? 10 : /5.10/.test(l) ? 7 : /less than 5/i.test(l) ? 3 : null;
  const protection = lifeScore === null ? health : Math.round((health + lifeScore) / 2);
  areas.push({
    name: "Protection",
    score: protection,
    why: `health cover: ${h || "not given"}; ${lifeScore === null ? `life cover: "${l || "not given"}", so scored on health cover alone. "None / not needed" is not a gap: only suggest term cover if someone depends on their income` : `life cover ${l.toLowerCase()}`}`,
  });

  const investing = rate === null ? 0 : rate >= 20 ? 8 : rate >= 10 ? 6 : rate > 0 ? 4 : 0;
  areas.push({ name: "Investing", score: investing, why: rate === null ? "monthly saving not given" : `${rate.toFixed(0)}% of take-home goes to saving or investing (20%+ = 8, 10%+ = 6, some = 4)` });

  const w = v("will");
  const t = v("track");
  const planning = Math.min(10, (/both/i.test(w) ? 7 : /nominations/i.test(w) ? 4 : 0) + (/every/i.test(t) ? 3 : /sometimes/i.test(t) ? 2 : 0));
  areas.push({ name: "Planning", score: planning, why: `will and nominations: ${w || "not given"}; tracks spending: ${t || "not given"}` });

  const sum = areas.reduce((s, a) => s + a.score, 0);
  return { areas, total: Math.round((sum / 60) * 100) };
}

export function healthFacts(inputs: Record<string, unknown> | undefined): string {
  const r = healthScores(inputs);
  if (!r) return "";
  const sum = r.areas.reduce((s, a) => s + a.score, 0);
  return [
    `Scores, ${FIXED}`,
    "| Area | Score out of 10 | How it was given |\n|---|---|---|",
    ...r.areas.map((a) => `| ${a.name} | ${a.score} | ${a.why} |`),
    `| Total | ${sum} out of 60 | ${sum} ÷ 60 × 100 = ${r.total} out of 100 |`,
    `The money health score is ${r.total} out of 100. Use it in the heading and everywhere else; never write another total.`,
  ].join("\n");
}

/** Any "N out of 100" or "N/100" in the result that isn't the computed total, as an instruction for one rewrite. */
export function healthProblems(md: string, inputs: Record<string, unknown> | undefined): string[] {
  const r = healthScores(inputs);
  if (!r) return [];
  const wrong = [...md.matchAll(/\b(\d{1,3})\s*(?:\/|out of)\s*100\b/gi)].map((m) => +m[1]).filter((n) => n !== r.total);
  return wrong.length ? [`The score must be ${r.total} out of 100 everywhere (the six areas add up to ${r.areas.reduce((s, a) => s + a.score, 0)} out of 60); the result also says ${[...new Set(wrong)].join(", ")} out of 100.`] : [];
}
