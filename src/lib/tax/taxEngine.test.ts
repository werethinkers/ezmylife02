/* Checks for the income tax engine and the output guard. Run: npm run test:tax */

import assert from "node:assert/strict";
import {
  amount,
  amountError,
  compareRegimes,
  explicitZeroIncome,
  hraExemption,
  inr,
  parseAmount,
  readTaxForm,
  renderCalculation,
  renderDeclarationLetter,
  reportMismatches,
  round10,
  taxWhatsAppSummary,
  sec,
  standardDeductionFor,
  taxCapHints,
  taxInputFromForm,
  verifiedAmounts,
  verdict,
  DEFAULT_FY,
  TAX_FORM,
  TAX_YEARS,
} from "../../../supabase/functions/_shared/taxEngine";
import { checkOutput, findPlaceholders, unverifiedAmounts } from "../../../supabase/functions/_shared/outputGuard";
import { flagshipMoney } from "../../apps/defs/flagship-money";
import { markdownToBlocks } from "../../apps/output/markdown";
import { forWhatsApp, markdownToHtml } from "../../apps/lib/files";

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`ok ${name}`);
}

/** Every number in a result is finite (no NaN or Infinity anywhere). */
function allFinite(v: unknown, path = "result"): void {
  if (typeof v === "number") assert.ok(Number.isFinite(v), `${path} is ${v}`);
  else if (Array.isArray(v)) v.forEach((x, i) => allFinite(x, `${path}[${i}]`));
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) if (k !== "to") allFinite(x, `${path}.${k}`);
}

test("defaults to FY 2026-27 and offers FY 2025-26", () => {
  assert.equal(DEFAULT_FY, "2026-27");
  assert.equal(compareRegimes({ age: "below60", salary: 1 }).fy.label, "FY 2026-27 (AY 2027-28)");
  assert.equal(TAX_YEARS["2025-26"].label, "FY 2025-26 (AY 2026-27)");
});

test("rounding: 288A taxable income and 288B tax to the nearest ₹10", () => {
  assert.equal(round10(775_004), 775_000);
  assert.equal(round10(775_005), 775_010);
  assert.equal(round10(70_200), 70_200);
  assert.equal(round10(1234.5), 1230);
  const c = compareRegimes({ age: "below60", salary: 1_000_007, c80: 150_000, d80Self: 25_000 });
  assert.equal(c.old.taxableIncomeExact, 775_007);
  assert.equal(c.old.taxableIncome, 775_010);
});

test("Profile A: new regime within the 87A rebate pays ₹0", () => {
  const c = compareRegimes({ age: "below60", salary: 1_275_000 });
  assert.equal(c.new.standardDeduction, 75_000);
  assert.equal(c.new.taxableIncome, 1_200_000);
  assert.equal(c.new.baseTax, 60_000); // 4–8 L at 5% + 8–12 L at 10%
  assert.equal(c.new.rebate87A, 60_000);
  assert.equal(c.new.cess, 0);
  assert.equal(c.new.totalTax, 0);
  assert.equal(c.recommended, "new");
});

test("Profile B: old regime base tax plus 4% cess, exact", () => {
  const c = compareRegimes({ age: "below60", salary: 1_000_000, c80: 150_000, d80Self: 25_000 });
  const o = c.old;
  assert.equal(o.standardDeduction, 50_000);
  assert.equal(o.taxableIncome, 775_000);
  assert.deepEqual(o.slabs.map((s) => s.tax), [0, 12_500, 55_000]);
  assert.equal(o.baseTax, 67_500);
  assert.equal(o.rebate87A, 0);
  assert.equal(o.cess, 2_700);
  assert.equal(o.totalTax, 70_200);
  assert.equal(o.totalTax, o.baseTax + o.cess);
  assert.equal(c.new.totalTax, 0); // ₹9,25,000 taxable: inside the new-regime rebate
  assert.equal(c.savings, 70_200);
});

test("Profile C: high-income new regime slab sum plus surcharge", () => {
  const n = compareRegimes({ age: "below60", salary: 6_075_000 }).new;
  assert.equal(n.taxableIncome, 6_000_000);
  assert.deepEqual(n.slabs.map((s) => s.tax), [0, 20_000, 40_000, 60_000, 80_000, 100_000, 1_080_000]);
  assert.equal(n.baseTax, 1_380_000);
  assert.equal(n.surchargeRate, 0.1);
  assert.equal(n.surchargeBeforeRelief, 138_000);
  assert.equal(n.surchargeMarginalRelief, 0);
  assert.equal(n.cess, 60_720);
  assert.equal(n.totalTax, 1_578_720);
});

