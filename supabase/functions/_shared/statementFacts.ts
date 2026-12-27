// Bank Statement Analyser: the Debit and Credit columns of a statement, counted and summed here in code
// instead of by the model. Dev-site bug report, Dec 27 2026: a result's "total outflow" was not the sum of
// its debit rows, and category counts did not match the rows. The totals go into the prompt as fixed facts,
// and a result whose totals differ from them is sent back once to be redone.
//
// Read only from text with real column breaks (a CSV, a tab-separated paste from net banking or Excel, a
// Markdown table, or columns two or more spaces apart with every cell present). Text pulled from a PDF
// joins its columns with single spaces, so it gives no totals and the model works from the rows as before.
// No imports, so the tests run it under Node as well as Deno.

export const BANK_STATEMENT_APP = "bank-statement-analyser";

export interface MonthTotals {
  /** "2026-12" */
  key: string;
  /** "December 2026" */
  label: string;
  debitPaise: number;
  creditPaise: number;
  debitRows: number;
  creditRows: number;
}

export interface StatementTotals {
  debitRows: number;
  creditRows: number;
  debitPaise: number;
  creditPaise: number;
  /** In date order; empty when a counted row's date could not be read. */
  months: MonthTotals[];
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

const words = (cell: string) => ` ${cell.toLowerCase().replace(/[^a-z]+/g, " ").trim()} `;
const isDebitHead = (c: string) => /\s(debit|debits|withdrawal|withdrawals|withdrawn|dr|paid out|money out|outflow)\s/.test(words(c)) && !/\sbalance\s/.test(words(c));
const isCreditHead = (c: string) => /\s(credit|credits|deposit|deposits|deposited|cr|paid in|money in|inflow)\s/.test(words(c)) && !/\sbalance\s/.test(words(c));
const isAmountHead = (c: string) => /\s(amount|amt)\s/.test(words(c)) && !isDebitHead(c) && !isCreditHead(c) && !/\sbalance\s/.test(words(c));
const isTypeHead = (c: string) => (isDebitHead(c) && isCreditHead(c)) || /^\s(type|txn type|transaction type)\s$/.test(words(c));
const isDateHead = (c: string) => /\sdate\s/.test(words(c));

type Delim = "\t" | "|" | "," | ";" | "spaces";
const DELIMS: Delim[] = ["\t", "|", ",", ";", "spaces"];

function splitCells(line: string, d: Delim): string[] {
  if (d === "spaces") return line.trim().split(/ {2,}|\t/);
  if (d === "|") return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
  if (d === "\t") return line.split("\t").map((c) => c.trim());
  // CSV: a quoted cell may hold the delimiter ("1,250.00").
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') { cur += '"'; i++; } else quoted = !quoted;
    } else if (ch === d && !quoted) { out.push(cur.trim()); cur = ""; } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

/** An amount cell: "1,250.00", "₹1,250", "1,250.00 Dr", "(500)". null for an empty cell or "-". */
export function readAmount(cell: string): number | null {
  const t = cell.replace(/₹|\bRs\.?|\bINR\b|(dr|cr)\.?$/gi, "").replace(/[,\s]/g, "").replace(/^\((.*)\)$/, "$1").replace(/^[-+−]/, "");
  if (!t || !/^\d+(\.\d+)?$/.test(t)) return null;
  const n = Math.round(parseFloat(t) * 100);
  return Number.isFinite(n) ? n : null;
}

/** The year and month of a statement date: 05/12/2026, 05-12-26, 2026-12-05, 05 Dec 2026, 05-Dec-26, Dec 5, 2026. */
export function readDate(cell: string): { y: number; m: number } | null {
  const t = cell.trim();
  const year = (y: string) => (y.length === 2 ? 2000 + parseInt(y, 10) : parseInt(y, 10));
  let m = t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (m) return ok(parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10));
  // Indian statements put the day first.
  m = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})\b/);
  if (m) return ok(year(m[3]), parseInt(m[2], 10), parseInt(m[1], 10));
  m = t.match(/^(\d{1,2})(?:st|nd|rd|th)?[-\s/.]([A-Za-z]{3,9})[-\s/.,]+(\d{2}|\d{4})\b/);
  if (m) return ok(year(m[3]), monthOf(m[2]), parseInt(m[1], 10));
  m = t.match(/^([A-Za-z]{3,9})[-\s.]+(\d{1,2}),?\s+(\d{4})\b/);
  if (m) return ok(parseInt(m[3], 10), monthOf(m[1]), parseInt(m[2], 10));
  return null;
}
function monthOf(name: string): number {
  const k = name.toLowerCase().slice(0, 3);
  return MONTHS.findIndex((x) => x.startsWith(k)) + 1;
}
function ok(y: number, m: number, d: number): { y: number; m: number } | null {
  return y >= 1990 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31 ? { y, m } : null;
}

