// How one value in the Financial Projections table is shown. The model names the unit in the row
// label ("Revenue (USD Millions)", "EBITDA Margin (%)", "Customers"), so the value must keep that unit:
// it used to be shown as dollars with K/M scaling whatever the label said ("$1.20K" for 1,200 million,
// "-$8" for a -8% margin). Fresh run Dec 23, 2026, bug F014.

export type ProjectionUnit =
  | { kind: "percent" }
  | { kind: "count" }
  | { kind: "scaled"; symbol: string } // the label already gives the scale (millions, crore…): show the number as is
  | { kind: "money"; symbol: string; indian: boolean };

const PERCENT = /%|\bpercent|\bmargin\b|\bgrowth\b|\brate\b|\bratio\b|\bshare\b|\bcagr\b/i;
const SCALE = /\b(millions?|mn|mm|billions?|bn|thousands?|crores?|cr|lakhs?|lacs?|lakh|k)\b/i;
const COUNT = /\b(users?|customers?|subscribers?|downloads?|orders?|employees?|headcount|stores?|units?|merchants?|riders?|cities|outlets?|transactions?|count|number of)\b/i;
const RUPEE = /₹|\binr\b|\brs\.?\b|\brupees?\b|\bcrores?\b|\blakhs?\b|\blacs?\b/i;
const DOLLAR = /\$|\busd\b|\bdollars?\b/i;

export function projectionUnit(metric: string, headers: string[] = []): ProjectionUnit {
  const label = metric || "";
  if (PERCENT.test(label)) return { kind: "percent" };
  const context = `${label} ${headers.join(" ")}`;
  const symbol = RUPEE.test(label) ? "₹" : DOLLAR.test(label) ? "$" : RUPEE.test(context) ? "₹" : DOLLAR.test(context) ? "$" : "";
  if (SCALE.test(label)) return { kind: "scaled", symbol };
  if (COUNT.test(label) && !symbol) return { kind: "count" };
  if (COUNT.test(label) && !/revenue|sales|cost|spend|income|profit|ebitda|burn|cash|gmv|arr|mrr|value|price|aov|cac|ltv/i.test(label)) return { kind: "count" };
  return { kind: "money", symbol: symbol || "$", indian: symbol === "₹" };
}

const trim = (n: number, digits: number) => {
  const s = n.toFixed(digits);
  return s.includes(".") ? s.replace(/\.?0+$/, "") : s;
};

const group = (n: number, indian: boolean, digits = 2) =>
  n.toLocaleString(indian ? "en-IN" : "en-US", { maximumFractionDigits: digits });

export function formatProjectionValue(value: number | null | undefined, metric: string, headers: string[] = []): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "N/A";
  const unit = projectionUnit(metric, headers);
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  switch (unit.kind) {
    case "percent":
      return `${sign}${trim(abs, 1)}%`;
    case "count":
      return `${sign}${group(abs, false, 0)}`;
    case "scaled":
      return `${sign}${unit.symbol}${group(abs, unit.symbol === "₹")}`;
    case "money":
      if (unit.indian) {
        if (abs >= 1e7) return `${sign}₹${trim(abs / 1e7, 2)} Cr`;
        if (abs >= 1e5) return `${sign}₹${trim(abs / 1e5, 2)} L`;
        return `${sign}₹${group(abs, true, 0)}`;
      }
      if (abs >= 1e9) return `${sign}${unit.symbol}${trim(abs / 1e9, 2)}B`;
      if (abs >= 1e6) return `${sign}${unit.symbol}${trim(abs / 1e6, 2)}M`;
      if (abs >= 1e3) return `${sign}${unit.symbol}${trim(abs / 1e3, 2)}K`;
      return `${sign}${unit.symbol}${group(abs, false, 0)}`;
  }
}

/** Plain-language figure for an amount given in whole rupees or dollars ("450000000" → "450 million"). */
export function readableAmount(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) return "";
  const s = String(raw).trim();
  if (!/^\$?₹?\d{6,}(\.\d+)?$/.test(s.replace(/,/g, ""))) return s;
  const sym = s.startsWith("₹") ? "₹" : s.startsWith("$") ? "$" : "";
  const n = parseFloat(s.replace(/[^\d.]/g, ""));
  if (n >= 1e9) return `${sym}${trim(n / 1e9, 2)} billion`;
  if (n >= 1e6) return `${sym}${trim(n / 1e6, 2)} million`;
  return `${sym}${n.toLocaleString("en-US")}`;
}

/** Turns Mermaid text from the model into something Mermaid parses: one statement per line. */
export function prepareMermaid(code: string): string {
  return code.replace(/^```(?:mermaid)?\s*|```\s*$/g, "").replace(/;/g, "\n").trim();
}
