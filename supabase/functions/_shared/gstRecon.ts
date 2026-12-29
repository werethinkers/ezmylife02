// GST Reconciliation Check: the purchase register and GSTR-2B matched and totalled in code.
// Dev-site bug report, batch 5 (Dec 29 2026, F103): the report's totals per tax head and its input credit at risk
// were wrong (the test pair should give ₹4,500 at risk, and matched invoices of IGST ₹23,400, CGST 0, SGST 0).
// Rows are matched on supplier GSTIN + invoice number. ITC at risk = tax on invoices in the books but not in 2B
// + every positive (books − 2B) difference on a matched pair. The groups and totals go into the prompt as facts.
// No imports, so the tests run it under Node as well as Deno.

export const GST_RECON_APP = "gst-reconciliation-check";

export const TOLERANCE = 10;

export interface Invoice { gstin: string; invoice: string; key: string; taxable: number; igst: number; cgst: number; sgst: number }
interface Heads { igst: number; cgst: number; sgst: number }

const amount = (s: string | undefined) => {
  const v = parseFloat(String(s ?? "").replace(/[₹,\s"]/g, ""));
  return isFinite(v) ? v : 0;
};
const cells = (line: string) => {
  const sep = line.includes("\t") ? "\t" : line.includes("|") ? "|" : ",";
  const out: string[] = [];
  let cur = "", quoted = false;
  for (const ch of line) {
    if (ch === '"') quoted = !quoted;
    else if (ch === sep && !quoted) { out.push(cur.trim()); cur = ""; }
    else cur += ch;
  }
  out.push(cur.trim());
  return sep === "|" ? out.filter((c, i, a) => !(c === "" && (i === 0 || i === a.length - 1))) : out;
};
const col = (head: string[], re: RegExp) => head.findIndex((h) => re.test(h));
const keyOf = (gstin: string, inv: string) => `${gstin.toUpperCase().replace(/\s/g, "")}#${inv.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^0+(?=\d)/, "")}`;

/** Each table in the text whose header names a GSTIN and an invoice number, labelled books or 2B. */
export function readTables(text: string): { books: Invoice[]; twoB: Invoice[] } | null {
  const lines = text.split(/\r?\n/);
  const books: Invoice[] = [];
  const twoB: Invoice[] = [];
  let label: "books" | "2b" | null = null;
  let found = 0;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/2\s*-?\s*b\b|gstr[\s-]*2b/i.test(l) && !/gstin/i.test(l)) label = "2b";
    else if (/purchase|register|books|tally|ledger/i.test(l) && !/gstin/i.test(l)) label = "books";
    const head = cells(l).map((h) => h.toLowerCase());
    if (!(head.some((h) => /gstin/.test(h)) && head.some((h) => /inv/.test(h)))) continue;
    // A header row: the table runs to the first blank or non-table line.
    const g = col(head, /gstin/), n = col(head, /inv(oice)?\s*(no|num|#)|^inv|invoice/);
    const ig = col(head, /igst/), cg = col(head, /cgst/), sg = col(head, /sgst|utgst/), tv = col(head, /taxable/);
    const target = label === "2b" ? twoB : label === "books" ? books : found === 0 ? books : twoB;
    found++;
    for (i = i + 1; i < lines.length; i++) {
      const row = cells(lines[i]);
      if (row.length < 3 || !/[0-9A-Z]{15}/i.test(row[g] ?? "")) { i--; break; }
      target.push({ gstin: row[g], invoice: row[n], key: keyOf(row[g], row[n] ?? ""), taxable: tv >= 0 ? amount(row[tv]) : 0, igst: ig >= 0 ? amount(row[ig]) : 0, cgst: cg >= 0 ? amount(row[cg]) : 0, sgst: sg >= 0 ? amount(row[sg]) : 0 });
    }
  }
  return books.length && twoB.length ? { books, twoB } : null;
}

const tax = (v: Heads) => v.igst + v.cgst + v.sgst;
const add = (a: Heads, b: Heads): Heads => ({ igst: a.igst + b.igst, cgst: a.cgst + b.cgst, sgst: a.sgst + b.sgst });
const ZERO: Heads = { igst: 0, cgst: 0, sgst: 0 };
const sum = (list: Heads[]) => list.reduce(add, ZERO);

export interface Recon {
  matched: { book: Invoice; twoB: Invoice }[];
  mismatched: { book: Invoice; twoB: Invoice; diff: number }[];
  booksOnly: Invoice[];
  twoBOnly: Invoice[];
  totals: { books: Heads; twoB: Heads; matched: Heads; booksOnly: Heads; twoBOnly: Heads };
  atRisk: number;
  /** The same amount split by tax head, following each invoice (retest Dec 29, F103-R: the model split it wrongly). */
  atRiskHeads: Heads;
}

export function reconcile(books: Invoice[], twoB: Invoice[]): Recon {
  const byKey = new Map(twoB.map((r) => [r.key, r]));
  const used = new Set<string>();
  const matched: Recon["matched"] = [];
  const mismatched: Recon["mismatched"] = [];
  const booksOnly: Invoice[] = [];
  for (const b of books) {
    const t = byKey.get(b.key);
    if (!t) { booksOnly.push(b); continue; }
    used.add(b.key);
    const diff = tax(b) - tax(t);
    const headsDiffer = Math.abs(b.igst - t.igst) > TOLERANCE || Math.abs(b.cgst - t.cgst) > TOLERANCE || Math.abs(b.sgst - t.sgst) > TOLERANCE;
    if (Math.abs(diff) <= TOLERANCE && !headsDiffer) matched.push({ book: b, twoB: t });
    else mismatched.push({ book: b, twoB: t, diff });
  }
  const twoBOnly = twoB.filter((r) => !used.has(r.key));
  const atRisk = booksOnly.reduce((s, r) => s + tax(r), 0) + mismatched.reduce((s, m) => s + Math.max(0, m.diff), 0);
  // A mismatch's at-risk amount is split over the heads in the proportion of each head's own (books − 2B) excess.
  const mismatchHeads = mismatched.map((m): Heads => {
    if (m.diff <= 0) return ZERO;
    const over = { igst: Math.max(0, m.book.igst - m.twoB.igst), cgst: Math.max(0, m.book.cgst - m.twoB.cgst), sgst: Math.max(0, m.book.sgst - m.twoB.sgst) };
    const t = tax(over);
    return t > 0 ? { igst: (over.igst / t) * m.diff, cgst: (over.cgst / t) * m.diff, sgst: (over.sgst / t) * m.diff } : ZERO;
  });
  const atRiskHeads = sum([...booksOnly, ...mismatchHeads]);
  return {
    matched, mismatched, booksOnly, twoBOnly,
    totals: { books: sum(books), twoB: sum(twoB), matched: sum(matched.map((m) => m.book)), booksOnly: sum(booksOnly), twoBOnly: sum(twoBOnly) },
    atRisk,
    atRiskHeads,
  };
}

const inr = (n: number) => `${n < 0 ? "−" : ""}₹${Math.round(Math.abs(n)).toLocaleString("en-IN")}`;
const heads = (h: Heads) => `IGST ${inr(h.igst)}, CGST ${inr(h.cgst)}, SGST ${inr(h.sgst)} (total ${inr(tax(h))})`;
const row = (r: Invoice) => `| ${r.gstin} | ${r.invoice} | ${inr(r.igst)} | ${inr(r.cgst)} | ${inr(r.sgst)} |`;

export function gstReconFacts(context: string): string {
  const t = readTables(context);
  if (!t) return "";
  const r = reconcile(t.books, t.twoB);
  const table = (list: Invoice[]) => (list.length ? `| Supplier GSTIN | Invoice | IGST | CGST | SGST |\n|---|---|---|---|---|\n${list.map(row).join("\n")}` : "None.");
  return [
    "Reconciliation worked out in code from the uploaded register and GSTR-2B (matched on supplier GSTIN + invoice number; tax differences up to ₹10 per invoice treated as matched). Use these groups and totals exactly; explain them, never recompute them.",
    `Total ITC in books: ${heads(r.totals.books)}. In GSTR-2B: ${heads(r.totals.twoB)}. Difference (books − 2B): ${inr(tax(r.totals.books) - tax(r.totals.twoB))}.`,
    `Matched: ${r.matched.length} invoice(s), ${heads(r.totals.matched)}.`,
    `Mismatched (in both, tax differs):${r.mismatched.length ? `\n| Supplier GSTIN | Invoice | Books tax | 2B tax | Books − 2B |\n|---|---|---|---|---|\n${r.mismatched.map((m) => `| ${m.book.gstin} | ${m.book.invoice} | ${inr(tax(m.book))} | ${inr(tax(m.twoB))} | ${inr(m.diff)} |`).join("\n")}` : " none."}`,
    `In books but not in 2B (${heads(r.totals.booksOnly)}):\n${table(r.booksOnly)}`,
    `In 2B but not in books (${heads(r.totals.twoBOnly)}):\n${table(r.twoBOnly)}`,
    `ITC at risk: tax on invoices in books but not in 2B (${inr(tax(r.totals.booksOnly))}) + positive books − 2B differences (${inr(r.mismatched.reduce((s, m) => s + Math.max(0, m.diff), 0))}) = ${inr(r.atRisk)}. Split by tax head (following each invoice): ${heads(r.atRiskHeads)}. Use this split wherever ITC at risk is broken down; never divide the total between the heads yourself.`,
  ].join("\n\n");
}