interface Layout {
  delim: Delim;
  width: number;
  date: number;
  debit: number;
  credit: number;
  amount: number;
  type: number;
}

function headerOf(line: string): Layout | null {
  for (const delim of DELIMS) {
    const cells = splitCells(line, delim);
    if (cells.length < 3) continue;
    const find = (f: (c: string) => boolean) => cells.findIndex(f);
    const date = find(isDateHead);
    const type = find(isTypeHead);
    const debit = cells.findIndex((c, i) => i !== type && isDebitHead(c) && !isCreditHead(c));
    const credit = cells.findIndex((c, i) => i !== type && isCreditHead(c) && !isDebitHead(c));
    const amount = find(isAmountHead);
    if (date < 0) continue;
    if (debit >= 0 && credit >= 0 && debit !== credit) return { delim, width: cells.length, date, debit, credit, amount: -1, type: -1 };
    if (amount >= 0 && type >= 0) return { delim, width: cells.length, date, debit: -1, credit: -1, amount, type };
  }
  return null;
}

const SKIP_ROW = /\b(total|opening|closing|brought forward|carried forward|b\/f|c\/f)\b/i;

/**
 * Counts and sums the debit and credit rows of every statement table in `text`. null when no table with
 * a date column and Debit/Credit (or Amount + Dr/Cr) columns is found, or fewer than 2 rows are read.
 */
export function statementTotals(text: string): StatementTotals | null {
  let layout: Layout | null = null;
  const t: StatementTotals = { debitRows: 0, creditRows: 0, debitPaise: 0, creditPaise: 0, months: [] };
  const months = new Map<string, MonthTotals>();
  let undated = false;
  for (const raw of text.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.replace(/\s+$/, "");
    if (!line.trim() || /^\s*\|?[\s:|-]+\|?\s*$/.test(line)) continue;
    const head = headerOf(line);
    if (head) { layout = head; continue; }
    if (!layout) continue;
    const cells = splitCells(line, layout.delim);
    // With space-separated columns an empty cell vanishes, so only a full row can be read safely.
    if (layout.delim === "spaces" ? cells.length !== layout.width : cells.length < layout.width - 1) continue;
    const when = readDate(cells[layout.date] ?? "");
    // A dated row is a transaction (its narration may well say "TOTAL"); an undated one may be a total line.
    if (!when && (!/\d/.test(cells[layout.date] ?? "") || SKIP_ROW.test(cells.join(" ")))) continue;
    let debit = 0;
    let credit = 0;
    if (layout.debit >= 0) {
      debit = readAmount(cells[layout.debit] ?? "") ?? 0;
      credit = readAmount(cells[layout.credit] ?? "") ?? 0;
    } else {
      const amt = readAmount(cells[layout.amount] ?? "") ?? 0;
      const kind = words(cells[layout.type] ?? "");
      if (/\s(dr|debit|d|withdrawal)\s/.test(kind)) debit = amt;
      else if (/\s(cr|credit|c|deposit)\s/.test(kind)) credit = amt;
    }
    if (!debit && !credit) continue;
    if (!when) undated = true;
    const key = when ? `${when.y}-${String(when.m).padStart(2, "0")}` : "";
    let mt = months.get(key);
    if (when && !mt) {
      mt = { key, label: `${MONTHS[when.m - 1][0].toUpperCase()}${MONTHS[when.m - 1].slice(1)} ${when.y}`, debitPaise: 0, creditPaise: 0, debitRows: 0, creditRows: 0 };
      months.set(key, mt);
    }
    if (debit) { t.debitRows++; t.debitPaise += debit; if (mt) { mt.debitRows++; mt.debitPaise += debit; } }
    if (credit) { t.creditRows++; t.creditPaise += credit; if (mt) { mt.creditRows++; mt.creditPaise += credit; } }
  }
  if (t.debitRows + t.creditRows < 2) return null;
  t.months = undated ? [] : [...months.values()].sort((a, b) => a.key.localeCompare(b.key));
  return t;
}