test("new regime 87A marginal relief just above ₹12 lakh", () => {
  const n = compareRegimes({ age: "below60", salary: 1_285_000 }).new;
  assert.equal(n.taxableIncome, 1_210_000);
  assert.equal(n.baseTax, 61_500); // ₹60,000 up to ₹12 L + ₹10,000 at 15%
  assert.equal(n.marginalRelief87A, 51_500); // tax may not exceed the ₹10,000 above ₹12 L
  assert.equal(n.taxAfterRebate, 10_000);
  assert.equal(n.totalTax, 10_400);
});

test("surcharge marginal relief just above ₹50 lakh", () => {
  const n = compareRegimes({ age: "below60", salary: 5_085_000 }).new;
  assert.equal(n.taxableIncome, 5_010_000);
  assert.equal(n.baseTax, 1_083_000);
  assert.equal(n.surchargeBeforeRelief, 108_300);
  assert.equal(n.surchargeMarginalRelief, 101_300);
  assert.equal(n.surcharge, 7_000);
  assert.equal(n.cess, 43_600);
  assert.equal(n.totalTax, 1_133_600);
});

test("old regime age-aware slabs and its ₹12,500 rebate", () => {
  assert.equal(compareRegimes({ age: "below60", otherIncome: 500_000 }).old.totalTax, 0);
  const senior = compareRegimes({ age: "60to79", otherIncome: 600_000 }).old;
  assert.equal(senior.baseTax, 10_000 + 20_000); // 3–5 L at 5%, 5–6 L at 20%
  const superSenior = compareRegimes({ age: "80plus", otherIncome: 1_000_000 }).old;
  assert.equal(superSenior.baseTax, 100_000);
  assert.equal(superSenior.totalTax, 104_000);
});

test("non-salaried: no standard deduction in either regime", () => {
  const c = compareRegimes({ age: "below60", otherIncome: 900_000 });
  assert.equal(c.new.standardDeduction, 0);
  assert.equal(c.old.standardDeduction, 0);
  assert.equal(c.new.taxableIncome, 900_000);
});

test("deduction caps: 80C ₹1.5 L, 24(b) ₹2 L, 80CCD(1B) ₹50k; new regime allows only employer NPS", () => {
  const c = compareRegimes({ age: "below60", salary: 2_000_000, c80: 300_000, homeLoanInterest: 350_000, npsOwn: 80_000, npsEmployer: 100_000, hraExemption: 200_000 });
  const allowed = (r: typeof c.old, section: string) => r.lines.filter((l) => l.section === section).reduce((n, l) => n + l.allowed, 0);
  assert.equal(allowed(c.old, "80C"), 150_000);
  assert.equal(allowed(c.old, "24(b)"), 200_000);
  assert.equal(allowed(c.old, "80CCD(1B)"), 50_000);
  assert.equal(allowed(c.old, "80CCD(2)"), 100_000);
  assert.equal(allowed(c.old, "10(13A)"), 200_000);
  assert.equal(c.new.totalDeductions, 75_000 + 100_000);
  assert.equal(c.new.taxableIncome, 1_825_000);
});

test("extreme income ₹1,000 crore: exact, finite, surcharge capped at 25% in the new regime", () => {
  const c = compareRegimes({ age: "below60", otherIncome: 10_000_000_000 });
  allFinite(c);
  assert.equal(c.new.baseTax, 2_999_580_000);
  assert.equal(c.new.surchargeRate, 0.25);
  assert.equal(c.new.surcharge, 749_895_000);
  assert.equal(c.new.totalTax, 3_899_454_000);
  assert.equal(c.old.surchargeRate, 0.37);
  assert.equal(c.new.totalTax % 10, 0);
  assert.equal(c.recommended, "new");
  const md = renderCalculation(c);
  assert.ok(!/NaN|Infinity|undefined/.test(md));
});

test("junk input is cleaned to zero, never NaN", () => {
  const c = compareRegimes({ age: "below60", salary: Number.NaN, otherIncome: -5, c80: Infinity as unknown as number });
  allFinite(c);
  assert.equal(c.new.totalTax, 0);
});

