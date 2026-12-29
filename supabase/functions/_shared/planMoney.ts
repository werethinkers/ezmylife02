// Small helpers shared by the plan calculators (dev-site bug report, batch 5, Dec 29 2026): reading rupee
// amounts as people type them, and writing them back in Indian digit grouping.
// No imports, so the tests run it under Node as well as Deno.

/** "₹1,20,000", "1.2L", "1.4 lakh", "80k", "2 crore", "60000" -> a number of rupees; null when there is none. */
export function rupees(text: unknown): number | null {
  const t = String(text ?? "").toLowerCase().replace(/rs\.?|inr|₹/g, "").trim();
  const m = t.match(/(\d[\d,]*(?:\.\d+)?)\s*(crores?|cr\b|lakhs?|lacs?|l\b|k\b|thousand)?/);
  if (!m) return null;
  const n = parseFloat(m[1].replace(/,/g, ""));
  if (!isFinite(n)) return null;
  const unit = m[2] ?? "";
  if (/^cr/.test(unit)) return n * 1e7;
  if (/^(lakh|lac|l)/.test(unit)) return n * 1e5;
  if (/^(k|thousand)/.test(unit)) return n * 1e3;
  return n;
}

/** Every rupee amount in a piece of text, in order (percentages and years left out). */
export function rupeeList(text: string): number[] {
  const out: number[] = [];
  const re = /(?:₹|rs\.?\s*|inr\s*)?(\d[\d,]*(?:\.\d+)?)\s*(crores?|cr\b|lakhs?|lacs?|l\b|k\b|thousand)?(\s*%|\s*(?:years?|yrs?|months?)\b)?/gi;
  for (const m of text.matchAll(re)) {
    if (m[3]) continue;
    const v = rupees(`${m[1]}${m[2] ? ` ${m[2]}` : ""}`);
    if (v !== null) out.push(v);
  }
  return out;
}

/** 123456.7 -> "₹1,23,457". */
export const inr = (n: number): string => `${n < 0 ? "−" : ""}₹${Math.round(Math.abs(n)).toLocaleString("en-IN")}`;

/** A plain number from a form field ("3", "4.5"); null when blank or not a number. */
export function num(v: unknown): number | null {
  const t = String(v ?? "").replace(/,/g, "").trim();
  const m = t.match(/-?\d+(?:\.\d+)?/);
  return m ? parseFloat(m[0]) : null;
}

/** A chips field arrives as "a|b|c" or "a, b, c". */
export const chipList = (v: unknown): string[] => String(v ?? "").split(/\s*[|,]\s*/).map((s) => s.trim()).filter(Boolean);

/** Monthly EMI for a loan. */
export function emi(principal: number, yearlyRatePct: number, months: number): number {
  const r = yearlyRatePct / 1200;
  if (months <= 0) return principal;
  if (r === 0) return principal / months;
  const f = Math.pow(1 + r, months);
  return (principal * r * f) / (f - 1);
}

/** Loan a monthly EMI can carry. */
export function loanFor(monthly: number, yearlyRatePct: number, months: number): number {
  const r = yearlyRatePct / 1200;
  if (monthly <= 0) return 0;
  if (r === 0) return monthly * months;
  return (monthly * (1 - Math.pow(1 + r, -months))) / r;
}

/** Monthly SIP (paid at each month's end) that grows to `target` in `months` at `yearlyRatePct`. */
export function sipFor(target: number, yearlyRatePct: number, months: number): number {
  const r = yearlyRatePct / 1200;
  if (months <= 0) return target;
  return r === 0 ? target / months : (target * r) / (Math.pow(1 + r, months) - 1);
}

/** "Month 13" from today -> "January 2028". */
export function monthName(today: Date, monthsAhead: number): string {
  const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + monthsAhead, 1));
  return d.toLocaleString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
}

export const FIXED = "Worked out in code from the customer's own figures. Use these figures exactly as given; explain them, never recompute or round them differently, and never put a different figure for the same thing anywhere in the result.";
