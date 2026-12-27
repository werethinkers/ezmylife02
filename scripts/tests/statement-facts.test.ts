// Bank Statement Analyser: the Debit and Credit columns are counted and summed in code (dev-site bug report,
// Dec 27 2026), and a result whose totals differ from the statement's own rows is sent back once.
import { readAmount, readDate, rupees, statementFacts, statementProblems, statementTotals } from "../../supabase/functions/_shared/statementFacts.ts";
import { resultProblems } from "../../supabase/functions/_shared/outputGuard.ts";

let failed = 0;
const check = (name: string, ok: boolean, detail?: unknown) => {
  if (!ok) {
    failed++;
    console.error(`FAIL ${name}${detail === undefined ? "" : `\n  ${JSON.stringify(detail)}`}`);
  } else console.log(`ok   ${name}`);
};

check("amount with commas", readAmount("1,25,000.50") === 12500050);
check("amount with ₹ and Dr", readAmount("₹1,250.00 Dr") === 125000);
check("amount glued Dr", readAmount("1250.00Dr") === 125000);
check("empty and dash are no amount", readAmount("") === null && readAmount("-") === null);
check("day-first date", JSON.stringify(readDate("05/12/2026")) === JSON.stringify({ y: 2026, m: 12 }));
check("dd-MMM-yy date", JSON.stringify(readDate("05-Nov-26")) === JSON.stringify({ y: 2026, m: 11 }));
check("ISO date", JSON.stringify(readDate("2026-10-31")) === JSON.stringify({ y: 2026, m: 10 }));
check("not a date", readDate("UPI/ZOMATO") === null);
check("Indian grouping", rupees(12345650) === "₹1,23,456.50" && rupees(12345600) === "₹1,23,456");

// A tab-separated paste from net banking: an opening-balance line, a narration that says TOTAL, a Total line.
const TSV = [
  "Statement of account XXXXXX1234",
  "Date\tNarration\tChq./Ref.No.\tValue Dt\tWithdrawal Amt.\tDeposit Amt.\tClosing Balance",
  "\tOpening Balance\t\t\t\t\t50,000.00",
  "01/11/2026\tSALARY NOV\t\t01/11/26\t\t85,000.00\t1,35,000.00",
  "03/11/2026\tUPI/ZOMATO\t\t03/11/26\t450.00\t\t1,34,550.00",
  "05/11/2026\tRENT TRANSFER\t\t05/11/26\t25,000.00\t\t1,09,550.00",
  "12/11/2026\tUPI/TOTAL ENERGIES FUEL\t\t12/11/26\t2,100.50\t\t1,07,449.50",
  "02/12/2026\tUPI/SWIGGY\t\t02/12/26\t620.00\t\t1,06,829.50",
  "03/12/2026\tREFUND AMAZON\t\t03/12/26\t\t1,199.00\t1,08,028.50",
  "\tTotal\t\t\t28,170.50\t86,199.00\t",
].join("\n");
const t = statementTotals(TSV);
check("tsv read", !!t, t);
if (t) {
  check("debit rows and sum", t.debitRows === 4 && t.debitPaise === 2817050, t);
  check("credit rows and sum", t.creditRows === 2 && t.creditPaise === 8619900, t);
  check("two months", t.months.map((m) => `${m.label}:${m.debitPaise}:${m.creditPaise}`).join("|") === "November 2026:2755050:8500000|December 2026:62000:119900", t.months);
  const facts = statementFacts(t);
  check("facts name the totals", facts.includes("4 debit rows, adding up to ₹28,170.50") && facts.includes("2 credit rows, adding up to ₹86,199") && facts.includes("November 2026: out ₹27,550.50"), facts);

  const good = [
    "## Summary",
    "Total outflow: ₹28,170.50 across 4 payments. Total inflow: ₹86,199.",
    "## Money in and out by month (table)",
    "| Month | Money in | Money out | Net |",
    "| --- | --- | --- | --- |",
    "| November 2026 | ₹85,000 | ₹27,550.50 | ₹57,449.50 |",
    "| December 2026 | ₹1,199 | ₹620 | ₹579 |",
    "| **Total** | **₹86,199** | **₹28,170.50** | ₹58,028.50 |",
    "## Spending by category (table: category, number of payments, total, monthly average, share)",
    "| Category | Number of payments | Total | Monthly average | Share |",
    "| --- | --- | --- | --- | --- |",
    "| Rent | 1 | ₹25,000 | ₹12,500 | 88.7% |",
    "| Food delivery | 2 | ₹1,070 | ₹535 | 3.8% |",
    "| Fuel | 1 | ₹2,100.50 | ₹1,050.25 | 7.5% |",
    "| Total | 4 | ₹28,170.50 | ₹14,085.25 | 100% |",
    "## A budget that fits (table)",
    "| Category | Now spent a month | Budget |",
    "| --- | --- | --- |",
    "| Total | ₹14,085 | ₹12,000 |",
  ].join("\n");
  check("a result that agrees has no problems", statementProblems(good, t).length === 0, statementProblems(good, t));

  const bad = good
    .replace("Total outflow: ₹28,170.50", "Total outflow: ₹26,070.00")
    .replace("| **Total** | **₹86,199** | **₹28,170.50** |", "| **Total** | **₹86,199** | **₹26,070** |")
    .replace("| December 2026 | ₹1,199 | ₹620 |", "| December 2026 | ₹1,199 | ₹720 |")
    .replace("| Total | 4 | ₹28,170.50 |", "| Total | 5 | ₹28,170.50 |");
  const p = statementProblems(bad, t);
  check("wrong outflow line flagged", p.some((x) => x.includes("Total outflow: ₹26,070.00") && x.includes("₹28,170.50")), p);
  check("wrong Total row flagged", p.some((x) => x.includes("Total row's Money out") || (x.includes("the Total row") && x.includes("₹28,170.50"))), p);
  check("wrong month flagged", p.some((x) => x.includes("December 2026") && x.includes("₹620")), p);
  check("wrong category count flagged", p.some((x) => x.includes("4 debit rows")), p);
  check("budget table not judged", !p.some((x) => x.includes("Budget")), p);

  const missing = "## Summary\nYou spent about ₹28 thousand.";
  check("totals never shown flagged", statementProblems(missing, t).filter((x) => x.includes("never shows")).length === 2, statementProblems(missing, t));
}

