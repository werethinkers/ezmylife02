/*
 * The grounding check for LinkedIn Profile Makeover: every headline option, About sentence, experience bullet, post
 * idea and Featured idea is read for claims about the person (a current title or seniority, an employer, a degree or
 * credential, an award, a named project, an abbreviation, a tool, a tenure or a metric) that nothing they gave backs up.
 * What counts as theirs: the profile text and their "real numbers" answers. Their target role may be named only as an
 * aim ("Targeting Senior Product Manager roles"), never as what they are now. A job post may supply topics for post
 * ideas, never facts about them. Deterministic and local: the same text always gives the same issues.
 */
import { hasSkill, normalise, shownInOtherWords, termFor, termsIn } from "./keywords.ts";
import { fixTypos, isNamedTool, toolProvenBy, typoMap } from "./fresher.ts";
import { parseOriginalProfile } from "./profile.ts";
import { items, section, sentencesIn, withoutInstructions } from "./text.ts";

export interface GroundingSources {
  profileText: string;
  impactAnswers: string[];
  jobPosts: string[];
  /** YYYY-MM-DD. */
  today: string;
  target?: string;
}

export type ClaimKind = "title" | "employer" | "degree" | "award" | "project" | "abbreviation" | "tool" | "tenure" | "metric";

export const GROUNDED_SECTIONS = ["Headlines", "About section", "Experience rewrites", "First 10 posts", "Featured section ideas"] as const;
export type GroundedSection = (typeof GROUNDED_SECTIONS)[number];

export interface GroundingIssue {
  section: GroundedSection;
  /** The line (headline option, About sentence, bullet, post line or Featured idea) exactly as in the draft. */
  line: string;
  kind: ClaimKind;
  /** The words that make the claim ("Senior Product Manager", "2M", "Razorpay"). */
  claim: string;
}

const GAPS = /\[add [^\]\n]*\]/gi;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** What may be said about them, read once per draft. */
export interface GroundingContext {
  own: string;
  /** The same with the typos in their skills corrected ("Genrative AI" also reads as Generative AI). */
  ownTools: string;
  ownNorm: string;
  aim: string;
  posts: string;
  numbers: Set<number>;
  years: Set<string>;
  /** The most months of work their profile's dates allow. */
  maxMonths: number;
  /** The spans of work they wrote as figures themselves ("6 years", "18 months"), as "N y" / "N m". */
  tenure: Set<string>;
  initials: Set<string>;
}

const numberValue = (digits: string, unit = ""): number => {
  const n = Number(digits.replace(/,/g, ""));
  const u = unit.toLowerCase();
  const scale = /^(?:k)$/.test(u) ? 1e3 : /^(?:m|mn)$/.test(u) ? 1e6 : /^(?:l|lakhs?)$/.test(u) ? 1e5 : /^(?:cr|crores?)$/.test(u) ? 1e7 : /^(?:b|bn)$/.test(u) ? 1e9 : 1;
  return Math.round(n * scale * 1000) / 1000;
};
/** Numbers as written in running text ("1,200", "18%", "2M", "₹5 lakh"), not inside a word or token ("B2B", "24/7",
 *  "Web3") and not years. */
const NUMBER = /(?<![\w./-])(\d[\d,]*(?:\.\d+)?)(?:\s?(k|m|mn|bn|b|cr|crores?|l|lakhs?)\b(?!\.?[A-Za-z]))?(\s?%|\s?percent\b|\+|x(?![\w])|×)?(?![\w/])/gi;

export function groundingContext(src: GroundingSources): GroundingContext {
  const own = withoutInstructions([src.profileText, ...src.impactAnswers].filter((x) => x?.trim()).join("\n"));
  const numbers = new Set<number>();
  for (const m of own.matchAll(NUMBER)) numbers.add(numberValue(m[1], m[2]));
  const years = new Set<string>([...(own.match(/\b(?:19|20)\d{2}\b/g) ?? []), src.today.slice(0, 4)]);
  // Whole years of work their dates allow: from the earliest month they give (January when only a year) to today.
  const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const starts = [...src.profileText.matchAll(/\b(?:(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+)?((?:19|20)\d{2})\b/gi)].map((m) => Number(m[2]) * 12 + (m[1] ? MONTHS.indexOf(m[1].toLowerCase()) : 0));
  const now = Number(src.today.slice(0, 4)) * 12 + Number(src.today.slice(5, 7)) - 1;
  const maxMonths = starts.length ? Math.max(0, now - Math.min(...starts)) : 0;
  // Abbreviations their own words make ("Product Manager" → PM, "Business Analyst" → BA).
  const initials = new Set<string>();
  for (const line of own.split(/\n|[.;|,()]/)) {
    const words = line.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w));
    for (let i = 0; i < words.length; i++) for (let n = 2; n <= 4 && i + n <= words.length; n++) initials.add(words.slice(i, i + n).map((w) => w[0].toUpperCase()).join(""));
  }
  const tenure = new Set<string>();
  for (const m of own.matchAll(/(\d+(?:\.\d+)?)\s*\+?[\s-]*(years?|yrs?|months?|mos?)\b/gi)) tenure.add(`${Number(m[1])} ${/^y/i.test(m[2]) ? "y" : "m"}`);
  return { own, ownTools: `${own}\n${fixTypos(own, typoMap(src))}`, ownNorm: normalise(own), aim: src.target ?? "", posts: src.jobPosts.join("\n"), numbers, years, maxMonths, tenure, initials };
}

