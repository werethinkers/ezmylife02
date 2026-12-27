// App definitions after the Dec 22, 2026 retest fixes.
import assert from "node:assert/strict";
import { businessDocs } from "./business-docs";
import { flagshipCareers } from "./flagship-careers";
import { flagshipMoney } from "./flagship-money";
import { flagshipBusiness } from "./flagship-business";
import { flagshipMarketing } from "./flagship-marketing";
import { flagshipEcommerce } from "./flagship-ecommerce";
import { flagshipLegal } from "./flagship-legal";
import { numberErrors } from "../flagship/parts";
import { USAGE_GATED } from "../prices";
import { APP_GIVE_GET, giveGetFor } from "../../data/goals";
import { kindOf } from "../lib/memory";
import { clientPatch, ctxValue, mergeContext, sameClient, staleClientFields, type WorkContext } from "../lib/context";
import type { DocAppDef, Field } from "../types";

const doc = (id: string) => businessDocs[id] as DocAppDef;

// B010 Salary slip: 5 unpaid days of 36 counted, and flagged as more than a month.
const slip = doc("tool-50");
const v = { ...slip.sample!, "LOP days": "5" };
const c = slip.compute!(v);
assert.match(c["Loss of pay"], /5,138\.89|5,139/);
assert.match(c["Net pay"], /29,021\.11/);
assert.ok(c["Check the days"], "31 + 5 days flagged");
const ok = slip.compute!({ ...slip.sample!, Days: "26", "LOP days": "5" });
assert.ok(!ok["Check the days"]);
assert.match(ok["Loss of pay"], /5,967\.74/);
assert.match(slip.compute!(slip.sample!)["Net pay"], /34,160/, "no unpaid days: as before");
assert.match(slip.compute!(slip.sample!)["Deduction rows"], /Do not add TDS/);

// B025 Bad Debt Recovery: interest worked out (₹50,000 × 18% × 30 / 365 = ₹739.73).
const due = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
const rec = doc("tool-5").compute!({ "Amount due (₹)": "50000", "Due date": due, Interest: "18% p.a." });
assert.equal(rec["Days overdue"], "30");
assert.match(rec["Late interest to date"], /739\.73/);
const monthly = doc("tool-5").compute!({ "Amount due (₹)": "50000", "Due date": due, Interest: "1.5% per month" });
assert.match(monthly["Late interest to date"], /739\.73/, "1.5% a month = 18% a year");

// B035, B041, B057, B073: numbers out of range refused before a run.
const field = (defs: Record<string, unknown>, id: string, key: string) => ((defs[id] as { fields: Field[] }).fields).find((f) => f.key === key)!;
const years = doc("tool-62").fields.find((f) => f.key === "Years")!;
assert.ok(numberErrors([years], { Years: "0" }).Years, "NDA 0 years refused");
assert.equal(numberErrors([years], { Years: "3" }).Years, undefined);
const count = field(flagshipMarketing, "email-sequence-builder", "count");
assert.ok(numberErrors([count], { count: "-3" }).count, "-3 emails refused");
assert.ok(numberErrors([count], { count: "0" }).count, "0 emails refused");
assert.equal(numberErrors([count], { count: "6" }).count, undefined);
const skus = field(flagshipEcommerce, "online-store-launch-kit", "skus");
assert.ok(numberErrors([skus], { skus: "-5" }).skus);
const staff = field(flagshipLegal, "business-licence-finder", "staff");
assert.ok(numberErrors([staff], { staff: "-5" }).staff, "-5 workers refused");
assert.equal(numberErrors([staff], { staff: "" }).staff, undefined, "blank optional number is fine");

// B007, B028, B029, B050, B068: "Fill in an example" fills the required paste box too.
const sample = (defs: Record<string, unknown>, id: string) => (defs[id] as { upload: { sample?: string } }).upload.sample ?? "";
assert.ok(sample(flagshipCareers, "resume-studio").includes("Power BI"));
assert.ok(sample(flagshipCareers, "job-hunt-command-centre").includes("MY RESUME"));
assert.ok(sample(flagshipMoney, "cash-flow-forecaster").includes("Tata Motors"));
assert.ok(sample(flagshipBusiness, "competitor-teardown").includes("RIVAL 1"));
assert.ok(sample(flagshipMarketing, "account-based-outreach-studio").length > 50);

// B031, B065, B072: no 30-minute pass on top of each AI run.
for (const id of ["smart-diagram-ai", "ai-data-analysis", "book-editor", "book-editor-html"]) assert.ok(!USAGE_GATED.has(id), id);
assert.ok(USAGE_GATED.has("remove-background") && USAGE_GATED.has("passport-photo-maker"), "browser photo tools still charged once per use");

// B018, B022: wording of their own.
assert.match(giveGetFor("AI Image Generation", { id: "ai-headshot-studio" }).give, /selfie/);
assert.match(APP_GIVE_GET["thumbnail-maker"].get, /thumbnail image/);

