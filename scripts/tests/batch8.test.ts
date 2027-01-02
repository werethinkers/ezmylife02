// Batch 7 list of Jan 1 2027 (B7-01 to B7-19 and its follow-ups): figures worked out in code, checks and repairs.
// Run: npm run test:server
import { appProblems, fixApp, offerProblems } from "../../supabase/functions/_shared/appChecks.ts";
import { docProblems, fixDoc } from "../../supabase/functions/_shared/bizFixes.ts";
import { caseProblems, fixMixedGroups, notAttempted } from "../../supabase/functions/_shared/kitChecks.ts";
import { lifeFacts } from "../../supabase/functions/_shared/lifePlan.ts";
import { payOf, payRowError, payTotals } from "../../supabase/functions/_shared/payroll.ts";
import { payrollFacts } from "../../supabase/functions/_shared/payrollReport.ts";
import { planFacts } from "../../supabase/functions/_shared/planFacts.ts";
import { readHoldings } from "../../supabase/functions/_shared/portfolioFacts.ts";
import { RETIREMENT_APP, bigCosts, retirementPlan } from "../../supabase/functions/_shared/retirementFacts.ts";
import { returnData } from "../../supabase/functions/_shared/returnFacts.ts";
import { minutesOf, spokenText } from "../../supabase/functions/_shared/speechFacts.ts";
import { pastedTables } from "../../supabase/functions/_shared/textTables.ts";
import { APP_SPECS } from "../../supabase/functions/_shared/appSpecs.ts";
import type { FlagshipSpec } from "../../supabase/functions/_shared/appSpecs/flagship-base.ts";
import { blocksToMarkdown } from "../../src/apps/output/fromElement.ts";
import { markdownToBlocks } from "../../src/apps/output/markdown.ts";
import { blockHtml } from "../../src/apps/output/render.ts";
import { businessTrackers } from "../../src/apps/defs/business-trackers.tsx";

