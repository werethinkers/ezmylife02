// Checks and repairs for single plan, pack and analyse apps (dev-site bug report, batch 7 of Jan 1 2027). A check
// returns one problem per line for the one rewrite; a repair puts right what has only one right answer.
import { rupeeAmounts } from "./outputGuard.ts";
import { inr } from "./planMoney.ts";
import { DATE, editSections, markdownTables } from "./textTables.ts";

export const RTI_APP = "rti-application-studio";
export const POSH_APP = "posh-compliance-kit";
export const PRESS_APP = "press-kit-builder";
export const LAUNCH_APP = "product-launch-kit";
export const VIDEO_AD_APP = "product-video-ad-maker";
export const RENTAL_APP = "rental-dispute-helper";
export const PRICING_APP = "pricing-strategy-lab";
export const PORTFOLIO_SITE_APP = "portfolio-website-builder";
export const PODCAST_APP = "podcast-studio";
export const SOP_APP = "sop-builder";
export const CASE_APP = "case-interview-coach";

type Inputs = Record<string, unknown> | undefined;
const given = (inputs: Inputs, more = "") => `${Object.values(inputs ?? {}).join("\n")}\n${more}`.toLowerCase();
const sectionOf = (md: string, heading: RegExp) => md.split(/^(?=##?\s)/m).find((s) => /^##?\s/.test(s) && heading.test(s.split("\n")[0])) ?? "";

// ---- RTI Application Studio: nothing has been filed yet ----------------------------------------------------------

const STEP_DONE = /^(?:\W*)(?:done|completed?|filed|submitted|sent|received|paid|yes)\W*$/i;

export function fixRti(md: string, inputs: Inputs, change: string): string {
  const said = given(inputs, change);
  const blank = (t: string) => t.replace(DATE, (d) => (said.includes(d.toLowerCase()) ? d : "[date]"));
  let out = editSections(md, /first appeal|second appeal/i, blank);
  out = editSections(out, /tracking/i, (t) => {
    let status = -1, inTable = false;
    return blank(t).split("\n").map((l) => {
      if (!/^\s*\|.*\|\s*$/.test(l)) { inTable = false; return l; }
      const c = l.trim().split("|").slice(1, -1);
      if (!inTable) { inTable = true; status = c.findIndex((x) => /status|done/i.test(x)); return l; }
      if (status < 0 || !STEP_DONE.test(c[status] ?? "")) return l;
      c[status] = " Pending ";
      return `|${c.join("|")}|`;
    }).join("\n");
  });
  // The form never asks about a BPL card, so neither box is ticked.
  if (!/\bbpl\b|below poverty/.test(said))
    out = out.split("\n").map((l) => (/\bBPL\b|below poverty/i.test(l) ? l.replace(/\[[xX✓]\]|[☑☒✅✔✓]/g, "☐").replace(/(\b(?:BPL|below poverty line)\b[^:\n|]{0,60}:\s*\**\s*)(?:no|not applicable|n\/a)\b\.?/i, "$1[Yes / No]") : l)).join("\n");
  return out;
}

export function rtiProblems(md: string, inputs: Inputs): string[] {
  const problems: string[] = [];
  if (!/^central$/i.test(String(inputs?.["Government"] ?? ""))) {
    const url = [...md.matchAll(/\b(?:https?:\/\/)?(?:[\w-]+\.)+(?:gov|nic)\.in\b/gi)].map((m) => m[0]).find((u) => /rti/i.test(u));
    if (url) problems.push(`"${url}" is a portal address you can't be sure of for this state (rtionline.gov.in takes central offices only): write "check your state's RTI portal" instead`);
  }
  const first = sectionOf(md, /tracking/i).split("\n").find((l) => /first appeal/i.test(l));
  if (first && !/\b(?:after|30|due|reply|no reply|passed)\b/i.test(first)) problems.push('in the tracking sheet, the first appeal comes after the PIO\'s reply is due (30 days after filing): say so in its row, with no date');
  return problems;
}

// ---- POSH Compliance Kit: templates stay blank -------------------------------------------------------------------

export function fixPosh(md: string, inputs: Inputs, change: string): string {
  const said = given(inputs, change);
  let out = editSections(md, /complaint form|annual report/i, (t) => t.replace(DATE, (d) => (said.includes(d.toLowerCase()) ? d : "[date]")));
  const empty = (v: string) => (/^\W*(?:0|zero)\W*$/i.test(v) ? "[number]" : "[to fill in]");
  out = editSections(out, /annual report/i, (t) =>
    t.split("\n").map((l) =>
      /^\s*\|.*\|\s*$/.test(l)
        ? l.replace(/\|(\s*)\**(0|zero|none|nil|n\/a|not applicable)\**\.?(\s*)(?=\|)/gi, (_, a, v, b) => `|${a || " "}${empty(v)}${b || " "}`)
        : l.replace(/([:–—]\s*\**\s*)(0|zero|none|nil|n\/a|not applicable)\**\.?\s*$/i, (_, a, v) => `${a}${empty(v)}`),
    ).join("\n"),
  );
  return out;
}

// ---- Press Kit Builder, Product Launch Kit: nothing about the company that nobody gave ----------------------------

const CITIES = "New Delhi|Delhi|Mumbai|Bengaluru|Bangalore|Hyderabad|Chennai|Kolkata|Pune|Ahmedabad|Jaipur|Lucknow|Indore|Bhopal|Gurugram|Gurgaon|Noida|Surat|Nagpur|Kochi|Chandigarh";

/** "New Delhi, 8 January 2027 —" at the start of a press note, when no one said where it is from. */
export function fixDateline(md: string, said: string): string {
  return editSections(md, /press (?:note|release)/i, (t) =>
    t.replace(new RegExp(`^(\\s*[*_]*)(${CITIES})(?=[*_]*\\s*(?:,|[(\\[–—-]|:|\\|))`, "gim"), (all, a, city) => (said.toLowerCase().includes(city.toLowerCase()) ? all : `${a}[City]`)),
  );
}

export function fixPress(md: string, inputs: Inputs, change: string): string {
  const said = given(inputs, change);
  const digits = said.replace(/\D/g, "");
  const name = String(inputs?.["Company"] ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const out = md
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, (e) => (said.includes(e.toLowerCase()) ? e : "[email]"))
    .replace(/(?<![\d₹,.])(?:\+91[\s-]?)?(?:[6-9]\d{4}[\s-]?\d{5}|[6-9X]\d{0,4}[xX]{3,}\d*|0\d{2,4}[\s-]\d{6,8})(?!\d|,\d)/g, (p) => (digits.includes(p.replace(/\D/g, "").slice(-10)) && /\d{10}/.test(p.replace(/\D/g, "")) ? p : "[phone]"))
    .replace(/\b(?:https?:\/\/)?(?:www\.)?([a-z0-9-]+)(?:\.[a-z]{2,})+(?:\/[^\s)|\]]*)?/gi, (u, host: string) => {
      const h = host.toLowerCase().replace(/-/g, "");
      const theirs = (name.length > 3 && (h.includes(name) || name.includes(h) && h.length > 4)) || /^(?:example|yourcompany|yourwebsite|company|website)$/.test(h);
      return theirs && !said.includes(u.toLowerCase().replace(/^https?:\/\/(?:www\.)?/, "")) ? "[website]" : u;
    });
  return fixDateline(out, said);
}

