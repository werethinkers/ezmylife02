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
      if (balanceColumns(head)) { table = []; return; } // checked by runningBalanceProblems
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

/** Blanks written as instructions ("[placeholder: bank name]", "[Insert maintenance amount here]",
 *  "(placeholder - pet policy)") become plain labels the customer can fill in ("[bank name]"). Fresh run
 *  Dec 23, 2026, F004 (Rent Agreement). Code blocks are left alone. */
export function cleanPlaceholders(md: string): string {
  return md
    .split(/(```[\s\S]*?```)/g)
    .map((part, i) =>
      i % 2
        ? part
        : part
            .replace(/[\[(][ \t]*placeholder[ \t]*[:\-–—][ \t]*([^\])\n]+?)[ \t]*[\])]/gi, "[$1]")
            .replace(/\[[ \t]*placeholder[ \t]*\]/gi, "[to be filled in]")
            .replace(/\[[ \t]*(?:please[ \t]+)?(?:insert|enter|add|mention|specify)[ \t]+(?:the[ \t]+)?([^\]\n]+?)(?:[ \t]+here)?[ \t]*\]/gi, "[$1]")
            // a blank inside a blank: "[Bank: [bank name]]" → "[Bank: bank name]"
            .replace(/\[([^\[\]\n]*)\[([^\[\]\n]+)\]([^\[\]\n]*)\]/g, "[$1$2$3]"),
    )
    .join("");
}

// ---- Weekday names -------------------------------------------------------------------------------
// Fresh run Dec 23, 2026 (F037, Job Hunt Command Centre): "Wednesday 24 December 2026" and a follow-up
// table row "31 December 2026 | Wednesday", when both dates are Thursdays. The model guesses weekday
// names; the calendar doesn't, so every weekday written next to a full date is set from the date.

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const DAY_RE = "(Sun|Mon|Tues|Tue|Wednes|Wed|Thurs|Thu|Fri|Satur|Sat)(day)?";
const MONTH_RE = "(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)";

function monthIndex(m: string): number {
  const k = m.toLowerCase().slice(0, 3);
  return MONTHS.findIndex((x) => x.startsWith(k));
}

/** The real weekday of a calendar date, or null for a date that doesn't exist. */
function weekdayOf(y: number, m: number, d: number): number | null {
  if (m < 0 || m > 11 || d < 1 || d > 31 || y < 1900 || y > 2200) return null;
  const t = new Date(Date.UTC(y, m, d));
  return t.getUTCMonth() === m ? t.getUTCDay() : null;
}

/** The right weekday, written the way the wrong one was: full ("Thursday") or short ("Thu"), and in
 *  capitals if it was in capitals. */
function sameForm(written: string, day: number): string {
  const out = /day$/i.test(written) ? DAYS[day] : DAYS[day].slice(0, 3);
  return written.length > 1 && written === written.toUpperCase() ? out.toUpperCase() : out;
}

/** A cell or phrase that is a whole date: "24 December 2026", "24 Dec, 2026", "December 24, 2026",
 *  "2026-12-24" or "24/12/2026" (Indian day-first order). */
function dateOf(text: string): number | null {
  const t = text.replace(/\*\*/g, "").trim();
  let m = t.match(new RegExp(`^(?:${DAY_RE},?\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+${MONTH_RE}\\.?,?\\s+(\\d{4})$`, "i"));
  if (m) return weekdayOf(+m[5], monthIndex(m[4]), +m[3]);
  m = t.match(new RegExp(`^(?:${DAY_RE},?\\s+)?${MONTH_RE}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})$`, "i"));
  if (m) return weekdayOf(+m[5], monthIndex(m[3]), +m[4]);
  m = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return weekdayOf(+m[1], +m[2] - 1, +m[3]);
  m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return weekdayOf(+m[3], +m[2] - 1, +m[1]);
  return null;
}

