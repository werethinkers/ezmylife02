// Checks a generated result before it is returned (and so before it is charged for: billed() only
// charges a 2xx response). No imports, so the tests can run it under Node as well as Deno.

const PLACEHOLDER_PATTERNS: RegExp[] = [
  // A bracketed instruction or blank the model left behind: [your PAN], [insert amount], [total tax], [check the official page]
  /\[[^\]]*(placeholder|insert|total tax|check the official|your |fill in|to be confirmed|tbd|amount|calculated amount|minus standard deduction|check official|standard deduction|calculate exact tax|verify on official|assuming)[^\]]*\]/i,
  // An unfinished [...] or […]
  /\[\s*(?:\.{2,}|…)\s*\]/,
  // A bracket opened and never closed on its line
  /\[[^\]\n]*$/m,
  // Template blanks: {{name}}, ₹XX,XXX, ₹X
  /\{\{[^}]*\}\}/,
  /(?:₹|Rs\.?|INR)\s?X[X,.]*\b/i,
];

/** Any short [bracketed text] that is not a Markdown link, a [1] footnote or a [ ] / [x] checkbox. */
const BRACKET_SPAN = /\[([^\]\n]{1,80})\](?!\()/g;

export function findPlaceholders(text: string): string[] {
  const found = new Set<string>();
  for (const re of PLACEHOLDER_PATTERNS) {
    const m = text.match(re);
    if (m) found.add(m[0].slice(0, 80));
  }
  for (const m of text.matchAll(BRACKET_SPAN)) {
    const inner = m[1].trim();
    if (/^(\d+|\^\d+|x|X|)$/.test(inner)) continue;
    found.add(m[0]);
  }
  return [...found];
}

export interface RupeeAmount {
  raw: string;
  value: number;
  /** How far off the written figure may be, given how it was rounded (₹1.5 lakh is ±₹5,000). */
  tolerance: number;
}

const UNIT: Record<string, number> = { lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5, l: 1e5, crore: 1e7, crores: 1e7, cr: 1e7, k: 1e3 };

/** Every rupee figure written with ₹, Rs or INR, including "₹1.5 lakh" and "₹2 crore". */
export function rupeeAmounts(text: string): RupeeAmount[] {
  const out: RupeeAmount[] = [];
  const re = /(?:₹|\bRs\.?|\bINR)\s?(\d[\d,]*(?:\.\d+)?)(?:\s*(lakhs?|lacs?|crores?|cr|l|k)\b)?/gi;
  for (const m of text.matchAll(re)) {
    const digits = m[1].replace(/,/g, "");
    const n = parseFloat(digits);
    if (!Number.isFinite(n)) continue;
    const unit = m[2] ? UNIT[m[2].toLowerCase()] ?? 1 : 1;
    const decimals = digits.includes(".") ? digits.split(".")[1].length : 0;
    const tolerance = unit === 1 ? 1 : (0.5 * unit) / 10 ** decimals;
    out.push({ raw: m[0], value: n * unit, tolerance });
  }
  return out;
}

/** Rupee figures in `text` that match none of the `allowed` amounts. */
export function unverifiedAmounts(text: string, allowed: number[]): string[] {
  return rupeeAmounts(text)
    .filter((a) => a.value > 0 && !allowed.some((v) => Math.abs(v - a.value) <= a.tolerance))
    .map((a) => a.raw);
}

export interface GuardResult {
  ok: boolean;
  problems: string[];
}

/**
 * A result may be returned (and charged) only if it has no leftover placeholders, every ₹ figure in it
 * is one of the verified amounts, and each of the `required` strings (the verified totals) appears in it.
 */
export function checkOutput(text: string, opts: { allowed?: number[]; required?: string[] } = {}): GuardResult {
  const problems: string[] = [];
  if (!text.trim()) problems.push("empty result");
  const ph = findPlaceholders(text);
  if (ph.length) problems.push(`placeholders: ${ph.slice(0, 5).join(", ")}`);
  if (opts.allowed) {
    const bad = unverifiedAmounts(text, opts.allowed);
    if (bad.length) problems.push(`unverified amounts: ${[...new Set(bad)].slice(0, 8).join(", ")}`);
  }
  for (const r of opts.required ?? []) if (!text.includes(r)) problems.push(`missing verified figure: ${r}`);
  return { ok: problems.length === 0, problems };
}

// ---- Checks on every flagship result (Dec 22, 2026 retest) ---------------------------------------

/**
 * Bracketed blanks standing where a figure, date or computed value should be ("[Insert SAM Revenue]",
 * "[Date + 3 Days]", "[₹1.38 Cr]", "[Placeholder]", "[12]% p.a."). Blanks for a detail only the customer
 * knows ("[Name]", "[Company Name]", "[phone]") are not listed: those may stay for them to fill in.
 */
export function figurePlaceholders(text: string): string[] {
  const out = new Set<string>();
  const FIGURE = /₹|%|\d|^\s*x\s*$|\b(insert|placeholder|total|calculat|date|day|week|month|year|quarter|revenue|value|rate|amount|figure|price|cost|budget|baseline|target|number of|e\.g\.|check current|to be confirmed|tbd)\b/i;
  for (const m of text.matchAll(BRACKET_SPAN)) {
    const inner = m[1].trim();
    // Checkboxes ([ ], [x]) and footnotes ([1]) are not blanks.
    if (/^(\d+|\^\d+|x|X|)$/.test(inner) && !/^\d+$/.test(inner)) continue;
    if (/^\d+$/.test(inner) && !/\]\s*%/.test(text.slice(m.index ?? 0, (m.index ?? 0) + m[0].length + 3))) continue;
    if (FIGURE.test(inner)) out.add(m[0]);
  }
  return [...out];
}

