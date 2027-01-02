// Portfolio X-Ray: the asset mix and the gain worked out in code from the holdings in the statement (dev-site bug
// report B7-05, Jan 1 2027). ₹5.5 lakh of funds and ₹50,000 of shares came out as 83.33% equity (it is 91.67%), and
// the gain counted shares whose cost was never given.
import { rupeeAmounts } from "./outputGuard.ts";
import { FIXED, inr, rupees } from "./planMoney.ts";
import { markdownTables, pastedTables, type Table } from "./textTables.ts";

export const PORTFOLIO_APP = "portfolio-x-ray";

export type AssetClass = "Equity" | "Hybrid" | "Debt" | "Liquid and cash" | "Gold";
export interface Holding { name: string; kind: AssetClass; value: number; cost: number | null }

/** The class from the holding's name and type. "Large cap fund", "Infosys shares" and anything else unnamed is equity. */
export function assetClass(text: string): AssetClass {
  if (/\bgold\b|\bsgb\b|silver|sovereign gold/i.test(text)) return "Gold";
  if (/\bliquid\b|overnight|money market|\bcash\b|savings account|arbitrage/i.test(text)) return "Liquid and cash";
  if (/hybrid|balanced|multi.?asset|equity savings/i.test(text)) return "Hybrid";
  if (/\bdebt\b|\bbonds?\b|gilt|g-?sec|duration|credit risk|banking (?:and|&) psu|\bfds?\b|fixed deposit|\bppf\b|\bepf\b|\bnps\b|debenture|\bncd\b|income fund|treasury/i.test(text)) return "Debt";
  return "Equity";
}

const VALUE = /(?:current|market|present|latest)\s*(?:value|worth)|\bvalue\b|\bworth\b|\bvaluation\b|\bcurrent\b|\bnow\b/i;
const COST = /invested|\bcost\b|purchase|bought|book value|amount paid/i;
const NAME = /holding|scheme|fund|stock|share|security|name|instrument|company/i;
const TOTAL = /^\W*(?:grand\s+|sub-?)?total\b|\bportfolio (?:value|total)/i;

function fromTable(t: Table): Holding[] {
  const value = t.head.findIndex((h) => VALUE.test(h) && !COST.test(h));
  if (value < 0) return [];
  const cost = t.head.findIndex((h) => COST.test(h));
  const name = Math.max(0, t.head.findIndex((h, i) => i !== value && i !== cost && NAME.test(h)));
  return t.rows.flatMap((r) => {
    const v = rupees(r[value]);
    if (!v || TOTAL.test(r[name] ?? "")) return [];
    const words = r.filter((c) => /\p{L}/u.test(c)).join(" ");
    return [{ name: r[name], kind: assetClass(words), value: v, cost: cost >= 0 ? rupees(r[cost]) : null }];
  });
}

const AMOUNT = "(?:₹|\\brs\\.?|\\binr)?\\s?\\d[\\d,]*(?:\\.\\d+)?(?:\\s*(?:lakhs?|lacs?|crores?|cr|l|k)\\b)?";
/** The amount a label belongs to: just after it ("current value ₹2,10,000"), or just before it ("₹50,000 now"). */
function labelled(line: string, label: RegExp): number | null {
  const after = line.match(new RegExp(`(?:${label.source})[^\\d₹\\n]{0,15}(${AMOUNT})`, "i"));
  if (after) return rupees(after[1]);
  const before = line.match(new RegExp(`((?:₹|\\brs\\.?)\\s?\\d[\\d,]*(?:\\.\\d+)?(?:\\s*(?:lakhs?|lacs?|crores?|cr|l|k)\\b)?)\\s*(?:${label.source})`, "i"));
  return before ? rupees(before[1]) : null;
}

/** The holdings; [] when they can't be read for certain (the model then reads the statement, as before). */
export function readHoldings(text: string): Holding[] {
  for (const t of pastedTables(text)) {
    const h = fromTable(t);
    if (h.length) return h;
  }
  const out: Holding[] = [];
  let total: number | null = null;
  for (const raw of text.split(/\n|;/)) {
    const line = raw.trim();
    const amounts = rupeeAmounts(line);
    if (TOTAL.test(line)) { total = labelled(line, VALUE) ?? (amounts.length === 1 ? amounts[0].value : total); continue; }
    const cost = labelled(line, COST);
    const value = labelled(line, VALUE) ?? (amounts.length === 1 && cost === null ? amounts[0].value : null);
    if (value === null) {
      // A holding's line that can't be read leaves the whole list out, rather than a mix worked out from part of it.
      if (amounts.length && /fund|shares?|scheme|\betf\b/i.test(line)) return [];
      continue;
    }
    const name = line.split(/[:|–—]|\s-\s|,(?!\d)|(?=₹)|\binvested\b|\bbought\b|\bcurrent\b/i)[0].trim();
    if (/\p{L}{3}/u.test(name)) out.push({ name, kind: assetClass(line), value, cost });
  }
  const sum = out.reduce((s, h) => s + h.value, 0);
  return total !== null && Math.abs(total - sum) > Math.max(2, total * 0.005) ? [] : out;
}

