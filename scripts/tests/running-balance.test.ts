// Cash flow forecast tables (fresh run Dec 23, 2026: F020, F021).
import assert from "node:assert/strict";
import { repairRunningBalances, resultProblems, tableTotalProblems, tidyResult } from "../../supabase/functions/_shared/outputGuard.ts";

// The Kaveri Spices table as the model wrote it.
const KAVERI = `## Summary and lowest cash point
The lowest cash point occurs in Week 11 (24 Feb – 2 Mar 2027), where the closing cash dips to ₹2,92,000.

## Forecast
| Week | Dates | Opening Cash (₹) | Cash In (₹) | Cash Out (₹) | Closing Cash (₹) |
|---|---|---|---|---|---|
| 1 | 23 Dec 2026 – 29 Dec 2026 | 3,20,000 | 0 | 0 | 3,20,000 |
| 2 | 30 Dec 2026 – 5 Jan 2027 | 3,20,000 | 0 | 45,000 | 2,75,000 |
| 3 | 6 Jan 2027 – 12 Jan 2027 | 2,75,000 | 0 | 0 | 2,75,000 |
| 4 | 13 Jan 2027 – 19 Jan 2027 | 2,75,000 | 3,50,000 | 4,51,000 | 1,74,000 |
| 5 | 20 Jan 2027 – 26 Jan 2027 | 1,74,000 | 8,20,000 | 1,10,000 | 8,84,000 |
| 6 | 27 Jan 2027 – 2 Feb 2027 | 8,84,000 | 0 | 3,18,000 | 5,66,000 |
| 7 | 3 Feb 2027 – 9 Feb 2027 | 5,66,000 | 0 | 45,000 | 5,21,000 |
| 8 | 10 Feb 2027 – 16 Feb 2027 | 5,21,000 | 7,60,000 | 0 | 12,81,000 |
| 9 | 17 Feb 2027 – 23 Feb 2027 | 12,81,000 | 0 | 4,18,000 | 8,63,000 |
| 10 | 24 Feb 2027 – 2 Mar 2027 | 8,63,000 | 0 | 3,18,000 | 5,45,000 |
| 11 | 3 Mar 2027 – 9 Mar 2027 | 5,45,000 | 0 | 2,53,000 | 2,92,000 |
| 12 | 10 Mar 2027 – 16 Mar 2027 | 2,92,000 | 7,20,000 | 45,000 | 9,67,000 |
| 13 | 17 Mar 2027 – 23 Mar 2027 | 9,67,000 | 12,40,000 | 6,35,000 | 7,47,000 |
| **Total** | | **72,83,000** | **30,70,000** | **26,38,000** | **77,10,000** |

## Danger weeks and why
- Week 4: cash drops to ₹1,74,000.`;

const { md, problems } = repairRunningBalances(KAVERI);
assert.ok(problems.some((p) => p.includes('"13" closes at 7,47,000') && p.includes("15,72,000")), problems.join("\n"));
assert.ok(problems.some((p) => p.includes("Cash In") && p.includes("38,90,000")));
assert.ok(problems.some((p) => p.includes("Opening Cash") && p.includes("3,20,000")));
assert.ok(md.includes("| 13 | 17 Mar 2027 – 23 Mar 2027 | 9,67,000 | 12,40,000 | 6,35,000 | 15,72,000 |"), md);
assert.ok(md.includes("| **Total** |  | **3,20,000** | **38,90,000** | **26,38,000** | **15,72,000** |"), md);
// Week 4 is the true low; the prose quotes 1,74,000 in Danger weeks, so no extra note is added.
assert.ok(!md.includes("Lowest closing cash in this table"));
// The guard asks for one rewrite, and the plain Total check no longer fights the balance columns.
assert.ok(resultProblems(KAVERI).some((p) => p.includes("15,72,000")));
assert.equal(tableTotalProblems(KAVERI).length, 0);
assert.ok(tidyResult(KAVERI).includes("15,72,000"));

// A wrong low point with no prose quoting the real one gets a note under the table.
const WRONG_LOW = `Lowest point: Week 2 at ₹90,000.

| Week | Opening | Cash in | Cash out | Closing |
|---|---|---|---|---|
| Week 1 | 1,00,000 | 50,000 | 20,000 | 1,30,000 |
| Week 2 | 1,30,000 | 0 | 40,000 | 90,000 |
| Week 3 | 90,000 | 0 | 60,000 | 30,000 |
`;
const r2 = repairRunningBalances(WRONG_LOW);
assert.ok(r2.md.includes("**Lowest closing cash in this table:** ₹30,000 in Week 3."), r2.md);
assert.ok(r2.problems.some((p) => p.includes("lowest closing cash")));

// A correct table is left exactly as it was, and other tables are never touched.
const OK = `| Week | Opening | Cash in | Cash out | Closing |
|---|---|---|---|---|
| 1 | 1,00,000 | 50,000 | 20,000 | 1,30,000 |
| 2 | 1,30,000 | 0 | 40,000 | 90,000 |
| Total | 1,00,000 | 50,000 | 60,000 | 90,000 |
Lowest is ₹90,000 in week 2.`;
assert.deepEqual(repairRunningBalances(OK), { md: OK, problems: [] });
const OTHER = "| Item | Cost |\n|---|---|\n| A | 10 |\n| B | 20 |\n| Total | 30 |";
assert.deepEqual(repairRunningBalances(OTHER), { md: OTHER, problems: [] });
console.log("running-balance: all tests pass");
