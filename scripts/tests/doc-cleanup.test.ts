// Instruction-style blanks in documents (fresh run Dec 23, 2026: F004, Rent Agreement).
import assert from "node:assert/strict";
import { cleanPlaceholders, tidyResult } from "../../supabase/functions/_shared/outputGuard.ts";

assert.equal(cleanPlaceholders("Rent to be paid to account [placeholder: bank name and account number]."), "Rent to be paid to account [bank name and account number].");
assert.equal(cleanPlaceholders("Maintenance: [Placeholder - monthly maintenance amount]"), "Maintenance: [monthly maintenance amount]");
assert.equal(cleanPlaceholders("Pets: (placeholder: pet policy)"), "Pets: [pet policy]");
assert.equal(cleanPlaceholders("Bank: [Insert bank name here]"), "Bank: [bank name]");
assert.equal(cleanPlaceholders("Account: [Bank: [placeholder: bank name]]"), "Account: [Bank: bank name]");
assert.equal(cleanPlaceholders("Witness: [placeholder]"), "Witness: [to be filled in]");
// Real text, links, checkboxes and code are left alone.
const keep = "- [ ] Sign\n- [x] Pay\nSee [the site](https://example.com) for [Tenant Name].\n```\n[placeholder: keep in code]\n```";
assert.equal(cleanPlaceholders(keep), keep);
assert.ok(tidyResult("Bank: [placeholder: IFSC]").includes("[IFSC]"));
console.log("doc-cleanup: all tests pass");