export const mixOf = (h: Holding[]) => {
  const total = h.reduce((s, x) => s + x.value, 0);
  const by = new Map<AssetClass, number>();
  for (const x of h) by.set(x.kind, (by.get(x.kind) ?? 0) + x.value);
  return { total, by: [...by].map(([kind, value]) => ({ kind, value, pct: (value / total) * 100 })).sort((a, b) => b.value - a.value) };
};
const pct = (n: number) => `${n.toFixed(2)}%`;

export function portfolioFacts(context: string): string {
  const h = readHoldings(context);
  if (h.length < 2) return "";
  const m = mixOf(h);
  const known = h.filter((x) => x.cost !== null);
  const unknown = h.filter((x) => x.cost === null);
  const cost = known.reduce((s, x) => s + x.cost!, 0);
  const value = known.reduce((s, x) => s + x.value, 0);
  return [
    `Portfolio figures, ${FIXED}`,
    "| Holding | Class | Value | Share of total |\n|---|---|---|---|",
    ...h.map((x) => `| ${x.name.replace(/\|/g, "/")} | ${x.kind} | ${inr(x.value)} | ${pct((x.value / m.total) * 100)} |`),
    `Total value: ${inr(m.total)}.`,
    `Asset mix: ${m.by.map((b) => `${b.kind} ${inr(b.value)} = ${pct(b.pct)}`).join("; ")}. Shares and equity funds are both equity. The class is read from each holding's name: if the statement itself shows a holding is another type, say so and why.`,
    known.length
      ? `Unrealised gain, only on the holdings whose cost is known: ${inr(value)} − ${inr(cost)} = ${inr(value - cost)}${cost ? ` (${pct(((value - cost) / cost) * 100)})` : ""}.`
      : "Unrealised gain: not worked out, because no holding's cost is in the statement. Say so.",
    unknown.length && known.length ? `Cost not given for: ${unknown.map((x) => x.name).join(", ")}. Say that its gain is not known, and never count its value as a gain.` : "",
  ].filter(Boolean).join("\n");
}

export function portfolioProblems(md: string, context: string): string[] {
  const read = readHoldings(context);
  // With no list read from the statement, the result's own holdings table still has to agree with its asset mix.
  const own = markdownTables(md).map(fromTable).find((h) => h.length > 1) ?? [];
  const h = read.length > 1 ? read : own;
  if (h.length < 2) return [];
  const m = mixOf(h);
  const problems: string[] = [];
  const asset = md.split(/\n(?=##?\s)/).find((s) => /^##?\s[^\n]*asset mix/i.test(s)) ?? "";
  const word: Record<AssetClass, RegExp> = { Equity: /\bequity\b/i, Hybrid: /hybrid/i, Debt: /\bdebt\b/i, "Liquid and cash": /\bliquid\b|\bcash\b/i, Gold: /\bgold\b/i };
  for (const b of m.by) {
    const line = asset.split("\n").find((l) => word[b.kind].test(l.split("|").filter((c) => c.trim())[0] ?? l) && /\d\s*%/.test(l));
    if (!line) continue;
    const said = [...line.matchAll(/(\d+(?:\.\d+)?)\s*%/g)].map((x) => +x[1]);
    if (!said.some((p) => Math.abs(p - b.pct) <= 0.6)) problems.push(`the asset mix gives ${b.kind} as ${said[0]}%: the holdings make it ${inr(b.value)} of ${inr(m.total)} = ${pct(b.pct)}`);
  }
  const cost = read.reduce((s, x) => s + (x.cost ?? 0), 0);
  const unknown = read.filter((x) => x.cost === null);
  if (cost && unknown.length) {
    const wrong = m.total - cost;
    if (rupeeAmounts(md).some((a) => Math.abs(a.value - wrong) <= 1)) problems.push(`the gain of ${inr(wrong)} counts ${unknown.map((x) => x.name).join(", ")}, whose cost was not given: the gain is ${inr(wrong - unknown.reduce((s, x) => s + x.value, 0))} on the holdings with a known cost`);
  }
  return problems;
}