// A CSV with quoted amounts, and a single Amount column with a Dr/Cr column.
const CSV = ['Txn Date,Description,Debit,Credit,Balance', '01-Dec-26,"UPI/CAFE, PUNE","1,200.00",,"48,800.00"', '02-Dec-26,NEFT IN,,"10,000.00","58,800.00"', '04-Dec-26,ATM,"2,000.00",,"56,800.00"'].join("\n");
const c = statementTotals(CSV);
check("csv with quoted commas", !!c && c.debitRows === 2 && c.debitPaise === 320000 && c.creditPaise === 1000000, c);
const DRCR = ["| Date | Particulars | Amount | Dr/Cr |", "| --- | --- | --- | --- |", "| 2026-12-01 | Rent | 15,000.00 | DR |", "| 2026-12-02 | Salary | 60,000.00 | CR |", "| 2026-12-09 | Grocery | 3,250.00 | DR |"].join("\n");
const d = statementTotals(DRCR);
check("amount + Dr/Cr columns", !!d && d.debitRows === 2 && d.debitPaise === 1825000 && d.creditRows === 1 && d.creditPaise === 6000000, d);

// PDF text joins columns with single spaces: no totals rather than wrong ones.
const PDF = "--- Page 1 ---\nDate Narration Debit Credit Balance\n01/12/2026 UPI ZOMATO 450.00 49,550.00\n02/12/2026 SALARY 85,000.00 1,34,550.00";
check("pdf text gives no totals", statementTotals(PDF) === null, statementTotals(PDF));
check("plain prose gives no totals", statementTotals("I spend a lot on food and rent every month.") === null);

// Apps whose result keeps blanks (minutes template, annual report) are not asked to fill them.
const minutes = "## Minutes template\nDate: [meeting date]\nResolution 1 outcome: [passed / not passed / deferred]";
check("blanks flagged by default", resultProblems(minutes).length === 1, resultProblems(minutes));
check("blanks kept when asked", resultProblems(minutes, { keepBlanks: true }).length === 0, resultProblems(minutes, { keepBlanks: true }));

if (failed) {
  console.error(`\n${failed} failed`);
  process.exit(1);
}
console.log("\nall statement-facts checks passed");