const num = (cell: string): number | null => {
  const t = cell.replace(/\*\*|__/g, "").replace(/[₹,\s]|rs\.?|inr/gi, "").replace(/^\((.*)\)$/, "-$1").replace(/[−–]/g, "-");
  if (!/^[-+]?\d+(\.\d+)?%?$/.test(t)) return null;
  return parseFloat(t);
};

/**
 * Markdown tables whose "Total" row doesn't equal the sum of the rows above it, column by column
 * (a ₹15,00,000 budget whose lines add up to ₹59,00,000; a month's outflow that isn't its items).
 * Only columns where every row above holds a plain number are checked; percentages too.
 */
export function tableTotalProblems(md: string): string[] {
  const problems: string[] = [];
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  let table: string[][] = [];
  const flush = () => {
    if (table.length >= 3) {
      const [head, ...rest] = table;
      const body = rest.filter((r) => !r.every((c) => /^:?-{2,}:?$/.test(c.trim())));
      const totalAt = body.findIndex((r) => /^\**\s*(grand\s+)?total\b/i.test((r[0] ?? "").trim()));
      if (totalAt > 0) {
        const rows = body.slice(0, totalAt);
        const total = body[totalAt];
        for (let c = 1; c < head.length; c++) {
          const vals = rows.map((r) => num(r[c] ?? ""));
          const t = num(total[c] ?? "");
          if (t === null || vals.some((v) => v === null) || vals.length < 2) continue;
          const sum = (vals as number[]).reduce((a, b) => a + b, 0);
          const tol = Math.max(1.5, Math.abs(t) * 0.005);
          if (Math.abs(sum - t) > tol) {
            problems.push(`In the table with "${head.map((h) => h.trim()).join(" | ").slice(0, 80)}", the ${head[c].trim() || `column ${c + 1}`} rows add up to ${sum.toLocaleString("en-IN")} but the Total row says ${(total[c] ?? "").trim()}`);
          }
        }
      }
    }
    table = [];
  };
  for (const line of lines) {
    if (/^\s*\|.*\|\s*$/.test(line)) table.push(line.trim().replace(/^\||\|$/g, "").split("|"));
    else flush();
  }
  flush();
  return problems;
}

/** Indian digit grouping where the model broke it: "10,08,16,44" → "1,00,81,644", "₹52,00000" → "₹52,00,000".
 *  Numbers already grouped the Indian or the international way are left alone. */
export function fixDigitGrouping(md: string): string {
  return md.replace(/(?<![\d.,])(\d{1,3}(?:,\d+)+)(?![\d,]|\.\d)/g, (whole) => {
    if (/^\d{1,2}(,\d{2})*,\d{3}$/.test(whole) || /^\d{1,3}(,\d{3})+$/.test(whole)) return whole;
    // A list of small numbers ("1,2,3") is not one figure.
    if (whole.split(",").some((g) => g.length === 1) && !/^\d{1,2}(,\d+)+$/.test(whole.replace(/,(?=\d{3,})/g, ","))) return whole;
    const d = whole.replace(/,/g, "");
    if (d.length < 4) return whole;
    const last3 = d.slice(-3);
    const rest = d.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
    return `${rest},${last3}`;
  });
}

/** Small clean-ups on a finished result: ``double backtick`` code (shown with a stray backtick in Text and
 *  Word), and digit grouping. Code blocks are left alone. */
export function tidyResult(md: string): string {
  return md
    .split(/(```[\s\S]*?```)/g)
    .map((part, i) =>
      i % 2
        ? part
        : fixDigitGrouping(part.replace(/(?<!`)``(?!`)\s?([^`\n]+?)\s?(?<!`)``(?!`)/g, "`$1`").replace(/\bSquare\s*1:0?8\b/g, "Square 1:1")),
    )
    .join("");
}

/** Everything about a finished result worth one rewrite: figure placeholders and totals that don't add up. */
export function resultProblems(md: string): string[] {
  const ph = figurePlaceholders(md);
  return [...(ph.length ? [`unfinished placeholders where a figure or date should be: ${ph.slice(0, 12).join(", ")}`] : []), ...tableTotalProblems(md)];
}
