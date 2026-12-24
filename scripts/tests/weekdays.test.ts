import { fixWeekdays, tidyResult } from "../../supabase/functions/_shared/outputGuard.ts";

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

if (failed) {
  console.error(`${failed} failed`);
  process.exit(1);
}
console.log("all weekday tests passed");