/** In their own words, singular or plural ("API" for "APIs", "PRDs" for "PRD"). */
const inOwn = (ctx: GroundingContext, phrase: string) => {
  const n = normalise(phrase).trim();
  return !!n && [n, `${n}s`, n.replace(/s$/, "")].some((x) => x && ctx.ownNorm.includes(` ${x} `));
};

/** Words that make what follows a goal, not a fact: "Targeting Senior PM roles", "Open to Head of Product roles". */
const AIM_BEFORE = /\b(?:target(?:ing|s)?|aspir(?:ing|e|es)|aim(?:ing|s)?(?:\s+for)?|seeking|open to|looking for|towards?|next|pursuing|transition(?:ing)? (?:in)?to|growing into|ready for|preparing for|goal)\b[^|·;]*$/i;
const AIM_WORDS = /\b(?:target(?:ing|s)?|aspir(?:ing|e|es)|aim(?:ing|s)?|seeking|open to|looking for|interested in|pursuing|goal|roles?|positions?|opportunit(?:y|ies))\b/i;
/** A known tool as a line writes it ("next.js" for Next.js): the shortest run of words that reads as it. */
const writtenAs = (text: string, name: string): string => {
  const words = text.split(/\s+/).map((w) => w.replace(/^[("'“]+|[)"'”,;:!?]+$|\.$/g, "")).filter(Boolean);
  for (let n = 1; n <= 4; n++) for (let i = 0; i + n <= words.length; i++) if (termsIn(words.slice(i, i + n).join(" ")).includes(name)) return words.slice(i, i + n).join(" ");
  return name;
};
const AIM_AFTER = /^[^|·;.]{0,30}?\b(?:roles?|positions?|opportunit(?:y|ies)|openings?)\b/i;

const SENIORITY = /\b(Senior|Sr\.?|Lead|Principal|Staff|Head of|Director|Vice President|VP|Chief|Group|Associate Director|Founder|Co-?founder|CEO|CTO|CPO|COO|CFO)\b/g;
const ROLE_AFTER = /^\s*(?:[A-Z][\w&/-]*\s+){0,3}?(?:Manager|Engineer|Developer|Analyst|Designer|Consultant|Scientist|Architect|Specialist|Officer|Executive|Marketer|Strategist|Product|Engineering|Design|Data|Marketing|Sales|Operations|Growth|PM|SDE|of)\b/i;
const STANDALONE = /^(?:Director|Vice President|VP|Chief|Founder|Co-?founder|CEO|CTO|CPO|COO|CFO|Head of)$/i;

const DEGREE = /\b(MBA|PGDM|B\.?\s?Tech|M\.?\s?Tech|B\.?Sc|M\.?Sc|B\.?Com|M\.?Com|BBA|BCA|MCA|Ph\.?D|CFA|CPA|PMP|CSM|CSPO|ACCA)\b|\b(bachelor'?s|master'?s|diploma|degree|certified|certification|certificate)\b/gi;
const AWARD = /\b(awards?|awarded|winner|won|honou?rs?|honou?red|recogni[sz]ed as|recognition|medal|ranked|hall of fame|top \d+%?)\b/gi;
const PROJECT = /\b(?:Project|Initiative|Programme|Program)\s+([A-Z][\w-]*)|\b((?:[A-Z][\w-]*\s+){1,3})(?:project|initiative|programme|program)\b/g;
const EMPLOYER = /(?:\b[Aa]t|@|\b[Ee]x-|\b[Ff]ormer(?:ly)?\s+(?:at\s+)?|\b[Jj]oined)\s*([A-Z][\w&.'-]*)/g;
const ABBREV = /\b(?:[A-Z][A-Z0-9&]{1,7}|[A-Z][a-z]+[A-Z][A-Za-z0-9]*)\b/g;
const NOT_EMPLOYER = /^(?:I|A|An|The|My|Our|Your|This|That|Present|Scale|Speed|Work|Home|Every|Each|All|Any|One|Two|First|Last|Least|Most|Once|Times?|Least|Some|LinkedIn)$/;

/** The segment of a line a claim sits in: between pipes, middle dots, semicolons or sentence ends. */
const segmentAround = (line: string, at: number) => {
  const start = Math.max(line.lastIndexOf("|", at), line.lastIndexOf("·", at), line.lastIndexOf(";", at), line.lastIndexOf(". ", at)) + 1;
  const ends = ["|", "·", ";", ". "].map((c) => line.indexOf(c, at)).filter((i) => i >= 0);
  return { before: line.slice(start, at), after: line.slice(at, ends.length ? Math.min(...ends) : line.length) };
};
const isAim = (line: string, at: number, len: number) => {
  const { before, after } = segmentAround(line, at);
  return AIM_BEFORE.test(before) || AIM_AFTER.test(after.slice(len));
};

/** The unsupported claims in one line of the draft. */
export function lineIssues(raw: string, sectionName: GroundedSection, ctx: GroundingContext): { kind: ClaimKind; claim: string }[] {
  const line = raw.replace(GAPS, " ").replace(/\*\*|__|`/g, "");
  const out: { kind: ClaimKind; claim: string }[] = [];
  const loose = sectionName === "First 10 posts" || sectionName === "Featured section ideas";

  // A title or seniority they don't hold: "Senior Product Manager", "Head of Payments", "Founder".
  for (const m of line.matchAll(SENIORITY)) {
    const at = m.index ?? 0;
    const word = m[1];
    const sentenceStart = !line.slice(0, at).trim() || /[.!?:]\s*$/.test(line.slice(0, at));
    if (/^(?:Lead|Head of|Group|Staff)$/i.test(word) && sentenceStart) continue;
    const rest = line.slice(at + word.length);
    if (!STANDALONE.test(word) && !ROLE_AFTER.test(rest)) continue;
    if (inOwn(ctx, word) || isAim(line, at, word.length)) continue;
    out.push({ kind: "title", claim: (word + (rest.match(/^\s*(?:[A-Z][\w&/-]*\s*){0,3}/)?.[0] ?? "")).trim() });
  }
  // An employer they never named: "at Razorpay", "Ex-Google".
  for (const m of line.matchAll(EMPLOYER)) {
    const name = m[1].replace(/[.'’]+$/, "");
    if (NOT_EMPLOYER.test(name) || inOwn(ctx, name) || /^\d/.test(name)) continue;
    if (isAim(line, m.index ?? 0, m[0].length) && normalise(ctx.aim).includes(` ${normalise(name).trim()} `)) continue;
    if (loose && normalise(ctx.posts).includes(` ${normalise(name).trim()} `)) continue;
    out.push({ kind: "employer", claim: name });
  }
  // A degree, certification or award their profile doesn't list.
  for (const m of line.matchAll(DEGREE)) {
    const word = m[1] ?? m[2];
    if (m[1] && m[1] !== m[1].toUpperCase() && !/^(?:B|M|Ph)/.test(m[1])) continue;
    if (!inOwn(ctx, word)) out.push({ kind: "degree", claim: word });
  }
  for (const m of line.matchAll(AWARD)) if (!inOwn(ctx, m[1].replace(/\s*\d+%?$/, ""))) out.push({ kind: "award", claim: m[1] });
  // A named project they never mentioned: "Project Phoenix", "the Atlas platform".
  for (const m of line.matchAll(PROJECT)) {
    const name = (m[1] ?? m[2] ?? "").trim();
    if (name && !name.split(/\s+/).every((w) => inOwn(ctx, w) || /^(?:The|A|An|Our|My)$/.test(w))) out.push({ kind: "project", claim: name });
  }
  // An abbreviation nothing of theirs gives: "AI", "NPCI", "PRD" (but "PM" for "Product Manager" is theirs).
  for (const m of line.matchAll(ABBREV)) {
    const w = m[0];
    if (/^(?:I|OK)$/.test(w) || ctx.initials.has(w) || inOwn(ctx, w)) continue;
    if (normalise(ctx.aim).includes(` ${normalise(w).trim()} `) && isAim(line, m.index ?? 0, w.length)) continue;
    if (loose && normalise(ctx.posts).includes(` ${normalise(w).trim()} `)) continue;
    if (/^[A-Z][a-z]+[A-Z]/.test(w) && sectionName !== "Experience rewrites" && sectionName !== "Headlines") continue;
    out.push({ kind: "abbreviation", claim: w });
  }
  // A tool or technology nothing of theirs shows, in a headline or the About ("I also work with Haskell"). One the target
  // role names may be named as an aim. Experience bullets are checked against their own bullet (see bulletGrounded).
  if (sectionName === "Headlines" || sectionName === "About section") {
    for (const name of termsIn(line)) {
      if (!isNamedTool(name) || toolProvenBy(ctx.ownTools, name) || shownInOtherWords(termFor(name)?.forms[0] ?? "", ctx.ownNorm)) continue;
      const seg = line.split(/\s+[|·]\s+|;\s+/).find((x) => termsIn(x).includes(name)) ?? line;
      if (hasSkill(ctx.aim, name) && (AIM_WORDS.test(seg) || AIM_AFTER.test(seg))) continue;
      out.push({ kind: "tool", claim: writtenAs(seg, name) });
    }
  }
  // Tenure: a year, a "decade" or a number of years their dates don't allow.
  for (const m of line.matchAll(/\b(?:since|from|in)\s+((?:19|20)\d{2})\b/gi)) if (!ctx.years.has(m[1])) out.push({ kind: "tenure", claim: m[0] });
  if (/\b(?:a|over a|nearly a|almost a)\s+decade\b/i.test(line) && ctx.maxMonths < 120) out.push({ kind: "tenure", claim: "decade" });
  // Metrics: every number must be one of theirs, and a span of work ("8 years", "6 months of experience") one they
  // wrote as a figure themselves: "8 years" is never backed by "8 client websites", nor by dates that add up to 8 years
  // (a post or Featured idea may count small things, "5 questions I ask", but never claim a result).
  for (const m of line.matchAll(NUMBER)) {
    const [whole, digits, unit = "", mark = ""] = m;
    if (/^(?:19|20)\d{2}$/.test(digits) && !unit && !mark) continue;
    const v = numberValue(digits, unit);
    const after = line.slice((m.index ?? 0) + whole.length);
    const span = !unit && !/%|percent/i.test(mark) ? after.match(/^[\s-]*(?:\+\s*)?(years?|yrs?|months?|mos?)\b/i) : null;
    if (span) {
      if (!ctx.tenure.has(`${v} ${/^y/i.test(span[1]) ? "y" : "m"}`)) out.push({ kind: "tenure", claim: whole.trim() });
      continue;
    }
    if (ctx.numbers.has(v)) continue;
    if (loose && !unit && !/%|percent/i.test(mark) && v < 100 && !/[₹$]\s*$/.test(line.slice(0, m.index ?? 0))) continue;
    out.push({ kind: /^\s*(?:years?|yrs?|months?)\b/i.test(after) ? "tenure" : "metric", claim: whole.trim() });
  }
  return out;
}

/** The lines of one section as the draft writes them, each the unit that is checked (and replaced). */
export function sectionLines(md: string, name: GroundedSection): string[] {
  const body = section(md, name);
  if (!body.trim()) return [];
  if (name === "Headlines" || name === "Featured section ideas") return items(body);
  if (name === "About section") return sentencesIn(body).map((s) => s.trim()).filter((s) => s.split(/\s+/).length >= 2);
  return body
    .split("\n")
    .filter((l) => /^\s*(?:[-*•]|\d+[.)])\s+\S/.test(l))
    .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").trim());
}

/** Every unsupported claim in the draft's headlines, About, experience bullets, post ideas and Featured ideas. */
export function groundingIssues(md: string, src: GroundingSources, ctx = groundingContext(src)): GroundingIssue[] {
  if (!src.profileText.trim() && !src.impactAnswers.some((a) => a?.trim())) return [];
  const out: GroundingIssue[] = [];
  for (const name of GROUNDED_SECTIONS) {
    for (const line of sectionLines(md, name)) {
      const seen = new Set<string>();
      for (const i of lineIssues(line, name, ctx)) {
        const key = `${i.kind}:${i.claim}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ section: name, line, ...i });
      }
    }
  }
  return out;
}

const KIND_TEXT: Record<ClaimKind, string> = {
  title: "a title or seniority they don't hold (name a target only as an aim: \"Targeting … roles\")",
  employer: "an employer their profile doesn't name",
  degree: "a degree or credential their profile doesn't list",
  award: "an award or ranking their profile doesn't mention",
  project: "a project their profile doesn't name",
  abbreviation: "an abbreviation nothing they wrote gives",
  tool: "a tool or technology their profile doesn't mention",
  tenure: "a tenure or date their profile's dates don't support",
  metric: "a number they never gave (use [add number])",
};
export const claimText = (i: Pick<GroundingIssue, "kind" | "claim">) => `"${i.claim}": ${KIND_TEXT[i.kind]}`;
export { esc as escapeRegExp };
