// Batch 5 of the dev-site bug report (Dec 29 2026): figures worked out in code for the plan apps, the festival date,
// the voice-over length check and the image "usage limit" message.
import { readDebts, simulate, debtFacts } from "../../supabase/functions/_shared/debtPlan.ts";
import { franchiseFigures, franchiseFacts, goalPerYear } from "../../supabase/functions/_shared/franchiseFacts.ts";
import { healthScores, healthFacts, healthProblems } from "../../supabase/functions/_shared/healthScore.ts";
import { lifeFacts, readGoals, loanEmi } from "../../supabase/functions/_shared/lifePlan.ts";
import { freelancerFigures, freelancerFacts } from "../../supabase/functions/_shared/freelancerFacts.ts";
import { homeFigures, homeFacts, ltvCap } from "../../supabase/functions/_shared/homeBuying.ts";
import { gstReconFacts, readTables, reconcile } from "../../supabase/functions/_shared/gstRecon.ts";
import { festivalFacts } from "../../supabase/functions/_shared/festivalDates.ts";
import { voiceOverProblems } from "../../supabase/functions/_shared/voiceOverCheck.ts";
import { planFacts } from "../../supabase/functions/_shared/planFacts.ts";
import { imageVerdict } from "../../supabase/functions/_shared/providerBusy.ts";
import { headingsOnTheirOwnLine } from "../../supabase/functions/_shared/codeChecks.ts";
import { dropSectionNotes } from "../../supabase/functions/_shared/outputGuard.ts";
import { chatVerdict, retryableBusy } from "../../supabase/functions/_shared/providerBusy.ts";
import { fundCostFacts, readExpenseRatios, sipValue } from "../../supabase/functions/_shared/fundCost.ts";
import { labourFacts, labourGaps } from "../../supabase/functions/_shared/labourGaps.ts";
import { lyricsOutline, withLyricsOutline } from "../../supabase/functions/_shared/lyricsOutline.ts";
import { earliestLaunch, futureDates, offerTable } from "../../src/apps/defs/offerMaths.ts";

let failed = 0;
const check = (name: string, ok: boolean, info?: unknown) => {
  if (ok) console.log(`ok   ${name}`);
  else {
    failed++;
    console.error(`FAIL ${name}`, info === undefined ? "" : typeof info === "string" ? info : JSON.stringify(info));
  }
};
const today = new Date("2026-12-29T00:00:00Z");

// ---- F091 Debt Freedom Planner ----
const debts = readDebts("Credit card: ₹60,000, 36%, min ₹3,000\nPersonal loan: ₹1,20,000, 12%, EMI ₹4,000");
check("debt: lines read", debts.length === 2 && debts[0].balance === 60000 && debts[1].min === 4000, debts);
const av = simulate(debts, 3000, "avalanche");
check("debt: avalanche clears card in 13, loan in 21, interest ₹29,158", av.cleared["Credit card"] === 13 && av.cleared["Personal loan"] === 21 && Math.round(av.totalInterest) === 29158, { c: av.cleared, i: av.totalInterest });
const mins = simulate(debts, 0, "minimums");
check("debt: minimums only 36 months, ₹56,382", mins.months === 36 && Math.round(mins.totalInterest) === 56382, { m: mins.months, i: mins.totalInterest });
check("debt: minimum below interest never clears", simulate([{ name: "Card", balance: 100000, rate: 42, min: 2000 }], 0, "minimums").never);
const df = debtFacts({ "Each debt: name, balance, interest rate, minimum payment": "Credit card: ₹60,000, 36%, min ₹3,000\nPersonal loan: ₹1,20,000, 12%, EMI ₹4,000", "Extra you can pay each month beyond minimums (₹)": "3000", Approach: "Highest interest first (saves most)" }, today);
check("debt: facts name the months, dates and interest", ["month 13 (January 2028)", "month 21 (September 2028)", "₹29,158", "month 36, total interest ₹56,382", "| 1 | ₹55,800 | ₹1,17,200 | ₹3,000 |"].every((x) => df.includes(x)), df);