/** ₹1,23,456.50, or ₹1,23,456 when there are no paise. */
export function rupees(paise: number): string {
  const hasPaise = paise % 100 !== 0;
  return `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: hasPaise ? 2 : 0, maximumFractionDigits: 2 })}`;
}

const rows = (n: number, kind = "") => `${n} ${kind}${kind ? " " : ""}row${n === 1 ? "" : "s"}`;

/** The totals as lines for the prompt. */
export function statementFacts(t: StatementTotals): string {
  const net = t.creditPaise - t.debitPaise;
  const lines = [
    "Totals worked out by the app from the statement's Debit and Credit columns (fixed facts: use exactly these figures, and make every table and total in the result agree with them):",
    `- Money out: ${rows(t.debitRows, "debit")}, adding up to ${rupees(t.debitPaise)}. This is the total outflow.`,
    `- Money in: ${rows(t.creditRows, "credit")}, adding up to ${rupees(t.creditPaise)}. This is the total inflow.`,
    `- Difference: ${net >= 0 ? `${rupees(net)} more came in than went out` : `${rupees(-net)} more went out than came in`}.`,
  ];
  if (t.months.length > 1) {
    lines.push("- By month:");
    for (const m of t.months) lines.push(`  - ${m.label}: out ${rupees(m.debitPaise)} (${rows(m.debitRows)}), in ${rupees(m.creditPaise)} (${rows(m.creditRows)})`);
  }
  return lines.join("\n");
}

/** Every number written in a piece of text, in paise ("₹1,23,456.50" and "1,23,457" both count). */
function numbersIn(text: string): number[] {
  return [...text.matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) => Math.round(parseFloat(m[0].replace(/,/g, "")) * 100)).filter(Number.isFinite);
}
/** Rupee figures written in full (₹1,23,456 or Rs 1,23,456.50), in paise; "₹1.2 lakh" is too rounded to judge and is left out. */
function rupeeFiguresIn(text: string): number[] {
  return [...text.matchAll(/(?:₹|\bRs\.?|\bINR)\s?(\d[\d,]*(?:\.\d+)?)(?!\s*(?:lakhs?|lacs?|crores?|cr|k)\b)(?!\d|[.,]\d)/gi)]
    .map((m) => Math.round(parseFloat(m[1].replace(/,/g, "")) * 100))
    .filter(Number.isFinite);
}
/** Within a rupee of the figure (a total rounded to whole rupees still matches). */
const near = (a: number, b: number) => Math.abs(a - b) <= 100;

const OUT_HEAD = /\b(out|outflow|outflows|debits?|withdrawals?|money out)\b/i;
const IN_HEAD = /\b(in|inflow|inflows|credits?|deposits?|money in|received)\b/i;
const OUT_LINE = /\btotal\s+(outflow|outgoings?|debits?|withdrawals?|money out)\b|\bmoney out\b[^|\n]{0,20}\btotal\b/i;
const IN_LINE = /\btotal\s+(inflow|credits?|deposits?|money in)\b|\bmoney in\b[^|\n]{0,20}\btotal\b/i;

