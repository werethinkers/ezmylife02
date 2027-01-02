// Batch 7 of the dev-site bug report (Dec 31 2026): checks and repairs for single apps.
// Run: npm run test:server
import { coverProblems, festiveProblems, isNewsTopic, newsletterProblems, priceNotCost, routineProblems, scheduleProblems } from "../../supabase/functions/_shared/appChecks.ts";
import { docProblems, fixReasonBlank, signWithBlank } from "../../supabase/functions/_shared/bizFixes.ts";
import { lifeCover, lifeFacts, readCover } from "../../supabase/functions/_shared/lifePlan.ts";
import { freelancerFacts } from "../../supabase/functions/_shared/freelancerFacts.ts";
import { indianMoney } from "../../supabase/functions/_shared/planMoney.ts";
import { hasStory, questionsWithoutStory, storyFacts, storyProblems } from "../../supabase/functions/_shared/storyCheck.ts";
import { APP_SPECS } from "../../supabase/functions/_shared/appSpecs.ts";
import { nameFromId } from "../../src/hooks/useStaticToolName.ts";

let failed = 0;
const check = (name: string, ok: boolean, info?: unknown) => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : `  ${typeof info === "string" ? info : JSON.stringify(info)}`}`);
};
const task = (id: string) => APP_SPECS[id].task ?? "";

// 1. Newsletter Engine
const news = { Topic: "Indian startup funding news decoded" };
const issue = (t: string) => `## Issue outlines (8)\nTop 10% of deals\n\n## First issue in full\n\n${t}\n\n## Growth plan to 1,000 subscribers\n\nGrow 5% a week, ₹2,000 of ads`;
const bad = newsletterProblems(issue("## The big story\nZepto raised ₹83 crore (Rs. 83 crore) at 2x. Volume fell -15%, or 12 per cent; 4.5 lakh users."), news);
check("newsletter: every rupee figure and % in the issue is flagged, past its own headings, and nothing outside it", ["₹83 crore", "Rs. 83 crore", "-15%", "12 per cent", "4.5 lakh"].every((x) => bad.some((b) => b.includes(`"${x}"`))) && bad.length === 5, bad);
check("newsletter: bracketed figures pass", newsletterProblems(issue("[Startup] raised [₹ amount, e.g. ₹10 crore] at [x%] on [date]. 3 things to read."), news).length === 0);
check("newsletter: only news topics are checked", newsletterProblems(issue("Save 20% on your oil"), { Topic: "Home cooking for beginners" }).length === 0 && isNewsTopic("Stock market updates") && !isNewsTopic("Parenting toddlers"));
check("newsletter: the rules ask for amounts, terms and dates as placeholders", ["[tranche date]", "[liquidation preference]", "[x%]"].every((x) => task("newsletter-engine").includes(x)));

// 2. Mock Interview Coach
const q = "Tell me about a time you disagreed with your manager. What did you do?";
const told = "Last year my manager wanted to ship on Friday. I disagreed because the tests were failing, so I showed him the error rate and we moved it to Monday.";
const talk = (a: string) => [{ role: "assistant" as const, content: q }, { role: "user" as const, content: a }];
const md = (a: string) => `# Report\n\n## Model answers for the weakest three\n\n### 1. Disagreed with your manager\n\n**Model answer:** ${a}\n\n## Strengths and gaps\n\nI liked it.`;
const madeUp = "In my last job I disagreed with my manager about a refactor. I ran a test and we cut errors.";
check("mock: a story is told apart from a short or general reply", hasStory(told) && !hasStory("I just talk to them.") && !hasStory("I would always listen first, then explain my view calmly and politely, and in the end respect whatever the manager decides to do."));
check("mock: the question with no story is named in the prompt", questionsWithoutStory(talk("I just talk to them.")).length === 1 && storyFacts(talk("I just talk to them.")).includes("[who disagreed]") && storyFacts(talk(told)) === "");
check("mock: a made-up story is flagged, a template and their own story are not", storyProblems(md(madeUp), talk("I just talk to them.")).length === 1 && storyProblems(md("In [the situation], [who disagreed] wanted X. I [what you did], and [result]."), talk("No idea")).length === 0 && storyProblems(md(madeUp), talk(told)).length === 0, storyProblems(md(madeUp), talk("I just talk to them.")));
check("mock: a knowledge question needs no story", questionsWithoutStory([{ role: "assistant", content: "What is a hash map?" }, { role: "user", content: "A table" }]).length === 0);