let failed = 0;
const check = (name: string, ok: boolean, info?: unknown) => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : `  ${typeof info === "string" ? info : JSON.stringify(info)}`}`);
};
const all = (text: string, ...parts: string[]) => parts.every((p) => text.includes(p));

// 1. Retirement Readiness Studio: the report's own inputs.
const ret = { "Current age": "41", "Retire at age": "58", "Monthly spending today that will continue after retiring (₹)": "65000", "Retirement savings now (₹)": "2400000", "Saving towards retirement each month (₹)": "30000", "Pension or rent expected per month (₹)": "0", "Big costs after retiring": "Daughter's wedding at 60 (₹15 lakh today), ₹1.5 lakh travel per year" };
const rp = retirementPlan(ret)!;
const rf = planFacts(RETIREMENT_APP, ret);
check("retirement: ₹24 lakh and ₹30,000 a month over 204 months at 12%", all(rf, "₹1,82,71,386", "₹1,98,39,233", "₹3,81,10,619"), rf);
check("retirement: a wedding at 60 and yearly travel are read", JSON.stringify(bigCosts(ret["Big costs after retiring"]).map((c) => [c.amount, c.yearly, c.age])) === "[[1500000,false,60],[150000,true,null]]", bigCosts(ret["Big costs after retiring"]));
check("retirement: gap = needed − projected, and the extra saving closes it", Math.abs(rp.needed - rp.projected - rp.gap) < 1 && Math.abs(rp.extraSip * ((1.01 ** 204 - 1) / 0.01) - rp.gap) < 1, [rp.needed, rp.gap, rp.extraSip]);
check("retirement: retiring later and spending less close it too", rp.laterAge! > 58 && rp.lessSpend < 65000 && rp.lastsTo! > 58 && rp.lastsTo! < 85 && retirementPlan({ ...ret, "Monthly spending today that will continue after retiring (₹)": String(rp.lessSpend) })!.gap === 0 && retirementPlan({ ...ret, "Retire at age": String(rp.laterAge) })!.gap === 0, [rp.laterAge, rp.lessSpend, rp.lastsTo]);
const good = `${rf}`;
check("retirement: a report with these figures passes; wrong ones and \"lasts to 85\" are sent back", appProblems(RETIREMENT_APP, good, ret).length === 0 && appProblems(RETIREMENT_APP, "SIP grows to ₹3,97,52,675. Corpus needed ₹7.57 crore.", ret).length === 6 && appProblems(RETIREMENT_APP, `${good}\nYour money will last to 85.`, ret).length === 1 && appProblems(RETIREMENT_APP, `${good}\nIt lasts to 85 only if you close the gap.`, ret).length === 0, [appProblems(RETIREMENT_APP, good, ret), appProblems(RETIREMENT_APP, `${good}\nYour money will last to 85.`, ret)]);
check("retirement: no gap is said plainly", planFacts(RETIREMENT_APP, { ...ret, "Retirement savings now (₹)": "3 crore" }).includes("No gap") && planFacts(RETIREMENT_APP, {}) === "");

// 2. Portfolio X-Ray
const folio = "### Pasted text\nParag Parikh Flexi Cap Fund: invested ₹2,00,000, current value ₹2,75,000\nHDFC Mid-Cap Fund: invested ₹1,90,000, current value ₹2,25,000\nICICI Liquid Fund: invested ₹48,000, current value ₹50,000\nInfosys shares: current value ₹50,000\nTotal value ₹6,00,000";
const pf = planFacts("portfolio-x-ray", {}, folio);
check("portfolio: equity 91.67%, liquid 8.33%, gain ₹1,12,000 on known costs only", all(pf, "Equity ₹5,50,000 = 91.67%", "Liquid and cash ₹50,000 = 8.33%", "= ₹1,12,000", "Cost not given for: Infosys shares"), pf);
const mix = (e: string, l: string, g: string) => `## Asset mix vs what suits the goal\n| Class | Now | Suits |\n|---|---|---|\n| Equity | ${e} | 60–70% |\n| Liquid | ${l} | 10% |\n\nGain ${g}`;
check("portfolio: the wrong mix and gain are sent back, the right ones pass", appProblems("portfolio-x-ray", mix("83.33%", "16.67%", "₹1,62,000"), {}, "", { context: folio }).length === 3 && appProblems("portfolio-x-ray", mix("91.67%", "8.33%", "₹1,12,000"), {}, "", { context: folio }).length === 0, appProblems("portfolio-x-ray", mix("83.33%", "16.67%", "₹1,62,000"), {}, "", { context: folio }));
check("portfolio: a table works too; a list that doesn't add up to its total is left to the model", readHoldings("Scheme,Invested,Current Value\nAxis Bluechip Fund,100000,120000\nGold ETF,50000,60000").map((h) => h.kind).join() === "Equity,Gold" && readHoldings("A Fund: current value ₹1,00,000\nB Fund: current value ₹2,00,000\nTotal value ₹5,00,000").length === 0);

// 3. Product Idea Validator
const idea = { "Cost per unit (₹)": "260", "Planned selling price (₹)": "799" };
check("product: 67.5% margin; 18% GST comes out first", planFacts("product-idea-validator", idea).includes("67.5%") && all(planFacts("product-idea-validator", { ...idea, "GST in the selling price": "Includes 18% GST" }), "= ₹677", "61.6%"), planFacts("product-idea-validator", { ...idea, "GST in the selling price": "Includes 18% GST" }));
const idp = appProblems("product-idea-validator", "Gross margin: 67.2%\n| Break-even ad cost | ₹309 | ₹413 |\nMax CAC: ₹250\nYou break even at 320 units a month.", idea);
check("product: wrong margin, a max CAC off the tables and invented units are sent back", idp.length === 3 && appProblems("product-idea-validator", "Gross margin: 67.5%\n| Break-even ad cost | ₹309 | ₹413 |\nMax CAC: ₹309 on Amazon, ₹413 on the website", idea).length === 0, idp);

