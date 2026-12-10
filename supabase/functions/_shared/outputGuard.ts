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