test("break-even: the old regime needs at least this much more to win", () => {
  const c = compareRegimes({ age: "below60", salary: 1_850_000, otherIncome: 45_000, hraExemption: 180_000, c80: 150_000, d80Self: 25_000, homeLoanInterest: 200_000, npsOwn: 50_000 });
  if (c.recommended === "new" && c.savings > 0) {
    const be = c.breakEvenExtraDeductions;
    assert.ok(be > 0);
    const withIt = compareRegimes({ ...c.input, e80: c.input.e80 + be });
    assert.ok(withIt.old.totalTax <= c.new.totalTax);
  }
});

test("form: the app's labels and keys match the engine", () => {
  const def = flagshipMoney["income-tax-regime-planner"] as { fields?: { key: string; label: string }[] };
  for (const [key, label] of Object.entries(TAX_FORM)) {
    const f = def.fields?.find((x) => x.key === key);
    assert.ok(f, `form has no field ${key}`);
    assert.equal(f.label, label);
  }
  const byLabel = readTaxForm({ [TAX_FORM.salary]: "12,75,000", [TAX_FORM.age]: "60 to 79", [TAX_FORM.fy]: "FY 2025-26 (AY 2026-27)" });
  const byKey = readTaxForm({ salary: "1275000", age: "60 to 79", fy: "FY 2025-26 (AY 2026-27)" });
  assert.deepEqual(taxInputFromForm(byLabel.values), taxInputFromForm(byKey.values));
  assert.equal(taxInputFromForm(byKey.values).fy, "2025-26");
  assert.equal(taxInputFromForm(byKey.values).age, "60to79");
  assert.equal(taxInputFromForm(readTaxForm({ age: "Below 60" }).values).age, "below60");
  assert.equal(taxInputFromForm(readTaxForm({ age: "80 and above" }).values).age, "80plus");
  assert.equal(taxInputFromForm(readTaxForm({ fy: "FY 2026-27 (AY 2027-28)" }).values).fy, "2026-27");
  assert.equal(taxInputFromForm(readTaxForm({ parentsAge: "60 or above" }).values).parentsSenior, true);
  assert.equal(taxInputFromForm(readTaxForm({ parentsAge: "Below 60" }).values).parentsSenior, false);
});

test("break-even figure is enough on its own (rounded up, not down)", () => {
  for (const salary of [1_850_000, 1_500_000, 2_400_000, 3_100_000]) {
    const c = compareRegimes({ age: "below60", salary, hraExemption: 100_000, c80: 150_000, homeLoanInterest: 200_000 });
    if (c.recommended !== "new" || c.savings === 0) continue;
    const be = c.breakEvenExtraDeductions;
    assert.ok(compareRegimes({ ...c.input, e80: be }).old.totalTax <= c.new.totalTax, `salary ${salary}: ${be} is not enough`);
    assert.ok(compareRegimes({ ...c.input, e80: be - 10 }).old.totalTax > c.new.totalTax, `salary ${salary}: ${be} is more than needed`);
  }
});

test("amounts: decimals and Indian commas accepted; negative and non-numeric rejected", () => {
  assert.equal(parseAmount("50000.50"), 50_000.5);
  assert.equal(parseAmount("₹12,75,000"), 1_275_000);
  assert.equal(parseAmount(""), 0);
  assert.equal(parseAmount("-5000"), null);
  assert.equal(parseAmount("abc"), null);
  assert.equal(parseAmount("1e5"), null);
  assert.equal(amount("-5000"), 0); // never silently turned into +5000
  assert.equal(amountError("-1"), "Can't be negative.");
  assert.match(amountError("12a") ?? "", /Enter a number/);
  assert.equal(amountError("50000.50"), null);
  const f = readTaxForm({ salary: "-100000", c80: "abc", d80: "25000.75" });
  assert.deepEqual(f.invalid, ["salary", "c80"]);
});

test("decimal salary flows through to the paisa before 288A rounding", () => {
  const c = compareRegimes({ age: "below60", salary: 1_000_000.5, c80: 150_000, d80Self: 25_000 });
  assert.equal(c.old.taxableIncomeExact, 775_000.5);
  assert.equal(c.old.taxableIncome, 775_000);
});