// 4. Public Speaking Coach
const speech = `Duration: 2 min\nUm, good morning everyone. Um, basically I want to talk about our sales. Basically we grew, um, a lot this year. Um, the team worked hard. Basically, um, the plan is simple. Basically we, um, sell more. ${"We visit more shops and sell to them every week. ".repeat(6)}`;
const sf = planFacts("public-speaking-coach", {}, speech);
check("speaking: 6 um + 4 basically = 10, slow pace, exact opening", all(sf, '"um" 6, "basically" 4; 10 in all', "slow (110–160", '"Um, good morning everyone."'), sf);
check("speaking: minutes are read from the form or a note, never from the speech", minutesOf({}, "In 2 minutes I will show you") === null && minutesOf({ "Length in minutes (for a pasted transcript)": "3" }, "") === 3 && minutesOf({}, "(2 min 30 sec)") === 2.5 && !spokenText(speech).includes("Duration"));
const scores = `## Overall score out of 100\n\n**62/100**: a fair start.\n\n## Skill scores\n\n| Skill | Score | Why |\n|---|---|---|\n${["Clarity 12", "Pace 9", "Filler words 8", "Structure 13", "Energy 11", "Storytelling 10", "Opening 12", "Close 14"].map((s) => `| ${s.replace(/ (\d+)$/, " | $1/20")} | x |`).join("\n")}`;
const fixed = fixApp("public-speaking-coach", scores, {});
check("speaking: 89 of 160 is 56/100", all(fixed, "**56/100**", "89 out of 160") && fixApp("public-speaking-coach", fixed, {}) === fixed, fixed);
const spk = appProblems("public-speaking-coach", "## Filler words\n| um | 6 |\n| basically | 12 |\n\nThe audio quality was clear.", {}, "", { context: speech });
check("speaking: wrong counts and audio remarks on a transcript are sent back", spk.length === 2 && appProblems("public-speaking-coach", "The audio quality was clear.", {}, "", { context: speech, media: true }).length === 0, spk);

// 5. Payroll Engine
const csv = 'Today: 2027-01-01\nRows: 2\n\nEmployee,Monthly salary,Days present,Working days,OT hrs,OT ₹/hr,Advance,PF/ESI/other,Net pay\nRavi,26000,30,26,0,0,0,0,26000\n"Khan, Imran",13000,20,26,10,80,1000,500,9300';
const pr = [payOf({ name: "Ravi", salary: "26000", days: "30", workDays: "26" }), payOf({ name: "Khan", salary: 13000, days: 20, workDays: 26, otHours: 10, otRate: 80, advance: 1000, deductions: 500 })];
const pt = payTotals(pr);
check("payroll: 30 days of 26 can't be saved; blank days mean full attendance", !!payRowError({ salary: "1", days: "30", workDays: "26" }) && payRowError({ days: "26", workDays: "26" }) === null && payOf({ salary: "15000" }).net === 15000);
check("payroll: contract − absence + overtime − advances − deductions = payout", pt.contract - pt.absenceCut + pt.overtime - pt.advance - pt.deductions === pt.net && pt.net === 35300 && pt.gross === 36800, pt);
const pay = payrollFacts(csv);
check("payroll: the report's facts add up and name the impossible days", all(pay, "Ravi has 30 days present in a month of 26", "| Total payout | ₹35,300 |", "| Less: absence cut | −₹3,000 |", "Khan, Imran ₹800"), pay);
check("payroll: a report that misses them is sent back", docProblems("tool-34", "All fine. Total payout ₹35,300.", {}, csv).length === 4 && docProblems("tool-34", `${pay}`, {}, csv).length === 0, docProblems("tool-34", pay, {}, csv));
const t34 = businessTrackers["tool-34"] as unknown as { summary: (r: unknown[]) => { label: string; value: string }[]; rowTone: (r: unknown) => string | undefined };
const cards = t34.summary([{ name: "Ravi", salary: "26000", days: "30", workDays: "26" }, { name: "K", salary: "13000", days: "20", workDays: "26", otHours: "10", otRate: "80", advance: "1000", deductions: "500" }]);
check("payroll: the gross card is earned pay, and the bad row is marked", cards.find((c) => c.label === "Gross salaries")?.value.includes("36,800") === true && cards.some((c) => c.label === "Days to correct" && c.value === "1") && t34.rowTone({ salary: "1", days: "30", workDays: "26" }) === "bad", cards);