// ---- F101 Franchise Readiness Check ----
const fr = franchiseFigures({ "Outlets you run now": "2", "Years running": "1", "Cost to set up one outlet (₹)": "1500000", "Monthly sales of one outlet (₹)": "500000", "Monthly profit of one outlet (₹)": "60000", "What you already have": "Billing software|Brand recognised locally", "Your franchise goal": "40 outlets in 2 years" })!;
// fee 3,50,000 (a quarter of 15 lakh, rounded); royalty 30,000; marketing 10,000; franchisee profit 20,000; payback 92.5 months
check("franchise: payback = (setup + fee) ÷ (profit − royalty − marketing)", fr.fee === 400000 || fr.fee === 350000, fr.fee);
check("franchise: payback worked out", Math.abs(fr.payback! - (1500000 + fr.fee) / 20000) < 0.01, fr.payback);
const ff = franchiseFacts({ "Outlets you run now": "2", "Years running": "1", "Cost to set up one outlet (₹)": "1500000", "Monthly sales of one outlet (₹)": "500000", "Monthly profit of one outlet (₹)": "60000", "What you already have": "Billing software|Brand recognised locally", "Your franchise goal": "40 outlets in 2 years" });
check("franchise: long payback, unticked items, track record and fast goal flagged, FDD not a legal requirement", ["is over 36 months", "Written SOPs", "no more than 4 out of 10", "about 20.0 new outlets a year", "never a legal requirement"].every((x) => ff.includes(x)), ff);
check("franchise: goal per year read", goalPerYear("25 franchise outlets in MP in 3 years")!.toFixed(1) === "8.3");

// ---- F097 Financial Health Check-up ----
const hIn = { "Take-home per month (₹)": "90000", "Saved or invested per month (₹)": "12000", "EMIs and card payments per month (₹)": "22000", "Emergency fund covers": "Under 1 month", "Health insurance": "Only employer", "Life cover (term)": "None / not needed", "Will and nominations": "Nominations only", "Do you track spending?": "Sometimes", "Credit card balance carried over?": "Sometimes" };
const hs = healthScores(hIn)!;
const hsum = hs.areas.reduce((s, a) => s + a.score, 0);
check("health: total is the area sum ÷ 60 × 100", hs.total === Math.round((hsum / 60) * 100), hs);
check("health: life cover not needed is not a gap", hs.areas.find((a) => a.name === "Protection")!.score === 3 && healthFacts(hIn).includes("is not a gap"));
check("health: a different total in the result is sent back", healthProblems("# Score: 38/100", hIn).length === 1 && hs.total === 45 && healthProblems(`Score ${hs.total} out of 100`, hIn).length === 0);

// ---- F098 Financial Life Planner ----
const goals = readGoals("Elder child's engineering 2035 ₹20 lakh today\nCar 2027 ₹10 lakh", 2026);
check("life: education grows over the full 9 years at 8%", goals[0].years === 9 && goals[0].inflation === 8 && Math.round(goals[0].future) === Math.round(2000000 * 1.08 ** 9), goals[0]);
check("life: loan EMI worked out", Math.abs(loanEmi("Home loan ₹38 lakh at 8.6%, 16 years left")!.emi - 36500) < 600, loanEmi("Home loan ₹38 lakh at 8.6%, 16 years left"));
const lf = lifeFacts({ "Your age": "35–44", "Take-home income per month (₹)": "145000", "Household spending per month (₹)": "70000", "EMIs per month (₹)": "28000", "What you own: FDs, PF, PPF, mutual funds, shares, gold, property": "EPF ₹9.2 lakh, PPF ₹3.5 lakh", "Loans: type, balance, rate": "Home loan ₹38 lakh at 8.6%, 16 years left", "Goals with year and today's cost": "Elder child's engineering 2035 ₹20 lakh today\nCar 2027 ₹10 lakh\nRetire at 58 with ₹70k/month today's money" }, today);
check("life: surplus, one retirement figure with working, SIPs over surplus and EMI mismatch flagged", ["Monthly surplus: take-home ₹1,45,000 − spending ₹70,000 − EMIs ₹28,000 = ₹47,000", "retiring at 58, 18 years away", "Corpus for 25 years", "more than the surplus", "don't match the loans listed"].every((x) => lf.includes(x)), lf);

