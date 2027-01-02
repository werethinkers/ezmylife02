// Checks for single apps whose instructions alone were not enough (batch 7, Dec 31 2026). Each returns the problems
// found in a finished result, one string per problem; flagship-app sends the result back once with the list and
// keeps the rewrite only if it has fewer. Node and Deno both run this file.
import { rupeeAmounts } from "./outputGuard.ts";
import { FREELANCER_APP, freelancerFigures } from "./freelancerFacts.ts";
import { FESTIVE_APP } from "./festivalDates.ts";
import { LIFE_PLAN_APP, lifeCover } from "./lifePlan.ts";
import { MUSIC_VIDEO_APP } from "./lyricsOutline.ts";
import { MOCK_INTERVIEW_APP } from "./storyCheck.ts";
import { inr, rupeeList } from "./planMoney.ts";
import {
  CASE_APP, LAUNCH_APP, PODCAST_APP, PORTFOLIO_SITE_APP, POSH_APP, PRESS_APP, PRICING_APP, RENTAL_APP, RTI_APP, SOP_APP, VIDEO_AD_APP,
  fixCaseDrills, fixDateline, fixMixedGroups, fixPortfolioSite, fixPosh, fixPress, fixRental, fixRti, notAttempted,
  launchProblems, podcastProblems, portfolioSiteProblems, pressProblems, pricingProblems, rentalProblems, rtiProblems, sopProblems, videoAdProblems,
} from "./kitChecks.ts";
import { PORTFOLIO_APP, portfolioProblems } from "./portfolioFacts.ts";
import { PRODUCT_IDEA_APP, productProblems } from "./productIdea.ts";
import { RETIREMENT_APP, retirementProblems } from "./retirementFacts.ts";
import { RETURNS_APP, returnProblems } from "./returnFacts.ts";
import { SPEAKING_APP, fixSpeechScore, speechProblems } from "./speechFacts.ts";

type Inputs = Record<string, unknown> | undefined;

export const NEWSLETTER_APP = "newsletter-engine";
export const INVESTOR_APP = "investor-q-a-rehearsal";

/** The text under the first ## heading that matches, up to the next heading that `end` matches (any ## by default). */
export function sectionText(md: string, heading: RegExp, end: RegExp = /./): string {
  const lines = md.split("\n");
  const title = (l: string) => /^#{1,2}\s+(.*)$/.exec(l)?.[1];
  const from = lines.findIndex((l) => heading.test(title(l) ?? ""));
  if (from < 0) return "";
  const rest = lines.slice(from + 1);
  const to = rest.findIndex((l) => title(l) !== undefined && end.test(title(l)!));
  return rest.slice(0, to < 0 ? undefined : to).join("\n");
}

// ---- Newsletter Engine: no invented news figures --------------------------------------------------------------
// The sample issue on funding news gave a ₹83 crore Series B, a 2x liquidation preference and a -15% volume.

const NEWS_TOPIC = /\b(news|funding|fund ?rais\w*|start-?ups?|markets?|stocks?|shares?|ipos?|polic(?:y|ies)|regulat\w*|budget|deals?|launch(?:es)?|mergers?|acquisitions?|m&a|econom\w*|politic\w*|elections?|crypto|round-?ups?|current affairs|headlines)\b|समाचार|ख़बर|खबर|बाज़ार|बाजार/i;
export const isNewsTopic = (topic: unknown) => NEWS_TOPIC.test(String(topic ?? ""));

const FIGURE = /(?:₹|\bRs\.?|\bINR|\$)\s?\d[\d,]*(?:\.\d+)?(?:\s*(?:lakhs?|lacs?|crores?|cr|million|mn|billion|bn|k)\b)?|\b\d[\d,]*(?:\.\d+)?\s*(?:lakhs?|crores?|cr)\b|[-−+]?\d+(?:\.\d+)?\s?(?:%|per\s?cent\b|प्रतिशत)/gi;