// 6. Return Reduction Analyser
const rin = { "Current return rate": "28%", "What one return costs you (₹)": "180" };
const rdata = "### Pasted text\nProduct,Orders,Returns,Main reason\nRayon kurta,60,14,Size small\nPalazzo set,40,6,Colour different";
const rfx = planFacts("return-reduction-analyser", rin, rdata);
check("returns: 20 of 100 = 20%, not 28%; ₹3,600 lost", all(rfx, "20 returns out of 100 orders = 20%", "form says 28%", "₹3,600", "Rayon kurta: 14"), rfx);
const rbad = appProblems("return-reduction-analyser", "## By product\n| Product | Returns |\n|---|---|\n| Rayon kurta | 14 |\n| Cotton saree | 5 |\n\n## Money lost\n1,000 orders a month × 28% × ₹180 = ₹50,400", rin, "", { context: rdata });
check("returns: invented volume and product are sent back", rbad.length === 3, rbad);
check("returns: one row per return, and plain words", returnData("Product,Reason\nKurta 1,small\nKurta 2,colour")?.returns === 2 && returnData("We had 100 orders and 20 were returned")?.returns === 20 && returnData("We had 100 orders and 20 were returned")?.orders === 100, returnData("Product,Reason\nKurta 1,small\nKurta 2,colour"));

// 7. Pricing Strategy Lab
const tiers = (c: string) => `## Price tiers\n| Tier | Included | Price | Cost |\n|---|---|---|---|\n| Basic | Clean | ₹1,999 | ₹1,350 |\n| Plus | + sofa | ₹2,999 | ${c} |`;
check("pricing: one cost for every tier needs saying", appProblems("pricing-strategy-lab", tiers("₹1,350"), {}).length === 1 && appProblems("pricing-strategy-lab", tiers("₹1,800"), {}).length === 0 && appProblems("pricing-strategy-lab", `${tiers("₹1,350")}\n\nThe same cost was assumed for both.`, {}).length === 0);

// 8. RTI Application Studio
const rti = "## First appeal draft\nDated 12 February 2027\n\n## Second appeal draft\nOrder dated 15/03/2027\n\n## Tracking sheet\n| Step | Date | Status |\n|---|---|---|\n| File RTI | 1 January 2027 | Completed |\n| First appeal | 20 January 2027 | Pending |\n\nBPL: [ ] Yes [x] No";
const rtiFixed = fixApp("rti-application-studio", rti, { Government: "State" });
check("rti: no dates, nothing done, no BPL box ticked", !/20\d\d/.test(rtiFixed) && rtiFixed.includes("| Pending |") && !/Completed|\[x\]/.test(rtiFixed), rtiFixed);
check("rti: a date they gave stays", fixApp("rti-application-studio", rti, { Issue: "I filed on 1 January 2027" }).includes("1 January 2027"));
check("rti: a made-up state portal and an early first appeal are sent back", appProblems("rti-application-studio", "File at rtionline.mp.gov.in\n\n## Tracking sheet\n| First appeal | [date] |", { Government: "State" }).length === 2 && appProblems("rti-application-studio", "File at rtionline.gov.in", { Government: "Central" }).length === 0);

// 9. Press Kit Builder
const press = { Company: "KhetiMitra", "The news in your words": "Raised ₹2 crore", "Company facts: founded, team, customers, numbers": "6,200 tests; 60% women" };
const pk = fixApp("press-kit-builder", "## Press release\n**New Delhi, 1 January 2027:** KhetiMitra raised ₹2,00,00,000.\nContact: press@khetimitra.in, +91 98270 12345, www.khetimitra.in. Pitch to yourstory.com", press);
check("press: invented contact and city become blanks, others' sites and figures stay", all(pk, "[email], [phone], [website]", "[City], 1 January", "yourstory.com", "₹2,00,00,000"), pk);
const pkp = appProblems("press-kit-builder", '## Press release\n"We are proud to take soil testing to every village," said Ankit Jain. Yields rose 25%; 60% are women.\n\n## Story angles\n| Angle | Media |\n|---|---|\n| A | B |\n| C | D |', press);
check("press: fewer than 5 angles, an invented 25% and an unmarked quote are sent back", pkp.length === 3, pkp);

// 10, 11. Pictures
const variants = (id: string) => (APP_SPECS[id] as FlagshipSpec).flagship.variants!;
check("property: decluttering only removes", all(variants("property-photo-enhancer").declutter, "Keep every piece of furniture, wall, window", "no new furniture, art"));

