// Product Idea Validator: the margin with GST taken out, and one break-even ad cost (dev-site bug report B7-09,
// Jan 1 2027). The report took GST-inclusive prices as its own, gave a 67.2% margin for (799 − 260) ÷ 799, a
// ₹250 "max CAC" beside break-evens of ₹309 and ₹413, and break-even units from fixed costs nobody gave.
import { rupeeAmounts } from "./outputGuard.ts";
import { inr, rupees } from "./planMoney.ts";

export const PRODUCT_IDEA_APP = "product-idea-validator";
type Inputs = Record<string, unknown> | undefined;

const figures = (inputs: Inputs) => {
  const cost = rupees(inputs?.["Cost per unit (₹)"]);
  const price = rupees(inputs?.["Planned selling price (₹)"]);
  if (cost === null || !price) return null;
  const gst = String(inputs?.["GST in the selling price"] ?? "");
  const rate = +(gst.match(/includes\s+(\d+)\s*%/i)?.[1] ?? 0);
  const net = price / (1 + rate / 100);
  return { cost, price, rate, net, known: !!gst && !/not sure/i.test(gst), gross: net - cost, margin: ((net - cost) / net) * 100 };
};

export function productFacts(inputs: Inputs): string {
  const f = figures(inputs);
  if (!f) return "";
  return [
    "Margin figures worked out in code. Use them exactly and give no other figure for the same thing:",
    f.rate ? `The price of ${inr(f.price)} includes ${f.rate}% GST, which is not the seller's money: price before GST = ${inr(f.price)} ÷ ${(1 + f.rate / 100).toFixed(2)} = ${inr(f.net)}. Every margin and every channel table starts from ${inr(f.net)}.` : "",
    `Gross margin per unit = ${inr(f.net)} − ${inr(f.cost)} = ${inr(f.gross)}, which is ${f.margin.toFixed(1)}%.`,
    f.known ? "" : `The customer did not say whether ${inr(f.price)} includes GST. Say that this margin takes it as the price before GST, and that if it includes GST the GST has to come out first (at 18%, for example, ${inr(f.price)} leaves ${inr(f.price / 1.18)}). Never call the price "inclusive of GST" and then work from the full price.`,
    "For each channel, break-even ad cost per order = price before GST − unit cost − fees − shipping − returns, from that channel's own column. The maximum CAC anywhere in the report (price recommendation, go / no-go numbers, test plan) is that same figure for that channel, named with its channel. Never give another.",
    "Fixed costs (rent, salaries, moulds, photos) were not given: give no break-even number of units. Say that it needs the monthly fixed costs, and show the formula: fixed costs ÷ profit per order.",
  ].filter(Boolean).join("\n");
}

export function productProblems(md: string, inputs: Inputs): string[] {
  const f = figures(inputs);
  if (!f) return [];
  const problems: string[] = [];
  const evens: number[] = [], maxes: { value: number; raw: string }[] = [];
  for (const l of md.split("\n")) {
    const row = l.trim().startsWith("|");
    const gross = l.match(/gross margin[^%\n]{0,80}?(\d+(?:\.\d+)?)\s*%/i);
    if (gross && !row && Math.abs(+gross[1] - f.margin) > (gross[1].includes(".") ? 0.06 : 0.51)) problems.push(`the gross margin is ${f.margin.toFixed(1)}%, not ${gross[1]}%`);
    if (/break[- ]?even/i.test(l) && /\b(?:cac|ads?|acos|acquisition)\b/i.test(l)) evens.push(...rupeeAmounts(l).map((a) => a.value));
    else if (/\bmax(?:imum)?\.?\b[^|\n]{0,25}\b(?:cac|ads?|acquisition|cost per (?:order|sale))\b|\bcac\b[^|\n]{0,20}\b(?:under|below|less than|max)/i.test(l)) maxes.push(...rupeeAmounts(l));
    const units = l.match(/break[- ]?even[^.\n|]{0,60}?\b(\d[\d,]*)\s*(?:units|orders|pieces|boxes)\b/i);
    if (units) problems.push(`"${units[0].slice(0, 90)}" needs fixed costs the customer never gave: say they are needed and give no number of units`);
  }
  if (evens.length) for (const m of maxes) if (!evens.some((e) => Math.abs(e - m.value) <= 1)) problems.push(`the maximum CAC ${m.raw.trim()} is not the break-even ad cost in the channel tables (${[...new Set(evens)].map(inr).join(", ")}): use those, each with its channel`);
  return [...new Set(problems)];
}
