// Dev-site bug report, Dec 27 2026 (batch 4): figures and lists worked out in code instead of by the model
// (education fund, business valuation, compliance filings), and the small checks added with them.
// Run: npm run test:server
import { askedInflation, askedReturn, educationFacts, educationPlan, educationProblems, readAge } from "../../supabase/functions/_shared/educationFund.ts";
import { valuation, valuationFacts, valuationProblems } from "../../supabase/functions/_shared/valuationFacts.ts";
import { complianceFacts, complianceProblems, requiredFilings } from "../../supabase/functions/_shared/complianceItems.ts";
import { carouselProblems, carouselSlides, cleanCarousels } from "../../supabase/functions/_shared/carouselChecks.ts";
import { nameProblems } from "../../supabase/functions/_shared/nameCheck.ts";
import { plainMaths } from "../../supabase/functions/_shared/plainMaths.ts";
import { fixVoiceover, plainCaption } from "../../supabase/functions/_shared/textFit.ts";
import { apps as moneyApps } from "../flagship/data/money.mjs";
import { apps as businessApps } from "../flagship/data/business.mjs";
import { apps as legalApps } from "../flagship/data/legal.mjs";

let failed = 0;
const check = (name: string, ok: boolean, detail?: unknown) => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`);
};
type App = { id: string; fields: { key: string; label: string; type?: string }[]; sample: Record<string, string> };
/** The app's own example, keyed by label as the server gets it. */
const exampleOf = (apps: unknown, id: string) => {
  const a = (apps as App[]).find((x) => x.id === id)!;
  return Object.fromEntries(a.fields.map((f) => [f.label, f.type === "chips" ? (a.sample[f.key] ?? "").split("|").join(", ") : a.sample[f.key] ?? ""]));
};

// ---- Child Education Fund Planner ----------------------------------------------------------------
const eduIn = exampleOf(moneyApps, "child-education-fund-planner");
const edu = educationPlan(eduIn)!;
check("education: example is 12 years, ₹45,32,706 future cost", edu.years === 12 && edu.futureCost === 4532706, edu);
check("education: about ₹11,700 a month needed, a shortfall of ₹1,650 to ₹1,770", edu.needed > 11600 && edu.needed < 11800 && edu.shortfall >= 1650 && edu.shortfall <= 1770, edu);
// The same sum done month by month, to check the formula.
let pot = 200000 * 1.12 ** 12;
let paid = 0;
for (let m = 0; m < 144; m++) paid = paid * 1.01 + edu.needed;
pot += paid;
check("education: saving that much month by month reaches the cost", Math.abs(pot - edu.futureCost) < 500, { pot, cost: edu.futureCost });
const eduFacts = educationFacts(edu);
check("education: facts give the working, the shortfall and the school fees", ["₹45,32,706", "Monthly Saving Needed: ₹11,764", "shortfall of ₹1,764 a month", "What-ifs", "School fees"].every((x) => eduFacts.includes(x)), eduFacts);
const eduGood = "# Plan\n\n## Future cost\n\nFuture cost ₹45,32,706.\n\n## Monthly saving needed vs what you can save\n\n| Item | Amount |\n|---|---|\n| Monthly Saving Needed | ₹11,764 |\n| You can save | ₹10,000 |\n| Shortfall | ₹1,764 a month |\n\n## What-ifs\n\n| Case | Monthly Saving Needed | Shortfall |\n|---|---|---|\n| Costs rise 10% | ₹15,238 | ₹5,238 |";
check("education: right result passes", educationProblems(eduGood, edu).length === 0, educationProblems(eduGood, edu));
check("education: rounded to ₹45.33 lakh and ₹11,800 passes", educationProblems(eduGood.replace("₹45,32,706", "₹45.33 lakh").replace("₹11,764", "₹11,800"), edu).length === 0, educationProblems(eduGood.replace("₹45,32,706", "₹45.33 lakh").replace("₹11,764", "₹11,800"), edu));
const live = eduGood.replace("₹11,764", "₹9,436").replace("| Shortfall | ₹1,764 a month |", "| Surplus | ₹564 a month |");
const liveProblems = educationProblems(live, edu).join("\n");
check("education: the reported ₹9,436 and its surplus are both refused", /Monthly Saving Needed is ₹11,764/.test(liveProblems) && /not a surplus/.test(liveProblems), liveProblems);
check("education: pre-retirement wording refused", educationProblems(`${eduGood}\n\nIn the pre-retirement years, move to debt.`, edu).length === 1);
check("education: ages read", readAge("Aarav, 6") === 6 && readAge("Diya 8 months") === 0 && readAge("6 years old") === 6 && readAge("Riya, born 2019", 2026) === 7 && readAge("Class 4") === 9 && readAge("Aarav 6, Diya 3") === null && readAge("Aarav") === null, [readAge("Aarav, 6"), readAge("Diya 8 months"), readAge("Riya, born 2019", 2026), readAge("Class 4"), readAge("Aarav 6, Diya 3")]);
check("education: an MBA starts later than a first degree", educationPlan({ ...eduIn, "Likely course": "MBA (India)" })?.years === 16);
check("education: 3 years left uses a safer return", educationPlan({ ...eduIn, "Child's name (optional) and age": "15" })?.returns === 7);
check("education: a change request's rates are used", askedInflation("assume 10% inflation") === 10 && askedInflation("use education inflation of 9%") === 9 && askedReturn("returns of 10%") === 10 && askedInflation("save 15000") === null && educationPlan(eduIn, "assume 10% inflation")!.futureCost > edu.futureCost);
const surplus = educationPlan({ ...eduIn, "Can save per month (₹)": "15000" })!;
check("education: enough saved is a surplus", surplus.shortfall < 0 && educationFacts(surplus).includes("a surplus of ₹3,236 a month"), surplus);
check("education: no cost given -> a range, nothing held against the result", (() => { const p = educationPlan({ ...eduIn, "Cost of that course today (₹), if known": "" })!; return educationFacts(p).includes("₹50,00,000 →") && educationProblems("# Plan", p).length === 0; })());
check("education: savings already enough -> nothing more needed", educationPlan({ ...eduIn, "Saved for this so far (₹)": "5000000" })!.needed === 0);

// ---- Business Valuation Estimator ----------------------------------------------------------------
const val = valuation(exampleOf(businessApps, "business-valuation-estimator"))!;
check("valuation: three methods from the example", val.methods.length === 3 && val.methods[0].value === 26000000 && val.methods[2].value === 38000000, val.methods);
check("valuation: DCF adds up", Math.abs(val.dcf!.years.reduce((a, y) => a + 5200000 * 1.18 ** y.year / 1.2 ** y.year, 0) - val.dcf!.sum) < 1 && Math.abs(val.dcf!.terminal - (5200000 * 1.18 ** 5 * 1.05) / 0.15) < 1 && val.dcf!.value === Math.round(val.dcf!.sum + val.dcf!.terminalPresent), val.dcf);
check("valuation: midpoint is halfway between the lowest and highest shown", val.midpoint === Math.round((val.low + val.high) / 2) && val.low === Math.min(...val.methods.map((m) => m.value)));
const vf = valuationFacts(val);
check("valuation: facts say the profit stands in for free cash flow and multiples are assumptions", /stands in for free cash flow/.test(vf) && /assumptions for a small private business/.test(vf) && /Terminal value/.test(vf), vf);
const cr = (n: number) => `₹${(n / 1e7).toFixed(2)} crore`;
const vGood = `# Valuation\n\n| Method | Value |\n|---|---|\n${val.methods.map((m) => `| ${m.name} | ${cr(m.value)} |`).join("\n")}\n\nRange ${cr(val.low)} to ${cr(val.high)}; midpoint ${cr(val.midpoint)}.`;
check("valuation: right result passes", valuationProblems(vGood, val).length === 0, valuationProblems(vGood, val));
const vBad = valuationProblems(`${vGood}\n\nAdjusted DCF value: ₹4.16 crore\n\nMidpoint: ₹3.90 crore`, val).join("\n");
check("valuation: an adjusted value with no working and a wrong midpoint are refused", /"adjusted" figure with no working/.test(vBad) && /the midpoint is/.test(vBad), vBad);
check("valuation: adjusted with its working is fine", valuationProblems(`${vGood}\n\nAdjusted profit: ₹52,00,000 − ₹2,00,000 = ₹50,00,000`, val).length === 0);
const loss = valuation({ "Last year revenue (₹)": "10000000", "Last year net profit or EBITDA (₹)": "" })!;
check("valuation: no profit -> revenue multiple only", loss.methods.length === 1 && !loss.dcf && /not worked out, because no profit/.test(valuationFacts(loss)), loss);
check("valuation: very fast growth eases down instead of compounding", (() => { const f = valuation({ "Last year net profit or EBITDA (₹)": "1000000", "Expected yearly growth (%)": "100" })!; return f.dcf!.years[0].growth === 100 && f.dcf!.years[4].growth === 10; })());
check("valuation: nothing in the form -> left to the documents", valuation({ "Business and sector": "Bakery" }) === null && valuation(undefined) === null);