test("not salaried: no standard deduction even with an amount in salary", () => {
  const c = compareRegimes({ age: "below60", salary: 900_000, noStandardDeduction: true });
  assert.equal(c.new.standardDeduction, 0);
  assert.equal(c.old.standardDeduction, 0);
  assert.equal(taxInputFromForm(readTaxForm({ noStd: "Not salaried (no standard deduction)" }).values).noStandardDeduction, true);
  assert.equal(standardDeductionFor({ salary: "900000", noStd: "Not salaried (no standard deduction)" }), null);
  assert.deepEqual(standardDeductionFor({ salary: "900000" }), { old: 50_000, new: 75_000 });
  assert.deepEqual(standardDeductionFor({ salary: "60000" }), { old: 50_000, new: 60_000 });
  assert.equal(standardDeductionFor({ salary: "" }), null);
});

test("HRA 10(13A): least of received, rent minus 10% of basic + DA, 50%/40% of basic + DA", () => {
  // Basic + DA 6,00,000; HRA 2,40,000; rent 2,40,000 → rent − 60,000 = 1,80,000 is the least.
  assert.equal(hraExemption({ basicDa: 600_000, hraReceived: 240_000, rentPaid: 240_000, metro: true }).exempt, 180_000);
  // Non-metro 40% = 1,60,000 is the least when rent is high.
  assert.equal(hraExemption({ basicDa: 400_000, hraReceived: 200_000, rentPaid: 300_000, metro: false }).exempt, 160_000);
  // HRA received is the least.
  assert.equal(hraExemption({ basicDa: 800_000, hraReceived: 120_000, rentPaid: 400_000, metro: true }).exempt, 120_000);
  // Rent below 10% of basic + DA: nothing exempt, never negative.
  const none = hraExemption({ basicDa: 600_000, hraReceived: 240_000, rentPaid: 50_000, metro: true });
  assert.equal(none.exempt, 0);
  assert.equal(none.taxable, 240_000);
});

test("live cap hints", () => {
  const h = taxCapHints({ age: "Below 60", salary: "1000000", c80: "200000", homeInterest: "300000", npsOwn: "80000", d80: "40000", d80Parents: "60000", parentsAge: "60 or above", npsEmployer: "150000" });
  assert.equal(h.c80, "Capped at ₹1,50,000 in the calculation.");
  assert.equal(h.homeInterest, "Self-occupied cap is ₹2,00,000.");
  assert.match(h.npsOwn ?? "", /₹50,000 counts under 80CCD\(1B\)/);
  assert.match(h.d80 ?? "", /₹25,000/);
  assert.match(h.d80Parents ?? "", /₹50,000 for senior-citizen parents/);
  assert.match(h.npsEmployer ?? "", /10%.*14%/);
  assert.deepEqual(taxCapHints({ age: "Below 60", salary: "1000000", c80: "150000", homeInterest: "200000" }), {});
});

const reportOf = (input: Parameters<typeof compareRegimes>[0], who: Parameters<typeof renderDeclarationLetter>[1] = {}) => {
  const c = compareRegimes(input);
  return { c, md: [renderCalculation(c), renderDeclarationLetter(c, who)].join("\n\n") };
};
const SAMPLE = { age: "below60" as const, salary: 1_850_000, otherIncome: 45_000, hraExemption: 180_000, c80: 150_000, d80Self: 25_000, homeLoanInterest: 200_000, npsOwn: 50_000 };

test("report: hero verdict first, then one side-by-side table with every row", () => {
  const { c, md } = reportOf(SAMPLE);
  const lines = md.split("\n");
  assert.equal(lines[0], "# Income tax: old vs new regime, Tax Year 2026-27 (FY 2026-27 / AY 2027-28)");
  assert.equal(lines[2], "> **Recommended: New Tax Regime — You save ₹21,320/year**  ");
  assert.match(lines[3], /^> Effective tax rate: Old Regime 10\.13% · New Regime 9%/);
  assert.ok(md.includes("| Line item | Old Regime | New Regime ✓ |"));
  for (const label of [
    "Gross income",
    "Standard deduction",
    "Other deductions (80C, HRA, 80D, 24(b), NPS)",
    "Net taxable income (rounded u/s 288A)",
    "Base slab tax",
    "Rebate (Sec 156 / 87A)",
    "Surcharge",
    "Health & education cess (4%)",
    "**Total tax payable (rounded u/s 288B)**",
  ]) {
    assert.ok(md.includes(`| ${label}`), `missing row ${label}`);
  }
  assert.ok(md.includes("| **Total tax payable (rounded u/s 288B)** | **₹1,91,880** | **₹1,70,560** |"));
  assert.ok(!md.includes("## Calculation under the new regime"), "old stacked tables are gone");
  assert.equal(c.old.otherDeductions, 180_000 + 200_000 + 150_000 + 50_000 + 25_000);
  assert.ok(md.includes(`| **Total other deductions** | **−₹6,05,000** | **₹0** |`));
});