export function fixWeekdays(md: string): string {
  const dayWord = new RegExp(`\\b${DAY_RE}\\b`, "i");
  let out = md
    // "Wednesday 24 December 2026", "Wed, 24th Dec 2026"
    .replace(new RegExp(`\\b${DAY_RE}(,?\\s+)(\\d{1,2})(st|nd|rd|th)?(\\s+)${MONTH_RE}(\\.?,?\\s+)(\\d{4})\\b`, "gi"),
      (all, a, b, sep, d, suf, sp, mon, sp2, y) => {
        const w = weekdayOf(+y, monthIndex(mon), +d);
        return w === null ? all : `${sameForm(a + (b ?? ""), w)}${sep}${d}${suf ?? ""}${sp}${mon}${sp2}${y}`;
      })
    // "Wednesday, December 24, 2026"
    .replace(new RegExp(`\\b${DAY_RE}(,?\\s+)${MONTH_RE}(\\.?\\s+)(\\d{1,2})(st|nd|rd|th)?(,?\\s+)(\\d{4})\\b`, "gi"),
      (all, a, b, sep, mon, sp, d, suf, sp2, y) => {
        const w = weekdayOf(+y, monthIndex(mon), +d);
        return w === null ? all : `${sameForm(a + (b ?? ""), w)}${sep}${mon}${sp}${d}${suf ?? ""}${sp2}${y}`;
      })
    // "24 December 2026 (Wednesday)"
    .replace(new RegExp(`\\b(\\d{1,2})(st|nd|rd|th)?(\\s+)${MONTH_RE}(\\.?,?\\s+)(\\d{4})(,?\\s*\\(?)${DAY_RE}\\b`, "gi"),
      (all, d, suf, sp, mon, sp2, y, sep, a, b) => {
        const w = weekdayOf(+y, monthIndex(mon), +d);
        return w === null ? all : `${d}${suf ?? ""}${sp}${mon}${sp2}${y}${sep}${sameForm(a + (b ?? ""), w)}`;
      });

  // Tables: a row with one whole-date cell and one cell that is only a weekday name.
  out = out
    .split("\n")
    .map((line) => {
      if (!/^\s*\|.*\|\s*$/.test(line)) return line;
      const cells = line.split("|");
      const dates = cells.map((c) => dateOf(c)).filter((w): w is number => w !== null);
      if (dates.length !== 1) return line;
      return cells
        .map((c) => {
          const bare = c.replace(/\*\*/g, "").trim();
          if (!bare || !new RegExp(`^${DAY_RE}$`, "i").test(bare) || !dayWord.test(bare)) return c;
          return c.replace(bare, sameForm(bare, dates[0]));
        })
        .join("|");
    })
    .join("\n");
  return out;
}

// ---- "N days after Step K" ----------------------------------------------------------------------
// Customer Follow-up (tool-14), batch 4 follow-up (Dec 29 2026): "4 January 2027 (7 days after Step 2)" when
// Step 2 was 30 December 2026, 5 days earlier. The gap is worked out here from the two dates; when Step K's
// date can't be found the label is dropped rather than left wrong.