// ---- Compliance Calendar Builder -----------------------------------------------------------------
const items = requiredFilings(exampleOf(legalApps, "compliance-calendar-builder"));
const names = items.map((i) => i.name).join("\n");
check("compliance: TDS, GST, company and payroll filings all listed", ["TDS deposit, every month", "Q4 (January to March", "GSTR-1", "GSTR-3B", "GSTR-9", "AOC-4", "MGT-7", "DIR-3 KYC", "advance tax: 4 instalments", "company's own income tax return", "PF contribution", "ESI contribution", "professional tax"].every((x) => names.includes(x)), names);
const quarters = [["July", "Q1"], ["October", "Q2"], ["January", "Q3"], ["May", "Q4"]].map(([m, q]) => `| ${m} | TDS return ${q} |`).join("\n");
const calendar = `GSTR-1, GSTR-3B\n| Jan | TDS deposit |\n${quarters}\n${["Mar", "Jun", "Sep", "Dec"].map((m) => `| ${m} | Advance tax instalment |`).join("\n")}\n| Sept | DIR-3 KYC |\n### October 2027\n- AOC-4\n- Company income tax return (ITR-6)\n**November**\n- MGT-7\n| December | GSTR-9 |\nPF, ESI, professional tax`;
check("compliance: full calendar passes", complianceProblems(calendar, items).length === 0, complianceProblems(calendar, items));
const gap = complianceProblems(calendar.replace("| May | TDS return Q4 |", "").replace("GSTR-9", "").replace(/\| (Sep|Dec) \| Advance tax instalment \|\n?/g, ""), items).join("");
const early = complianceProblems(calendar.replace("| July | TDS return Q1 |", "| June | TDS return Q1 (due 31 July) |").replace("- AOC-4\n", ""), items).join("");
check("compliance: Q1 TDS return in June and AOC-4 in no month are named with their due months", /Q1, due in July/.test(early) && /AOC-4 \(yearly accounts, MCA\), due in October/.test(early) && !/Q2/.test(early), early);
check("compliance: a filing listed only in the filings table is not in its month", /MGT-7/.test(complianceProblems(calendar.replace("- MGT-7", "") + "\n| MGT-7 | Companies Act | Yearly | MCA | CA |", items).join("")));
check("compliance: the due-month table goes into the prompt", /\| quarterly TDS return for Q1 \| July \|/.test(complianceFacts(items)) && /\| AOC-4 \(yearly accounts, MCA\) \| October \|/.test(complianceFacts(items)) && /\| GSTR-1, every month \| every month \|/.test(complianceFacts(items)), complianceFacts(items));
check("compliance: missing Q4 TDS return, GSTR-9 and advance tax are named", /Q4/.test(gap) && /GSTR-9/.test(gap) && /advance tax/.test(gap) && !/AOC-4/.test(gap), gap);
const prop = requiredFilings({ "Business type": "Sole proprietor", "Registrations you have": "GST composition" });
check("compliance: a proprietor on composition gets no company or TDS filings", prop.map((i) => i.name.slice(0, 6)).join("|") === "CMP-08|GSTR-4|the pr|advanc", prop.map((i) => i.name));
check("compliance: a trade licence alone adds nothing for an unknown type", complianceFacts(requiredFilings({ "Registrations you have": "Trade licence" })) === "");