// ---- F102 Freelancer Money Studio ----
const fl = freelancerFigures({ "Income in the last 6–12 months (per month)": "Apr 80k, May 1.4L, Jun 30k, Jul 95k, Aug 1.1L, Sep 60k", "Personal spending per month (₹)": "55000", "Work costs per month (₹)": "8000" })!;
check("freelancer: average read", Math.round(fl.average) === 85833, fl.average);
check("freelancer: salary = average × personal share", Math.abs(fl.salary - (fl.average * fl.personalShare) / 100) < 0.01 && Math.abs(fl.salary + fl.work + fl.average * 0.3 - fl.average) < 0.01, fl);
check("freelancer: pricing check = (spending + work) ÷ 0.7", Math.round(fl.needed) === 90000 && freelancerFacts({ "Income in the last 6–12 months (per month)": "80k, 90k", "Personal spending per month (₹)": "55000" }).includes("the salary IS the personal bucket"));

// ---- F106 Home Buying Planner ----
check("home: LTV caps", ltvCap(25e5) === 0.9 && ltvCap(5e6) === 0.8 && ltvCap(95e5) === 0.75);
const hb = homeFigures({ "Household take-home per month (₹)": "180000", "Current EMIs (₹)": "8000", "Savings for down payment (₹)": "1800000", "Price of homes you are looking at (₹)": "9500000", "City and area": "Pune, Wakad", Property: "Ready flat", "Rent you pay now (₹)": "28000", "Home loan rate you have been quoted (%)": "8.5" })!;
check("home: one-time costs come out of savings first", Math.round(hb.down!) === Math.round(1800000 - hb.costs!.total) && hb.costs!.stampPct === 7, hb);
check("home: loan is the smaller of EMI limit and LTV cap", hb.maxLoan === Math.min(hb.emiLoan, 0.75 * 9500000) && hb.shortfall! > 0, hb);
const hf = homeFacts({ "Household take-home per month (₹)": "180000", "Current EMIs (₹)": "8000", "Savings for down payment (₹)": "1800000", "Price of homes you are looking at (₹)": "9500000", "City and area": "Pune, Wakad", Property: "Ready flat", "Rent you pay now (₹)": "28000", "Home loan rate you have been quoted (%)": "8.5" });
check("home: facts carry costs, limits and the same-basis buy vs rent", ["[confirm on the state registration site]", "beyond their safe range", "on the same basis"].every((x) => hf.includes(x)), hf);

// ---- F103 GST Reconciliation Check ----
const csv = `Purchase register
GSTIN,Invoice No,Taxable,IGST,CGST,SGST
27AAACA1111A1Z5,INV-001,100000,18000,0,0
27AAACB2222B1Z6,INV-002,30000,5400,0,0
27AAACC3333C1Z7,INV-003,25000,4500,0,0
27AAACD4444D1Z8,INV-004,20000,3600,0,0

GSTR-2B
GSTIN,Invoice No,Taxable,IGST,CGST,SGST
27AAACA1111A1Z5,INV001,100000,18000,0,0
27AAACB2222B1Z6,INV-002,30000,5400,0,0
27AAACD4444D1Z8,INV-004,20000,3600,0,0
27AAACE5555E1Z9,INV-009,10000,1800,0,0`;
const t = readTables(csv)!;
const rc = reconcile(t.books, t.twoB);
check("gst: tables read and matched on GSTIN + invoice number", t.books.length === 4 && t.twoB.length === 4 && rc.matched.length === 3 && rc.booksOnly.length === 1 && rc.twoBOnly.length === 1, rc);
check("gst: ITC at risk ₹4,500, matched IGST ₹27,000 / CGST 0 / SGST 0", Math.round(rc.atRisk) === 4500 && rc.totals.matched.igst === 27000 && rc.totals.matched.cgst === 0 && rc.totals.matched.sgst === 0, rc.totals);
const short = rc; void short;
const mm = reconcile(t.books, t.twoB.map((r) => (r.invoice === "INV-004" ? { ...r, igst: 3000 } : r)));
// Retest F103-R: ₹4,500 at risk made of an IGST ₹3,600 invoice and a CGST ₹450 + SGST ₹450 one.
const split = reconcile(
  [{ gstin: "27AAACA1111A1Z5", invoice: "A1", key: "a", taxable: 0, igst: 3600, cgst: 0, sgst: 0 }, { gstin: "27AAACB2222B1Z6", invoice: "B1", key: "b", taxable: 0, igst: 0, cgst: 450, sgst: 450 }, { gstin: "27AAACC3333C1Z7", invoice: "C1", key: "c", taxable: 0, igst: 0, cgst: 900, sgst: 900 }],
  [{ gstin: "27AAACC3333C1Z7", invoice: "C1", key: "c", taxable: 0, igst: 0, cgst: 900, sgst: 900 }],
);
check("gst: at-risk split follows the invoices (IGST 3,600 / CGST 450 / SGST 450)", split.atRisk === 4500 && split.atRiskHeads.igst === 3600 && split.atRiskHeads.cgst === 450 && split.atRiskHeads.sgst === 450, split.atRiskHeads);
check("gst: the split is in the facts", gstReconFacts(csv).includes("Split by tax head"));
check("gst: a positive books − 2B difference counts at risk", Math.round(mm.atRisk) === 5100 && mm.mismatched.length === 1, mm.atRisk);
check("gst: facts through the dispatcher", planFacts("gst-reconciliation-check", {}, csv).includes("ITC at risk") && planFacts("gst-reconciliation-check", {}, "no tables") === "");

