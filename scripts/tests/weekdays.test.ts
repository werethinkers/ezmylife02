import { fixDaysAfter, fixWeekdays, tidyResult } from "../../supabase/functions/_shared/outputGuard.ts";

let failed = 0;
const eq = (name: string, got: string, want: string) => {
  if (got !== want) {
    failed++;
    console.error(`FAIL ${name}\n  got:  ${JSON.stringify(got)}\n  want: ${JSON.stringify(want)}`);
  } else console.log(`ok   ${name}`);
};

// F037: Job Hunt Command Centre (Dec 23, 2026): 24 Dec 2026 and 31 Dec 2026 are Thursdays.
eq("inline day first", fixWeekdays("submitted on Wednesday 24 December 2026 for"), "submitted on Thursday 24 December 2026 for");
eq("inline with comma and suffix", fixWeekdays("by Wed, 24th Dec 2026."), "by Thu, 24th Dec 2026.");
eq("month first", fixWeekdays("Wednesday, December 31, 2026"), "Thursday, December 31, 2026");
eq("day after date", fixWeekdays("31 December 2026 (Wednesday)"), "31 December 2026 (Thursday)");
eq("right weekday untouched", fixWeekdays("Thursday 7 January 2027"), "Thursday 7 January 2027");
eq("capitals kept", fixWeekdays("WEDNESDAY 24 December 2026"), "THURSDAY 24 December 2026");
eq("impossible date untouched", fixWeekdays("Monday 31 February 2027"), "Monday 31 February 2027");
const table = [
  "| Date | Day | Action |",
  "| --- | --- | --- |",
  "| 24 December 2026 | Wednesday | Apply |",
  "| 31 December 2026 | Wednesday | Follow up |",
  "| 07 January 2027 | Thursday | Check in |",
  "| 2027-01-13 | Thu | Call |",
  "| 14/01/2027 | **Monday** | Call |",
].join("\n");
const want = [
  "| Date | Day | Action |",
  "| --- | --- | --- |",
  "| 24 December 2026 | Thursday | Apply |",
  "| 31 December 2026 | Thursday | Follow up |",
  "| 07 January 2027 | Thursday | Check in |",
  "| 2027-01-13 | Wed | Call |",
  "| 14/01/2027 | **Thursday** | Call |",
].join("\n");
eq("table day column", fixWeekdays(table), want);
eq("weekday word in prose left alone", fixWeekdays("Send it every Wednesday."), "Send it every Wednesday.");
eq("through tidyResult", tidyResult("Apply by Wednesday 24 December 2026."), "Apply by Thursday 24 December 2026.");
eq("code block untouched by date note", fixWeekdays("Tuesday 23 December 2026"), "Wednesday 23 December 2026");

// F089 Customer Follow-up (Dec 29 2026): Step 2 on 30 December 2026, Step 3 on 4 January 2027 is 5 days later.
const seq = (label: string) => `### Step 1: WhatsApp\n**When:** 29 December 2026 (today)\n\n### Step 2: Email\n**When:** 30 December 2026 (1 day after Step 1)\n\n### Step 3: Call\n**When:** 4 January 2027 (${label})`;
eq("days after: wrong gap mended", fixDaysAfter(seq("7 days after Step 2")), seq("5 days after Step 2"));
eq("days after: right gap and 1 day kept", fixDaysAfter(seq("5 days after Step 2")), seq("5 days after Step 2"));
eq("days after: across steps", fixDaysAfter(seq("3 days after Step 1")), seq("6 days after Step 1"));
eq("days after: unknown step's date drops the label", fixDaysAfter(seq("7 days after Step 9")), seq("x").replace(" (x)", ""));
const rows = "| Step | Date | Channel |\n|---|---|---|\n| Step 1 | 29 Dec 2026 | WhatsApp |\n| Step 2 | 2 Jan 2027 (3 days after Step 1) | Email |";
eq("days after: table rows", fixDaysAfter(rows), rows.replace("3 days", "4 days"));
eq("days after: nothing to do", fixDaysAfter("Send on 4 January 2027."), "Send on 4 January 2027.");

if (failed) {
  console.error(`${failed} failed`);
  process.exit(1);
}
console.log("all weekday tests passed");