// ---- Carousel Studio -----------------------------------------------------------------------------
const slides = (n: number) => `| Slide | Words | Design |\n|---|---|---|\n${Array.from({ length: n }, (_, i) => `| ${i + 1} | Text | Note |`).join("\n")}`;
const deck = (n: number) => `# Pack\n\n## Carousels 1 to 5\n\n### Carousel 1: GST myths\n\n${slides(n)}\n\nCaption\n\n## Design system\n\n| Item | Choice |\n|---|---|\n| Font | Poppins |`;
check("carousel: slides counted, other tables left out", carouselSlides(deck(8)).length === 1 && carouselSlides(deck(8))[0].slides === 8, carouselSlides(deck(8)));
check("carousel: 7 to 10 pass, 5 and 11 don't", carouselProblems(deck(7)).length === 0 && carouselProblems(deck(10)).length === 0 && /has 5/.test(carouselProblems(deck(5))[0]) && carouselProblems(deck(11)).length === 1);
check("carousel: [check] taken off slides", cleanCarousels("| 2 | Late fee is ₹50 a day [check] | Red |") === "| 2 | Late fee is ₹50 a day | Red |");

// ---- Business name -------------------------------------------------------------------------------
check("name: KERSAR for Kesar is caught", nameProblems("# KERSAR SWEETS\n\nKesar Sweets brings you…", "Kesar Sweets").join().includes('"KERSAR" is a misspelling of "Kesar"'), nameProblems("# KERSAR SWEETS\n\nKesar Sweets", "Kesar Sweets"));
check("name: right name, any case or bold, passes", nameProblems("# KESAR SWEETS\n\nOrder from **Kesar Sweets** today. Every sweet is fresh.", "Kesar Sweets").length === 0);
check("name: left out is caught, not given is fine", nameProblems("# Our Diwali sale", "Kesar Sweets").length === 1 && nameProblems("# Our sale", "").length === 0 && nameProblems("# Our sale", undefined).length === 0);
check("name: ordinary words near a name pass", nameProblems("Great Spices for you. A Spice box.", "Great Spices").length === 0 && nameProblems("Greet guests at Great Spices", "Great Spices").length === 1);