// 3. Financial Life Planner
check("money: ten times too big is put right from the words", indianMoney("₹50,000,000 (₹50 lakh)") === "₹50,00,000 (₹50 lakh)" && indianMoney("₹50 lakh (₹50,000,000)") === "₹50 lakh (₹50,00,000)", indianMoney("₹50,000,000 (₹50 lakh)"));
check("money: Indian grouping; right figures, small ones and other currencies left alone", indianMoney("₹5,000,000, ₹50,00,000 (₹50 lakh), ₹1,000, ₹1,00,00,000, $5,000,000, ₹12,34,567 (₹12.35 lakh)") === "₹50,00,000, ₹50,00,000 (₹50 lakh), ₹1,000, ₹1,00,00,000, $5,000,000, ₹12,34,567 (₹12.35 lakh)", indianMoney("₹5,000,000, ₹1,00,00,000"));
const life = { "Your age": "35–44", Family: "Spouse, 2 kids", "Take-home income per month (₹)": "145000", "Insurance: life cover, health cover": "Employer health cover ₹5 lakh, term plan ₹50 lakh", "Goals with year and today's cost": "Retire at 58 with ₹70k/month today's money" };
const lc = lifeCover(life)!;
check("life cover: ₹1,45,000 × 12 × 18 years = ₹3,13,20,000, less ₹50 lakh = ₹2,63,20,000", lc.need === 31320000 && lc.life === 5000000 && lc.gap === 26320000 && lc.health === 500000, lc);
check("life cover: other ways of writing it", readCover("Term 1 crore and health 10 lakh").life === 1e7 && readCover("term plan ₹50,00,000, premium ₹12,000").life === 5e6 && readCover("LIC ₹5 lakh, term ₹50 lakh").life === 55e5 && readCover("None").life === null, readCover("Term 1 crore and health 10 lakh"));
check("life cover: in the facts, with 60 assumed when no retirement age is given", ["₹3,13,20,000 needed", "Gap: ₹2,63,20,000", "Health cover now: ₹5,00,000"].every((x) => lifeFacts(life).includes(x)) && lifeFacts({ ...life, "Goals with year and today's cost": "Car 2030 ₹10 lakh" }).includes("assumed retirement age"), lifeFacts(life));
check("life cover: a report without it is sent back", coverProblems("## Insurance check\nYour cover may be low.", life).length === 1 && coverProblems("## Insurance check\nNeed ₹3.13 crore, gap ₹2,63,20,000", life).length === 0);

// 5. Music Video Storyboard
check("storyboard: Day 1 only is sent back, both days pass", scheduleProblems("## Shoot schedule\n### Day 1\n| 6 am | Scene 1 |\n\n## Edit notes\nDay 2 grade").length === 1 && scheduleProblems("## Shoot schedule\n### Day 1\n### Day 2\n| 7 am |").length === 0);

// 6. Loyalty Program
const loyal = (vip: string, sms: string) => `## Tiers\n| Tier | How to reach it | Points |\n|---|---|---|\n| Regular | Join | 1x |\n| **VIP** | ₹10,000 a year | 1.0x |\n\nVIP members earn ${vip} points. 1 point for every ₹100 spent.\n\n## Launch messages\nSMS: ${sms}`;
const lp = docProblems("tool-17", loyal("1.2x", "Earn on every bill of Rs 400+!"), { "Average bill (₹)": "400" });
check("loyalty: two multipliers for one tier and an unset minimum bill are flagged", lp.length === 2 && /VIP|vip/.test(lp[0]) && /400\+/.test(lp[1]), lp);
check("loyalty: a consistent programme passes", docProblems("tool-17", loyal("1.0x", "Earn 1 point for every ₹100 you spend!"), { "Average bill (₹)": "400" }).length === 0, docProblems("tool-17", loyal("1.0x", "Earn 1 point for every ₹100 you spend!"), {}));

// 7. Mind Map Maker
check("mind map: its name, never \"App\"", nameFromId("mind-map-maker") === "Mind Map Maker" && nameFromId("tool-28") === "App");