/** What in a result disagrees with the statement's own totals, as instructions for one rewrite. */
export function statementProblems(md: string, t: StatementTotals): string[] {
  const problems: string[] = [];
  const all = numbersIn(md);
  const outTxt = `${rupees(t.debitPaise)} (the sum of all ${rows(t.debitRows, "debit")})`;
  const inTxt = `${rupees(t.creditPaise)} (the sum of all ${rows(t.creditRows, "credit")})`;
  if (!all.some((n) => near(n, t.debitPaise))) problems.push(`The total outflow is ${outTxt}; the result never shows it`);
  if (!all.some((n) => near(n, t.creditPaise))) problems.push(`The total inflow is ${inTxt}; the result never shows it`);

  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  for (const line of lines) {
    if (/^\s*\|/.test(line)) continue;
    const check = (re: RegExp, want: number, txt: string, what: string) => {
      const m = line.match(re);
      if (!m || m.index === undefined) return;
      const after = rupeeFiguresIn(line.slice(m.index));
      if (after.length && !near(after[0], want)) problems.push(`"${line.trim().slice(0, 100)}" is wrong: the ${what} is ${txt}`);
    };
    check(OUT_LINE, t.debitPaise, outTxt, "total outflow");
    check(IN_LINE, t.creditPaise, inTxt, "total inflow");
  }

  // Tables: a Total row's money-out / money-in column, a category table's Total, and each month's row.
  let table: string[][] = [];
  const monthOfCell = (cell: string): MonthTotals | undefined => {
    const m = cell.match(/\b([A-Za-z]{3,9})[\s,'-]*(\d{2}|\d{4})?\b/);
    if (!m) return undefined;
    const idx = MONTHS.findIndex((x) => x.startsWith(m[1].toLowerCase().slice(0, 3)) && m[1].toLowerCase().length >= 3 && x.startsWith(m[1].toLowerCase()));
    if (idx < 0) return undefined;
    const year = m[2] ? (m[2].length === 2 ? 2000 + parseInt(m[2], 10) : parseInt(m[2], 10)) : null;
    const hits = t.months.filter((x) => parseInt(x.key.slice(5), 10) === idx + 1 && (year === null || parseInt(x.key, 10) === year));
    return hits.length === 1 ? hits[0] : undefined;
  };
  const cellPaise = (c: string): number | null => {
    const n = numbersIn(c.replace(/\*\*/g, ""));
    return n.length === 1 && !/%/.test(c) ? n[0] : null;
  };
  const flush = () => {
    if (table.length >= 3) {
      const [head, ...body] = table;
      const bodyRows = body.filter((r) => !r.every((c) => /^\s*:?-{2,}:?\s*$/.test(c)));
      const outCol = head.findIndex((h, i) => i > 0 && OUT_HEAD.test(h) && !IN_HEAD.test(h.replace(OUT_HEAD, "")) && !/net|balance|share|%|average|avg/i.test(h));
      const inCol = head.findIndex((h, i) => i > 0 && IN_HEAD.test(h) && !OUT_HEAD.test(h) && !/net|balance|share|%|average|avg/i.test(h));
      // A budget or plan table holds monthly figures, not the statement's totals.
      const planned = head.some((h) => /budget|target|suggested|plan|goal/i.test(h));
      const isCategory = /categor/i.test(head[0] ?? "") && !planned;
      const catTotalCol = isCategory ? head.findIndex((h, i) => i > 0 && /^\s*\**\s*total\b/i.test(h) && !/average|avg|share|%|month/i.test(h)) : -1;
      const catCountCol = isCategory ? head.findIndex((h, i) => i > 0 && /\b(number|count|no\.?|payments|transactions|txns)\b/i.test(h) && !/average|avg|share|%|₹|amount|total/i.test(h)) : -1;
      for (const r of planned ? [] : bodyRows) {
        const first = (r[0] ?? "").replace(/\*\*/g, "").trim();
        const isTotal = /^(grand\s+)?total\b/i.test(first);
        const month = !isTotal && t.months.length > 1 ? monthOfCell(first) : undefined;
        const want = (col: number, total: number, m?: number) => {
          if (col < 0) return;
          const v = cellPaise(r[col] ?? "");
          const target = isTotal ? total : m;
          if (v === null || target === undefined || near(v, target)) return;
          problems.push(`In the table "${head.map((h) => h.trim()).join(" | ").slice(0, 80)}", the ${first} row's ${head[col].trim()} says ${(r[col] ?? "").trim()} but the statement's rows give ${rupees(target)}`);
        };
        if (isTotal) {
          want(outCol, t.debitPaise);
          want(inCol, t.creditPaise);
          want(catTotalCol, t.debitPaise);
          const count = catCountCol >= 0 ? cellPaise(r[catCountCol] ?? "") : null;
          if (count !== null && count !== t.debitRows * 100) {
            problems.push(`In the table "${head.map((h) => h.trim()).join(" | ").slice(0, 80)}", the Total row's ${head[catCountCol].trim()} says ${(r[catCountCol] ?? "").trim()} but the statement has ${rows(t.debitRows, "debit")}; count each category's own rows`);
          }
        } else if (month) {
          want(outCol, t.debitPaise, month.debitPaise);
          want(inCol, t.creditPaise, month.creditPaise);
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
  return [...new Set(problems)].slice(0, 8);
}