// ---- LaTeX ---------------------------------------------------------------------------------------
const tex = (a: string, b: string) => check(`maths: ${a.slice(0, 48).replace(/\n/g, " ")}`, plainMaths(a) === b, plainMaths(a));
tex("$\\text{Future Cost} = 18{,}00{,}000 \\times (1.08)^{12}$", "Future Cost = 18,00,000 × (1.08)^12");
tex("$$\\text{Profit} = \\frac{\\text{Revenue} - \\text{Cost}}{12}$$", "Profit = (Revenue - Cost) ÷ 12");
tex("\\[ x \\leq 5 \\] and \\( n^{2} \\)", "x ≤ 5 and n^2");
tex("Time is $O(n \\log n)$ and space is $O(n)$ for $n$ items.", "Time is O(n log n) and space is O(n) for n items.");
tex("Margin fell to 12\\% with \\text{fixed cost} \\times 2", "Margin fell to 12\\% with fixed cost × 2");
tex("Tickets cost $5 and $10, or $5-$10 each.", "Tickets cost $5 and $10, or $5-$10 each.");
tex("From $1,200 a month to $1,500 a month", "From $1,200 a month to $1,500 a month");
tex("US$20 and AU$30; $PATH and $HOME", "US$20 and AU$30; $PATH and $HOME");
tex("```js\nconst a = `$${x}`; // \\times\n```\n`$n$`", "```js\nconst a = `$${x}`; // \\times\n```\n`$n$`");
tex("| Year | Cost |\n|---|---|\n| 1 | $18 \\times 1.08 = 19.44$ |", "| Year | Cost |\n|---|---|\n| 1 | 18 × 1.08 = 19.44 |");
tex("₹18,00,000 × 1.08^12 = ₹45,32,706", "₹18,00,000 × 1.08^12 = ₹45,32,706");

// ---- Captions ------------------------------------------------------------------------------------
check("caption: marks go, hashtags and handles stay", plainCaption("**Diwali is here!** _Order now_ from @kesar_sweets_indore\n\n## Offer\n#diwali_sale #mithai") === "Diwali is here! Order now from @kesar_sweets_indore\n\nOffer\n#diwali_sale #mithai", plainCaption("**Diwali is here!** _Order now_ from @kesar_sweets_indore\n\n## Offer\n#diwali_sale #mithai"));
check("caption: sums and lists stay", plainCaption("5 * 2 = 10\n* fresh\n* pure") === "5 * 2 = 10\n* fresh\n* pure", plainCaption("5 * 2 = 10\n* fresh\n* pure"));
check("script: VOICEVOCH is VOICEOVER", fixVoiceover("VOICEVOCH: Namaste! Voicevoch, voiceover") === "VOICEOVER: Namaste! Voiceover, voiceover");

console.log(failed ? `\n${failed} failed` : "\nall fixed-facts checks passed");
if (failed) process.exit(1);