// 8. Lead Magnet
const biz = { Business: "Neha's Diet Clinic" };
check("lead magnet: a guessed name becomes [your name], the business name stays", signWithBlank("Hi [Name], I'm Neha from Neha's Diet Clinic.\n\nWarm regards,\nNeha\nNeha's Diet Clinic", biz) === "Hi [Name], I'm [your name] from Neha's Diet Clinic.\n\nWarm regards,\n[your name]\nNeha's Diet Clinic", signWithBlank("Hi [Name], I'm Neha from Neha's Diet Clinic.\n\nWarm regards,\nNeha\nNeha's Diet Clinic", biz));
check("lead magnet: one-line and dash signatures; teams, businesses and prose left alone", signWithBlank("Thanks, Neha\n— Neha Sharma", biz) === "Thanks, [your name]\n— [your name]" && ["Regards,\nTeam Verma", "Regards,\nNeha's Diet Clinic", "Best\nPractices for you", "Thank you for reading.", "- Checklist"].every((t) => signWithBlank(t, biz) === t), ["Thanks, Neha\n— Neha Sharma", "Best\nPractices for you"].map((t) => signWithBlank(t, biz)));

// 9. Investor Q&A Rehearsal
const said = "Our operators test in 10 minutes for ₹150. It costs us ₹90 a test.";
check("investor: the price is a price, a real cost stays a cost", priceNotCost("| Cost per test | ₹150 |\nCost per test: ₹90\ncost per customer: ₹150", said) === "| Price per test | ₹150 |\nCost per test: ₹90\nprice per customer: ₹150", priceNotCost("| Cost per test | ₹150 |\nCost per test: ₹90", said));

// 10. Freelancer Money Studio
const free = { "Income in the last 6–12 months (per month)": "Apr 80k, May 1.4L, Jun 30k, Jul 95k, Aug 1.1L, Sep 60k", "Personal spending per month (₹)": "55000", "Work costs per month (₹)": "8000" };
check("freelancer: the facts give the routine", freelancerFacts(free).includes("transfer the salary of ₹52,083 to the personal account, and keep the month's spending within ₹52,083 by cutting ₹2,917") && !freelancerFacts(free).includes("Never write"), freelancerFacts(free));
check("freelancer: ₹55,000 paid from ₹52,083 is sent back", routineProblems("## Monthly money routine\n1. Pay salary ₹52,083\n2. Pay spending of ₹55,000", free).length === 1 && routineProblems("## Monthly money routine\n1. Pay salary ₹52,083\n2. Cut ₹2,917 from the ₹55,000 you spend", free).length === 0);

// 11. Customer Follow-up
check("follow-up: \"any [reason]\" repaired, a proper [reason] kept", fixReasonBlank("Tell me if you need any [reason]. Please confirm by Friday because [reason].") === "Tell me if you need any help. Please confirm by Friday because [reason].");

// 12. Case Interview Coach
check("case: revenue and profit kept apart", task("case-interview-coach").includes("never a bare \"price impact\""));

// 13. Festive Campaign Planner
const fest = { "Products to push and prices": "Dry fruit gift boxes ₹799–₹2,499, kaju katli ₹1,100/kg, corporate hampers from ₹50,000 for 50 boxes" };
const fp = festiveProblems("Made with pure desi ghee and pure silver varq.\n\n| Offer | Items' total | Price |\n|---|---|---|\n| Combo | ₹1,700 | ₹1,499 |", fest);
check("festive: claims and an items total nobody entered are flagged", fp.some((p) => p.includes("pure desi")) && fp.some((p) => p.includes("pure silver")) && fp.some((p) => p.includes("₹1,700")), fp);
check("festive: totals from the entered prices and claims the customer made pass", festiveProblems("Our pure desi ghee sweets\n\n| Offer | Items' total | Price |\n|---|---|---|\n| Box + 500 g katli | ₹1,349 | ₹1,199 |", { "Products to push and prices": `${fest["Products to push and prices"]}, made in pure desi ghee` }).length === 0, festiveProblems("| Offer | Items' total |\n|---|---|\n| Box + 500 g katli | ₹1,349 |", fest));

console.log(failed ? `\n${failed} failed` : "\nall batch 7 checks passed");
if (failed) process.exit(1);