const QUOTE = /["“]([^"”\n]{30,})["”]/g;
export function pressProblems(md: string, inputs: Inputs, change: string): string[] {
  const said = given(inputs, change);
  const problems: string[] = [];
  const angles = markdownTables(sectionOf(md, /story angles/i))[0];
  if (angles && angles.rows.length < 5) problems.push(`"Story angles" has ${angles.rows.length} of the 5 angles promised: give 5, each with its pitch email`);
  for (const m of new Set([...md.matchAll(/\b\d+(?:\.\d+)?\s?(?:%|per cent\b|percent\b)/gi)].map((x) => x[0]))) {
    const n = m.match(/[\d.]+/)![0];
    if (!new RegExp(`(?<![\\d.])${n.replace(".", "\\.")}\\s?(?:%|per ?cent)`).test(said)) problems.push(`"${m}" is a figure the customer never gave: take it out`);
  }
  const lines = md.split("\n");
  lines.forEach((l, i) => {
    for (const q of l.matchAll(QUOTE)) {
      const near = lines.slice(Math.max(0, i - 2), i + 3).join(" ");
      if (/\b(?:said|says|added|adds|according to|CEO|COO|CTO|founder|director)\b|कहा|कहते|बताया/i.test(near) && !/draft quote/i.test(near) && !said.includes(q[1].toLowerCase().slice(0, 40)))
        problems.push(`the quote "${q[1].slice(0, 50)}…" needs "(Draft quote for approval)" right after it`);
    }
  });
  return [...new Set(problems)].slice(0, 8);
}

export function launchProblems(md: string, inputs: Inputs): string[] {
  const t = markdownTables(sectionOf(md, /timeline/i))[0];
  const problems: string[] = [];
  const weeks = new Set((t?.rows ?? []).map((r) => r[0].match(/week\s*([−–+-]?\s*\d+)|^\s*([−–+-]?\s*\d+)\s*$/i)?.slice(1).find(Boolean)?.replace(/\s/g, "")).filter(Boolean));
  if (weeks.size > 6) problems.push(`the launch timeline covers ${weeks.size} weeks: the plan promises 6 (weeks −4 to +1, where week 0 is the launch week)`);
  const waiting = /wait-?\s?list/i.test(given(inputs)) && md.match(/[^.\n|]*\b(?:already (?:use|using|trust|love)|trusted by|join(?:ed)?\s+[\d,]+\+?\s+[^.\n|]{0,30}(?:using|who use))\b[^.\n|]*/i);
  if (waiting) problems.push(`"${waiting[0].trim().slice(0, 100)}" says people on the waitlist already use the product: they are waiting for it`);
  return problems;
}

// ---- Product Video Ad Maker ---------------------------------------------------------------------------------------

export function videoAdProblems(md: string, inputs: Inputs): string[] {
  const said = given(inputs);
  const problems: string[] = [];
  const claim = /guarante|गारंटी/.test(said) ? null : md.match(/[^.|\n"“]*(?:\bguarante\w*|गारंटी)[^.|\n"”]*/i);
  if (claim) problems.push(`"${claim[0].trim().slice(0, 80)}" is a guarantee the customer never gave: take the word out everywhere`);
  // "12k reviews" must stay reviews.
  for (const m of said.matchAll(/(\d[\d,.]*)\s*(k|lakh|crore)?\+?\s+(reviews?|ratings?)/g)) {
    const n = parseFloat(m[1].replace(/,/g, "")) * (m[2] === "k" ? 1e3 : m[2] === "lakh" ? 1e5 : m[2] === "crore" ? 1e7 : 1);
    for (const w of md.matchAll(/(\d[\d,.]*)\s*(k|lakh|crore)?\+?\s+((?:happy |satisfied |indian |working )*(?:women|customers|people|buyers|users|moms|mothers|families|homes|kitchens))\b/gi)) {
      const v = parseFloat(w[1].replace(/,/g, "")) * (/k/i.test(w[2] ?? "") ? 1e3 : /lakh/i.test(w[2] ?? "") ? 1e5 : /crore/i.test(w[2] ?? "") ? 1e7 : 1);
      if (v === n) problems.push(`"${w[0]}" should be "${m[0].trim()}": the number is reviews, not ${w[3].toLowerCase()}`);
    }
  }
  if (!/^#{1,4}[^\n]*test first/im.test(md) && !/\btest\b[^.\n]{0,40}\bfirst\b|\bstart with script\b|\bscript \d[^.\n]{0,30}\bfirst\b/i.test(md)) problems.push('the promised "Which script to test first" is missing: name one script and why');
  return [...new Set(problems)];
}

// ---- Rental Dispute Helper ------------------------------------------------------------------------------------------

/** Registration is needed for leases over 12 months, not "over 11". */
export const fixRental = (md: string): string =>
  md.split("\n").map((l) => (/regist/i.test(l) ? l.replace(/\b(exceed(?:s|ing)?|more than|over|above|beyond|longer than|greater than)(\s+)(?:11|eleven)(\s*-?\s*months?)/gi, "$1$212$3") : l)).join("\n");

export function rentalProblems(md: string, inputs: Inputs): string[] {
  const said = given(inputs);
  const letters = md.split(/^(?=##?\s)/m).filter((s) => /^##?\s[^\n]*letter/i.test(s)).join("\n").replace(/\[[^\]\n]*\]/g, " ");
  const problems: string[] = [];
  const paid = letters.match(/\b(?:paid|paying|payment of)\b[^.\n]{0,40}\b(?:on time|regularly|promptly|without (?:fail|default|delay))\b|\brent\b[^.\n]{0,40}\b(?:on time|regularly|promptly)\b/i);
  if (paid && !/on time|regular|all (?:the )?rent|rent (?:was )?paid|paid (?:the |my )?rent/.test(said)) problems.push(`"${paid[0]}" in a letter is something the customer never said: write [confirm: all rent was paid on time] or leave it out`);
  const good = letters.match(/\b(?:good|clean|proper|excellent|same|original)(?:\s+(?:and|,)\s+\w+)?\s+(?:condition|order|state)\b/i);
  if (good && !/condition|clean|good order/.test(said)) problems.push(`"${good[0]}" in a letter is something the customer never said: write [confirm: condition of the flat when you left] or leave it out`);
  return problems;
}

// ---- Pricing Strategy Lab -------------------------------------------------------------------------------------------

export function pricingProblems(md: string): string[] {
  for (const t of markdownTables(sectionOf(md, /tiers?/i) || md)) {
    const col = t.head.findIndex((h) => /\bcost\b/i.test(h) && !/margin|price/i.test(h));
    if (col < 0 || t.rows.length < 2) continue;
    const costs = t.rows.map((r) => rupeeAmounts(r[col] ?? "")[0]?.value ?? null);
    if (costs.every((c) => c !== null && c === costs[0]) && !/overstat|too high|same cost|lower in (?:practice|reality)|cost (?:was |is )?assumed|actual cost/i.test(md))
      return [`every tier costs ${inr(costs[0]!)} in the table although the higher tiers add services: say that the cost was assumed the same for every tier because only one was given, and that the margins of the higher tiers are overstated until their own cost is known`];
  }
  return [];
}

// ---- Portfolio Website Builder ----------------------------------------------------------------------------------------

const describe = (md: string) => md.replace(/```[\s\S]*?(?:```|$)/g, "").match(/meta description\W{0,8}\s*(?:\n\s*)?["“]?([^"”\n|]{30,300})/i)?.[1].replace(/[*_`]/g, "").trim();

/** CSS units typed wrongly ("0.5srem"), and the meta description put into the page when only the text has it. */
export function fixPortfolioSite(md: string): string {
  const text = describe(md);
  return md.replace(/```[\s\S]*?(?:```|$)/g, (code) => {
    let c = code.replace(/(\d)s(rem|em|px|vh|vw)\b/g, "$1$2");
    if (text && /<title>[\s\S]*?<\/title>/i.test(c) && !/<meta[^>]+name=["']description["']/i.test(c))
      c = c.replace(/(<title>[\s\S]*?<\/title>)/i, (t) => `${t}\n  <meta name="description" content="${text.replace(/&(?!\w+;)/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;")}">`);
    return c;
  });
}

