// Invoice Generator (tool-1): builds the invoice deterministically in code, not with an LLM call, so a
// generated PDF can never show a wrong total or an unresolved placeholder. The caller (the public API's
// runNative, see _shared/nativeApis.ts) sends every box it has as `inputs`; line items arrive as groups
// of "item:<id>:<key>" boxes (one group per item) because an invoice can have any number of them.
import { serve as stdServe } from "https://deno.land/std@0.168.0/http/server.ts";
import { billed } from "../_shared/billing.ts";

const serve = (handler: (req: Request) => Promise<Response>) =>
  stdServe(billed({ tool: "tool-1-ai" }, (req) => handler(req)));

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

interface Item {
  id: string;
  name: string;
  hsn: string;
  qty: number;
  unit: string;
  rate: number;
  discountPct: number;
  taxPct: number;
}

const ITEM_KEY = /^item:([^:]+):(name|hsn|qty|unit|rate|discountPct|taxPct)$/;

function num(s: string | undefined): number {
  const n = Number(String(s ?? "").replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function money(n: number): string {
  return "₹" + round2(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Rupees in words, Indian numbering (lakh/crore) — deterministic, never asks a model. */
function inWords(rupees: number): string {
  const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const two = (n: number): string => (n < 20 ? ones[n] : `${tens[Math.floor(n / 10)]}${n % 10 ? " " + ones[n % 10] : ""}`);
  const three = (n: number): string => (n >= 100 ? `${ones[Math.floor(n / 100)]} Hundred${n % 100 ? " " + two(n % 100) : ""}` : two(n));
  let n = Math.floor(Math.max(0, rupees));
  if (n === 0) return "Zero";
  const crore = Math.floor(n / 1e7); n %= 1e7;
  const lakh = Math.floor(n / 1e5); n %= 1e5;
  const thousand = Math.floor(n / 1000); n %= 1000;
  const parts: string[] = [];
  if (crore) parts.push(`${three(crore)} Crore`);
  if (lakh) parts.push(`${three(lakh)} Lakh`);
  if (thousand) parts.push(`${three(thousand)} Thousand`);
  if (n) parts.push(three(n));
  return parts.join(" ");
}

function parseItems(inputs: Record<string, string>): Item[] {
  const byId = new Map<string, Partial<Item>>();
  for (const [key, value] of Object.entries(inputs)) {
    const m = key.match(ITEM_KEY);
    if (!m || !value) continue;
    const [, id, field] = m;
    const item = byId.get(id) ?? { id };
    if (field === "name" || field === "hsn" || field === "unit") (item as Record<string, string>)[field] = value.trim();
    else (item as Record<string, number>)[field] = num(value);
    byId.set(id, item);
  }
  const items: Item[] = [];
  for (const partial of byId.values()) {
    const qty = partial.qty ?? 0;
    const rate = partial.rate ?? 0;
    if (!partial.name || qty <= 0 || rate < 0) continue; // an incomplete group is not a real item
    items.push({
      id: partial.id!,
      name: partial.name,
      hsn: partial.hsn ?? "",
      qty,
      unit: partial.unit || "pcs",
      rate,
      discountPct: Math.min(100, Math.max(0, partial.discountPct ?? 0)),
      taxPct: Math.max(0, partial.taxPct ?? 18),
    });
  }
  return items;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const json = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

  let body: { inputs?: Record<string, string> } = {};
  try { body = (await req.json()) ?? {}; } catch { /* empty body */ }
  const inputs = body.inputs ?? {};

  const business = (inputs["Business"] ?? "").trim();
  const invoiceNumber = (inputs["Invoice number"] ?? "").trim();
  const customer = (inputs["Customer"] ?? "").trim();
  const items = parseItems(inputs);

  // Deterministic, specific validation — the keyboard shows exactly what's missing and nothing is charged.
  const missing: string[] = [];
  if (!business) missing.push("your business name");
  if (!invoiceNumber) missing.push("an invoice number");
  if (!customer) missing.push("the customer's name");
  if (!items.length) missing.push("at least one item with a name, quantity and rate");
  if (missing.length) {
    return json({ error: "missing_fields", message: `Add ${missing.join(", ")} before generating the invoice.` }, 400);
  }

  const sameState = (inputs["GST type"] ?? "Same state (CGST+SGST)") !== "Different state (IGST)";
  const invoiceDate = (inputs["Invoice date"] ?? "").trim() || new Date().toISOString().slice(0, 10);
  const dueDate = (inputs["Due date"] ?? "").trim();

  type Row = Item & { subtotal: number; discountAmt: number; taxable: number; taxAmt: number; total: number };
  const rows: Row[] = items.map((it) => {
    const subtotal = it.qty * it.rate;
    const discountAmt = round2(subtotal * (it.discountPct / 100));
    const taxable = round2(subtotal - discountAmt);
    const taxAmt = round2(taxable * (it.taxPct / 100));
    const total = round2(taxable + taxAmt);
    return { ...it, subtotal: round2(subtotal), discountAmt, taxable, taxAmt, total };
  });
  const taxableTotal = round2(rows.reduce((s, r) => s + r.taxable, 0));
  const taxTotal = round2(rows.reduce((s, r) => s + r.taxAmt, 0));
  const grandTotal = round2(taxableTotal + taxTotal);
  const cgst = round2(taxTotal / 2);
  const sgst = taxTotal - cgst;

  const lines: string[] = [];
  lines.push("# Tax Invoice");
  lines.push(`**Invoice No:** ${invoiceNumber}  **Date:** ${invoiceDate}${dueDate ? `  **Due:** ${dueDate}` : ""}`);
  lines.push("");
  lines.push("## From");
  lines.push(`**${business}**`);
  if (inputs["Business address"]) lines.push(inputs["Business address"]);
  if (inputs["Business GSTIN"]) lines.push(`GSTIN: ${inputs["Business GSTIN"]}`);
  lines.push("");
  lines.push("## Bill To");
  lines.push(`**${customer}**`);
  if (inputs["Customer address"]) lines.push(inputs["Customer address"]);
  if (inputs["Customer GSTIN"]) lines.push(`GSTIN: ${inputs["Customer GSTIN"]}`);
  lines.push("");
  lines.push("## Items");
  lines.push("| # | Item | HSN/SAC | Qty | Rate | Taxable | GST % | GST Amt | Total |");
  lines.push("|---|---|---|---|---|---|---|---|---|");
  rows.forEach((r, i) => {
    lines.push(`| ${i + 1} | ${r.name} | ${r.hsn || "-"} | ${r.qty} ${r.unit} | ${money(r.rate)} | ${money(r.taxable)} | ${r.taxPct}% | ${money(r.taxAmt)} | ${money(r.total)} |`);
  });
  lines.push("");
  lines.push(`**Taxable value:** ${money(taxableTotal)}`);
  if (sameState) {
    lines.push(`**CGST:** ${money(cgst)}`);
    lines.push(`**SGST:** ${money(sgst)}`);
  } else {
    lines.push(`**IGST:** ${money(taxTotal)}`);
  }
  lines.push(`**Grand Total: ${money(grandTotal)}**`);
  lines.push(`**Amount in words:** Rupees ${inWords(grandTotal)} Only`);
  lines.push("");
  if (inputs["Payment terms"]) lines.push(`**Payment terms:** ${inputs["Payment terms"]}`);
  if (inputs["Bank details"]) lines.push(`**Bank details:** ${inputs["Bank details"]}`);
  if (inputs["Notes"]) lines.push(`**Notes:** ${inputs["Notes"]}`);

  return json({ text: lines.join("\n") });
});
