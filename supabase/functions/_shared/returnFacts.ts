// Return Reduction Analyser: the return rate and the money lost, counted from the pasted report (dev-site bug report
// B7-06, Jan 1 2027). The data showed 20% returns and the form said 28%; the report used 28% of an invented 1,000
// orders a month.
import { FIXED, inr, num, rupees } from "./planMoney.ts";
import { pastedTables } from "./textTables.ts";

export const RETURNS_APP = "return-reduction-analyser";
type Inputs = Record<string, unknown> | undefined;

const ORDERS = /\b(?:orders?|sold|sales|shipped|dispatched|delivered|units|qty|quantity)\b/i;
const RETURNS = /\breturn(?:s|ed)?\b/i;
const NOT_COUNT = /reason|date|rate|%|cost|value|amount|id\b|status|type|₹/i;
const PRODUCT = /product|item|sku|style|name|title/i;

export interface ReturnData { products: { name: string; orders: number | null; returns: number }[]; orders: number | null; returns: number }

export function returnData(context: string): ReturnData | null {
  for (const t of pastedTables(context)) {
    const ret = t.head.findIndex((h) => RETURNS.test(h) && !NOT_COUNT.test(h));
    const ord = t.head.findIndex((h, i) => i !== ret && ORDERS.test(h) && !NOT_COUNT.test(h) && !RETURNS.test(h));
    const name = t.head.findIndex((h) => PRODUCT.test(h));
    const rows = t.rows.filter((r) => !/^\W*(?:grand )?total/i.test(r[0] ?? ""));
    const by = new Map<string, { name: string; orders: number | null; returns: number }>();
    const counted = ret >= 0 && rows.every((r) => /^\d[\d,]*$/.test(r[ret]));
    // With no count column, a list with a reason in each row is one return per row.
    if (!counted && !(name >= 0 && t.head.some((h) => /reason|comment/i.test(h)) && ord < 0)) continue;
    for (const r of rows) {
      const key = name >= 0 ? r[name] : r[0];
      const p = by.get(key) ?? { name: key, orders: counted && ord >= 0 ? 0 : null, returns: 0 };
      p.returns += counted ? num(r[ret]) ?? 0 : 1;
      if (p.orders !== null) p.orders += num(r[ord]) ?? 0;
      by.set(key, p);
    }
    const products = [...by.values()];
    if (!products.length) continue;
    return { products, orders: products.every((p) => p.orders !== null) ? products.reduce((s, p) => s + p.orders!, 0) : ordersIn(context), returns: products.reduce((s, p) => s + p.returns, 0) };
  }
  const returns = context.match(/\b(\d[\d,]*)\s+(?:(?:were|items?|orders?|units|pieces)\s+)?return(?:s|ed)\b/i) ?? context.match(/\breturn(?:s|ed)\s*(?:count|items?|orders?|units)?\s*[:=–-]\s*(\d[\d,]*)(?!\s*%)\b/i);
  return returns ? { products: [], orders: ordersIn(context), returns: num(returns[1])! } : null;
}
function ordersIn(text: string): number | null {
  const m = text.match(/\b(?:out of|of)\s+(\d[\d,]*)\s+(?:orders|units|pieces)\b/i) ?? text.match(/\b(\d[\d,]*)\s+(?:total\s+)?(?:orders|units sold|pieces sold)\b(?!\s+return)/i) ?? text.match(/\b(?:total\s+)?(?:orders|units sold)\s*[:=–-]\s*(\d[\d,]*)\b/i);
  return m ? num(m[1]) : null;
}

export function returnFacts(inputs: Inputs, context: string): string {
  const d = returnData(context);
  if (!d || !d.returns) return "";
  const cost = rupees(inputs?.["What one return costs you (₹)"]);
  const typed = num(inputs?.["Current return rate"]);
  const rate = d.orders ? (d.returns / d.orders) * 100 : null;
  const r1 = (n: number) => `${+n.toFixed(1)}%`;
  return [
    `Return figures counted from the data, ${FIXED}`,
    d.orders ? `${d.returns} returns out of ${d.orders} orders = ${r1(rate!)}.` : `${d.returns} returns. The data has no number of orders, so a return rate can't be worked out from it: say so.`,
    rate !== null && typed !== null && Math.abs(rate - typed) > 0.5 ? `The form says ${r1(typed)}, the data says ${r1(rate)}. Use ${r1(rate)} everywhere, and say in the summary that the two differ and the ${r1(typed)} may be for another period.` : "",
    d.products.length ? `By product (the "By product" table lists these and no others): ${d.products.map((p) => `${p.name}: ${p.returns} returned${p.orders ? ` of ${p.orders} (${r1((p.returns / p.orders) * 100)})` : ""}`).join("; ")}.` : "",
    cost ? `Money lost: ${d.returns} returns × ${inr(cost)} = ${inr(d.returns * cost)}, for the period in the data. Never multiply by an assumed number of orders or turn it into a monthly or yearly figure: for that, show the formula with [your monthly orders].` : "",
  ].filter(Boolean).join("\n");
}

export function returnProblems(md: string, inputs: Inputs, context: string): string[] {
  const d = returnData(context);
  if (!d || !d.returns) return [];
  const problems: string[] = [];
  const given = new Set([...`${context} ${Object.values(inputs ?? {}).join(" ")}`.matchAll(/\d[\d,]*/g)].map((m) => m[0].replace(/,/g, "")));
  for (const p of [d.orders, d.returns, 100, ...d.products.flatMap((x) => [x.orders, x.returns])]) given.add(String(p));
  const volume = [...md.matchAll(/\b(\d[\d,]*)\s+(?:monthly\s+)?(?:orders|units)\b(?:\s*(?:a|per|\/)\s*(?:month|year))?/gi)].find((m) => !given.has(m[1].replace(/,/g, "")));
  if (volume) problems.push(`"${volume[0]}" is an order volume no one gave: work the money lost out from the ${d.returns} returns in the data`);
  const cost = rupees(inputs?.["What one return costs you (₹)"]);
  if (cost) {
    const lost = d.returns * cost;
    if (!md.replace(/,/g, "").includes(String(Math.round(lost)))) problems.push(`the money lost is ${d.returns} × ${inr(cost)} = ${inr(lost)}; the result never shows it`);
  }
  if (d.products.length) {
    const section = md.split(/^(?=##?\s)/m).find((s) => /^##?\s[^\n]*by product/i.test(s)) ?? "";
    const known = d.products.map((p) => p.name).join(" ").toLowerCase();
    for (const r of section.split("\n").filter((l) => /^\s*\|/.test(l)).slice(2)) {
      const name = r.split("|")[1]?.replace(/\*/g, "").trim() ?? "";
      const words = name.toLowerCase().match(/\p{L}{4,}/gu) ?? [];
      if (words.length && !/^(?:total|all|overall)/i.test(name) && !words.some((w) => known.includes(w.replace(/s$/, "")))) problems.push(`"${name}" in the "By product" table is not in the data: take it out`);
    }
  }
  return problems;
}