export function portfolioSiteProblems(md: string): string[] {
  const problems: string[] = [];
  const outside = md.replace(/```[\s\S]*?(?:```|$)/g, "");
  if (!/seo title/i.test(outside) || !/meta description/i.test(outside)) problems.push('the promised SEO title and meta description are missing: add the section "## SEO title and meta description" with both, on lines starting "SEO title:" and "Meta description:"');
  if (/<html/i.test(md) && !/<meta[^>]+name=["']description["']/i.test(md)) problems.push('the HTML has no <meta name="description" content="..."> tag in its <head>: add it, with the meta description');
  return problems;
}

// ---- Podcast Studio, SOP Builder: only what was said ----------------------------------------------------------------

const flat = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();

export function podcastProblems(md: string, transcript: string): string[] {
  const source = flat(transcript);
  if (source.split(" ").length < 40) return [];
  const problems: string[] = [];
  for (const m of sectionOf(md, /^##?\s*quotes?/i).matchAll(/["“]([^"”\n]+)["”]/g)) {
    const q = m[1].trim();
    if (flat(q).split(" ").length < 4) problems.push(`"${q}" is too slight for a quote card: use a strong line from the guest`);
    else if (/\?$/.test(q)) problems.push(`"${q.slice(0, 70)}" is a question from the host: quote only the guest`);
    else if (!source.includes(flat(q))) problems.push(`"${q.slice(0, 70)}" is not in the transcript word for word: copy it exactly or take it out`);
  }
  if (/\bviral\b/i.test(md) && !/\bviral\b/.test(source)) problems.push('"viral" was never said in the episode: take the word out');
  return [...new Set(problems)].slice(0, 8);
}

const SMALL = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const TIME = /\b(\d+)(?:\s*[–-]\s*(\d+))?\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?)\b/gi;
export function sopProblems(md: string, answers: string): string[] {
  if (!answers.trim()) return [];
  const unit = (u: string) => (/^s/i.test(u) ? "s" : /^m/i.test(u) ? "m" : "h");
  const plain = answers.toLowerCase().replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten)\b/g, (w) => String(SMALL.indexOf(w))).replace(/\bhalf an hour\b/g, "30 minutes").replace(/\ban hour\b/g, "1 hour").replace(/\ba minute\b/g, "1 minute");
  const known = new Set([...plain.matchAll(TIME)].flatMap((m) => [m[1], m[2]].filter(Boolean).map((n) => `${n}${unit(m[3])}`)));
  const found = new Set([...sectionOf(md, /procedure|step-by-step/i).matchAll(TIME)].filter((m) => !known.has(`${m[1]}${unit(m[3])}`)).map((m) => m[0]));
  return [...found].slice(0, 8).map((t) => `"${t}" in the procedure is a time no one gave: write [time] there`);
}