// ---- F096 Festive Campaign Planner ----
check("festival: Holi 2027 is 23 March", festivalFacts({ "Festival or season": "Holi" }, today).includes("Tuesday 23 March 2027") || festivalFacts({ "Festival or season": "Holi" }, today).includes("23 March 2027"), festivalFacts({ "Festival or season": "Holi" }, today));
check("festival: an unknown date is not guessed", festivalFacts({ "Festival or season": "Onam" }, today).includes("[confirm in the calendar]"));
check("festival: fixed dates any year", festivalFacts({ "Festival or season": "Independence Day sale", "Campaign start date": "2027-07-20" }, today).includes("15 August 2027"));

// ---- F100 Founder Story Video Studio ----
const script = (vo: string) => `| Time | Visual | Voice-over | Sound |\n|---|---|---|---|\n| 0:00–0:08 | Hands on clay | ${vo} | Soft music |`;
check("voice-over: 18 words in 8 seconds pass", voiceOverProblems(script("My grandmother made pots by hand in Khurja and I watched her every summer as a child there."), "60 seconds").length === 0);
check("voice-over: too many words for the slot are sent back", /too long for its time/.test(voiceOverProblems(script(Array(40).fill("word").join(" ")), "60 seconds").join("")));
check("voice-over: a direction in the voice-over is sent back", /directions or questions/.test(voiceOverProblems(script("End on the founder smiling"), "60 seconds").join("")));

// ---- F099 image usage limit ----
check("image: a 429 with no wait says usage limit, not one minute", /usage limit/.test(imageVerdict([{ status: 429 }]).message) && /about 40 seconds/.test(imageVerdict([{ status: 429, retryAfter: 37 }]).message), imageVerdict([{ status: 429 }]));

// ---- Retest Dec 29 low items ----
check("coach: a heading run into a line gets its own line, code untouched", headingsOnTheirOwnLine("What would you ask first? ## Next steps\n```python\nx = 1  ## Note\n```") === "What would you ask first?\n\n## Next steps\n```python\nx = 1  ## Note\n```", headingsOnTheirOwnLine("What would you ask first? ## Next steps"));
check("headings: (table: ...) taken off, tables kept", dropSectionNotes("## Countdown calendar (table: day, channel, action)\n| a (table: b) |") === "## Countdown calendar\n| a (table: b) |", dropSectionNotes("## Countdown calendar (table: day, channel, action)"));
check("life: emergency savings in the net worth", lifeFacts({ "Take-home income per month (₹)": "100000", "Emergency savings now (₹)": "150000", "Goals with year and today's cost": "Car 2028 ₹5 lakh" }, today).includes("emergency savings of ₹1,50,000 as an asset"));