const FULL_DATE = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+${MONTH_RE}\\.?,?\\s+(\\d{4})\\b|\\b${MONTH_RE}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`, "i");

/** Days since 1970 for the first whole date in a piece of text, or null. */
function dayNumber(text: string): number | null {
  const m = FULL_DATE.exec(text.replace(/\*\*/g, ""));
  if (!m) return null;
  const [y, mon, d] = m[1] ? [+m[3], monthIndex(m[2]), +m[1]] : [+m[6], monthIndex(m[4]), +m[5]];
  if (weekdayOf(y, mon, d) === null) return null;
  return Date.UTC(y, mon, d) / 86_400_000;
}

export function fixDaysAfter(md: string): string {
  if (!/\bdays?\s+after\s+step\s*\d/i.test(md)) return md;
  const lines = md.split("\n");
  // Each step's date: the first whole date on or after the line that names the step, before the next step.
  const stepDate = new Map<number, number>();
  let step = 0;
  for (const l of lines) {
    const named = /(?:^\s*(?:#{1,6}\s*|\*\*|\|\s*(?:\*\*)?)\s*)step\s*(\d+)\b/i.exec(l);
    if (named) step = +named[1];
    if (!step || stepDate.has(step)) continue;
    const day = dayNumber(l.replace(/\(\s*\d+\s+days?\s+after[^)]*\)/gi, ""));
    if (day !== null) stepDate.set(step, day);
  }
  const label = new RegExp(`(${FULL_DATE.source})(\\s*)\\(\\s*(\\d+)\\s+days?\\s+after\\s+step\\s*(\\d+)\\s*\\)`, "gi");
  return lines
    .map((l) =>
      l.replace(label, (all, date: string, ...rest: unknown[]) => {
        const groups = rest.slice(0, -2) as (string | undefined)[];
        const [sp, , k] = groups.slice(-3) as string[];
        const from = stepDate.get(+k);
        const to = dayNumber(date);
        if (from === undefined || to === null || to <= from) return date;
        const n = to - from;
        return `${date}${sp}(${n} ${n === 1 ? "day" : "days"} after Step ${k})`;
      }),
    )
    .join("\n");
}

/**
 * A section's instruction copied into its heading ("## Countdown calendar (table: day, channel, action)") is taken
 * off the heading (Festive Campaign Planner, retest Dec 29). Only headings change; tables and text are left alone.
 */
export function dropSectionNotes(md: string): string {
  return md.replace(/^(#{1,6}[ \t]+.*?)[ \t]*\((?:table|list|bullets?|one line|show maths?)\s*:[^)\n]*\)[ \t]*$/gim, "$1");
}

/** Small clean-ups on a finished result: ``double backtick`` code (shown with a stray backtick in Text and
 *  Word), and digit grouping. Code blocks are left alone. */
export function tidyResult(md: string): string {
  return fixWeekdays(cleanPlaceholders(repairRunningBalances(dropSectionNotes(md)).md))
    .split(/(```[\s\S]*?```)/g)
    .map((part, i) =>
      i % 2
        ? part
        : fixDigitGrouping(part.replace(/(?<!`)``(?!`)\s?([^`\n]+?)\s?(?<!`)``(?!`)/g, "`$1`").replace(/\bSquare\s*1:0?8\b/g, "Square 1:1")),
    )
    .join("");
}

// ---- Running-balance tables (cash flow forecasts) ------------------------------------------------
// Fresh run Dec 23, 2026 (F020, F021): a 13-week forecast whose week 13 closing was ₹7,47,000 when its own
// row (9,67,000 + 12,40,000 − 6,35,000) gives ₹15,72,000, a Cash In total that didn't add up, a Total row
// that summed the Opening and Closing columns, and a "lowest cash point" that was not the lowest week.

const fmtIN = (n: number) => {
  const neg = n < 0;
  const s = Math.round(Math.abs(n)).toLocaleString("en-IN");
  return neg ? `-${s}` : s;
};

interface BalanceCols { open: number; inn: number; out: number; close: number }

function balanceColumns(head: string[]): BalanceCols | null {
  const h = head.map((c) => c.replace(/\*\*|__/g, "").trim().toLowerCase());
  const find = (re: RegExp) => h.findIndex((c) => re.test(c));
  const open = find(/^opening\b|\bopening (cash|balance)\b/);
  const close = find(/^closing\b|\bclosing (cash|balance)\b/);
  const inn = find(/\bcash in\b|\binflows?\b|\breceipts?\b|^in\b/);
  const out = find(/\bcash out\b|\boutflows?\b|\bpayments?\b|^out\b/);
  if ([open, close, inn, out].some((i) => i < 1) || new Set([open, close, inn, out]).size < 4) return null;
  return { open, inn, out, close };
}

type Row = string[];
const splitRow = (line: string): Row => line.trim().replace(/^\||\|$/g, "").split("|");
const joinRow = (r: Row) => `| ${r.map((c) => c.trim()).join(" | ")} |`;
const isRule = (r: Row) => r.every((c) => /^\s*:?-{2,}:?\s*$/.test(c));
const isTotal = (r: Row) => /^\**\s*(grand\s+)?total\b/i.test((r[0] ?? "").trim());
const bold = (orig: string, value: string) => (/\*\*/.test(orig) ? `**${value}**` : value);

/** Rows of a running-balance table whose figures don't chain: closing ≠ opening + in − out, or a week's
 *  opening ≠ the week before's closing, or a Total row that doesn't add up. */
export function runningBalanceProblems(md: string): string[] {
  const { problems } = repairRunningBalances(md);
  return problems;
}