// 12. Portfolio Website Builder
const site = "## HTML\n```html\n<head><title>Kavya</title>\n<style>* { margin: 0.5srem }</style></head><html>\n```\n\n## SEO title and meta description\nSEO title: Kavya Rao\nMeta description: UX designer for fintech & health apps in Bengaluru.";
const siteFixed = fixApp("portfolio-website-builder", site, {});
check("website: meta tag added, CSS unit fixed", all(siteFixed, '<meta name="description" content="UX designer for fintech &amp; health apps in Bengaluru.">', "0.5rem") && appProblems("portfolio-website-builder", siteFixed, {}).length === 0 && appProblems("portfolio-website-builder", "```html\n<html></html>\n```", {}).length === 2, siteFixed);
const blocks = markdownToBlocks("Intro\n\n```html\n* { box-sizing: border-box }\n\n# not a heading\n<b>x</b>\n```\nAfter").blocks;
check("pdf: a code block stays code", blocks.length === 3 && blocks[1].t === "code" && blockHtml(blocks[1]).includes("<li>* { box-sizing: border-box }</li><li></li><li># not a heading</li><li>&lt;b&gt;x&lt;/b&gt;</li>") && blocksToMarkdown(undefined, blocks).includes("```\n* { box-sizing"), blocks);

// 13. POSH Compliance Kit
const posh = fixApp("posh-compliance-kit", "## Complaint form\nDate of incident: 1 January 2027\n\n## Annual report template\n| Item | Count |\n|---|---|\n| Complaints received | 0 |\n| Action taken | None |\nPending cases: 0\n\n## Compliance checklist\n| Fines | 0 |", {});
check("posh: template forms stay blank", all(posh, "Date of incident: [date]", "| Complaints received | [number] |", "| Action taken | [to fill in] |", "Pending cases: [number]", "| Fines | 0 |"), posh);

// 14. Financial Life Planner
const car = { "Take-home income per month (₹)": "145000", "Household spending per month (₹)": "70000", "Goals with year and today's cost": "Car 2027 ₹10 lakh\nCollege 2035 ₹20 lakh" };
const cf = lifeFacts(car, new Date("2027-01-01T00:00:00Z"));
check("life: a goal due this year is a lump sum, out of the SIP total", all(cf, "Due this year: not a SIP", "₹83,333 a month for the 12 months left", "All goal SIPs together (without Car, due this year or earlier)") && !cf.includes("₹10,00,000 a month"), cf);
check("life: in December one month is left", lifeFacts(car, new Date("2027-12-10T00:00:00Z")).includes("for the 1 month left"));

// 15–18, 20. Podcast, launch, video ad, rental, SOP
const talk = `Host: So what made you start? Priya: I started Mitti Home with four potters and one borrowed kiln in my mother's courtyard. ${"We learned to pack every pot twice before it left the house. ".repeat(4)} Host: Thanks.`;
const pod = appProblems("podcast-studio", '## Quotes\n- "So what made you start?"\n- "Thanks."\n- "I started Mitti Home with four potters and one borrowed kiln"\n\n## Social posts\nThis went viral!', {}, "", { context: talk });
check("podcast: host questions, slight lines and \"viral\" are sent back; the guest's own line passes", pod.length === 3, pod);
const weeks = (n: number[]) => `## Launch timeline\n| Week | Tasks |\n|---|---|\n${n.map((w) => `| Week ${w} | x |`).join("\n")}`;
check("launch: 7 weeks for a 6-week plan is sent back; the city is a blank", appProblems("product-launch-kit", weeks([-4, -3, -2, -1, 0, 1, 2]), {}).length === 1 && appProblems("product-launch-kit", weeks([-4, -3, -2, -1, 0, 1]), {}).length === 0 && fixApp("product-launch-kit", "## Press note\nNew Delhi, 1 January 2027 — SnapBill", {}).includes("[City], 1 January"), appProblems("product-launch-kit", weeks([-4, -3, -2, -1, 0, 1, 2]), {}));
const ad = { "Key benefits and proof": "no tears, 12k reviews 4.3★, 1-year warranty" };
check("video ad: reviews stay reviews, no invented guarantee, and a script to test first", appProblems("product-video-ad-maker", "No Tears Guaranteed! 12,000 women love it.", ad).length === 3 && appProblems("product-video-ad-maker", "12k reviews. ## x\nTest script 2 first.", ad).length === 0, appProblems("product-video-ad-maker", "No Tears Guaranteed! 12,000 women love it.", ad));
check("rental: registration is for over 12 months", fixApp("rental-dispute-helper", "Registration is needed for leases exceeding 11 months.\nYou stayed more than 11 months.", {}) === "Registration is needed for leases exceeding 12 months.\nYou stayed more than 11 months.");
check("rental: facts they never gave can't go in a letter", appProblems("rental-dispute-helper", "## First letter (polite)\nI paid the rent on time and left the flat in good condition.", { S: "Vacated on 31 Aug" }).length === 2 && appProblems("rental-dispute-helper", "## First letter\n[confirm: I paid the rent on time]", {}).length === 0);
check("sop: a time nobody gave is sent back", appProblems("sop-builder", "## Step-by-step procedure\n1. Boil 5 minutes\n2. Pack, 2 minutes", {}, "", { answers: "Boil it for five minutes" }).length === 1);