export function newsletterProblems(md: string, inputs: Inputs): string[] {
  if (!isNewsTopic(inputs?.["Topic"])) return [];
  // The issue may carry ## headings of its own, so it ends at the kit's next section, not at the next heading.
  const issue = sectionText(md, /first issue|पहला (?:अंक|इश्यू)/i, /growth plan|money plan|next steps|to complete/i);
  const found = new Set((issue.replace(/\[[^\]\n]*\]/g, " ").match(FIGURE) ?? []).map((f) => f.trim()));
  return [...found].map((f) => `"${f}" in "First issue in full" is a figure no one gave: write a [placeholder] in its place, such as [₹ amount] or [x%]`);
}

// ---- Music Video Storyboard: the schedule covers both days ----------------------------------------------------

export function scheduleProblems(md: string): string[] {
  const schedule = sectionText(md, /shoot(?:ing)? schedule/i);
  if (!schedule || /\b(?:day|din)\s*[-:]?\s*(?:2|two)\b|दिन\s*(?:2|२|दो)/i.test(schedule)) return [];
  return ['"Shoot schedule" stops at Day 1: the plan promises 2 days. Add "### Day 2" with its own table, and share the storyboard\'s scenes between the two days'];
}

// ---- Festive Campaign Planner: no product claims or item prices of its own ------------------------------------

const CLAIMS: RegExp[] = [
  /\b(?:pure|shuddh|asli|100%)\s+(?:desi|ghee|silver|cow|kesar|saffron|milk|gold|cotton|silk|leather|natural|organic|veg\w*)\b/gi,
  /\bdesi ghee\b|देसी घी/gi,
  /\b(?:silver|chandi)\s+(?:varq|vark|warq|leaf)\b/gi,
  /\b(?:organic|preservative[- ]free|no (?:added )?preservatives|sugar[- ]free|eggless|gluten[- ]free|hand-?made|hand-?crafted|home-?made|award[- ]winning|FSSAI|ISO)\b/gi,
];
const words = (s: string) => s.toLowerCase().replace(/[-\s]+/g, " ").trim();

/** Totals the entered prices can make: one to three of an item (a quarter or half too where it is sold by weight),
 *  alone, in pairs, or one each of three. */
function totalsFrom(prices: { value: number; byWeight: boolean }[]): number[] {
  const list = prices.slice(0, 10);
  const some = list.flatMap((p) => (p.byWeight ? [0.25, 0.5, 1, 2] : [1, 2, 3]).map((q) => p.value * q));
  const one = list.flatMap((p) => (p.byWeight ? [0.25, 0.5, 1] : [1]).map((q) => p.value * q));
  const pairs = some.flatMap((x, i) => some.slice(i).map((y) => x + y));
  const threes = one.flatMap((x, i) => one.slice(i).flatMap((y, j) => one.slice(i + j).map((z) => x + y + z)));
  return [...some, ...pairs, ...threes];
}
const TOTAL_LABEL = /items?['’]?s?['’]?\s*total|total (?:value|worth)|\bworth\b|combined (?:price|value)/i;

export function festiveProblems(md: string, inputs: Inputs, change = ""): string[] {
  const given = words(`${Object.values(inputs ?? {}).join(" ")} ${change}`);
  const problems = new Set<string>();
  for (const re of CLAIMS)
    for (const m of md.matchAll(re)) if (!given.includes(words(m[0]))) problems.add(`"${m[0].toLowerCase()}" is a claim about the product the customer did not make: take it out everywhere`);

  const products = String(inputs?.["Products to push and prices"] ?? "");
  const prices = [...products.matchAll(/((?:₹|\bRs\.?|\bINR)\s?\d[\d,]*(?:\.\d+)?(?:\s*(?:lakhs?|crores?|k)\b)?)(\s*(?:\/|per|a)\s*(?:kg|kilo|g|gm|litre|l)\b)?/gi)].map((m) => ({ value: rupeeAmounts(m[1])[0].value, byWeight: !!m[2] }));
  // "₹50,000 for 50 boxes" also gives a price per box.
  for (const m of products.matchAll(/(?:₹|\bRs\.?)\s?([\d,]+)\s+for\s+(\d+)/gi)) prices.push({ value: +m[1].replace(/,/g, "") / +m[2], byWeight: false });
  const totals = totalsFrom(prices);
  const checkTotal = (text: string) => {
    for (const a of rupeeAmounts(text))
      if (!totals.some((t) => Math.abs(t - a.value) <= Math.max(1, a.tolerance)))
        problems.add(`the items total ${a.raw.trim()} does not come from the prices given: show an items total only where every item's price was entered, otherwise write [price of the item] and no total or saving`);
  };
  let cols: number[] = [];
  let inTable = false;
  for (const line of md.split("\n")) {
    if (/^\s*\|.*\|\s*$/.test(line)) {
      const cells = line.trim().split("|").slice(1, -1);
      if (!inTable) cols = cells.flatMap((c, i) => (TOTAL_LABEL.test(c) ? [i] : []));
      else for (const c of cols) checkTotal(cells[c] ?? "");
      inTable = true;
    } else inTable = false;
    // "Items' total ₹1,700", "worth ₹1,700", in a sentence or inside one table cell.
    for (const m of line.matchAll(new RegExp(`(?:${TOTAL_LABEL.source})[^₹|\\n]{0,15}?((?:₹|\\bRs\\.?)\\s?\\d[\\d,]*)`, "gi"))) checkTotal(m[1]);
  }
  return [...problems];
}