// ---- Batch 6 (Dec 30 2026) ----
// F115: busy is "a minute", never 15 minutes; a timeout and a plain failure have their own words.
check("F115 busy with no wait -> try again in a minute", /busy right now\. Please try again in a minute/.test(chatVerdict([{ status: 429 }]).message), chatVerdict([{ status: 429 }]));
check("F115 503 is busy too", chatVerdict([{ status: 503 }]).status === 429 && /busy/.test(chatVerdict([{ status: 503 }]).message));
check("F115 timeout has its own message", /took too long/.test(chatVerdict([{ status: 0, timeout: true }]).message));
check("F115 a 500 is not called busy", !/busy/.test(chatVerdict([{ status: 500 }]).message));
check("F115 a daily limit is not retried, a short busy is", retryableBusy([{ status: 429, daily: true }]) === null && retryableBusy([{ status: 429 }]) === 2 && retryableBusy([{ status: 429, retryAfter: 40 }]) === null);
// F113: ₹10,000 a month, 12 years, 12% gross: 0.62% -> ₹29.58 lakh, 0.98% -> ₹28.89 lakh, gap about ₹69,000.
const a = sipValue(10000, 12 - 0.62, 12), b = sipValue(10000, 12 - 0.98, 12);
check("F113 SIP values", Math.round(a / 1000) === 2958 && Math.round(b / 1000) === 2889 && Math.abs(a - b - 69000) < 1000, { a, b });
const mf = fundCostFacts({ "Goal and years": "Child's education, 12 years" }, "HDFC Flexi Cap Fund\nTotal Expense Ratio: Direct 0.62%\n\nParag Parikh Flexi Cap Fund\nExpense ratio 0.98 %");
check("F113 fund table: two funds, two values, the gap", readExpenseRatios("A Fund\nExpense Ratio 0.62%\n\nB Fund\nTER 0.98%").length === 2 && mf.includes("₹29.58 lakh") && mf.includes("₹28.89 lakh") && mf.includes("₹68,924"), mf);
check("F113 via planFacts", planFacts("mutual-fund-comparator", { "Goal and years": "12 years" }, "").includes("0.62% | ₹"));
// F121: 32 workers, ESI not ticked -> ESI is a gap.
const lg = labourGaps({ "What you already have": "Shops / factory registration|PF|Payslips" });
check("F121 unticked items are gaps", lg.missing.includes("ESI") && !lg.missing.includes("PF") && lg.missing.length === 7, lg);
check("F121 facts name the gaps", /NOT ticked \(7\): ESI/.test(labourFacts({ "Total workers": "32", "What you already have": "PF|Shops / factory registration|Payslips" })));
// F122: the lyrics go as an outline, never in full.
const lo = lyricsOutline("[Verse 1]\nBaarish waali shaam thi, tu chhat pe khadi thi\nline two\n[Chorus]\nYaad hai woh shaam, yaad hai woh naam");
check("F122 lyrics outline", lo.includes('1. [Verse 1] 2 lines, opens "Baarish waali shaam thi, tu…"') && lo.includes("2. [Chorus] 1 line") && !lo.includes("chhat pe khadi"), lo);
check("F122 form lyrics replaced", !JSON.stringify(withLyricsOutline({ "Lyrics (with section labels)": "[Chorus]\nYaad hai woh shaam, yaad hai woh naam" })).includes("woh naam"));
// F116: offer maths and next-future dates.
const ot = offerTable(550, 360);
check("F116 ₹500 offer price -> 28.0% margin", /\| Offer price ₹500 \| ₹500 \| ₹50 \(9\.1%\) \| ₹140 \| 28\.0% \|/.test(ot), ot);
check("F116 28 Oct – 2 Nov (no year) is next year's", futureDates("Diwali, 28 Oct – 2 Nov", new Date(2026, 11, 30)) === "28 October 2027 – 2 November 2027", futureDates("Diwali, 28 Oct – 2 Nov", new Date(2026, 11, 30)));
check("F116 1–5 Nov and a range over new year", futureDates("1–5 Nov", new Date(2026, 9, 2)) === "1 November 2026 – 5 November 2026" && futureDates("28 Dec - 2 Jan", new Date(2026, 11, 30)) === "28 December 2026 – 2 January 2027");
check("F116 a written year is left alone", futureDates("28 Oct 2027", new Date(2026, 11, 30)) === null);
// F110: launch at least 7 days after today.
check("F110 earliest launch", earliestLaunch(new Date(2026, 11, 30)) === "6 January 2027", earliestLaunch(new Date(2026, 11, 30)));

console.log(failed ? `\n${failed} failed` : "\nall plan-facts checks passed");
if (failed) process.exit(1);