/** Recomputes running-balance tables from their first opening figure and each row's cash in and out
 *  (those are the model's inputs; the balances are arithmetic), fixes the Total row (sums for in and out,
 *  first opening and last closing for the balances), and adds a line naming the lowest closing week when
 *  the text doesn't already give that figure. Tables without opening/in/out/closing columns are untouched. */
export function repairRunningBalances(md: string): { md: string; problems: string[] } {
  const problems: string[] = [];
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  const out: string[] = [];
  const notes: string[] = [];
  let i = 0;
  while (i < lines.length) {
    if (!/^\s*\|.*\|\s*$/.test(lines[i])) { out.push(lines[i]); i++; continue; }
    const start = i;
    while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) i++;
    const block = lines.slice(start, i);
    const rows = block.map(splitRow);
    const cols = rows.length >= 4 ? balanceColumns(rows[0]) : null;
    if (!cols) { out.push(...block); continue; }
    const body = rows.map((r, k) => ({ r, k })).slice(1).filter(({ r }) => !isRule(r));
    const data = body.filter(({ r }) => !isTotal(r));
    const total = body.find(({ r }) => isTotal(r));
    const parsed = data.map(({ r }) => ({ open: num(r[cols.open] ?? ""), inn: num(r[cols.inn] ?? "") ?? 0, out: num(r[cols.out] ?? "") ?? 0, close: num(r[cols.close] ?? "") }));
    if (parsed.length < 2 || parsed[0].open === null || parsed.some((p) => p.close === null)) { out.push(...block); continue; }
    const newRows = rows.map((r) => [...r]);
    let bal = parsed[0].open as number;
    let low = { v: Infinity, label: "" };
    let changed = false;
    parsed.forEach((p, n) => {
      const r = newRows[data[n].k];
      if (p.open !== null && Math.abs((p.open as number) - bal) > 1.5) {
        problems.push(`Row "${r[0].trim()}" opens at ${r[cols.open].trim()} but the row before closes at ${fmtIN(bal)}`);
        r[cols.open] = bold(r[cols.open], fmtIN(bal));
        changed = true;
      }
      const close = bal + p.inn - p.out;
      if (Math.abs((p.close as number) - close) > 1.5) {
        problems.push(`Row "${r[0].trim()}" closes at ${r[cols.close].trim()} but ${fmtIN(bal)} + ${fmtIN(p.inn)} − ${fmtIN(p.out)} = ${fmtIN(close)}`);
        r[cols.close] = bold(r[cols.close], fmtIN(close));
        changed = true;
      }
      if (close < low.v) low = { v: close, label: `${r[0].trim()}${r[1] && ![cols.open, cols.inn, cols.out, cols.close].includes(1) ? ` (${r[1].trim()})` : ""}` };
      bal = close;
    });
    if (total) {
      const t = newRows[total.k];
      const want: Record<number, number> = {
        [cols.inn]: parsed.reduce((a, p) => a + p.inn, 0),
        [cols.out]: parsed.reduce((a, p) => a + p.out, 0),
        [cols.open]: parsed[0].open as number,
        [cols.close]: bal,
      };
      for (const [c, v] of Object.entries(want)) {
        const ci = Number(c);
        const have = num(t[ci] ?? "");
        if (have === null || Math.abs(have - v) > 1.5) {
          problems.push(`The Total row's ${rows[0][ci].trim()} says ${(t[ci] ?? "").trim() || "nothing"} but should be ${fmtIN(v)}`);
          t[ci] = bold(t[ci] ?? "", fmtIN(v));
          changed = true;
        }
      }
    }
    out.push(...(changed ? newRows.map((r, k) => (isRule(rows[k]) ? block[k] : joinRow(r))) : block));
    if (Number.isFinite(low.v)) notes.push(`${low.label}|${fmtIN(low.v)}|${out.length}`);
  }
  let result = out.join("\n");
  // Name the true lowest week once, under its table, when the words outside the tables don't give that figure.
  for (const n of notes.reverse()) {
    const [label, figure, at] = n.split("|");
    const prose = result.split("\n").filter((l) => !/^\s*\|/.test(l)).join("\n");
    if (prose.includes(figure)) continue;
    if (/(lowest|low point|minimum)/i.test(prose)) problems.push(`The lowest closing cash in the table is ${figure} in ${label}; make the summary and danger weeks say so`);
    const ls = result.split("\n");
    ls.splice(Number(at), 0, "", `**Lowest closing cash in this table:** ₹${figure} in ${label}.`);
    result = ls.join("\n");
  }
  return { md: result, problems };
}