// ---- Freelancer Money Studio: the routine pays the salary, not the spending ----------------------------------

export function routineProblems(md: string, inputs: Inputs): string[] {
  const f = freelancerFigures(inputs);
  if (!f || f.salary >= f.spending) return [];
  const routine = rupeeAmounts(sectionText(md, /monthly money routine/i)).map((a) => a.value);
  const has = (n: number) => routine.some((v) => Math.abs(v - n) <= 1);
  if (!has(f.spending) || has(f.spending - f.salary)) return [];
  return [`"Monthly money routine" pays ${inr(f.spending)} of spending out of a ${inr(f.salary)} salary: pay the salary of ${inr(f.salary)}, keep spending inside it, and name the ${inr(f.spending - f.salary)} gap`];
}

// ---- Financial Life Planner: the promised life-cover need and gap --------------------------------------------

export function coverProblems(md: string, inputs: Inputs): string[] {
  const c = lifeCover(inputs);
  if (!c) return [];
  const shown = rupeeAmounts(sectionText(md, /insurance/i) || md);
  const has = (n: number) => shown.some((a) => Math.abs(a.value - n) <= Math.max(1, a.tolerance));
  return has(c.need) && has(c.gap) ? [] : [`"Insurance check" must show the life cover worked out in code: needed ${inr(c.need)}, cover now ${inr(c.life)}, gap ${inr(c.gap)}`];
}

/** The promised bundle, early-bird and corporate offers (the offers table once only repeated the price list). */
export function offerProblems(md: string): string[] {
  const offers = sectionText(md, /offers?/i);
  if (!offers) return [];
  const missing = [
    /bundle|combo|hamper|gift (?:set|box|pack)|pack of|बंडल|कॉम्बो/i.test(offers) ? "" : "a bundle",
    /early|first \d+|pre-?book|pre-?order|before (?:\d|the)|se pehle|अर्ली|पहले/i.test(offers) ? "" : "an early-bird offer",
    /corporate|bulk|office|company|कॉर्पोरेट/i.test(offers) ? "" : "a corporate or bulk offer",
  ].filter(Boolean);
  return missing.length ? [`"Offers" promises 3 offer structures; it has no ${missing.join(" and no ")}: build each from the prices entered`] : [];
}

export interface Source {
  /** The text they uploaded or pasted. */
  context?: string;
  /** Their own answers in an interview. */
  answers?: string;
  /** A photo or recording came too, so the text is not all the app was given. */
  media?: boolean;
}