// ---- Case Interview Coach -------------------------------------------------------------------------------------------

/** "₹12,00,000,000" (Indian groups with one zero too many) is ₹12,00,00,000. */
export const fixMixedGroups = (md: string): string => md.replace(/((?:₹|\bRs\.?|\bINR)\s?\d{1,2}(?:,\d{2})+),000,(\d{3})(?![\d,]*\d)/g, "$1,00,$2");

const signed = (cell: string): number | null => {
  const a = rupeeAmounts(cell).pop();
  if (!a) return null;
  const before = cell.slice(0, cell.lastIndexOf(a.raw.trim()));
  return (/[−–-]\s*$/.test(before) || (/\b(?:fall|fell|decrease|drop|down|lower)\b/i.test(cell) && !/[+]\s*$/.test(before)) ? -1 : 1) * a.value;
};

/** The profit row has to follow from the rows above it. */
export function caseProblems(md: string): string[] {
  for (const t of markdownTables(md)) {
    const rows = t.rows.filter((r) => /^(?:revenue|variable cost|fixed costs?)\b/i.test(r[0]));
    const profit = t.rows.find((r) => /^profit\b/i.test(r[0]));
    if (rows.length < 3 || !profit) continue;
    const of = (re: RegExp) => rows.filter((r) => re.test(r[0]) && !/total/i.test(r[0])).map((r) => signed(r[r.length - 1]) ?? (/\b0\b|no change|nil/i.test(r[r.length - 1]) ? 0 : null));
    const rev = of(/^revenue/i), cost = of(/cost/i);
    if ([...rev, ...cost].some((v) => v === null) || !rev.length || !cost.length) return [];
    const sum = (v: (number | null)[]) => v.reduce((s: number, x) => s + x!, 0);
    const r = sum(rev), c = sum(cost), p = r - c;
    const fmt = (v: number) => `${v < 0 ? "−" : "+"}${inr(Math.abs(v))}`;
    const told = rupeeAmounts(profit.join(" "));
    const ok = told.length > 0 && told.every((a) => [r, c, p].some((v) => Math.abs(Math.abs(v) - a.value) <= Math.max(1, a.tolerance))) && told.some((a) => Math.abs(Math.abs(p) - a.value) <= Math.max(1, a.tolerance));
    if (!ok) return [`the profit row does not add up: the revenue rows come to ${fmt(r)}, the cost rows to ${fmt(c)}, so the change in profit is ${fmt(p)}. Write that row with these figures`];
  }
  return [];
}
/** A blank for the person's own story has no place in a drill. */
export const fixCaseDrills = (md: string): string => editSections(md, /drills?/i, (t) => t.replace(/[ \t]*\(?(?:e\.g\.,?|such as|for example,?)?[ \t]*\[your (?:example|figure)\]\)?/gi, ""));

/** "0/10" for something the person never got to is "Not attempted". */
export const notAttempted = (md: string): string =>
  md.split("\n").map((l) => (/\b0\s*\/\s*\d+\b/.test(l) && /\b(?:no (?:answer|response|attempt|reply|recommendation|data)|not (?:answered|attempted|asked|reached|covered|given|provided|assessed|tested|discussed)|did(?:n['’]t| not) (?:answer|attempt|reach|get|give|respond)|unanswered|skipped|never (?:answered|reached))/i.test(l) ? l.replace(/\**\b0\s*\/\s*\d+\b\**/g, "Not attempted") : l)).join("\n");