test("report: ₹0 rows still shown; a ₹0 tie says so with no ✓", () => {
  const { md } = reportOf({ age: "below60", otherIncome: 300_000 });
  assert.ok(md.includes("> **₹0 tax under both regimes (Tie)**"));
  assert.ok(md.includes("| Line item | Old Regime | New Regime |"));
  assert.ok(md.includes("| Standard deduction (Sec 19 / 16(ia)) | ₹0 | ₹0 |"));
  assert.ok(md.includes("| Rebate (Sec 156 / 87A) |"));
  assert.ok(md.includes("| Surcharge | ₹0 | ₹0 |"));
});

test("verdict: identical non-zero tax, and a ₹0 tie", () => {
  assert.equal(verdict(compareRegimes({ age: "below60", otherIncome: 100_000 })).headline, "₹0 tax under both regimes (Tie)");
  // 80+ old regime and new regime both nil up to ₹5 L: a tie at ₹0 again; identical non-zero is rare, so build one.
  const c = compareRegimes({ age: "below60", otherIncome: 400_000 });
  assert.equal(verdict({ ...c, savings: 0, new: { ...c.new, totalTax: 1000 }, old: { ...c.old, totalTax: 1000 } }).headline, "Both regimes result in identical tax");
});

test("tax year labels and Income-tax Act, 2025 citations follow the selected year", () => {
  const y26 = reportOf(SAMPLE).md;
  assert.ok(y26.includes("Tax Year 2026-27 (FY 2026-27 / AY 2027-28)"));
  assert.ok(y26.includes("| Standard deduction (Sec 19 / 16(ia)) |"));
  assert.ok(y26.includes("| Rebate (Sec 156 / 87A) |"));
  assert.ok(y26.includes("80C investments (Sec 123 / 80C)"));
  assert.ok(y26.includes("Health insurance (Sec 126 / 80D)"));
  assert.ok(y26.includes("Own NPS (Sec 124 / 80CCD(1B))"));
  assert.ok(y26.includes("Sec 202 / 115BAC") && y26.includes("Form 130"));
  assert.ok(y26.includes("Subject: Choice of tax regime for TDS on salary, Tax Year 2026-27"));
  assert.ok(!/AY 2026-27|income of FY 2025-26/.test(y26), "no hardcoded other year");
  const y25 = reportOf({ ...SAMPLE, fy: "2025-26" }).md;
  assert.ok(y25.includes("# Income tax: old vs new regime, FY 2025-26 (AY 2026-27)"));
  assert.ok(y25.includes("| Rebate (Sec 87A) |") && y25.includes("80C investments (Sec 80C)"));
  assert.ok(!y25.includes("Sec 156") && !y25.includes("Tax Year 2026-27"));
  assert.equal(sec({ act: "2025" }, "24(b)"), "Sec 24(b)"); // unmapped: 1961 number, as the note says
});

test("report check: totals and verdict must match computed_tax_json", () => {
  const { c, md } = reportOf(SAMPLE);
  assert.deepEqual(reportMismatches(md, c), []);
  const wrongTotal = md.replace("| **₹1,91,880** | **₹1,70,560** |", "| **₹1,91,880** | **₹1,75,000** |");
  assert.match(reportMismatches(wrongTotal, c).join(), /new regime total/);
  const wrongVerdict = md.replace("Recommended: New Tax Regime — You save ₹21,320/year", "Recommended: Old Tax Regime — You save ₹21,320/year");
  assert.match(reportMismatches(wrongVerdict, c).join(), /verdict/);
  assert.match(reportMismatches(md + "\n\nWe recommend the old regime for you.", c).join(), /recommends the old regime/);
  assert.deepEqual(reportMismatches(md + "\n\nWe recommend staying in the new regime; the old regime costs more.", c), []);
});