// B026: an audience field is not a client; a long sentence is never used as a client name.
assert.equal(kindOf("target customers who buy from you"), null);
assert.equal(kindOf("customer name"), "client");
assert.equal(ctxValue({ client: { name: "Young professionals, corporate employees, college students, and coffee enthusiasts aged 18-40 in Indore." } }, "clientName"), undefined);
assert.equal(ctxValue({ client: { name: "Mehta Traders" } }, "clientName"), "Mehta Traders");
console.log("retest def tests ok");

// B067: Accident Claim Helper refuses a future accident date before a run.
const when = field(flagshipLegal, "accident-claim-helper", "when");
assert.ok(numberErrors([when], { when: "2099-03-15" }).when, "future date refused");
assert.equal(numberErrors([when], { when: "2026-12-01" }).when, undefined, "past date fine");
console.log("future date test ok");

// Live retest Dec 24, 2026 (R1): Rent Agreement showed "End Date: [End Date]" for a start of 1 Jan 2027 and 11 months.
const lease = doc("tool-60");
assert.equal(lease.compute!({ ...lease.sample!, Start: "2027-01-01", Months: "11" })["Lease ends on"], "30 November 2027");
assert.equal(lease.compute!({ ...lease.sample!, Start: "2027-01-31", Months: "1" })["Lease ends on"], "28 February 2027", "no 31 Feb: last day of Feb");
assert.equal(lease.compute!({ ...lease.sample!, Start: "2027-03-15", Months: "12" })["Lease ends on"], "14 March 2028");
for (const bad of [{ Start: "", Months: "11" }, { Start: "2027-02-30", Months: "11" }, { Start: "2027-01-01", Months: "" }, { Start: "2027-01-01", Months: "0" }, { Start: "2027-01-01", Months: "2.5" }]) {
  assert.equal(lease.compute!({ ...lease.sample!, ...bad })["Lease ends on"], undefined, JSON.stringify(bad));
}
console.log("lease end date tests ok");

// Dev-site bug report, Dec 27 2026 (batch 4): a new client's name must not inherit the last client's details.
const saved: WorkContext = {
  client: { name: "Raj Traders", gstin: "23ABCDE1234F1Z5", address: "MG Road, Indore", email: "raj@example.com" },
  engagement: { service: "Website", fee: "25000" },
  lastInvoice: { number: "INV-7", total: 33040 },
  money: { monthlyRevenue: 100000 },
};
const after = (patch: Partial<WorkContext>) => ({ ...saved, ...mergeContext(saved, patch) });
const changed = after({ client: { name: "Kesar Sweets", address: "" } });
assert.deepEqual(changed.client, { name: "Kesar Sweets", address: "" }, "no GSTIN or email from Raj Traders");
assert.equal(changed.lastInvoice, undefined, "last invoice was Raj Traders'");
assert.equal(changed.engagement, undefined, "so was the work and its fee");
assert.deepEqual(changed.money, { monthlyRevenue: 100000 }, "the business's own month is kept");
assert.equal(after({ client: { name: "raj  traders", address: "New Palasia" } }).client?.gstin, "23ABCDE1234F1Z5", "same client: details kept");
assert.equal(after({ client: { name: "Raj Traders Pvt Ltd" } }).client?.gstin, "23ABCDE1234F1Z5", "fuller name: same client");
assert.equal(after({ lastInvoice: { total: 500 } }).lastInvoice?.number, "INV-7", "no client in the patch: merged as before");
assert.equal(after({ client: { name: "Kesar Sweets" }, lastInvoice: { total: 900 } }).lastInvoice?.number, undefined, "new client's own invoice starts fresh");
// Typing "Rajesh Stores" over "Raj Traders" passes through "Raj": the GSTIN must not come back at the end.
let typing: WorkContext = saved;
for (const name of ["Raj", "Rajesh", "Rajesh Stores"]) typing = { ...typing, ...mergeContext(typing, { client: { name } }) };
assert.deepEqual(typing.client, { name: "Rajesh Stores" });
assert.ok(sameClient("", "Kesar") && !sameClient("Raj", "Rajesh Stores"));
// Forms: only what still holds the old client's value is cleared.
assert.deepEqual(staleClientFields(saved.client!, "Kesar Sweets", { address: "MG Road, Indore", gstin: "27AABCU9603R1ZV" }), ["address"]);
assert.deepEqual(staleClientFields(saved.client!, "Raj Traders", { address: "MG Road, Indore" }), []);
assert.deepEqual(clientPatch(saved.client!, { name: "Kesar Sweets", address: "MG Road, Indore", gstin: "27AABCU9603R1ZV" }), { name: "Kesar Sweets", address: "", gstin: "27AABCU9603R1ZV" });
assert.equal(doc("tool-14").fields.find((f) => f.key === "Customer")!.ctxKey, undefined, "Customer Follow-up doesn't open with the last client's name");
console.log("client memory tests ok");

// Batch 4: "Fill in an example" pastes a sample document that says it is made up.
for (const [defs, id] of [[flagshipMoney, "company-research-report"], [flagshipLegal, "contract-risk-reviewer"]] as const) assert.match(sample(defs, id), /^SAMPLE .*made[- ]up/, id);
console.log("sample document tests ok");