/** Everything about a finished result worth one rewrite: figure placeholders and totals that don't add up. */
// ---- Written multiplications -------------------------------------------------------------------
// Fresh run Dec 23, 2026 (F038, Market Sizing Lab): "Calculated (2,50,000 clinics × ₹6,000/year)" next
// to ₹15,00,00,00,000 (ten times too much; the summary table had ₹1,50,00,00,000), and "30,000 clinics ×
// 37.5%" next to 3,375 clinics (that is 11,250). A calculation the result writes out must give the figure
// written beside it.

/** A number as written in Indian results: "2,50,000", "₹6,000", "37.5%", "₹18 crore", "1.2 lakh". */
function readFigure(raw: string): { value: number; pct: boolean } | null {
  const m = raw.match(/(-?\d[\d,]*(?:\.\d+)?)\s*(%|crore|cr\b|lakh|lac|l\b|k\b)?/i);
  if (!m) return null;
  const n = parseFloat(m[1].replace(/,/g, ""));
  if (!isFinite(n)) return null;
  const unit = (m[2] ?? "").toLowerCase();
  if (unit === "%") return { value: n / 100, pct: true };
  const mult = unit === "crore" || unit === "cr" ? 1e7 : unit === "lakh" || unit === "lac" || unit === "l" ? 1e5 : unit === "k" ? 1e3 : 1;
  return { value: n * mult, pct: false };
}

const NUM = String.raw`₹?\s*\d[\d,]*(?:\.\d+)?\s*(?:%|crore|lakh)?`;
// "30,000 clinics × 37.5%", "₹6,000/year × 3,375": a number, a few words or a /unit, then × and a number.
const PRODUCT_RE = new RegExp(String.raw`(${NUM})(?:\s*\/\s*[a-z]+|\s+[a-z][a-z-]*){0,3}((?:\s*[×✕]\s*${NUM}(?:\s*\/\s*[a-z]+|\s+[a-z][a-z-]*){0,3})+)`, "gi");

function productOf(expr: string): { value: number; text: string; weighty: boolean } | null {
  const parts = expr.split(/[×✕]/);
  if (parts.length < 2) return null;
  let value = 1;
  let weighty = false;
  for (const part of parts) {
    const f = readFigure(part);
    if (!f) return null;
    value *= f.value;
    if (f.pct || /₹/.test(part) || f.value >= 1000) weighty = true;
  }
  return { value, text: expr.trim(), weighty };
}

const close = (a: number, b: number) => Math.abs(a - b) <= Math.max(1, Math.abs(b) * 0.005);