test("preview: salary typed as 0 is a ₹0 tie, not an empty form", () => {
  assert.equal(explicitZeroIncome({ salary: "0" }), true);
  assert.equal(explicitZeroIncome({ salary: "0", other: "" }), true);
  assert.equal(explicitZeroIncome({ salary: "0", other: "5000" }), false);
  assert.equal(explicitZeroIncome({ salary: "" }), false);
  assert.equal(verdict(compareRegimes(taxInputFromForm({ salary: "0" }))).headline, "₹0 tax under both regimes (Tie)");
});

test("report: marginal relief rows appear only when they apply", () => {
  assert.ok(reportOf({ age: "below60", salary: 1_285_000 }).md.includes("| Marginal relief on the rebate | ₹0 | −₹51,500 |"));
  assert.ok(reportOf({ age: "below60", salary: 5_085_000 }).md.includes("| Marginal relief on surcharge |"));
  assert.ok(!reportOf(SAMPLE).md.includes("Marginal relief"));
});

test("letter: names the chosen regime, cleans typed text, passes the guard", () => {
  const { c, md } = reportOf(SAMPLE, { name: "Asha [Verma] ₹|#", employer: "Acme Pvt Ltd", employeeId: "E-1042" });
  assert.match(md, /## Declaration letter for your employer/);
  assert.match(md, /I, Asha Verma \(Employee ID E-1042\)/);
  assert.match(md, /Acme Pvt Ltd/);
  assert.match(md, /I choose the \*\*new tax regime\*\*/);
  const blank = reportOf(SAMPLE).md;
  assert.match(blank, /Name: …{10,}/);
  assert.ok(!/__/.test(blank), "no underscores: PDF would read them as bold, Markdown as a rule");
  const r = checkOutput(md, { allowed: verifiedAmounts(c), required: [inr(c.new.totalTax), inr(c.old.totalTax)] });
  assert.ok(r.ok, r.problems.join("; "));
  assert.match(reportOf({ age: "below60", salary: 1_000_000, c80: 150_000, d80Self: 25_000, homeLoanInterest: 200_000, hraExemption: 200_000 }).md, /old tax regime|new tax regime/);
});

test("exports: PDF blocks, Word HTML and WhatsApp carry the same verdict and table", () => {
  const { md } = reportOf(SAMPLE);
  const { title, blocks } = markdownToBlocks(md);
  assert.match(title ?? "", /Income tax: old vs new regime/);
  const box = blocks[0];
  assert.equal(box.t, "box");
  assert.match(JSON.stringify(box), /Recommended: New Tax Regime — You save ₹21,320\/year/);
  const table = blocks.find((b) => b.t === "table" && b.head[0] === "Line item");
  assert.ok(table && table.t === "table");
  assert.deepEqual(table.head, ["Line item", "Old Regime", "New Regime ✓"]);
  assert.match(table.foot?.[0] ?? "", /Total tax payable/);
  assert.equal(table.rows.length, 8);

  const html = markdownToHtml(md);
  assert.match(html, /<p style="background:#fff8ec[^>]*><strong>Recommended: New Tax Regime — You save ₹21,320\/year<\/strong>/);
  assert.match(html, /<th style="background:#f3f4f6;text-align:right">New Regime ✓<\/th>/);
  assert.match(html, /<td style="text-align:left">Gross income<\/td><td style="text-align:right">₹18,95,000<\/td>/);
  assert.ok(!html.includes("&gt; "), "no literal quote marks in Word");

  const wa = forWhatsApp(md);
  assert.match(wa, /^\*Income tax: old vs new regime/);
  assert.match(wa, /\*Recommended: New Tax Regime — You save ₹21,320\/year\*/);
  assert.match(wa, /• Gross income: ₹18,95,000 · ₹18,95,000/);
  assert.match(wa, /• Total tax payable \(rounded u\/s 288B\): ₹1,91,880 · ₹1,70,560/);
  assert.ok(!wa.includes("|"), "no table pipes in WhatsApp");
});

// The two acceptance profiles, entered exactly as the app sends them (field labels → typed text).
const PROFILE_A = { [TAX_FORM.fy]: "FY 2026-27 (AY 2027-28)", [TAX_FORM.age]: "Below 60", [TAX_FORM.salary]: "1000000", [TAX_FORM.c80]: "150000", [TAX_FORM.d80]: "25000" };
const PROFILE_C = { [TAX_FORM.fy]: "FY 2026-27 (AY 2027-28)", [TAX_FORM.age]: "Below 60", [TAX_FORM.salary]: "5000000", [TAX_FORM.c80]: "150000", [TAX_FORM.npsOwn]: "50000" };
const fromForm = (f: Record<string, string>) => compareRegimes(taxInputFromForm(readTaxForm(f).values));

test("Profile A: New wins, ₹0 New vs ₹70,200 Old, saves ₹70,200; ₹75k / ₹50k standard deduction", () => {
  const c = fromForm(PROFILE_A);
  assert.equal(c.new.totalTax, 0);
  assert.equal(c.old.totalTax, 70_200);
  assert.equal(c.savings, 70_200);
  assert.equal(c.recommended, "new");
  assert.equal(c.new.standardDeduction, 75_000);
  assert.equal(c.old.standardDeduction, 50_000);
  assert.equal(verdict(c).headline, "Recommended: New Tax Regime — You save ₹70,200/year");
});

test("Profile C: New wins, ₹10,99,800 New vs ₹12,87,000 Old, saves ₹1,87,200; own NPS read as ₹50,000", () => {
  const c = fromForm(PROFILE_C);
  assert.equal(c.input.npsOwn, 50_000); // never ₹50,00,000
  assert.equal(c.new.totalTax, 1_099_800);
  assert.equal(c.old.totalTax, 1_287_000);
  assert.equal(c.savings, 187_200);
  assert.equal(c.recommended, "new");
  assert.equal(c.old.surcharge, 0); // taxable ₹47,50,000 and ₹49,25,000: under the ₹50 lakh surcharge line
  assert.equal(c.new.surcharge, 0);
  assert.equal(c.old.taxableIncome, 4_750_000);
  assert.equal(c.new.taxableIncome, 4_925_000);
  assert.equal(parseAmount("50,00,000"), 5_000_000);
  assert.equal(parseAmount("50000"), 50_000);
});

test("WhatsApp summary: deterministic, from the report itself, no placeholders", () => {
  for (const [f, old, nw, save] of [
    [PROFILE_A, "₹70,200", "₹0", "₹70,200"],
    [PROFILE_C, "₹12,87,000", "₹10,99,800", "₹1,87,200"],
  ] as const) {
    const c = fromForm(f);
    const wa = taxWhatsAppSummary([renderCalculation(c), renderDeclarationLetter(c, {})].join("\n\n"))!;
    assert.ok(wa, "summary made");
    assert.ok(wa.includes("Tax Year 2026-27 (FY 2026-27 / AY 2027-28)"));
    assert.ok(wa.includes(`*Recommended: New Tax Regime — You save ${save}/year*`));
    assert.ok(wa.includes(`Old Regime tax: ${old}`) && wa.includes(`New Regime tax: ${nw}`) && wa.includes(`Annual savings: ${save}`));
    assert.ok(wa.includes("Standard deduction: ₹50,000 (Old) / ₹75,000 (New)"));
    assert.equal(findPlaceholders(wa).length, 0);
    assert.ok(!/\||NaN|AY 2026-27/.test(wa));
  }
  const wa = taxWhatsAppSummary(renderCalculation(fromForm(PROFILE_C)))!;
  assert.ok(wa.includes("• Own NPS (Sec 124 / 80CCD(1B)): ₹50,000"));
  assert.ok(wa.includes("• 80C investments (Sec 123 / 80C): ₹1,50,000"));
  assert.equal(taxWhatsAppSummary("# Some other report\n\nHello"), null);
});

test("residency: non-residents get no 87A rebate and no age-based old-regime exemption", () => {
  const r = compareRegimes({ age: "60to79", salary: 1_275_000 });
  const nr = compareRegimes({ age: "60to79", salary: 1_275_000, resident: false });
  assert.equal(r.new.totalTax, 0);
  assert.equal(nr.new.rebate87A, 0);
  assert.equal(nr.new.totalTax, 62_400); // ₹60,000 + 4% cess
  assert.equal(nr.old.slabs[0].to, 250_000);
  assert.equal(taxInputFromForm(readTaxForm({ nonResident: "Non-resident (NRI) this year" }).values).resident, false);
  assert.equal(taxInputFromForm(readTaxForm({}).values).resident, true);
  assert.match(renderCalculation(nr), /as a non-resident individual/);
});

test("report check: other year's labels, NaN and 'not entered' warnings are rejected", () => {
  const c = fromForm(PROFILE_A);
  const md = renderCalculation(c);
  assert.deepEqual(reportMismatches(md, c), []);
  assert.match(reportMismatches(md + "\n\nFile by July for AY 2026-27.", c).join(), /another year \(AY 2026-27\)/);
  assert.match(reportMismatches(md + "\n\nUnder FY 2025-26 rules…", c).join(), /another year/);
  assert.match(reportMismatches(md + "\n\nTotal: ₹NaN", c).join(), /not a number/);
  assert.match(reportMismatches(md + "\n\nNo standard deduction entered.", c).join(), /standard deduction/);
  const c25 = compareRegimes({ ...c.input, fy: "2025-26" });
  assert.deepEqual(reportMismatches(renderCalculation(c25), c25), []);
  assert.match(reportMismatches(renderCalculation(c25) + "\nTax Year 2026-27", c25).join(), /another year/);
});

test("guard: catches placeholders, allows links, footnotes and checkboxes", () => {
  for (const p of ["[Check official page]", "[standard deduction: check]", "[calculate exact tax here]", "[verify on official site]", "[assuming 30% slab]", "[Insert PAN]", "[Placeholder: total]"]) {
    assert.ok(findPlaceholders(`Text ${p} more`).length, p);
  }
  assert.ok(findPlaceholders("Standard deduction [standard deduction: check the official page]").length);
  assert.ok(findPlaceholders("Total [Total Tax] due").length);
  assert.ok(findPlaceholders("Your PAN: [...]").length);
  assert.ok(findPlaceholders("Pay ₹XX,XXX by March").length);
  assert.ok(findPlaceholders("Taxable: [Calculated amount]").length);
  assert.ok(findPlaceholders("Salary [minus standard deduction]").length);
  assert.ok(findPlaceholders("Limit [To be confirmed]").length);
  assert.ok(findPlaceholders("Ask HR about [your employer").length);
  assert.deepEqual(findPlaceholders("See [incometax.gov.in](https://www.incometax.gov.in) and note [1]. - [ ] Form 16 - [x] PAN"), []);
});

test("guard: rupee amounts must be verified, lakh/crore wording allowed", () => {
  const allowed = [150_000, 46_800, 2_00_00_000];
  assert.deepEqual(unverifiedAmounts("Invest ₹1,50,000 (₹1.5 lakh) to save ₹46,800; above ₹2 crore", allowed), []);
  assert.deepEqual(unverifiedAmounts("This saves about ₹52,000", allowed), ["₹52,000"]);
});

test("guard: every deterministic report passes its own check (no false rejections)", () => {
  const profiles = [
    { age: "below60" as const, salary: 1_275_000 },
    { age: "below60" as const, salary: 1_000_000, c80: 150_000, d80Self: 25_000 },
    { age: "below60" as const, salary: 6_075_000, npsEmployer: 300_000 },
    { age: "60to79" as const, salary: 1_850_000, otherIncome: 45_000, hraExemption: 180_000, c80: 150_000, d80Self: 60_000, d80Parents: 40_000, parentsSenior: true, homeLoanInterest: 250_000, npsOwn: 90_000 },
    { age: "80plus" as const, otherIncome: 10_000_000_000 },
  ];
  for (const p of profiles) {
    const c = compareRegimes(p);
    const md = renderCalculation(c);
    const r = checkOutput(md, { allowed: verifiedAmounts(c), required: [inr(c.new.totalTax), inr(c.old.totalTax)] });
    assert.ok(r.ok, `${JSON.stringify(p)}: ${r.problems.join("; ")}`);
  }
});

test("guard: rejects a report missing a verified total or with an invented figure", () => {
  const c = compareRegimes({ age: "below60", salary: 1_000_000, c80: 150_000, d80Self: 25_000 });
  const allowed = verifiedAmounts(c);
  assert.ok(!checkOutput("Old regime tax is ₹71,000.", { allowed, required: [inr(c.old.totalTax)] }).ok);
  assert.ok(checkOutput(`Old regime tax is ${inr(c.old.totalTax)}.`, { allowed, required: [inr(c.old.totalTax)] }).ok);
});

console.log(`\n${passed} tax tests passed`);