/** Everything the single-app checks find. `change` is the customer's own change request, if this is a revision. */
export function appProblems(toolId: string, md: string, inputs: Inputs, change = "", from: Source = {}): string[] {
  const context = from.media ? "" : from.context ?? "";
  switch (toolId) {
    case NEWSLETTER_APP:
      return newsletterProblems(md, inputs);
    case MUSIC_VIDEO_APP:
      return /\bdays?\b/i.test(change) ? [] : scheduleProblems(md);
    case FESTIVE_APP:
      return [...festiveProblems(md, inputs, change), ...offerProblems(md)];
    case FREELANCER_APP:
      return routineProblems(md, inputs);
    case LIFE_PLAN_APP:
      return coverProblems(md, inputs);
    case RETIREMENT_APP:
      return retirementProblems(md, inputs);
    case PORTFOLIO_APP:
      return portfolioProblems(md, context);
    case PRODUCT_IDEA_APP:
      return productProblems(md, inputs);
    case SPEAKING_APP:
      return speechProblems(md, from.context ?? "", !!from.media);
    case RETURNS_APP:
      return returnProblems(md, inputs, context);
    case PRICING_APP:
      return pricingProblems(md);
    case RTI_APP:
      return rtiProblems(md, inputs);
    case PRESS_APP:
      return pressProblems(md, inputs, change);
    case LAUNCH_APP:
      return launchProblems(md, inputs);
    case VIDEO_AD_APP:
      return videoAdProblems(md, inputs);
    case RENTAL_APP:
      return rentalProblems(md, inputs);
    case PORTFOLIO_SITE_APP:
      return portfolioSiteProblems(md);
    case PODCAST_APP:
      return podcastProblems(md, context);
    case SOP_APP:
      return sopProblems(md, from.answers ?? "");
    default:
      return [];
  }
}

/** Repairs with one right answer, made on the finished result, a remade section and a coach's report. */
export function fixApp(toolId: string, md: string, inputs: Inputs, change = ""): string {
  switch (toolId) {
    case SPEAKING_APP:
      return fixSpeechScore(md);
    case RTI_APP:
      return fixRti(md, inputs, change);
    case POSH_APP:
      return fixPosh(md, inputs, change);
    case PRESS_APP:
      return fixPress(md, inputs, change);
    case LAUNCH_APP:
      return fixDateline(md, `${Object.values(inputs ?? {}).join(" ")} ${change}`);
    case RENTAL_APP:
      return fixRental(md);
    case PORTFOLIO_SITE_APP:
      return fixPortfolioSite(md);
    case CASE_APP:
      return notAttempted(fixCaseDrills(fixMixedGroups(md)));
    case MOCK_INTERVIEW_APP:
      return notAttempted(md);
    default:
      return md;
  }
}

/** Apps checked here also get their own rules when a single section is made again. */
export const RULES_IN_SECTION_APPS = new Set<string>([
  NEWSLETTER_APP, MUSIC_VIDEO_APP, FESTIVE_APP, FREELANCER_APP, LIFE_PLAN_APP,
  RETIREMENT_APP, PORTFOLIO_APP, PRODUCT_IDEA_APP, SPEAKING_APP, RETURNS_APP, PRICING_APP, RTI_APP, POSH_APP, PRESS_APP, LAUNCH_APP, VIDEO_AD_APP, RENTAL_APP, PORTFOLIO_SITE_APP, PODCAST_APP, SOP_APP,
]);

// ---- Investor Q&A Rehearsal: a price is not a cost ------------------------------------------------------------

/** "Cost per test: ₹150" becomes "Price per test: ₹150" when the founder gave ₹150 as what customers pay. */
export function priceNotCost(md: string, founderSaid: string): string {
  const priced = new Set<number>();
  const cost = new Set<number>();
  for (const m of founderSaid.matchAll(/([^.,;\n]{0,40})((?:₹|\bRs\.?)\s?\d[\d,]*(?:\.\d+)?)/gi)) {
    const v = rupeeList(m[2])[0];
    if (/\bcosts?\b|\bspend/i.test(m[1])) cost.add(v);
    else if (/\b(?:for|at|charge|price|priced|pay|pays|sell|fee)\b/i.test(m[1])) priced.add(v);
  }
  return md.replace(/\bcost(\s+per\s+[\p{L}-]+)([^\n₹]{0,20}?)((?:₹|\bRs\.?)\s?\d[\d,]*(?:\.\d+)?)/giu, (all, per: string, mid: string, amount: string) => {
    const v = rupeeList(amount)[0];
    return priced.has(v) && !cost.has(v) ? `${all[0] === "C" ? "Price" : "price"}${per}${mid}${amount}` : all;
  });
}