// 22. Loyalty Program
const reward = (vip: string, sms: string) => `## Rewards\n| Reward | Tier | Points | Reward cost |\n|---|---|---|---|\n| Chai | Regular | 1x | 2.0% |\n| Chai | Gold | 1.5x | ${vip} |\n\nPublic launch: 15 January 2027\n\n## Launch messages\nSMS: Earn points starting ${sms}!`;
const loy = docProblems("tool-17", reward("1.33%", "8 January"), {});
check("loyalty: a cheaper top tier and an early date are sent back", loy.length === 2 && loy[0].includes("3%") && docProblems("tool-17", reward("3.0%", "15 January"), {}).length === 0, loy);

// 23, 26. Coach reports
const row = (p: string) => `| Part | Working | Change |\n|---|---|---|\n| Revenue: price part | x | +₹50,00,000 |\n| Revenue: volume part | x | +₹1,00,00,000 |\n| Variable cost: unit-cost part | x | +₹1,50,00,000 |\n| Variable cost: volume part | x | +₹70,00,000 |\n| Fixed costs: change | x | +₹50,00,000 |\n| Profit: change | ${p} |`;
check("case: cost increases of ₹2,70,00,000 are added up", caseProblems(row("₹1,50,00,000 − ₹2,20,00,000 | −₹70,00,000")).length === 1 && caseProblems(row("₹1,50,00,000 − ₹2,70,00,000 | −₹1,20,00,000")).length === 0, caseProblems(row("₹1,50,00,000 − ₹2,70,00,000 | −₹1,20,00,000")));
check("case: Indian grouping and no blanks in drills", fixMixedGroups("₹12,00,000,000, ₹12,00,00,000, ₹1,000,000") === "₹12,00,00,000, ₹12,00,00,000, ₹1,000,000" && fixApp("case-interview-coach", "## Drills\n1. Size a market such as [your example].", {}) === "## Drills\n1. Size a market.", fixApp("case-interview-coach", "## Drills\n1. Size a market such as [your example].", {}));
check("coach: 0/10 with no answer is \"Not attempted\"; a real zero stays", notAttempted("| Synthesis | 0/10 | No answer given |") === "| Synthesis | Not attempted | No answer given |" && notAttempted("| Maths | 0/10 | Every sum was wrong |").includes("0/10") && notAttempted("| Maths | 10/10 | did not get stuck |").includes("10/10"));

// 24, 25. Festive offers, Lead Magnet
check("festive: the 3 offer kinds have to be there", offerProblems("## Offers\n| Gift box | ₹799 |").length === 0 === false && offerProblems("## Offers\nCombo of two boxes\nEarly-bird 10% off\nCorporate: 50 boxes").length === 0);
check("lead magnet: \"Thankapan for\" is \"Thank you for\"", fixDoc("tool-18", "Thankapan for downloading. Thanks for that, thankful for it. Thank Neha for it.", {}) === "Thank you for downloading. Thanks for that, thankful for it. Thank Neha for it.", fixDoc("tool-18", "Thankapan for downloading.", {}));
check("tables: CSV with amounts in quotes", pastedTables('Name,Value\nA,"₹1,20,000"')[0]?.rows[0][1] === "₹1,20,000");

process.exit(failed ? 1 : 0);