export function multiplicationProblems(md: string): string[] {
  const problems: string[] = [];
  const fmt = (n: number) => (Math.abs(n) >= 100 ? Math.round(n).toLocaleString("en-IN") : String(Math.round(n * 100) / 100));
  for (const line of md.split("\n")) {
    if (/^\s*\|.*\|\s*$/.test(line) && !/^\s*\|[\s:|-]+\|\s*$/.test(line)) {
      const cells = line.split("|").slice(1, -1);
      cells.forEach((cell, i) => {
        if ((cell.match(/[×✕]/g) ?? []).length === 0 || /=/.test(cell)) return;
        PRODUCT_RE.lastIndex = 0;
        const m = PRODUCT_RE.exec(cell);
        if (!m) return;
        const p = productOf(m[0]);
        if (!p || !p.weighty) return;
        // The figure beside it: other cells of the row that hold exactly one weighty number.
        const others = cells
          .filter((_, j) => j !== i)
          .map((c) => c.replace(/\*\*/g, "").trim())
          .filter((c) => (c.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).length === 1 && /(₹|\d{3,}|%|crore|lakh)/i.test(c))
          .map((c) => ({ c, f: readFigure(c) }))
          .filter((x): x is { c: string; f: { value: number; pct: boolean } } => !!x.f);
        if (!others.length || others.some((o) => close(o.f.value, p.value))) return;
        problems.push(`"${p.text}" gives ${fmt(p.value)}, but the same table row says ${others.map((o) => o.c).join(" / ")}; correct the figure (and every place that repeats it) or the calculation`);
      });
    } else {
      // Prose: "2,50,000 × ₹6,000 = ₹15,00,00,00,000"
      const re = new RegExp(String.raw`(${NUM}(?:\s*\/\s*[a-z]+|\s+[a-z][a-z-]*){0,3}(?:\s*[×✕]\s*${NUM}(?:\s*\/\s*[a-z]+|\s+[a-z][a-z-]*){0,3})+)\s*=\s*(${NUM})`, "gi");
      for (const m of line.matchAll(re)) {
        const p = productOf(m[1]);
        const r = readFigure(m[2]);
        if (!p || !p.weighty || !r || close(r.value, p.value)) continue;
        problems.push(`"${m[0].trim()}" is wrong: ${p.text} gives ${fmt(p.value)}; correct it and every place that repeats it`);
      }
    }
  }
  return problems.slice(0, 8);
}

/**
 * Empties the Actual columns (and, beside one, the variance columns) of a tracker for weeks that have not
 * happened yet, and rows labelled Actual. The 90-Day Marketing Plan's scorecard came back with the targets
 * copied into "Actual (Week 1..4)" (dev-site re-test, Dec 27 2026). A column of today's figures
 * ("Actual today", "Current actual") is left alone, and so are the Funnel section, whose target-against-plan
 * figures are worked out, and everything outside tables.
 */
export function emptyActualColumns(md: string): string {
  const isActual = (c: string) => /\bactuals?\b|वास्तविक/i.test(c) && !/\b(today|now|current|currently|so far|baseline|last)\b/i.test(c);
  const isVariance = (c: string) => /\bvariance\b/i.test(c);
  let header: string[] | null = null;
  let blank = new Set<number>();
  let actualRow = false; // an "Actual" row was seen in this table, so its "Variance" rows are results too
  let funnel = false;
  return md
    .split("\n")
    .map((line) => {
      if (!/^\s*\|.*\|\s*$/.test(line)) {
        header = null;
        if (/^##\s/.test(line)) funnel = /funnel|फ़नल|फनल/i.test(line);
        return line;
      }
      if (funnel) return line;
      const cells = line.trim().split(/(?<!\\)\|/).slice(1, -1);
      if (!header) {
        header = cells;
        const actual = cells.some(isActual);
        actualRow = false;
        blank = new Set(cells.flatMap((c, i) => (i > 0 && (isActual(c) || (actual && isVariance(c))) ? [i] : [])));
        return line;
      }
      if (cells.every((c) => /^\s*:?-+:?\s*$/.test(c))) return line;
      // Weeks across the top and an "Actual" row under each metric: everything after the label is a result.
      const label = cells.slice(0, 2).findIndex((c) => /^[\s*_]*(actuals?\b|वास्तविक)/i.test(c) ? isActual(c) : actualRow && /^[\s*_]*variance\b/i.test(c));
      if (label >= 0) actualRow = true;
      const out = cells.map((c, i) => (blank.has(i) || (label >= 0 && i > label) ? "  " : c));
      return out.every((c, i) => c === cells[i]) ? line : `|${out.join("|")}|`;
    })
    .join("\n");
}

/** keepBlanks: the app's result is meant to keep blanks for the customer to fill in (a minutes template's
 *  [meeting date], an annual report's missing accounts lines), so those are not sent back as unfinished. */
export function resultProblems(md: string, opts: { keepBlanks?: boolean } = {}): string[] {
  const ph = opts.keepBlanks ? [] : figurePlaceholders(md);
  return [
    ...(ph.length ? [`unfinished placeholders where a figure or date should be: ${ph.slice(0, 12).join(", ")}`] : []),
    ...tableTotalProblems(md),
    ...runningBalanceProblems(md),
    ...multiplicationProblems(md),
  ];
}
