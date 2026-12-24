/*
 * LinkedIn Profile Makeover, after the model answers: what the code guarantees instead of trusting the prompt.
 * Run by the flagship-app function on every finished result (first run and revisions), and unit-tested
 * in src/apps/flagship/linkedin.test.ts.
 *
 *   1. Fact-check and proofread (a second, strict model pass over Headlines, About and Experience, given only
 *      the person's own text, their answers, today's date and the role durations worked out here). Capped
 *      in time; if it fails, times out or returns something malformed, the first draft is kept.
 *   2. Skills: every skill the model listed is checked against the person's own text (whole words, plus safe
 *      aliases such as Postgres ↔ PostgreSQL, Golang ↔ Go, JS ↔ JavaScript). Only those found stay in
 *      "Verified Skills"; every other one moves to "Learn, or add only if true". The section is rebuilt.
 *   3. "Next steps" and "Quick wins" name the real number of verified skills, never "all 15".
 *   4. Score: the "now" score of the original and the "after these changes" score of the final draft are worked
 *      out by the same checker as "Check again" (./score.ts) and written into the report; any other score the
 *      model wrote ("88/100") is corrected to those numbers.
 */
import { hasSkill, holdsDegree, keywordMatch, normalise, otherWordsFor, shownInOtherWords, termFor, termsIn } from "./keywords.ts";
import { HEADLINE_ANGLES, LIMITS, baseSkillName, experienceMode, isSkillName, matchRoles, parseOriginalProfile, parseProjects, profileDetail, profileInputProblem, skillLineParts, skillLineText, splitAngle, stackSkill, type ExperienceMode } from "./profile.ts";
import { afterDates, bestHeadline, buildEvidenceText, draftAfterParts, draftMatchText, evidenceText, isWorkSentence, partsText, scoreDraft, scoreOriginal, type ProfileScore } from "./score.ts";
import {
  ABOUT_SIMILAR,
  ABOUT_WARNING,
  MAX_SKILLS,
  aboutFromReply,
  aboutRetryMessages,
  aboutSimilarity,
  fixTypos,
  groundProjects,
  noExperienceAdvice,
  profileIssues,
  renderIssues,
  skillUnion,
  typoMap,
  type ProfileIssue,
  type ProjectRewrite,
} from "./fresher.ts";
import { SENTENCE, insertSectionBefore, isNearCopy, items, removeSection, replaceSection, section, sentencesIn, withoutInstructions } from "./text.ts";
import { claimText, groundingContext, groundingIssues, lineIssues, sectionLines, type GroundedSection, type GroundingIssue } from "./grounding.ts";
// TEMPORARY job-match diagnostics (logging only; switch: DEBUG_JOBMATCH in jobmatchDebug.ts).
import { WHERE, jmEnabled, jmLog, jmStep, jmTry, logFallbackCheck } from "./jobmatchDebug.ts";

export { withoutInstructions };
export { ABOUT_WARNING, aboutSimilarity, profileIssues, projectFacts, type ProfileIssue, type ProjectRewrite } from "./fresher.ts";

export const LINKEDIN_APP = "linkedin-profile-makeover";

/** The three optional impact answers, by the labels the form sends them under (checked against the app
 *  definition in the tests). Their facts count as the person's own, like the profile. */
export const IMPACT_LABELS = ["What did you build or own?", "How many users / customers / team members?", "What measurable result did you get?"];
export const VERIFIED_HEADING = "Verified Skills (from your profile — ready to add to LinkedIn)";
export const PIN_HEADING = "Top 3 skills to pin";
export const SUGGESTED_HEADING = "Learn, or add only if true";

export interface MakeoverSources {
  /** The profile as the person gave it: pasted text and text read from their files. */
  profileText: string;
  /** Their answers to the impact questions. */
  impactAnswers: string[];
  /** Target job posts (0–3), for the keyword part of the score. */
  jobPosts: string[];
  /** YYYY-MM-DD. */
  today: string;
  /** The role or audience they typed as their goal: allowed in headlines as an aim, never as experience. */
  target?: string;
}

/**
 * "Credits only when it works", checked before the model is called: the reason this request's profile text can't be
 * made into a makeover (too short, or not a profile: a recipe, a chat message), or null when it can. Pictures or a
 * recording may hold the profile, so a request with any is not judged on its text; nor is a revision of a finished
 * result (its profile was checked when it was made). The caller answers with a 4xx, which billed() never charges.
 */
export function linkedinInputRejection(src: MakeoverSources, opts: { hasMedia: boolean; revision: boolean }): string | null {
  if (opts.hasMedia || opts.revision) return null;
  return profileInputProblem(src.profileText)?.message ?? null;
}

/** Shown when a finished draft scores 0 / 100: nothing usable came out, so the run is not charged. */
export const ZERO_SCORE_ERROR = "We couldn't make a usable makeover from this text. Please paste your actual LinkedIn profile (role, experience, or skills). You were not charged.";

// ─── Dates ───

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const RANGE = new RegExp(
  `(?:(${MONTH})\\.?\\s+)?((?:19|20)\\d{2})\\s*(?:[-–—]|to)\\s*(?:(present|current|now|till date|to date|date)|(?:(${MONTH})\\.?\\s+)?((?:19|20)\\d{2}))`,
  "i",
);
const monthIndex = (m?: string) => (m ? MONTHS.indexOf(m.slice(0, 3).toLowerCase()) : -1);
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/** How long a role lasted, as LinkedIn counts it (start and end months both included). */
export function durationOf(text: string, today: string): { label: string; months: number } | null {
  const m = text.match(RANGE);
  if (!m) return null;
  const [ty, tm] = today.split("-").map(Number);
  const sy = Number(m[2]);
  const sm = monthIndex(m[1]);
  const ongoing = !!m[3];
  const ey = ongoing ? ty : Number(m[5]);
  const em = ongoing ? tm - 1 : monthIndex(m[4]);
  if (sm < 0 || em < 0) {
    const years = Math.max(0, ey - sy);
    return { label: years ? `about ${plural(years, "year")}` : "under a year", months: years * 12 };
  }
  const months = Math.max(1, (ey - sy) * 12 + (em - sm) + 1);
  const y = Math.floor(months / 12);
  const mo = months % 12;
  return { label: [y && plural(y, "year"), mo && plural(mo, "month")].filter(Boolean).join(" "), months };
}

/** The month numbers (year × 12 + month) a role's dates cover, both ends included; null when it has no date range. */
function spanOf(text: string, today: string): [number, number] | null {
  const m = text.match(RANGE);
  if (!m) return null;
  const [ty, tm] = today.split("-").map(Number);
  const sy = Number(m[2]);
  const sm = monthIndex(m[1]);
  const ongoing = !!m[3];
  const ey = ongoing ? ty : Number(m[5]);
  const em = ongoing ? tm - 1 : monthIndex(m[4]);
  // Only years given: the whole of the first year to the start of the last, as the "about N years" label counts it.
  if (sm < 0 || em < 0) return [sy * 12, Math.max(sy, ey) * 12 - 1 + (ey > sy ? 0 : 1)];
  return [sy * 12 + sm, Math.max(sy * 12 + sm, ey * 12 + em)];
}

/** All the time spent in the listed roles, overlapping roles counted once: "7 years 5 months". Null without dated roles. */
export function totalExperience(profileText: string, today: string): { label: string; months: number } | null {
  const roles = parseOriginalProfile(profileText)?.roles ?? [];
  const spans = roles
    .map((r) => spanOf(`${r.heading}\n${r.text.split("\n").slice(0, 3).join("\n")}`, today))
    .filter((x): x is [number, number] => !!x)
    .sort((a, b) => a[0] - b[0]);
  if (!spans.length) return null;
  let months = 0;
  let [from, to] = spans[0];
  for (const [a, b] of spans.slice(1)) {
    if (a <= to + 1) to = Math.max(to, b);
    else {
      months += to - from + 1;
      [from, to] = [a, b];
    }
  }
  months += to - from + 1;
  const y = Math.floor(months / 12);
  const mo = months % 12;
  return { months, label: [y && plural(y, "year"), mo && plural(mo, "month")].filter(Boolean).join(" ") || "under a month" };
}

/** One line per dated role: "Software Engineer at Acme (Mar 2024 – Present): 2 years 10 months as of 2026-12-17". */
export function roleDurations(profileText: string, today: string): string[] {
  const roles = parseOriginalProfile(profileText)?.roles ?? [];
  return roles
    .map((r) => {
      const d = durationOf(`${r.heading}\n${r.text.split("\n").slice(0, 3).join("\n")}`, today);
      return d ? `${r.heading.split(" · ").slice(0, 2).join(" · ").slice(0, 100)}: ${d.label}${/present|current|now|date/i.test(r.heading + r.text.slice(0, 200)) ? ` so far, as of ${today}` : ""}` : null;
    })
    .filter((x): x is string => !!x);
}

/** The date facts added to both model passes. */
export function dateFacts(profileText: string, today: string): string {
  const roles = roleDurations(profileText, today);
  const total = totalExperience(profileText, today);
  return [
    `Today's date: ${today}. Work out every duration from the role's dates and this date; never write one that contradicts them (a role that started in March 2024 is not "over the past year").`,
    roles.length ? `Role durations, worked out by the app from the dates in the profile (to keep the timeline right, e.g. a role from March 2024 is not "over the past year"; never write one as a figure):\n${roles.map((r) => `- ${r}`).join("\n")}` : "",
    total
      ? `Total work experience across all the listed roles, overlaps counted once: ${total.label} as of ${today}. This is for checking only: never write it. A number of years or months of experience may appear only exactly as their own profile or answers state it, in their words (for example "6 years of experience in B2B software"); if they state none, write no such figure.`
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}

// ─── Skills ───

export interface SkillLine {
  name: string;
  note?: string;
}

/** A skills list's lines as skill names with any " — why" note kept: "Kafka — asked for in 2 posts". */
function skillLines(text: string): SkillLine[] {
  const out: SkillLine[] = [];
  for (const raw of text.split("\n")) {
    const l = skillLineText(raw) ?? "";
    if (!l) continue;
    // "Languages: Go, Python" is a label and its list; "Kubernetes: Helpful for …, which …" is a name and its note.
    const { names, note } = skillLineParts(l);
    for (const n of names) if (isSkillName(n)) out.push({ name: n, note: names.length === 1 ? note : undefined });
  }
  return out;
}

/** The Skills section as the model wrote it: its "verified" and its "suggested" lines (older headings too). */
export function readSkillLines(md: string): { verified: SkillLine[]; suggested: SkillLine[] } {
  const text = section(md.replace(/\r\n?/g, "\n"), "Skills");
  const parts = text.split(/^(?=###\s)/m);
  const isSuggested = (p: string) => /^###\s+\**\s*(missing|suggest|learn)/i.test(p);
  // "Top 3 skills to pin" repeats skills already listed above it, with a reason each: it is not another list of skills.
  const isPin = (p: string) => /^###\s+\**\s*top\s*\d*\s*skills/i.test(p);
  const body = (p: string) => p.replace(/^###[^\n]*\n?/, "");
  return {
    verified: skillLines(parts.filter((p) => !isSuggested(p) && !isPin(p)).map((p) => (/^###\s/.test(p) ? body(p) : p)).join("\n")),
    suggested: skillLines(parts.filter(isSuggested).map(body).join("\n")),
  };
}

/** Every skill the model listed, sorted by the person's own text: found → verified, otherwise → suggested. A bracketed
 *  example ("Data Analytics Tools (e.g., Tableau)") is not part of the name that is checked. */
export function verifySkills(lines: { verified: SkillLine[]; suggested: SkillLine[] }, sourceText: string): { verified: string[]; suggested: SkillLine[] } {
  const norm = normalise(sourceText);
  const seen = new Set<string>();
  const verified: string[] = [];
  const suggested: SkillLine[] = [];
  for (const s of [...lines.verified, ...lines.suggested]) {
    const base = baseSkillName(s.name);
    const id = normalise(base).trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    if (hasSkill(sourceText, s.name, norm)) verified.push(base);
    else suggested.push(lines.suggested.find((x) => normalise(baseSkillName(x.name)).trim() === id) ?? { name: s.name, note: "not in your profile yet" });
  }
  return { verified, suggested };
}

/** The same skill written two ways ("Postgres" / "PostgreSQL", "Jira" / "JIRA", "A/B testing" / "AB Testing"). */
const skillKey = (name: string) => {
  const base = baseSkillName(name);
  const t = termFor(base);
  return t ? `t:${normalise(t.name).trim()}` : normalise(base).replace(/\s+/g, "").replace(/s$/, "");
};

/**
 * Their verified skills with repeats merged and the most relevant first: the ones the target role and the job posts
 * ask for, then the ones the headline, About and experience use, then the rest in their own order. Nothing is added
 * and nothing is dropped except a repeat of a skill already in the list.
 */
export function orderSkills(skills: string[], ctx: { target?: string; jobPosts: string[]; headline?: string; about?: string; experience?: string }): string[] {
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const name of skills) {
    const k = skillKey(name);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    unique.push(name);
  }
  // Only what the person is aiming for reorders the list (the target role, the job posts); where those say nothing, the
  // order the rewrite gave stays, since that was chosen for the role as a whole.
  const relevance = (name: string) => (ctx.target && hasSkill(ctx.target, name) ? 6 : 0) + 3 * ctx.jobPosts.filter((p) => hasSkill(p, name)).length;
  return unique
    .map((name, i) => ({ name, i, r: relevance(name) }))
    .sort((a, b) => b.r - a.r || a.i - b.i)
    .map((x) => x.name);
}

export interface SkillPin {
  name: string;
  reason: string;
}

/** The first three skills with one honest line each on why they lead: what in the person's own material names them. */
export function skillPins(ordered: string[], ctx: { target?: string; jobPosts: string[]; headline?: string; about?: string; experience?: string }): SkillPin[] {
  const posts = ctx.jobPosts.filter((p) => p.trim());
  return ordered.slice(0, 3).map((name) => {
    const n = posts.filter((p) => hasSkill(p, name)).length;
    const why = [
      ctx.target && hasSkill(ctx.target, name) ? "named in your target role" : "",
      n > 0 ? `asked for in ${n} of ${plural(posts.length, "job post")}` : "",
      ctx.headline && hasSkill(ctx.headline, name) ? "in your headline" : "",
      ctx.about && hasSkill(ctx.about, name) ? "in your About" : "",
      ctx.experience && hasSkill(ctx.experience, name) ? "used in your experience" : "",
    ].filter(Boolean);
    return { name, reason: why.length ? why.slice(0, 2).join(" and ") : "one of your listed skills" };
  });
}

/** The rebuilt Skills section: the verified ones, then the ones to learn or add only if true. */
export function renderSkills(verified: string[], suggested: SkillLine[], pins: SkillPin[] = []): string {
  return [
    `### ${VERIFIED_HEADING}`,
    verified.length ? verified.map((s) => `- ${s}`).join("\n") : "- None found in the profile text you shared yet.",
    "",
    ...(pins.length ? [`### ${PIN_HEADING}`, ...pins.map((p, i) => `${i + 1}. **${p.name}** — ${p.reason}`), ""] : []),
    `### ${SUGGESTED_HEADING}`,
    suggested.length ? suggested.map((s) => `- ${s.name}${s.note ? ` — ${s.note}` : ""}`).join("\n") : "- Nothing to add for now.",
    "",
    "Add a skill from this second list to LinkedIn only once you have really used it or learned it.",
  ].join("\n");
}

/** "Next steps" and "Quick wins" with the real number of verified skills: "add all 15 skills" → "add your 4 verified skills". */
export function fixSkillCounts(md: string, verifiedCount: number): string {
  let out = md;
  for (const name of ["Next steps", "Quick wins"]) {
    const body = section(out, name);
    if (!body) continue;
    const fixed = body
      .split("\n")
      .map((l) =>
        l.replace(/\b(add|list|put)\s+(?:all\s+)?(?:of\s+)?(?:the\s+|your\s+|these\s+)?(?:top\s+)?\d+\s+(?:\w+\s+)?skills\b/gi, (_m, verb: string) => `${verb} your ${verifiedCount} verified skills`)
          .replace(/\ball\s+(?:the\s+)?\d+\s+skills\b/gi, `your ${verifiedCount} verified skills`),
      )
      .join("\n");
    out = replaceSection(out, name, fixed);
  }
  const steps = section(out, "Next steps");
  if (steps && verifiedCount > 0 && !/verified skills/i.test(steps)) {
    out = replaceSection(out, "Next steps", `${steps.trim()}\n- Add your ${verifiedCount} verified skill${verifiedCount === 1 ? "" : "s"} on LinkedIn: Profile → Skills → + (only the "Verified Skills" list).`);
  }
  return out;
}

// ─── Score ───

export interface ShownScore {
  total: number;
  parts: { label: string; value: number; max: number }[];
}

/** The "now" score of the original and the "after these changes" score of the draft: the same checker and the
 *  same inputs as "Check again" (LinkedInScore.tsx), so the two always agree. */
export function scoresFor(md: string, src: Pick<MakeoverSources, "profileText" | "jobPosts" | "target"> & { impactAnswers?: string[] }): { before: ProfileScore | null; after: ProfileScore } {
  const original = src.profileText.trim() ? src.profileText : undefined;
  return {
    before: original ? scoreOriginal(original, src.jobPosts, src.target ?? "") : null,
    after: scoreDraft(md, src.jobPosts, original, factsOf(src), src.target ?? "").score,
  };
}

/** The person's own impact answers as one text: facts the rewrite may use, as good as the profile. */
export const factsOf = (src: { impactAnswers?: string[] }) => (src.impactAnswers ?? []).filter((a) => a?.trim()).join("\n");

const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

/** The ## Profile Score section, written by code (the model is told not to write any score). */
export function renderScore(before: ProfileScore | null, after: ProfileScore): string {
  const head = before
    ? `**Profile Score: ${before.total} / 100** now → **${after.total} / 100** after these changes (${signed(after.total - before.total)} points)`
    : `**Profile Score: ${after.total} / 100** after these changes (your original profile came as pictures, so only the rewrite could be scored)`;
  const rows = after.areas.map((a, i) =>
    before
      ? `| ${a.label} | ${before.areas[i].value} / 25 | ${a.value} / 25 | ${before.areas[i].notes.join("; ")} |`
      : `| ${a.label} | ${a.value} / 25 | ${a.notes.join("; ")} |`,
  );
  return [
    head,
    "",
    "Worked out by the app's profile checker from the text you shared, the same checker as **Check again**: headline, About, experience, and skills and keywords, 25 points each.",
    "",
    before ? "| Area | Now | After these changes | What the checker saw now |" : "| Area | After these changes | What the checker saw |",
    before ? "|---|---|---|---|" : "|---|---|---|",
    ...rows,
  ].join("\n");
}

/** The numbers a finished report shows, read back from its Profile Score section (for the score card and Check again). */
export function readShownScores(md: string): { before?: ShownScore; after?: ShownScore } {
  const body = section(md.replace(/\r\n?/g, "\n"), "Profile Score");
  const now = body.match(/Profile Score:\s*\**\s*(\d{1,3})\s*\/\s*100\**\s*now\b/i);
  const aft = body.match(/(\d{1,3})\s*\/\s*100\**\s*after these changes/i);
  const rows = [...body.matchAll(/^\|\s*([^|]+?)\s*\|\s*(\d{1,2})\s*\/\s*25\s*\|(?:\s*(\d{1,2})\s*\/\s*25\s*\|)?/gm)].filter((r) => !/^area$/i.test(r[1]));
  const two = rows.some((r) => r[3] !== undefined);
  const parts = (col: 2 | 3) => rows.map((r) => ({ label: r[1], value: Number(r[col]), max: 25 }));
  return {
    before: now ? { total: Number(now[1]), parts: two ? parts(2) : [] } : undefined,
    after: aft ? { total: Number(aft[1]), parts: two ? parts(3) : parts(2) } : undefined,
  };
}

/** Writes the score section (adding it after the title when the model left it out) and corrects any other
 *  "NN/100" the model wrote: to the after-score where the sentence looks ahead ("to reach 88/100"), else the now-score. */
export function injectScore(md: string, before: ProfileScore | null, after: ProfileScore): string {
  const body = renderScore(before, after);
  let out: string;
  if (/^##\s+\**Profile Score/im.test(md)) out = replaceSection(md, "Profile Score", body);
  else {
    const lines = md.split("\n");
    const title = lines.findIndex((l) => /^#\s/.test(l));
    lines.splice(title + 1, 0, "", "## Profile Score", body, "");
    out = lines.join("\n").replace(/\n{3,}/g, "\n\n");
  }
  // A score the model wrote elsewhere: only in the title area, Quick wins and Next steps, and only on a line about
  // the score or profile, so a real number in a post idea ("scored 92/100") is never touched.
  let where = "top";
  return out
    .split("\n")
    .map((l) => {
      if (/^##\s/.test(l)) where = l.replace(/^##\s+\**/, "").toLowerCase();
      const inScope = where === "top" || where.startsWith("quick wins") || where.startsWith("next steps");
      if (!inScope || /^#/.test(l) || !/\b(score|scores|scored|profile|checker)\b/i.test(l)) return l;
      return l.replace(/\b(\d{1,3})(\s*(?:\/|out of)\s*100)\b/gi, (_m, _n, rest: string) =>
        `${/\b(to|reach|reaches|after|could|would|will|boost|raise|increase|up|become|get|gets)\b/i.test(l) ? after.total : before?.total ?? after.total}${rest}`,
      );
    })
    .join("\n");
}

// ─── Fact-check pass ───

type Part = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };
export type FcMessage = { role: "system" | "user" | "assistant"; content: string | Part[] };
export interface FactCheckDeps {
  chat: (messages: FcMessage[], opts: { model?: string; maxTokens?: number; temperature?: number }) => Promise<string>;
  model?: string;
  /** Longest the pass may take before the first draft is kept (default 40 s). */
  timeoutMs?: number;
  /** Screenshots of the profile, when that is how it came. */
  images?: string[];
}

const DRAFT_PARTS = [
  { heading: "Headlines (5)", start: "Headlines" },
  { heading: "About section", start: "About section" },
  { heading: "Experience rewrites", start: "Experience rewrites" },
];

export const FACT_CHECK_SYSTEM = `You are a strict fact-checker and proofreader for a LinkedIn profile rewrite. You check a draft against the person's own words and fix it. You never add anything.`;

/** The second pass: only the person's own text, their answers and the dates, then the three draft sections. */
export function factCheckMessages(md: string, src: MakeoverSources, images: string[] = []): FcMessage[] {
  const draft = DRAFT_PARTS.map((p) => `## ${p.heading}\n${section(md, p.start).trim()}`).join("\n\n");
  const answers = src.impactAnswers.map((a, i) => (a.trim() ? `${IMPACT_LABELS[i] ?? "Answer"}: ${a.trim()}` : "")).filter(Boolean);
  const text = [
    dateFacts(src.profileText, src.today),
    "SOURCE — the only facts you may use:",
    src.profileText.trim() ? `=== THEIR PROFILE, AS THEY GAVE IT ===\n${src.profileText.trim().slice(0, 60_000)}` : "",
    images.length ? `=== THEIR PROFILE IS ALSO IN ${images.length} ATTACHED SCREENSHOT(S) ===` : "",
    answers.length ? `=== THEIR OWN ANSWERS ===\n${answers.join("\n")}` : "",
    "=== END OF SOURCE ===",
    `DRAFT TO CHECK:\n${draft}`,
    [
      "Fix the draft, then return it:",
      '1. Delete every claim, metric, number, tool, technology, duty, deliverable or outcome the SOURCE does not directly state. Delete only those words: keep the rest of the rewrite, and never put their original wording back in place of a rewritten line. Do not replace a deleted claim with something else. Example: if the source only says "Wrote unit tests", keep that bullet about writing unit tests and remove additions such as "integration test suites", "fixing critical bugs in old code" or "zero-regression deployments". [add number] and [add detail] gaps may stay; where THEIR OWN ANSWERS give that number, use it instead of the gap.',
      "Keep five different headline options in their five different angles (each 150 to 215 characters), none a copy of their current headline (their headline with \"and\" turned into \"&\" is a copy). Never shorten a rewritten headline back to their original. Keep every experience bullet as rewritten (verb, structure and [add number] / [add result] gaps), the oldest role included: delete only the words the source does not support.",
      "2. Make every duration match the role's dates and today's date (use the role durations above). Remove or fix any that contradict them.",
      "3. Fix spelling and grammar mistakes (for example \"Authore\" → \"Authored\", \"reducing failed payouts down 18%\" → \"reducing failed payouts by 18%\"). Keep every result with the bullet it belongs to: if the source gives a result for one duty (the risk team cutting failed payouts by 18%), never attach it to another (a launch) or to vague \"cross-functional collaboration\". Delete empty praise words (high-impact, scalable, robust, seamless) and a phrase said twice in one bullet.",
      "4. Keep everything the source supports: same meaning, voice, headings, list format, the same roles in the same order (one ### per role), and five headline options of at most 220 characters each. Keep the About section within 2,600 characters.",
      '5. Return ONLY these three sections, starting with "## Headlines (5)", then "## About section", then "## Experience rewrites". No notes, no preamble, nothing after.',
    ].join("\n"),
  ]
    .filter(Boolean)
    .join("\n\n");
  return [
    { role: "system", content: FACT_CHECK_SYSTEM },
    { role: "user", content: images.length ? [{ type: "text", text }, ...images.map((url) => ({ type: "image_url" as const, image_url: { url } }))] : text },
  ];
}

const roleCount = (s: string) => (s.match(/^###\s/gm) ?? []).length;

/** The checked sections put back into the result, each only when it came back well-formed (the headlines still a
 *  list, the same number of roles); anything missing or broken keeps the first draft's version. With the sources, a
 *  checked headline or bullet that is only their original wording again (or a repeat) gives way to the draft's
 *  version of it, when that version adds no tool, number or claim of its own. */
export function spliceFactChecked(md: string, reply: string, src?: MakeoverSources): { md: string; replaced: string[] } {
  let out = md;
  const replaced: string[] = [];
  for (const p of DRAFT_PARTS) {
    const was = section(md, p.start).trim();
    let now = section(reply.replace(/\r\n?/g, "\n"), p.start).trim();
    if (!was || !now) continue;
    if (p.start === "Headlines" && !/^\s*(?:[-*•]|\d+[.)])\s+\S/m.test(now)) continue;
    if (p.start === "Experience rewrites" && roleCount(now) !== roleCount(was)) continue;
    if (now.length < was.length * 0.3) continue;
    if (src && p.start === "Headlines") now = keepRewrittenHeadlines(was, now, src);
    if (src && p.start === "Experience rewrites") now = keepRewrittenBullets(was, now, src);
    out = replaceSection(out, p.start, now);
    replaced.push(p.heading);
  }
  return { md: out, replaced };
}

/** The promise's value, or null if it fails or takes longer than `ms` (the timer is always cleared). */
function within<T>(p: Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), ms);
  });
  return Promise.race([p.catch(() => null), late]).finally(() => clearTimeout(timer));
}

export interface Finalised {
  md: string;
  /** Sections the fact-check pass replaced (empty when it was skipped, failed or timed out). */
  factChecked: string[];
  /** False when there was no text to check the skills against (a profile given only as pictures). */
  skillsChecked: boolean;
  verifiedSkills: string[];
  suggestedSkills: SkillLine[];
  before: ProfileScore | null;
  after: ProfileScore;
  /** "none": no job, internship, freelance or contract work in the profile (no Experience section; Projects rewritten). */
  experienceMode: ExperienceMode;
  /** Their projects rewritten, in their order (the report's "## Projects rewrites"). Empty when the profile lists none. */
  projects: ProjectRewrite[];
  /** "none" mode only: 2–3 lines on how to get experience (the report's "## Build experience"). */
  noExperienceAdvice: string[];
  /** Typos, claims without proof and missing basics to fix on LinkedIn itself (the report's "## Fix on LinkedIn"). */
  profileIssues: ProfileIssue[];
  /** Things the checks could not fix, e.g. "About barely changed". */
  warnings: string[];
}

// ─── A profile with no work experience ───

export const NO_EXPERIENCE_NOTE = "_Add your work experience to get this section._";
/** Wording that claims a work history the profile doesn't give. */
const CAREER =
  /\b(?:throughout my career|over the (?:past |last )?(?:few )?(?:years?|decade)|in my career|my career|career spanning|years of (?:experience|work)|\d+\+?\s*(?:years?|yrs)|i have worked|i['’]ve worked|worked (?:on|with|at|as|for)|my experience|experienced in|track record|proven|seasoned|extensive|i have (?:built|designed|led|delivered|developed|managed|shipped|created))\b/i;
/** The same without project work ("I have built", "worked on"): what a student with projects may say. */
const CAREER_WITH_PROJECTS =
  /\b(?:throughout my career|over the (?:past |last )?(?:few )?(?:years?|decade)|in my career|my career|career spanning|years of (?:experience|work)|\d+\+?\s*(?:years?|yrs)|worked (?:at|as|for)|my experience|experienced in|track record|proven|seasoned|extensive)\b/i;
const GAPS = /\[add [^\]\n]*\]/gi;
/** Any ## heading for work history, however the model named it. */
const EXPERIENCE_SECTION = "(?:work |professional |relevant )?experience";
const EXPERIENCE_H2 = new RegExp(`^##\\s+\\**${EXPERIENCE_SECTION}`, "im");
const numbersIn = (s: string) => (s.replace(GAPS, "").match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => n.replace(/,/g, ""));

/** A sentence about what they want next ("I am looking for junior backend roles where I can keep improving"). */
const AIM = /\b(?:look(?:ing)? for|target(?:ing)?|aim(?:ing)? (?:for|to)|seek(?:ing)?|open to|hop(?:e|ing) to|want(?:ing)? to|would like to|interested in|excited to (?:join|work)|eager to|keen to|ready (?:for|to)|pursuing|my (?:next|goal)|goal is)\b/i;
/** Work already done, claimed inside such a sentence ("…after I scaled services to millions"). */
const DONE = /\b(?:built|led|wrote|ran|drove|grew|won|made|launched|shipped|(?!(?:interested|excited|motivated|focused|dedicated|based|speed|indeed|succeed|exceed|related|advanced|paced|skilled|experienced|distributed|automated|embedded|applied|structured)\b)[a-z]{3,}ed)\b/i;

/** An aim is not a claim: it may use its own words and name the target role they typed. It still may not claim work
 *  done or a work history, or name a tool or a number that neither their profile nor that target has. */
function honestAim(raw: string, facts: string, target: string, career: RegExp): boolean {
  const text = raw.replace(GAPS, " ").replace(/\s+/g, " ").trim();
  if (!AIM.test(text) || career.test(text) || DONE.test(text)) return false;
  const known = [facts, target].join("\n");
  return termsIn(text).every((name) => hasSkill(known, name)) && numbersIn(text).every((n) => numbersIn(known).includes(n));
}

/** Whether a sentence or headline says only what their own words say: no work history, no duties done, no tool and no
 *  number they didn't give. */
function grounded(raw: string, facts: string, career: RegExp = CAREER): boolean {
  // A "[add …]" gap is a prompt for them, not a claim: it is never checked.
  const text = raw.replace(GAPS, " ").replace(/\s+/g, " ").trim();
  if (career.test(text)) return false;
  // Work done, or a result delivered, only when their own words say so (an impact answer such as "Led the UPI
  // AutoPay launch" may be used): most of the sentence's content words must be theirs.
  const claims = isWorkSentence(text.replace(GAPS, "x")) || /\b(?:building|scaling|shipping|delivering|driving|growing|launching|helping|cutting|reducing|increasing|improving)\b/i.test(text);
  if (claims && ownShare(text, facts) < 0.6) return false;
  if (termsIn(text).some((name) => !hasSkill(facts, name))) return false;
  const known = new Set(numbersIn(facts));
  return numbersIn(text).every((n) => known.has(n));
}

const FILLER = /^(?:with|that|this|from|have|your|their|about|into|across|over|more|than|work|working|also|using|while|where|which|them|they|were|been|being|each|every|other|some|such|very|well)$/;
/** A rough word stem, so "launched" matches "launch" and "merchants" matches "merchant". */
const stem = (w: string) => (w.length > 5 ? w.replace(/(?:ing|ed|es|s)$/, "") : w);
const contentWords = (text: string) =>
  normalise(text.replace(GAPS, " "))
    .trim()
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !FILLER.test(w));

/** The share of a text's content words (4+ letters, not filler) that are in their own words. */
function ownShare(text: string, facts: string): number {
  const known = new Set(normalise(facts).split(/\s+/).filter(Boolean).map(stem));
  const words = contentWords(text);
  return words.length ? words.filter((w) => known.has(stem(w))).length / words.length : 1;
}

const listOf = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

// ─── Rewrites that stay rewrites, and only their facts ───

/** Everything they said: the profile, their impact answers (never an instruction hidden in them). */
const factsText = (src: MakeoverSources) => withoutInstructions([src.profileText, ...src.impactAnswers].filter((x) => x?.trim()).join("\n"));
/** A line reduced for comparing: no gaps, marks or case. */
const lineKey = (s: string) => normalise(s.replace(GAPS, " ").replace(/\*\*|__|`/g, "")).replace(/\s+/g, " ").trim();
const BULLET_LINE = /^(\s*)([-*•]|\d+[.)])\s+(.*)$/;

/** Their own lines and sentences, as keys: a "rewrite" equal to one of these is their original wording. */
function ownLineKeys(profileText: string): Set<string> {
  const keys = new Set<string>();
  for (const line of profileText.replace(/\r\n?/g, "\n").split("\n")) {
    const l = line.replace(/^\s*(?:[-*•▪●◦]|\d+[.)])\s+/, "").trim();
    if (!l) continue;
    keys.add(lineKey(l));
    for (const sentence of sentencesIn(l)) keys.add(lineKey(sentence));
  }
  keys.delete("");
  return keys;
}

/** A tool, technology or number that is not in their own words. A skill their words show in other words ("SQL
 *  dashboards on onboarding drop-offs" → funnel analysis) is theirs to name, as the job match counts it. */
function addsTermOrNumber(text: string, facts: string): boolean {
  const t = text.replace(GAPS, " ");
  const factsNorm = normalise(facts);
  const theirs = (name: string) => hasSkill(facts, name, factsNorm) || shownInOtherWords(termFor(name)?.forms[0] ?? "", factsNorm);
  if (termsIn(t).some((name) => !theirs(name))) return true;
  const known = new Set(numbersIn(facts));
  return numbersIn(t).some((n) => !known.has(n));
}

/** Verbs and joining words a rewrite may use freely: they change how a fact is said, not what it says. */
const REWRITE_WORDS = new Set(
  ("spearheaded drove driving owned owning delivered delivering enabled enabling ensured ensuring partnered partnering " +
    "collaborated collaborating coordinated coordinating managed managing oversaw steered championed executed facilitated " +
    "supported worked working across cross functional teams team together closely regular regularly weekly daily").split(" "),
);

/** An experience bullet that says only what they said: no tool or number they didn't give, and no more than two
 *  words of its own unless most of it is theirs. "[add number]% improvement in API response time" (for "Built an
 *  invoice API in Go") and "Wrote unit tests and built integration test suites for zero-regression deployments" (for
 *  "Wrote unit tests") are not; "Spearheaded the UPI AutoPay launch for subscription merchants" is. */
export function bulletGrounded(bullet: string, facts: string): boolean {
  if (addsTermOrNumber(bullet, facts)) return false;
  const known = new Set(normalise(facts).split(/\s+/).filter(Boolean).map(stem));
  const fresh = contentWords(bullet).filter((w) => !known.has(stem(w)) && !REWRITE_WORDS.has(w));
  return fresh.length <= 2 || ownShare(bullet, facts) >= 0.6;
}

/** A headline that adds no tool or number of its own (their target role may be named, as an aim). */
const headlineSafe = (h: string, src: MakeoverSources) => !addsTermOrNumber(h, [factsText(src), src.target ?? ""].join("\n"));

/** The headline options worth keeping: not their current headline (or that with a symbol swapped) or another line of
 *  theirs, not a repeat, within LinkedIn's limit. */
export function distinctHeadlines(list: string[], src: MakeoverSources): string[] {
  const own = ownLineKeys(src.profileText);
  const current = parseOriginalProfile(src.profileText)?.headline;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const h of list) {
    const k = lineKey(h);
    // Their current headline with "and" turned into "&" is not a new headline.
    if (!k || own.has(k) || seen.has(k) || Array.from(h).length > LIMITS.headline || (current && isNearCopy(h, current))) continue;
    seen.add(k);
    out.push(h);
  }
  return out;
}

/** Per option: the fact-checked headline, unless it is their original wording or a repeat; then the draft's. */
function keepRewrittenHeadlines(draft: string, checked: string, src: MakeoverSources): string {
  const was = items(draft);
  const now = items(checked);
  const list: string[] = [];
  for (let i = 0; i < Math.max(was.length, now.length); i++) {
    const options = [now[i], was[i] && headlineSafe(was[i], src) ? was[i] : undefined].filter((h): h is string => !!h);
    const pick = options.find((h) => distinctHeadlines([...list, h], src).length === list.length + 1);
    if (pick) list.push(pick);
  }
  return list.length ? list.map((h, i) => `${i + 1}. ${h}`).join("\n") : checked;
}

/** Per bullet: the fact-checked bullet, unless it is only their original wording while the draft's rewrite of it is
 *  grounded; then the draft's. Only when both have the same bullets per role. */
function keepRewrittenBullets(draft: string, checked: string, src: MakeoverSources): string {
  const own = ownLineKeys(src.profileText);
  const facts = factsText(src);
  const roles = (t: string) => t.split(/^(?=###\s)/m);
  const bulletsOf = (t: string) => t.split("\n").filter((l) => BULLET_LINE.test(l));
  const was = roles(draft);
  const now = roles(checked);
  if (was.length !== now.length) return checked;
  return now
    .map((part, r) => {
      const a = bulletsOf(was[r]);
      const b = bulletsOf(part);
      if (a.length !== b.length) return part;
      let k = -1;
      return part
        .split("\n")
        .map((line) => {
          if (!BULLET_LINE.test(line)) return line;
          k++;
          const mine = line.match(BULLET_LINE)![3];
          const theirs = a[k].match(BULLET_LINE)![3];
          return own.has(lineKey(mine)) && lineKey(theirs) !== lineKey(mine) && bulletGrounded(theirs, facts) ? a[k] : line;
        })
        .join("\n");
    })
    .join("");
}

/**
 * Experience bullets that only say what they said. A bullet with a tool or number they never gave, or mostly words
 * of its own ("[add number] features added to the core backend architecture"), is removed. A role left with no
 * bullets gets its original ones back (or one gap to fill).
 */
export function groundExperience(md: string, src: MakeoverSources): string {
  const exp = section(md, "Experience rewrites");
  if (!exp.trim()) return md;
  const facts = factsText(src);
  const original = parseOriginalProfile(src.profileText)?.roles ?? [];
  const parts = exp.split(/^(?=###\s)/m);
  const roleParts = parts.filter((p) => /^###\s/.test(p));
  const pairs = matchRoles(
    roleParts.map((p) => ({ heading: p.split("\n")[0].replace(/^###\s+/, "").replace(/\*\*/g, "").trim(), text: p })),
    original,
  );
  let r = -1;
  let changed = false;
  const fixed = parts.map((part) => {
    if (!/^###\s/.test(part)) {
      // Bullets with no role heading above them are checked against everything they gave.
      const lines = part.split("\n");
      const own = lines.filter((l) => bulletGrounded(l.match(BULLET_LINE)?.[3] ?? "", facts));
      if (own.length === lines.length) return part;
      changed = true;
      return own.join("\n");
    }
    r++;
    const lines = part.split("\n");
    const had = lines.filter((l) => BULLET_LINE.test(l)).length;
    const orig = pairs[r] >= 0 ? original[pairs[r]] : undefined;
    const back = orig ? originalBullets(orig.text) : [];
    const covers = (text: string, own: string) => {
      const words = new Set(contentWords(text).map(stem));
      const ownWords = contentWords(own).map(stem);
      return ownWords.length > 0 && ownWords.filter((w) => words.has(w)).length / ownWords.length >= 0.6;
    };
    const used = new Set<string>();
    const kept = lines.flatMap((l) => {
      const m = l.match(BULLET_LINE);
      if (!m || bulletGrounded(m[3], facts)) return [l];
      // An invented addition to one of their own bullets ("Wrote unit tests and built integration test suites…")
      // goes back to that bullet as they wrote it, unless another bullet already says it.
      const own = back.find((b) => !used.has(b) && covers(m[3], b) && !lines.some((x) => x !== l && BULLET_LINE.test(x) && covers(x, b)));
      if (!own) return [];
      used.add(own);
      return [`${m[1]}${m[2]} ${own}`];
    });
    if (kept.length === lines.length && kept.every((l, i) => l === lines[i])) return part;
    changed = true;
    if (!had || kept.some((l) => BULLET_LINE.test(l))) return kept.join("\n");
    const head = kept.filter((l) => l.trim());
    return `${[...head, ...(back.length ? back.map((b) => `- ${b}`) : ["- [add what you did in this role]"])].join("\n")}\n\n`;
  });
  return changed ? replaceSection(md, "Experience rewrites", fixed.join("")) : md;
}

/** A role's own bullets or sentences, without its title and dates lines. */
function originalBullets(text: string): string[] {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const bullets = lines.filter((l) => /^(?:[-*•▪●◦]|\d+[.)])\s+/.test(l)).map((l) => l.replace(/^(?:[-*•▪●◦]|\d+[.)])\s+/, ""));
  if (bullets.length) return bullets;
  const body = lines.map((l, i) => (i === 0 || /\b(19|20)\d{2}\b/.test(l) ? afterDates(l) : l)).filter(Boolean);
  return sentencesIn(body.join(" ")).map((x) => x.trim()).filter((x) => x.split(/\s+/).length >= 3);
}

// ─── Older roles: stronger verbs, same facts ───

/** Weak openers with a stronger word that says exactly the same thing, only for the phrases where that holds. */
const VERB_UPGRADES: [RegExp, string][] = [
  [/^worked (?:closely )?with (?=(?:the|our|a|an|cross[- ]functional)\s[^.]*\b(?:teams?|squads?|stakeholders?|partners?|departments?|groups?|engineers|designers|managers)\b)/i, "Partnered with "],
  [/^wrote (?=(?:the |a |an |our )?(?:\w+ )?(?:documents?|documentation|reports?|specs?|specifications?|requirements?|guides?|proposals?|articles?|policies|briefs?)\b)/i, "Authored "],
];

/** A bullet the rewrite left in their own words, opened with a stronger verb where one says the same thing
 *  ("Worked with the risk team to…" → "Partnered with the risk team to…"). Rewritten bullets are never touched. */
export function upgradeUnchangedBullets(md: string, src: MakeoverSources): string {
  const exp = section(md, "Experience rewrites");
  if (!exp.trim()) return md;
  const own = ownLineKeys(src.profileText);
  const fixed = exp
    .split("\n")
    .map((line) => {
      const m = line.match(BULLET_LINE);
      if (!m || !own.has(lineKey(m[3]))) return line;
      for (const [re, to] of VERB_UPGRADES) if (re.test(m[3])) return `${m[1]}${m[2]} ${m[3].replace(re, to)}`;
      return line;
    })
    .join("\n");
  return fixed === exp ? md : replaceSection(md, "Experience rewrites", fixed);
}

// ─── Their numbers in place of [add number] ───

const NUM_GAP = /\[add (?:a |the )?(?:number|metric|count|figure|amount|percentage|percent|%)[^\]\n]*\](\s?%)?/gi;
interface FactNumber {
  value: string;
  pct: boolean;
  /** What the number counts: the last word of the phrase right after it ("1,200 subscription merchants" → merchant,
   *  "2 engineering squads (14 people)" → squad). */
  noun: string;
  /** Stems of every word in its clause. */
  around: Set<string>;
}

/** Singular, lower case: "Merchants" → "merchant". Only plurals, so "engineers" never matches "engineering". */
const singular = (w: string) => {
  const l = w.toLowerCase();
  if (l.endsWith("ies")) return `${l.slice(0, -3)}y`;
  return l.endsWith("s") && !l.endsWith("ss") ? l.slice(0, -1) : l;
};
/** The words of the noun phrase at the start of a text, up to a bracket, punctuation, a joining word or a verb that
 *  starts a new clause ("SQL dashboards tracking merchant drop-offs" counts dashboards, not merchants). */
const nounPhrase = (text: string) => {
  const out: string[] = [];
  for (const w of text.trim().split(/\s+/).slice(0, 4)) {
    const word = w.replace(/^[^A-Za-z]+/, "");
    if (!word || /^(?:in|on|at|for|of|to|by|after|before|with|from|and|or|over|across|per|a|an|the|that|which|who|where)$/i.test(word)) break;
    if (out.length && /^[a-z]+(?:ing|ed)$/.test(word)) break;
    const clean = word.replace(/[^A-Za-z-].*$/, "");
    if (clean) out.push(singular(clean));
    if (clean !== word) break;
  }
  return out;
};

function factNumbers(facts: string): FactNumber[] {
  const out: FactNumber[] = [];
  for (const clause of facts.split(/[\n;]+/)) {
    const around = new Set(contentWords(clause).map(stem));
    for (const m of clause.matchAll(/(\d[\d,]*(?:\.\d+)?)\s?(%|percent\b)?/g)) {
      if (/^(19|20)\d{2}$/.test(m[1])) continue;
      const phrase = nounPhrase(clause.slice((m.index ?? 0) + m[0].length));
      out.push({ value: m[1], pct: !!m[2], noun: phrase[phrase.length - 1] ?? "", around });
    }
  }
  return out;
}

/**
 * "[add number] subscription merchants" → "1,200 subscription merchants" and "by [add number]%" → "by 18%", when their
 * own answers or profile give that number for the same thing. A gap is filled only when exactly one of their numbers
 * fits it; otherwise it stays for them to fill.
 */
export function fillKnownNumbers(text: string, facts: string): string {
  const nums = factNumbers(facts);
  if (!nums.length) return text;
  return text.replace(NUM_GAP, (gap: string, pctMark: string | undefined, offset: number, whole: string) => {
    const tail = whole.slice(offset + gap.length);
    const pct = !!pctMark || /%|percent/i.test(gap) || /^\s?(?:%|percent\b)/i.test(tail);
    const rest = tail.replace(/^\s?(?:%|percent\b)/i, "");
    // A count fills only a gap followed by the same thing it counts ("[add number] subscription merchants");
    // a percentage, one whose sentence talks about the same thing as theirs (failed, merchant, payouts).
    const counted = nounPhrase(rest);
    const next = contentWords(rest.split(/\s+/).slice(0, 4).join(" ")).map(stem);
    const before = contentWords(whole.slice(Math.max(0, offset - 80), offset).split(/\s+/).slice(-6).join(" ")).map(stem);
    const scored = nums
      .filter((n) => n.pct === pct)
      .map((n) => ({
        n,
        score: pct ? [...next, ...before].filter((w) => n.around.has(w)).length : n.noun && counted.includes(n.noun) ? 1 : 0,
      }))
      .filter((x) => x.score >= (pct ? 2 : 1))
      .sort((a, b) => b.score - a.score);
    if (!scored.length) return gap;
    const best = scored.filter((x) => x.score === scored[0].score).map((x) => x.n.value);
    if (new Set(best).size !== 1) return gap;
    const v = best[0];
    return pct && (pctMark || !/^\s?percent\b/i.test(tail)) ? `${v}%` : v;
  });
}

/** Their numbers put into the headlines, About and experience bullets. */
function fillSections(md: string, facts: string): string {
  let out = md;
  for (const name of ["Headlines", "About section", "Experience rewrites"]) {
    const body = section(out, name);
    if (!body.trim()) continue;
    const filled = fillKnownNumbers(body, facts);
    if (filled !== body) out = replaceSection(out, name, filled);
  }
  return out;
}

// ─── Five different headlines, always ───

const firstClause = (s: string) => s.split(/[;\n]/)[0].replace(/[.\s]+$/, "").trim();

/** Headline options made only from their title, employer, skills, answers and target, for when the model's own
 *  options are too few (or all their current headline again). */
export function headlineFallbacks(src: MakeoverSources): string[] {
  const p = parseOriginalProfile(src.profileText);
  const role = (p?.roles[0]?.heading ?? "").split(" · ")[0].replace(/\(.*?\)/g, "").replace(/:.*$/, "").trim();
  const [roleTitle, roleCompany] = role.split(/\s+at\s+|\s*,\s*|\s+[-–—|]\s+/);
  // Their own words with the typos the report flags already corrected, and no bracket cut in half ("Backend Engineer
  // (Python | FastAPI)" is the title "Backend Engineer").
  const fixes = typoMap(src);
  const headTitle = fixTypos((p?.headline ?? "").replace(/\s*\([^()]*\)/g, ""), fixes).split(/\s+at\s+|\s*\|\s*|\s*,\s*/)[0].trim();
  const title = (roleTitle || headTitle || "").trim();
  const company = roleTitle ? (roleCompany ?? "").trim() : ((p?.headline ?? "").match(/\s+at\s+([^|,]+)/)?.[1] ?? "").trim();
  const skills = skillUnion([], { profileText: src.profileText, jobPosts: src.jobPosts }).slice(0, 4);
  const more = skillUnion([], { profileText: src.profileText, jobPosts: src.jobPosts }).slice(4, 8);
  const projects = parseProjects(src.profileText).slice(0, 2).map((x) => x.name);
  const [built, scale, result] = src.impactAnswers.map((a) => firstClause(a ?? ""));
  const target = firstClause(src.target ?? "");
  const at = company ? ` at ${company}` : "";
  const join = (...parts: string[]) => (parts.every(Boolean) ? parts.join(" | ") : "");
  return [
    join(`${title}${at}`, skills.slice(0, 3).join(", ")),
    join(title, built),
    join(title, result),
    join(`${title}${at}`, scale),
    join(title, skills.join(" · ")),
    join(`${title}${at}`, target && `Open to ${target}`),
    title && skills.length ? `${title} working with ${listOf(skills.slice(0, 3))}` : "",
    join(skills.slice(0, 3).join(", "), title),
    title && skills.length ? `${title} (${skills.slice(0, 2).join(", ")})` : "",
    projects.length ? join(title, `Projects: ${listOf(projects)}`) : "",
    join(title, more.join(", ")),
  ].filter((h) => h && Array.from(h).length <= LIMITS.headline);
}

/** Exactly five different headline options that are not their current headline: the model's, then ones made from
 *  their own facts. Unchanged when the list is already right. */
export function ensureHeadlines(md: string, src: MakeoverSources): string {
  const body = section(md, "Headlines");
  // The heading with nothing left under it (every option made a claim they can't) still gets five of their own.
  if (!/^##\s+\**Headlines/im.test(md) || !src.profileText.trim()) return md;
  const now = items(body);
  const good = distinctHeadlines(now, src);
  const list = distinctHeadlines([...good, ...headlineFallbacks(src)], src).slice(0, 5);
  if (good.length >= 5 && now.length === 5 && good.every((h, i) => h === now[i])) return md;
  if (!list.length) return md;
  return replaceSection(md, "Headlines", list.map((h, i) => `${i + 1}. ${h}`).join("\n"));
}

/**
 * Enforced in code for a profile with no work experience: Experience holds only a note; the About keeps only sentences
 * grounded in their own words, with at most two "[add …]" gaps, or else is written from their own title and skills;
 * headline options that claim results, tools or numbers they never gave are dropped (a title-and-skills headline
 * stands in if none is left).
 */
export function groundWithoutExperience(md: string, src: MakeoverSources): string {
  const facts = factsText(src);
  const p = parseOriginalProfile(src.profileText);
  const fixes = typoMap(src);
  const title = fixTypos(p?.headline?.trim() ?? "", fixes);
  const skills = (p?.skills ?? []).map((s) => fixTypos(s, fixes));
  // Projects are their work: "I built a RAG system" is a fact of theirs, though "worked at" or "years of" never is.
  const hasProjects = parseProjects(src.profileText).length > 0;
  const career = hasProjects ? CAREER_WITH_PROJECTS : CAREER;
  // Whatever the model called it ("Experience rewrites", "Experience", "Work Experience"…), no experience section
  // survives (never a degree or a project written up as a job). With projects, those are rewritten instead
  // (groundProjects) and nothing stands in its place; without, one note does.
  let out = md;
  for (let i = 0; i < 10 && EXPERIENCE_H2.test(out); i++) out = removeSection(out, EXPERIENCE_SECTION);
  if (!hasProjects) out = insertSectionBefore(out, ["Build experience", "Skills", "Featured section ideas", "First 10 posts", "Quick Visual Checks", "Next steps"], "Experience rewrites", NO_EXPERIENCE_NOTE);

  // About: their own facts only, at most two gaps. Its lines, paragraphs and list marks stay as written; only the
  // sentences that claim what they never gave go. Sentences end at ". " so "Next.js" and "Node.js" stay whole.
  const about = section(out, "About section").trim();
  let gaps = 0;
  const keep = (s: string) => {
    if (!s || !(grounded(s, facts, career) || honestAim(s, facts, src.target ?? "", career))) return false;
    const n = (s.match(GAPS) ?? []).length;
    if (gaps + n > 2) return false;
    gaps += n;
    return true;
  };
  // "What I have built:" heads a list: it claims nothing itself, and stays while a line of its list does.
  const leadIn = (line: string) => /^[^.!?:]{3,60}:$/.test(line.trim()) && !career.test(line) && !termsIn(line).length && !numbersIn(line).length;
  const lines = about.split("\n").map((line) => {
    if (!line.trim()) return "";
    if (leadIn(line)) return line.trim();
    const mark = line.match(/^\s*(?:[-*•]|\d+[.)])\s+/)?.[0] ?? "";
    const kept = line.slice(mark.length).split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(keep);
    return kept.length ? `${mark}${kept.join(" ")}` : null;
  });
  const left = lines.filter((l): l is string => l !== null);
  const kept = left.filter((l, i) => !leadIn(l) || /^\s*(?:[-*•]|\d+[.)])\s/.test(left.slice(i + 1).find((x) => x.trim()) ?? "")).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  const fallback = [
    title ? `I'm a ${title.replace(/^(?:a|an)\s+/i, "")}${skills.length ? ` working with ${listOf(skills)}` : ""}.` : skills.length ? `I work with ${listOf(skills)}.` : "",
    "[add one thing you have built or worked on]",
  ]
    .filter(Boolean)
    .join(" ");
  if (/^##\s+\**About section/im.test(out)) out = replaceSection(out, "About section", kept || fallback);

  // Headlines: drop the ones that claim what they never said.
  const heads = items(section(out, "Headlines"));
  if (heads.length) {
    const ok = heads.filter((h) => grounded(h, facts, career));
    const fallbackHead = [title, skills.slice(0, 3).join(", ")].filter(Boolean).join(" | ");
    const list = ok.length ? ok : fallbackHead ? [fallbackHead] : heads.slice(0, 1);
    out = replaceSection(out, "Headlines", list.map((h, i) => `${i + 1}. ${h}`).join("\n"));
  }
  return out;
}

/** Sentences of work under a ### role, as bullets ("I led 5 developers. I cut costs." → two bullets), and nothing above the
 *  first role. Titles, dates and notes stay as they are. */
export function bulletProse(md: string): string {
  const body = section(md, "Experience rewrites");
  if (!body.trim()) return md;
  const lines = body.split("\n");
  // With no role headings at all, every sentence is checked where it stands.
  const first = Math.max(0, lines.findIndex((l) => /^###\s/.test(l)));
  const out = [
    ...lines.slice(0, first).filter((l) => !isWorkSentence(l)),
    ...lines.slice(first).flatMap((l) => (l.trim() && !/^\s*(?:#|[-*•]\s|\d+[.)]\s|_|\[|>|\|)/.test(l) && !/\b(?:19|20)\d{2}\b.*[-–—]/.test(l) && isWorkSentence(l) ? sentencesIn(l).map((x) => `- ${x.trim().replace(/^I\s+(?=[a-z])/, "").replace(/^[a-z]/, (c) => c.toUpperCase()).replace(/\.$/, "")}`) : [l])),
  ].join("\n");
  return out === body ? md : replaceSection(md, "Experience rewrites", out);
}

/** The headline options with the one the checker scores highest first, so "Option 1", the headline the score is worked
 *  out from and the one the WhatsApp message promotes are the same. The others keep their order; nothing is added. */
export function bestHeadlineFirst(md: string, src: MakeoverSources): string {
  const list = items(section(md, "Headlines"));
  if (list.length < 2 || !src.profileText.trim()) return md;
  const best = bestHeadline(md, src.jobPosts, src.profileText, factsOf(src), src.target ?? "");
  if (!best || list[0] === best) return md;
  const at = list.indexOf(best);
  if (at < 0) return md;
  const ordered = [best, ...list.filter((_, i) => i !== at)];
  return replaceSection(md, "Headlines", ordered.map((h, i) => `${i + 1}. ${h}`).join("\n"));
}

// ─── Headline angles: labelled, and not five copies of one suffix ───

/** The headline options' angle labels taken off (so every step below works on the plain headline), remembered by text. */
export function stripHeadlineAngles(md: string): { md: string; angles: Map<string, string> } {
  const angles = new Map<string, string>();
  const list = items(section(md, "Headlines")).map(splitAngle);
  if (!list.some((h) => h.angle)) return { md, angles };
  for (const h of list) if (h.angle) angles.set(lineKey(h.text), h.angle);
  return { md: replaceSection(md, "Headlines", list.map((h, i) => `${i + 1}. ${h.text}`).join("\n")), angles };
}

const shareOf = (a: string, b: string) => {
  const x = new Set(contentWords(a).map(stem));
  const y = contentWords(b).map(stem);
  return x.size && y.length ? y.filter((w) => x.has(w)).length / Math.max(x.size, y.length) : 0;
};

/** The angle a headline reads as, when the model gave it none (a fallback made from their facts, an older result). */
function inferAngle(h: string): (typeof HEADLINE_ANGLES)[number] {
  if (/\d|\[add number/i.test(h)) return "Impact & Metrics";
  if (/^(?:helping|i help|i build|i turn|enabling)\b|\bhelp(?:ing)?\b/i.test(h)) return "Problem Solver / Value";
  if (!/\s[|·]\s/.test(h)) return "Personal Brand / Concise";
  return /\s[|·]\s/.test(h) && h.split(/\s[|·]\s/).length >= 3 ? "Recruiter Search" : "Domain Specialist";
}

/**
 * Each headline option labelled with its angle ("1. **Recruiter Search:** …"): the model's own label where the option is
 * still the one it labelled (or close to it after the fact-check), otherwise the angle it reads as. Each label once.
 */
export function labelHeadlines(md: string, angles: Map<string, string>): string {
  const list = items(section(md, "Headlines")).map((h) => splitAngle(h).text);
  if (!list.length) return md;
  const used = new Set<string>();
  const label: (string | undefined)[] = list.map((h) => {
    const a = angles.get(lineKey(h));
    if (!a || used.has(a)) return undefined;
    used.add(a);
    return a;
  });
  list.forEach((h, i) => {
    if (label[i]) return;
    const close = [...angles].filter(([, a]) => !used.has(a)).map(([k, a]) => ({ a, share: shareOf(k, h) })).sort((x, y) => y.share - x.share)[0];
    if (close && close.share >= 0.5) {
      label[i] = close.a;
      used.add(close.a);
    }
  });
  list.forEach((h, i) => {
    if (label[i]) return;
    const want = inferAngle(h);
    const a = used.has(want) ? HEADLINE_ANGLES.find((x) => !used.has(x)) : want;
    if (a) {
      label[i] = a;
      used.add(a);
    }
  });
  return replaceSection(md, "Headlines", list.map((h, i) => `${i + 1}. ${label[i] ? `**${label[i]}:** ` : ""}${h}`).join("\n"));
}

const SUFFIX_SEP = /\s+(?:\||·|—|–|-)\s+/g;
const AIM_CLAUSE = /(?:\s*[,|·—–-]\s*|\s+)(?:targeting|aiming for|seeking|open to|looking for|exploring)\b[^|·]*$/i;

/**
 * No two headline options end the same way ("… | Targeting Senior Product Manager Roles in Fintech" five times): a
 * closing segment, or a "targeting / open to …" clause, that an earlier option already ends with is cut from the later
 * ones. An option is never cut below 40 characters.
 */
export function dropRepeatedSuffixes(md: string): string {
  const list = items(section(md, "Headlines"));
  if (list.length < 2) return md;
  const seen = new Set<string>();
  let aim = false;
  const out = list.map((h) => {
    let t = h;
    const aimed = t.match(AIM_CLAUSE);
    if (aimed) {
      const cut = t.slice(0, aimed.index).trim();
      if (aim && cut.length >= 40) t = cut;
      aim = true;
    }
    const seps = [...t.matchAll(SUFFIX_SEP)];
    const last = seps[seps.length - 1];
    if (last) {
      const tail = t.slice((last.index ?? 0) + last[0].length);
      const key = lineKey(tail);
      const head = t.slice(0, last.index).trim();
      if (key.split(" ").length >= 2 && seen.has(key) && head.length >= 40) t = head;
      else if (key) seen.add(key);
    }
    return t;
  });
  return out.every((h, i) => h === list[i]) ? md : replaceSection(md, "Headlines", out.map((h, i) => `${i + 1}. ${h}`).join("\n"));
}

// ─── Each number stays with the fact it measures ───

const CHANGE_VERB = /\b(?:reduc|cut|lower|decreas|increas|grow|grew|improv|rais|boost|lift)\w*/i;
const clausesOf = (s: string) => s.split(/(?:,\s+|;\s+|\s+[—–]\s+)/);
const FACT_NUMBER = /(\d[\d,]*(?:\.\d+)?)\s?(%|percent\b)?/g;

/** Their profile's experience lines (bullets, or sentences of 3+ words), each with the role it is under. */
function ownBullets(profileText: string): { text: string; role: string }[] {
  return (
    parseOriginalProfile(profileText)?.roles.flatMap((r) =>
      r.text
        .split("\n")
        .map((l) => l.replace(/^\s*(?:[-*•▪●◦]|\d+[.)])\s+/, "").trim())
        .filter((l) => l.split(/\s+/).length >= 3)
        .map((text) => ({ text, role: r.heading })),
    ) ?? []
  );
}

/** One of their own numbers ("1,200", "18%") and the profile bullet it measures. */
export interface FactHome {
  /** The answer clause it came from ("1,200 subscription merchants"). */
  clause: string;
  value: string;
  pct: boolean;
  /** Index into their profile's experience lines, or -1 when no single line clearly matches. */
  home: number;
  bullet?: string;
  role?: string;
}

/**
 * Where each number in their impact answers belongs: the profile bullet sharing the most content words (2+) with the
 * answer clause it is in, when exactly one does ("Failed merchant payouts down 18%" → "Worked with the risk team to
 * reduce failed merchant payouts"; "1,200 subscription merchants" → "Led the UPI AutoPay launch for subscription
 * merchants").
 */
export function factHomes(src: Pick<MakeoverSources, "profileText" | "impactAnswers">): FactHome[] {
  const own = ownBullets(src.profileText);
  const out: FactHome[] = [];
  for (const answer of src.impactAnswers) {
    for (const raw of (answer ?? "").split(/[;\n]+/)) {
      const clause = raw.trim();
      const nums = [...clause.matchAll(FACT_NUMBER)].filter((m) => !/^(19|20)\d{2}$/.test(m[1]));
      if (!nums.length) continue;
      const words = new Set(contentWords(clause.replace(/\d[\d,.]*\s?%?/g, " ")).map(stem));
      const scores = own.map((b) => contentWords(b.text).map(stem).filter((w) => words.has(w)).length);
      const best = scores.length ? Math.max(...scores) : 0;
      const home = own.length >= 2 && best >= 2 && scores.filter((x) => x === best).length === 1 ? scores.indexOf(best) : -1;
      for (const m of nums) out.push({ clause, value: m[1], pct: !!m[2], home, bullet: own[home]?.text, role: own[home]?.role });
    }
  }
  return out;
}

/** For the prompt: each of their numbers and the bullet it goes in, so the model attaches every figure where it belongs. */
export function numberMapFacts(src: Pick<MakeoverSources, "profileText" | "impactAnswers">): string {
  const homes = factHomes(src);
  if (!homes.length) return "";
  const byClause = new Map<string, FactHome>();
  for (const h of homes) if (!byClause.has(h.clause)) byClause.set(h.clause, h);
  const lines = [...byClause.values()].map((h) =>
    h.home >= 0
      ? `- "${h.clause}" → the bullet "${h.bullet}" (${h.role})`
      : `- "${h.clause}" → no single bullet clearly matches: use it only where it plainly belongs (else in the current role), on one bullet only`,
  );
  return [
    "Their own numbers and the profile bullet each one measures (worked out by the app from their answers). Put each number into the rewrite of that bullet, exactly as written (\"1,200 subscription merchants\", \"2 engineering squads (14 people)\", \"by 18%\"), and on no other bullet, sentence or headline as the result of something else. Every bullet with no number listed here keeps [add number]:",
    ...lines,
  ].join("\n");
}

// Never a digit inside a word: the "2" of "B2B" is not their "2 freelance writers".
const numRe = (h: { value: string; pct: boolean }) => `(?<![\\w.,])${h.value.replace(/[.,]/g, (c) => `\\${c}`)}${h.pct ? "\\s?(?:%|percent)" : "(?![\\w])"}`;
const hasNum = (s: string, h: { value: string; pct: boolean }) => new RegExp(numRe(h), "i").test(s);
/** Which of their profile lines a rewritten bullet (or a sentence) comes from: the one its main clause shares most
 *  words with, or -1 when that is unclear. */
const identityIn = (own: { text: string }[]) => (text: string): number => {
  const scores = own.map((b) => shareOf(b.text, clausesOf(text)[0]));
  const best = scores.length ? Math.max(...scores) : 0;
  return best === 0 || scores.filter((x) => x === best).length !== 1 ? -1 : scores.indexOf(best);
};

/**
 * A number from their own answers belongs to the experience bullet it measures: "Failed merchant payouts down 18%"
 * belongs with "Worked with the risk team to reduce failed merchant payouts", never with the UPI AutoPay launch bullet.
 * Its home is the profile bullet sharing the most words with the answer (only when exactly one does; see factHomes).
 * A rewritten bullet, or an About sentence, whose main clause (its first) comes from a different profile bullet loses
 * the clause carrying that number (or, when the number is in its main clause, gets [add number] in its place), so no
 * result is credited to work it didn't come from.
 */
export function keepNumbersWithTheirFacts(md: string, src: MakeoverSources): string {
  const own = ownBullets(src.profileText);
  if (own.length < 2) return md;
  const homes = factHomes(src).filter((h) => h.home >= 0);
  if (!homes.length) return md;
  const identity = identityIn(own);
  /** A count restated with its own noun ("2 engineering squads", as in their answer) is the fact itself, not a result. */
  const restated = (text: string, h: FactHome) => {
    if (h.pct) return false;
    const at = h.clause.search(new RegExp(numRe(h), "i"));
    const noun = at < 0 ? undefined : nounPhrase(h.clause.slice(at + h.value.length)).pop();
    const m = new RegExp(numRe(h), "i").exec(text);
    return !!noun && !!m && nounPhrase(text.slice(m.index + m[0].length)).includes(noun);
  };
  /** The text with each misplaced number's clause taken out (or the number turned into a gap in the main clause). In
   *  the About (a summary), a count stated with its own noun stays. */
  const place = (text: string, summary = false): string => {
    const parts = clausesOf(text);
    const mine = identity(text);
    if (mine < 0) return text;
    let kept = parts;
    for (const h of homes) {
      if (h.home === mine || !kept.some((p) => hasNum(p, h)) || (summary && restated(text, h))) continue;
      kept = kept.map((p, i) => (i === 0 && hasNum(p, h) ? p.replace(new RegExp(numRe(h), "gi"), (x) => `[add number]${/%|percent/i.test(x) ? "%" : ""}`) : p)).filter((p, i) => i === 0 || !hasNum(p, h));
    }
    return kept === parts ? text : kept.join(", ").replace(/[,;\s]+$/, "");
  };
  let out = md;
  const exp = section(out, "Experience rewrites");
  if (exp.trim()) {
    const fixed = exp
      .split("\n")
      .map((line) => {
        const m = line.match(BULLET_LINE);
        if (!m) return line;
        const text = place(m[3]);
        return text === m[3] ? line : `${m[1]}${m[2]} ${text}`;
      })
      .join("\n");
    if (fixed !== exp) out = replaceSection(out, "Experience rewrites", fixed);
  }
  const about = section(out, "About section");
  if (about.trim()) {
    const fixed = about.replace(SENTENCE, (sentence) => {
      const lead = sentence.match(/^\s*/)?.[0] ?? "";
      const body = sentence.trim();
      const end = body.match(/[.!?]$/)?.[0] ?? "";
      const placed = place(body.replace(/[.!?]$/, ""), true);
      return placed === body.replace(/[.!?]$/, "") ? sentence : `${lead}${placed}${end}`;
    });
    if (fixed !== about) out = replaceSection(out, "About section", fixed);
  }
  return out;
}

const PCT_GAP = /\[add (?:a |the )?(?:number|metric|figure|percentage|percent|result)[^\]\n]*\]\s?%?/i;
/** The words right after a number in its answer ("1,200 subscription merchants" → "subscription merchants"). */
const countedPhrase = (clause: string, value: string) => {
  const at = clause.search(new RegExp(numRe({ value, pct: false })));
  if (at < 0) return "";
  const words: string[] = [];
  for (const w of clause.slice(at + value.length).trim().split(/\s+/).slice(0, 3)) {
    const word = w.replace(/[^A-Za-z-]+$/, "");
    if (!word || /^(?:in|on|at|for|of|to|by|after|before|with|from|and|or|over|across|per|a|an|the)$/i.test(word)) break;
    words.push(word);
    if (word !== w) break;
  }
  return words.join(" ");
};

/**
 * Their numbers in the bullets they belong to, when the rewrite left them out: "Led the UPI AutoPay launch for
 * subscription merchants" + "1,200 subscription merchants" → "…for 1,200 subscription merchants"; "Ran weekly sprint
 * planning for 2 engineering squads" + "2 engineering squads (14 people)" → "…2 engineering squads (14 people)";
 * "Partnered with the risk team to reduce failed merchant payouts" + "down 18%" → "… by 18%". Only on the bullet whose
 * main clause comes from that number's own profile bullet; anything that doesn't fit is left as an [add number] gap.
 */
export function addFactNumbers(md: string, src: MakeoverSources): string {
  const exp = section(md, "Experience rewrites");
  const own = ownBullets(src.profileText);
  if (!exp.trim() || own.length < 2) return md;
  const homes = factHomes(src).filter((h) => h.home >= 0);
  if (!homes.length) return md;
  const identity = identityIn(own);
  const lines = exp.split("\n");
  for (const h of homes) {
    const i = lines.findIndex((l) => {
      const m = l.match(BULLET_LINE);
      return !!m && identity(m[3]) === h.home;
    });
    if (i < 0) continue;
    const m = lines[i].match(BULLET_LINE)!;
    let text = m[3];
    if (hasNum(text, h)) continue;
    if (h.pct) {
      if (PCT_GAP.test(text) && /%|\bby\s+\[add/i.test(text)) text = text.replace(PCT_GAP, `${h.value}%`);
      else if (!/\d|\[add/.test(text) && CHANGE_VERB.test(text)) text = `${text.replace(/[.;,\s]+$/, "")} by ${h.value}%`;
      else if (!/\d|\[add/.test(text)) {
        // "Partnered with the risk team on failed merchant payouts" + "Failed merchant payouts down 18%" →
        // "…on failed merchant payouts, cutting them by 18%": the change their own answer states, said once.
        const said = h.clause.match(new RegExp(`^(.*?)\\s+(down|fell|dropped|reduced|cut|lowered|up|rose|grew|increased|improved)\\s+(?:by\\s+)?${numRe(h)}`, "i"));
        const what = said?.[1].trim();
        if (said && what && what.split(/\s+/).length <= 5) {
          const verb = /^(?:down|fell|dropped|reduced|cut|lowered)$/i.test(said[2]) ? "cutting" : "growing";
          const object = text.toLowerCase().includes(what.toLowerCase()) ? "them" : what.charAt(0).toLowerCase() + what.slice(1);
          text = `${text.replace(/[.;,\s]+$/, "")}, ${verb} ${object} by ${h.value}%`;
        }
      }
    } else {
      const phrase = countedPhrase(h.clause, h.value);
      const paren = h.clause.match(new RegExp(`^(.*?)\\s*\\(\\s*${numRe(h)}\\s+([^)]+)\\)`));
      if (phrase && new RegExp(`\\[add [^\\]\\n]*\\]\\s+${phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(text)) {
        text = text.replace(new RegExp(`\\[add [^\\]\\n]*\\]\\s+(${phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})\\b`, "i"), `${h.value} $1`);
      } else if (phrase && phrase.split(" ").length >= 1 && new RegExp(`(?<![\\d\\]]\\s?)\\b${phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(text) && !/^(?:people|person|users?|customers?|members?)$/i.test(phrase)) {
        text = text.replace(new RegExp(`(?<![\\d\\]]\\s?)\\b(${phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})\\b`, "i"), `${h.value} $1`);
      } else if (paren && paren[1].trim() && text.toLowerCase().includes(paren[1].trim().toLowerCase())) {
        const anchor = paren[1].trim();
        const at = text.toLowerCase().indexOf(anchor.toLowerCase()) + anchor.length;
        text = `${text.slice(0, at)} (${h.value} ${paren[2].trim()})${text.slice(at)}`;
      }
    }
    if (text !== m[3]) lines[i] = `${m[1]}${m[2]} ${text}`;
  }
  const fixed = lines.join("\n");
  return fixed === exp ? md : replaceSection(md, "Experience rewrites", fixed);
}

// ─── Every bullet measurable, every word earning its place ───

/** A real number in a bullet: digits not inside a word ("B2B", "GA4" and "[add number]" are not numbers). */
const REAL_NUMBER = /(?<![A-Za-z])\d/;
const GAP_TOKEN = "\\[add [^\\]\\n]*\\]";
/** A gap that ends its clause, with the words that only make sense around a figure: "by [add number]%", "to ₹[add
 *  number] lakh", "([add result])". */
const GAP_AT_CLAUSE_END = new RegExp(
  `\\s*\\(?\\s*(?:(?:e\\.g\\.,?|by|of|to|from|over|about|around|up to|than|nearly|almost|roughly)\\s+)?[₹$]?\\s*${GAP_TOKEN}\\s*(?:%|x\\b|k\\b|cr\\b|lakhs?\\b|crores?\\b|million\\b|percent\\b|\\+)?\\s*\\)?(?=\\s*(?:[,.;:)]|$|(?:and|in|with|while|after|across|for|within|over)\\b))`,
  "gi",
);
/** Any other gap, mid-clause ("optimize [add number] campaigns"): only the gap goes ("optimize campaigns"). */
const GAP_MID = new RegExp(`[₹$]?\\s*${GAP_TOKEN}\\s*(?:%|x\\b|k\\b|cr\\b|lakhs?\\b|crores?\\b|million\\b|percent\\b|\\+)?\\s*`, "gi");

/**
 * One experience bullet's gaps, tidied: at most one, never on a bullet that already has a real number, and only at the
 * end, as " ([add number])" (or the kind of the first gap it had, "[add result]"). A later clause that only carries a
 * gap (", cutting cost per lead by [add number]%", ", lifting conversion by [add result]") is a result nobody gave and
 * goes whole; a gap mid-clause ("optimize [add number] campaigns") is taken out with the words that only make sense
 * around a figure ("by … %").
 */
export function tidyBulletGaps(text: string): string {
  const kind = text.match(new RegExp(GAP_TOKEN, "i"))?.[0];
  let bare = text;
  if (kind) {
    const hasGap = new RegExp(GAP_TOKEN, "i");
    const parts = clausesOf(text);
    const kept = parts.filter((p, i) => i === 0 || !hasGap.test(p));
    bare = (kept.length < parts.length ? kept.join(", ") : text)
      .replace(GAP_AT_CLAUSE_END, " ")
      .replace(GAP_MID, " ")
      .replace(/\(\s*\)/g, "")
      .replace(/\s+([,.;:)])/g, "$1")
      .replace(/([(])\s+/g, "$1")
      .replace(/,\s*(?=[,.;]|$)/g, "")
      .replace(/\s{2,}/g, " ")
      .trim();
  }
  if (REAL_NUMBER.test(bare)) return bare;
  if (bare.split(/\s+/).length < 3) return text;
  return `${bare.replace(/[.\s]+$/, "")} (${kind && /result/i.test(kind) ? "[add result]" : "[add number]"})`;
}

/** Every experience bullet with at most one gap, at its end, and none where it already has a real number; a bullet
 *  with no number gets one, in every role (the oldest too), so a bullet is never just their sentence with a stronger
 *  verb. Run before and after the grounding pass (which turns an invented figure into a gap in place). */
export function gapEveryBullet(md: string): string {
  const exp = section(md, "Experience rewrites");
  if (!exp.trim() || !/^###\s/m.test(exp)) return md;
  const fixed = exp
    .split("\n")
    .map((line) => {
      const m = line.match(BULLET_LINE);
      if (!m) return line;
      const text = tidyBulletGaps(m[3]);
      return text === m[3] ? line : `${m[1]}${m[2]} ${text}`;
    })
    .join("\n");
  return fixed === exp ? md : replaceSection(md, "Experience rewrites", fixed);
}

// ─── Tenure only in their own words ───

/** "6 years", "6+ years", "8 years and 6 months", "8-year": a span of work written as a figure. */
const TENURE = /\b(\d+(?:\.\d+)?)\s*\+?[\s-]*(?:years?|yrs?)(?:\s*(?:,|and)?\s*(\d+)\s*(?:months?|mos?))?/gi;
/** Their own tenure figures (profile and numbers answers), as "N y" / "N m". */
export function ownTenure(src: Pick<MakeoverSources, "profileText" | "impactAnswers">): { figures: Set<string>; phrase?: string } {
  const own = withoutInstructions([src.profileText, ...src.impactAnswers].filter((x) => x?.trim()).join("\n"));
  const figures = new Set<string>();
  for (const m of own.matchAll(/(\d+(?:\.\d+)?)\s*\+?[\s-]*(years?|yrs?|months?|mos?)\b/gi)) figures.add(`${Number(m[1])} ${/^y/i.test(m[2]) ? "y" : "m"}`);
  // Their own phrase, as written: "6 years of experience in B2B software", "6 years in nursing". Never a span that only says
  // how long one thing took ("Closed 140 positions in 4 years").
  const phrase = own.match(/\b\d+(?:\.\d+)?\s*\+?\s*(?:years?|yrs?)(?:\s+of\s+(?:total\s+)?(?:work\s+|professional\s+|industry\s+)?experience(?:\s+(?:in|across|with)\s+[^.,;\n|()]{2,50})?|\s+in\s+[a-z][^.,;\n|()]{2,50})/i)?.[0]?.trim();
  return { figures, phrase };
}

/**
 * A number of years (and months) of experience in the headlines, the About or an experience bullet that is not one
 * they wrote themselves goes back to their own wording: "8 years and 6 months of total work experience" → "6 years
 * of experience in B2B software" (their profile), or is taken out when they wrote none. A duration worked out from
 * their dates is never written as a figure (see dateFacts).
 */
export function keepOwnTenure(md: string, src: MakeoverSources): string {
  const { figures, phrase } = ownTenure(src);
  const fix = (line: string): string => {
    let out = line;
    for (const m of [...line.matchAll(new RegExp(`${TENURE.source}(?:\\s+of\\s+(?:total\\s+)?(?:work\\s+|professional\\s+|industry\\s+|relevant\\s+)?experience)?(?:\\s+(?:in|across)\\s+[^.,;\\n|()]{2,50}?(?=[.,;|()\\n]|$))?`, "gi"))]) {
      const years = Number(m[1]);
      const months = m[2] ? Number(m[2]) : null;
      if (figures.has(`${years} y`) && (months === null || figures.has(`${months} m`))) continue;
      const elsewhere = phrase && out.replace(m[0], "").toLowerCase().includes(phrase.toLowerCase());
      if (phrase && !elsewhere) out = out.replace(m[0], phrase);
      else
        out = out
          // "I have 27 years of experience and lead…" → "I lead…"; "I have 27 years of experience." goes whole.
          .replace(new RegExp(`\\b(I)(?:['’]ve|\\s+have|\\s+bring)\\s+(?:over|nearly|almost|more than|about)?\\s*${escRe(m[0])}\\s+and\\s+(?:have\\s+)?`), "$1 ")
          .replace(new RegExp(`(?:^|(?<=[.!?]\\s))I(?:['’]ve|\\s+have|\\s+bring)\\s+(?:over|nearly|almost|more than|about)?\\s*${escRe(m[0])}[.!]?(?=\\s|$)`), "")
          .replace(new RegExp(`\\s*,?\\s*(?:with|having|bringing|of)?\\s*(?:over|nearly|almost|more than|about)?\\s*${escRe(m[0])}`), "")
          .replace(/\s+([,.;])/g, "$1")
          .replace(/\s{2,}/g, " ")
          .trim();
    }
    return out;
  };
  let out = md;
  for (const name of ["Headlines", "About section", "Experience rewrites"]) {
    const body = section(out, name);
    if (!body.trim()) continue;
    const fixed = body
      .split("\n")
      .map((l) => (/^\s*#/.test(l) ? l : fix(l)))
      .join("\n");
    if (fixed !== body) out = replaceSection(out, name, fixed);
  }
  return out;
}

/** Praise words with nothing behind them. Taken out unless the person used the word themselves. */
const BUZZWORDS = ["high-impact", "high impact", "cutting-edge", "best-in-class", "world-class", "results-driven", "results-oriented", "game-changing", "seamless", "seamlessly", "robust", "scalable", "innovative", "impactful", "dynamic", "synergistic"];

/** Headlines, About and Experience without empty praise ("high-impact", "scalable payment solutions" → "payment
 *  solutions", "robust, scalable systems" → "scalable systems") and with "reduced … down 18%" read as "reduced … by 18%". Words they used themselves stay. */
export function scrubFiller(md: string, src: MakeoverSources): string {
  const own = normalise(factsText(src));
  const words = BUZZWORDS.filter((w) => !own.includes(` ${normalise(w).trim()} `));
  const re = words.length ? new RegExp(`(\\b(?:a|an)\\s+)?\\b(?:${words.map((w) => w.replace(/-/g, "[- ]")).join("|")})\\b(?:\\s+|,\\s*(?!(?:and|or|but|that|which)\\b)(?=[a-z-]+\\s+\\w))(?=(\\S))`, "gi") : null;
  let out = md;
  for (const name of ["Headlines", "About section", "Experience rewrites"]) {
    const body = section(out, name);
    if (!body.trim()) continue;
    let next = re ? body.replace(re, (_m, art: string | undefined, nextChar: string) => (art ? `${/^[aeiou]/i.test(nextChar) ? "an" : "a"} ` : "")) : body;
    next = next.replace(/\b((?:reduc|cut|lower|decreas|brought|bring)\w*\s+[^.,;\n]{0,60}?)\s+down\s+(\d[\d,.]*\s?%?)/gi, "$1 by $2");
    // Credit given to nothing in particular ("… through cross-functional collaboration").
    next = next.replace(/\s*,?\s*(?:through|via|thanks to|by driving|with)\s+(?:strong\s+)?cross-functional collaboration\b/gi, "");
    // A headline segment that claims scale they never mentioned ("| Scaled Merchant Payments").
    if (name === "Headlines" && !/\bscal(?:e|ed|ing)\b/.test(own)) next = next.replace(/\s+[|·]\s+scal(?:ed|ing)\b[^|·\n]*?(?=\s+[|·]|\s*$)/gim, "");
    if (next !== body) out = replaceSection(out, name, next);
  }
  return out;
}

// ─── Featured ideas that are safe to pin ───

const CREDENTIAL = /\b(?:MBA|degree|diploma|graduation|convocation|alma mater|B\.?\s?Tech|B\.?E\b|M\.?\s?Tech|bachelor'?s|master'?s)\b/i;
const SHOWCASE = /\b(?:case study|article|talk|teardown|demo|portfolio|project|framework|newsletter|post)\b/i;
const INTERNAL = /\b(?:requirement documents?|requirements? docs?|PRDs?|internal|proprietary|specs?|design docs?|roadmap documents?|anonymi[sz]ed|dashboards?)\b/i;
export const CONFIDENTIAL_NOTE = "(only with your employer's written permission, with every client, user and internal detail removed)";
/** Safe ideas for an empty Featured list: public, theirs, and showing how they think. */
const SAFE_FEATURED = [
  "An original LinkedIn article: a framework or lesson from your own work, with no employer data in it: [add link]",
  "A public product teardown of a product in your field, written by you: [add link]",
  "A public talk, demo or portfolio piece you can share openly: [add link]",
];

/**
 * Featured ideas: never a degree to pin (that belongs in Education), and never an employer's internal document
 * (requirement documents, PRDs, internal dashboards) without a confidentiality warning. With nothing left, three safe
 * kinds of item stand in.
 */
export function safeFeatured(md: string): string {
  const body = section(md, "Featured section ideas");
  if (!body.trim()) return md;
  const list = items(body);
  if (!list.length) return md;
  const kept = list
    .filter((x) => !(CREDENTIAL.test(x) && !SHOWCASE.test(x.replace(CREDENTIAL, ""))))
    .map((x) => (INTERNAL.test(x) && !/confidential|permission|approval|public\b/i.test(x) ? `${x.replace(/[.\s]+$/, "")} ${CONFIDENTIAL_NOTE}` : x));
  const out = kept.length ? kept : SAFE_FEATURED;
  if (out.length === list.length && out.every((x, i) => x === list[i])) return md;
  return replaceSection(md, "Featured section ideas", out.map((x) => `- ${x}`).join("\n"));
}

// ─── Job-post keywords for the prompt ───

/** Labels of the two keyword lists in the prompt (the debug log and the tests read them back). */
export const CLAIM_LABEL = "Job-post keywords they CAN claim";
export const NO_CLAIM_LABEL = "Job-post keywords they must NOT claim";

/**
 * For the prompt: one list of the job-post keywords they can claim (their evidence backs each one, see skillEvidence:
 * profile, education, numbers answers, target role; or their work shows it in other words) and one list they must not
 * claim. The single source of keyword instructions: the page no longer sends a list of its own. Empty without job posts.
 */
export function jobPostKeywordFacts(src: Pick<MakeoverSources, "profileText" | "jobPosts" | "impactAnswers"> & { target?: string }): string {
  const evidence = skillEvidence(src);
  const m = keywordMatch(src.jobPosts, evidence);
  if (!m || m.tooFew) return "";
  // Named only by the role they are aiming for: claimable as the aim, never as something they have done.
  const theirs = src.target?.trim() ? keywordMatch(src.jobPosts, evidenceText(src.profileText, factsOf(src))) : m;
  const aimOnly = new Set(m.matched.filter((k) => !theirs?.matched.some((x) => x.id === k.id)).map((k) => k.id));
  // Shown by their own work in other words ("onboarding drop-offs" → Funnel analysis): theirs to name, where that work is.
  const norm = normalise(evidence);
  const otherWords = m.missing.filter((k) => shownInOtherWords(k.id, norm));
  const claim = [...m.matched, ...otherWords];
  const notClaim = m.missing.filter((k) => !otherWords.includes(k));
  const note = (k: (typeof claim)[number]) =>
    aimOnly.has(k.id) ? `${k.name} (from their target role: name it as the aim, e.g. "Targeting … roles", never as work they have done)` : otherWords.includes(k) ? `${k.name} (their "${otherWordsFor(k.id, norm)}" work)` : k.name;
  return [
    claim.length
      ? `${CLAIM_LABEL} (their profile, education, numbers answers or target role back each one). Use every one their facts support, in the job post's words, in the headlines, the About section (woven into what they did, e.g. "worked with a marketing agency" → agencies), the experience bullets whose own facts show it, and Verified Skills: ${claim.slice(0, 20).map(note).join(", ")}.`
      : "",
    notClaim.length
      ? `${NO_CLAIM_LABEL} (nothing they gave shows them): list the relevant ones only under "### Learn, or add only if true", each with how many posts ask for it; never in a headline, the About section, an experience bullet or Verified Skills: ${notClaim.slice(0, 15).map((k) => k.name).join(", ")}.`
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/** For the prompt: how long the About can honestly be, from how many facts they gave (About sentences, experience
 *  and project lines, numbers answers). A full About only when there is enough to fill it; never padding. Someone with
 *  no work experience but real projects gets 600–1,200 characters with their projects as the proof. */
export function aboutFacts(src: Pick<MakeoverSources, "profileText" | "impactAnswers">): string {
  const about = parseOriginalProfile(src.profileText)?.about ?? "";
  const sentences = sentencesIn(about).filter((x) => x.trim().split(/\s+/).length >= 4).length;
  const projectLines = parseProjects(src.profileText).reduce((k, p) => k + p.bullets.length, 0);
  const n = sentences + ownBullets(src.profileText).length + projectLines + src.impactAnswers.filter((a) => a?.trim()).length;
  if (!n) return "";
  if (n >= 6 && projectLines && experienceMode(src.profileText) === "none")
    return `About length: they have no work experience but gave ${n} facts (About sentences, project lines, numbers answers): write 600 to 1,200 characters. Open with who they are and the target role, give 2 or 3 of their projects as proof (each with the real tools from its Tech Stack line), then their strengths and stack, and end with a call to action.`;
  return n >= 6
    ? `About length: they gave ${n} facts (About sentences, experience lines, numbers answers), enough for a full About of at least 600 characters (at most 2,600), built only from those facts and the keywords they can claim.`
    : `About length: they gave only ${n} fact${n === 1 ? "" : "s"}: write a short About from those alone (under 600 characters is fine); never pad it with general claims.`;
}

// ─── Nothing about them that they didn't give ───

const escRe = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** One line of a section replaced (or removed, with null), matched exactly as sectionLines reads it. */
function replaceLine(md: string, name: GroundedSection, line: string, next: string | null): string {
  const body = section(md, name);
  if (!body.trim()) return md;
  let fixed = body;
  if (name === "About section") {
    const at = body.indexOf(line);
    if (at < 0) return md;
    fixed = next === null ? `${body.slice(0, at)}${body.slice(at + line.length).replace(/^[ \t]+/, "")}` : `${body.slice(0, at)}${next}${body.slice(at + line.length)}`;
    fixed = fixed.replace(/[ \t]{2,}/g, " ").replace(/^[ \t]+$/gm, "");
  } else {
    const lines = body.split("\n");
    const i = lines.findIndex((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").trim() === line);
    if (i < 0) return md;
    if (next !== null) lines[i] = lines[i].replace(line, next);
    else {
      // A post idea goes with its outline.
      const top = name === "First 10 posts" && /^\s{0,1}\d+[.)]\s/.test(lines[i]);
      let n = 1;
      while (top && i + n < lines.length && /^\s+(?:[-*•]|[a-c][.)])\s/.test(lines[i + n])) n++;
      lines.splice(i, n);
    }
    fixed = lines.join("\n");
    if (name === "Headlines" || name === "First 10 posts") {
      let k = 0;
      fixed = fixed.replace(/^(\s{0,1})\d+([.)])\s/gm, (_m, sp: string, d: string) => `${sp}${++k}${d} `);
    }
  }
  return fixed === body ? md : replaceSection(md, name, fixed);
}

/**
 * The last word on grounding, run on the server and again on the page: a claim nothing they gave backs up comes out.
 * A number becomes [add number]; a headline loses the segment that claims it (or the whole option, when nothing
 * useful is left); an About sentence, a post idea or a Featured idea that claims it is removed; an experience bullet
 * loses the clause that claims it, or goes back to their own wording.
 */
/** An About sentence without a tool that isn't theirs: "I work with SQL, Power BI and Haskell." → "I work with SQL and Power
 *  BI." when it is one item of a list, else null (the sentence goes). */
function withoutTool(sentence: string, tool: string): string | null {
  const t = escRe(tool);
  const list = [
    [new RegExp(`,\\s*([^,]+?),?\\s+and\\s+${t}(?=[\\s.,;!?]|$)`, "i"), " and $1"],
    [new RegExp(`\\s+and\\s+${t}(?=[\\s.,;!?]|$)`, "i"), ""],
    [new RegExp(`,\\s*${t}(?=\\s*,|\\s+and\\b)`, "i"), ""],
    [new RegExp(`\\b${t}\\s*(?:,|\\s+and\\b)\\s*`, "i"), ""],
  ] as const;
  for (const [re, to] of list) {
    const out = sentence.replace(re, to).replace(/\s{2,}/g, " ").trim();
    if (out !== sentence && !new RegExp(`(?<![\\w.])${t}(?![\\w])`, "i").test(out)) return out;
  }
  return null;
}

export function enforceGrounding(md: string, src: MakeoverSources): string {
  let out = md;
  const ctx = groundingContext(src);
  const own = ownBullets(src.profileText);
  const identity = identityIn(own);
  for (let pass = 0; pass < 3; pass++) {
    const issues = groundingIssues(out, src, ctx);
    if (!issues.length) break;
    const byLine = new Map<string, GroundingIssue[]>();
    for (const i of issues) byLine.set(`${i.section}\u0000${i.line}`, [...(byLine.get(`${i.section}\u0000${i.line}`) ?? []), i]);
    for (const list of byLine.values()) {
      const { section: name, line } = list[0];
      let next: string | null = line;
      for (const i of list) {
        if (next === null) break;
        // Already gone with an earlier claim's segment or clause.
        if (!next.toLowerCase().includes(i.claim.toLowerCase())) continue;
        if (i.kind === "metric" || (i.kind === "tenure" && /^\d/.test(i.claim))) next = next.replace(new RegExp(`(?<![\\d.,A-Za-z])[₹$]?${escRe(i.claim)}(?![A-Za-z\\d]|[.,]\\d)`), "[add number]");
        else if (i.kind === "tenure" && /^(?:since|from|in)\s/i.test(i.claim)) next = next.replace(new RegExp(`,?\\s*${escRe(i.claim)}\\b,?`, "i"), " ").replace(/\s{2,}/g, " ").trim();
        else if (name === "Headlines") {
          const segs: string[] = next.split(/\s+[|·]\s+/);
          const keep = segs.filter((g) => !g.includes(i.claim));
          next = keep.length && keep.length < segs.length && keep.join(" | ").length >= 40 ? keep.join(" | ") : null;
        } else if (name === "Experience rewrites") {
          const parts = clausesOf(next);
          const at = parts.findIndex((p) => p.includes(i.claim));
          if (at > 0) next = parts.filter((_, k) => k !== at).join(", ");
          else {
            const mine = identity(next);
            next = mine >= 0 && !lineIssues(own[mine].text, name, ctx).length ? own[mine].text : null;
          }
        } else next = i.kind === "tool" ? withoutTool(next, i.claim) : null;
      }
      if (next !== null) next = next.charAt(0).toUpperCase() + next.slice(1);
      out = replaceLine(out, name, line, next === line ? line : next);
    }
  }
  return out;
}

export const GROUNDING_REPAIR_SYSTEM =
  "You correct a LinkedIn profile makeover so it states only facts the customer gave. You get their profile, their own answers, the role they are aiming for, and numbered lines from the draft, each with the claim in it that nothing of theirs supports. Rewrite each line so it keeps its meaning and style but drops or replaces that claim: no title or seniority they don't hold (a target may be named only as an aim, \"Targeting Senior Product Manager roles\"), no employer, degree, credential, award, project, abbreviation, tool or technology they never wrote, no tenure their dates don't support, and no number they never gave (write [add number] instead). Change nothing else. Reply with exactly one line per numbered item, in order, as \"N. <the corrected line>\", or \"N. DELETE\" when nothing true is left.";

/** The request that asks for the flagged lines again, each with what is wrong in it. */
export function groundingRepairMessages(src: MakeoverSources, issues: GroundingIssue[]): { messages: FcMessage[]; lines: { section: GroundedSection; line: string }[] } {
  const lines: { section: GroundedSection; line: string; why: string[] }[] = [];
  for (const i of issues) {
    const had = lines.find((l) => l.section === i.section && l.line === i.line);
    if (had) had.why.push(claimText(i));
    else lines.push({ section: i.section, line: i.line, why: [claimText(i)] });
  }
  const answers = src.impactAnswers.map((a, i) => (a?.trim() ? `${IMPACT_LABELS[i] ?? "Answer"}: ${a.trim()}` : "")).filter(Boolean);
  const text = [
    "SOURCE — the only facts you may use:",
    `=== THEIR PROFILE ===\n${src.profileText.trim().slice(0, 20_000)}`,
    answers.length ? `=== THEIR OWN ANSWERS (their real numbers) ===\n${answers.join("\n")}` : "",
    src.target?.trim() ? `=== THE ROLE THEY ARE AIMING FOR (a goal, not experience) ===\n${src.target.trim()}` : "",
    "=== END OF SOURCE ===",
    "Lines to correct:",
    lines.map((l, i) => `${i + 1}. [${l.section}] ${l.line}\n   Unsupported: ${l.why.join("; ")}`).join("\n"),
  ]
    .filter(Boolean)
    .join("\n\n");
  return {
    messages: [
      { role: "system", content: GROUNDING_REPAIR_SYSTEM },
      { role: "user", content: text },
    ],
    lines,
  };
}

/** The model's corrected lines put in place of the flagged ones; a correction that still claims something unsupported
 *  is not used (the line stays flagged for the next try, or for enforceGrounding). */
export function applyGroundingRepair(md: string, src: MakeoverSources, lines: { section: GroundedSection; line: string }[], reply: string): string {
  const ctx = groundingContext(src);
  const answers = new Map<number, string>();
  for (const l of reply.replace(/\r\n?/g, "\n").split("\n")) {
    const m = l.match(/^\s*(\d+)[.)]\s+(.*\S)\s*$/);
    if (m) answers.set(Number(m[1]), m[2].replace(/^\[[^\]]*\]\s*/, "").replace(/^["“]|["”]$/g, ""));
  }
  let out = md;
  lines.forEach((l, i) => {
    const a = answers.get(i + 1);
    if (a === undefined) return;
    if (/^DELETE$/i.test(a)) out = replaceLine(out, l.section, l.line, null);
    // A correction keeps most of the line it corrects: anything else is a different line, not a fix.
    else if (!lineIssues(a, l.section, ctx).length && a.length <= Math.max(l.line.length * 2, 80) && shareOf(l.line, a) >= 0.4) out = replaceLine(out, l.section, l.line, a);
  });
  return out;
}

/** Ids of the job-post keywords their evidence shows only in other words (see shownInOtherWords). */
export function otherWordsKeywordIds(src: MakeoverSources): string[] {
  const own = skillEvidence(src);
  if (!factsText(src).trim() || !src.jobPosts.length) return [];
  const m = keywordMatch(src.jobPosts, own);
  const ownNorm = normalise(own);
  return m && !m.tooFew ? m.missing.filter((k) => shownInOtherWords(k.id, ownNorm)).map((k) => k.id) : [];
}

/** Ids of the job-post keywords the job match counts for their original profile. */
export function matchedKeywordIds(src: MakeoverSources): string[] {
  if (!factsText(src).trim() || !src.jobPosts.length) return [];
  const m = keywordMatch(src.jobPosts, skillEvidence(src));
  return m && !m.tooFew ? m.matched.map((k) => k.id) : [];
}
/** Whether a "Learn" line names the job keyword with this id. */
const learnKeyOf = (name: string, id: string) => normalise(baseSkillName(name)).trim() === id || termFor(name)?.forms[0] === id;

/** Job keywords that are something they work with or hold, not a skill to list: "Agencies", "Freelancers", "MBA". */
const NOT_A_SKILL = /^(?:agenc(?:y|ies)|freelancers?|vendors?|contractors?|clients?|partners?|startups?|stakeholders?|customers?)$/i;
const skillLike = (name: string) => !NOT_A_SKILL.test(name.trim()) && !CREDENTIAL.test(name);
/** A keyword as a skill name: "Lead nurturing in HubSpot" → "Lead nurturing (HubSpot)". */
const asSkillName = (name: string) => name.replace(/\s+(?:in|with|on|using|via)\s+([A-Z][\w.+#-]*(?:\s+[A-Z][\w.+#-]*)?)$/, " ($1)");

/** Job-post keywords their evidence backs (see skillEvidence; by lemma, phrase content words or taxonomy) that the
 *  rewritten draft, its Verified Skills and their existing skills no longer mention anywhere, as skill names. People
 *  and credentials they work with or hold (agencies, freelancers, an MBA) are never listed as skills. */
export function evidencedKeywordsMissing(md: string, src: MakeoverSources, verified: string[]): string[] {
  if (!factsText(src).trim()) return [];
  const m = keywordMatch(src.jobPosts, skillEvidence(src));
  if (!m || m.tooFew) return [];
  const draft = [draftMatchText(md, src.profileText), ...verified].join("\n");
  // Listed as a skill only when their words show all of it: a phrase the match counts by most of its words ("Research
  // report automation" ← "a research assistant that writes reports") is not a skill they have shown.
  const evidence = skillEvidence(src);
  const evidenceNorm = normalise(evidence);
  const shown = (k: { id: string; name: string }) => hasSkill(evidence, k.name, evidenceNorm) || shownInOtherWords(k.id, evidenceNorm);
  return m.matched.filter((k) => skillLike(k.name) && shown(k) && !hasSkill(draft, k.name)).map((k) => asSkillName(k.name));
}

/**
 * The one evidence every job-keyword decision here uses, the same as the job match's (evidenceText in score.ts): their
 * profile (Education included), their three numbers answers and their target role.
 */
export const skillEvidence = (src: Pick<MakeoverSources, "profileText" | "impactAnswers"> & { target?: string; jobPosts?: string[] }): string => {
  const evidence = buildEvidenceText({ profileText: src.profileText, facts: factsOf(src), target: src.target ?? "" });
  if (!src.profileText?.trim()) return evidence;
  // A skill they listed with a typo ("Genrative AI Agent") is theirs in its corrected form too, and a Tech Stack entry
  // is a skill name as listed ("React 19" → React).
  const fixes = typoMap(src);
  const stack = parseProjects(src.profileText).flatMap((p) => p.stack.map((x) => fixTypos(stackSkill(x), fixes)));
  const own = parseOriginalProfile(src.profileText)?.skills ?? [];
  const corrected = own.map((e) => fixTypos(e, fixes)).filter((e, i) => e !== own[i]);
  const extra = [...corrected, ...stack];
  return extra.length ? `${evidence}\n${extra.join(", ")}` : evidence;
};

/** The model's reply with plain line endings and its headings at the start of their lines: every step below finds a section
 *  by "## " there, so " ## Projects rewrites" would pass unread and unchecked. */
const tidyHeadings = (md: string) => md.replace(/\r\n?/g, "\n").replace(/^[ \t]+(?=#{1,4}\s)/gm, "");

/** Steps 2–4: skills, skill counts and the score. Deterministic: same input, same output. */
export function finalizeDeterministic(mdIn: string, src: MakeoverSources, factChecked: string[] = [], given: Map<string, string> = new Map()): Finalised {
  // Windows line endings (\r\n) would hide every bullet from the line readers below. The headline angle labels come
  // off first (every step below reads plain headlines) and go back on at the end.
  const { md, angles: found } = stripHeadlineAngles(tidyHeadings(mdIn));
  const angles = new Map([...given, ...found]);
  const lines = readSkillLines(md);
  const skillsChecked = !!factsText(src).trim();
  // A listed skill is verified by the same evidence the job match uses: profile (Education too), numbers answers and
  // target role (see skillEvidence).
  const { verified, suggested } = skillsChecked ? verifySkills(lines, skillEvidence(src)) : { verified: lines.verified.map((s) => s.name), suggested: lines.suggested };
  const mode: ExperienceMode = src.profileText.trim() ? experienceMode(src.profileText) : "roles";
  const jmT0 = Date.now();
  jmTry("STAGE validator", () =>
    jmLog("STAGE validator", {
      ranIn: WHERE,
      check: "verifySkills (each listed skill must be in the evidence: profile + education + numbers answers + target role, by lemma, phrase content words or taxonomy variant)",
      skillsChecked,
      listedAsVerified: lines.verified.map((x) => x.name),
      listedAsLearn: lines.suggested.map((x) => x.name),
      keptVerified: [...verified],
      movedToLearn: lines.verified.map((x) => x.name).filter((n) => !verified.some((v) => normalise(v).trim() === normalise(n).trim())),
      learnAfter: suggested.map((x) => x.name),
    }),
  );
  const orig = src.profileText;
  let out = md;
  // No work experience in what they gave (no role, dates or Experience heading): whatever the model wrote, no
  // Experience bullets (a short note instead), an About made only of their own facts, and headlines without
  // invented results.
  if (src.profileText.trim()) {
    out = !profileDetail(src.profileText).hasExperience
      ? jmStep("groundWithoutExperience", "no experience in the profile: no bullets, About from their facts only, no invented results", out, orig, (m) => groundWithoutExperience(m, src))
      : jmStep("groundExperience", "each bullet: no tool/skill or number they never gave, <=2 new content words unless 60% is theirs; else back to their own bullet (or removed)", out, orig, (m) => groundExperience(m, src));
    // Work written as sentences under a role is checked as the bullets it should be; text above the first role is nobody's.
    out = jmStep("bulletProse", "sentences under a role become bullets, so each is checked", out, orig, (m) => bulletProse(m));
    if (profileDetail(src.profileText).hasExperience) out = jmStep("groundExperience (prose)", "the same check for bullets made from sentences", out, orig, (m) => groundExperience(m, src));
    // Tenure first: a years figure they never wrote goes back to their own wording before any number is moved or gapped.
    out = jmStep("keepOwnTenure", "a years/months-of-experience figure they never wrote goes back to their own wording", out, orig, (m) => keepOwnTenure(m, src));
    out = jmStep("fillSections", "empty sections filled from their own facts", out, orig, (m) => fillSections(m, factsText(src)));
    out = jmStep("keepNumbersWithTheirFacts", "each real number stays on the bullet it measures", out, orig, (m) => keepNumbersWithTheirFacts(m, src));
    out = jmStep("upgradeUnchangedBullets", "bullets left in their own words get a stronger verb", out, orig, (m) => upgradeUnchangedBullets(m, src));
    out = jmStep("addFactNumbers", "their numbers answers added to the bullet they measure if the rewrite left them out", out, orig, (m) => addFactNumbers(m, src));
    out = jmStep("gapEveryBullet", "a bullet with no number gets an [add number] gap", out, orig, (m) => gapEveryBullet(m));
    out = jmStep("scrubFiller", "filler phrases removed", out, orig, (m) => scrubFiller(m, src));
    out = jmStep("enforceGrounding", "titles/employers/degrees/awards/projects/abbreviations/tenure/numbers nobody gave: number -> [add number], else segment/clause/line removed or back to their own bullet", out, orig, (m) => enforceGrounding(m, src));
    out = jmStep("gapEveryBullet (after grounding)", "at most one gap per bullet, at its end, none where a real number is", out, orig, (m) => gapEveryBullet(m));
    out = jmStep("dropRepeatedSuffixes", "the same suffix repeated across headlines removed", out, orig, (m) => dropRepeatedSuffixes(m));
    out = jmStep("ensureHeadlines", "five distinct headlines that are not their current one (made from their facts if needed)", out, orig, (m) => ensureHeadlines(m, src));
    out = jmStep("bestHeadlineFirst", "the best-scoring headline moved to option 1", out, orig, (m) => bestHeadlineFirst(m, src));
  }
  // An About whose every sentence made a claim they can't is their own About again, never an empty box.
  if (src.profileText.trim() && /^##\s+\**About section/im.test(out) && !section(out, "About section").trim()) {
    const theirs = parseOriginalProfile(src.profileText)?.about;
    if (theirs) out = replaceSection(out, "About section", theirs);
  }
  // Their projects, each rewritten from its own lines only, with its real Tech Stack line (a profile without work
  // experience gets these instead of an Experience section). No projects: no section.
  let projects: ProjectRewrite[] = [];
  if (src.profileText.trim()) {
    out = jmStep("groundProjects", "each project: verb-led bullets grounded in that project's own text, at most one [add …] where a metric is plausible, its real Tech Stack line", out, orig, (m) => {
      const r = groundProjects(m, src, bulletGrounded);
      projects = r.projects;
      return r.md;
    });
  }
  // What to fix on LinkedIn itself (typos, claims no project shows, missing basics), and for a profile without work
  // experience, how to get some. Advice only: nothing here is a claim about them.
  const issues = src.profileText.trim() ? profileIssues(src) : [];
  const advice = mode === "none" && src.profileText.trim() ? noExperienceAdvice(src, issues) : [];
  if (issues.length) out = upsertSection(out, "Fix on LinkedIn", renderIssues(issues), ["Headlines", "About section"]);
  else if (/^##\s+\**Fix on LinkedIn/im.test(out)) out = removeSection(out, "Fix on LinkedIn");
  if (advice.length) out = upsertSection(out, "Build experience", advice.map((a) => `- ${a}`).join("\n"), ["Skills", "Featured section ideas", "First 10 posts"]);
  else if (/^##\s+\**Build experience/im.test(out)) out = removeSection(out, "Build experience");
  out = jmStep("safeFeatured", "Featured ideas that expose internal documents get a note, credentials removed", out, orig, (m) => safeFeatured(m));
  // The most relevant skills first (the target role, then the job posts, then what the rewrite itself uses), repeats merged.
  const skillCtx = {
    target: src.target,
    jobPosts: src.jobPosts,
    headline: items(section(out, "Headlines")).join("\n"),
    about: section(out, "About section"),
    experience: section(out, "Experience rewrites"),
  };
  // A job-post keyword their own words show is never lost in the rewrite: one the draft no longer has anywhere goes into
  // Verified Skills (and out of "Learn, or add only if true", where it never belonged).
  jmTry("STAGE validator", () =>
    jmLog("STAGE validator", {
      ranIn: WHERE,
      check: "evidencedKeywordsMissing + otherWordsKeywordIds (job keywords their words show: put back into Verified Skills / taken out of Learn)",
      addedToVerified: evidencedKeywordsMissing(out, src, verified),
      takenOutOfLearnIds: otherWordsKeywordIds(src),
    }),
  );
  for (const name of evidencedKeywordsMissing(out, src, verified)) {
    verified.push(name);
    const key = normalise(baseSkillName(name)).trim();
    for (let at = suggested.findIndex((x) => normalise(baseSkillName(x.name)).trim() === key); at >= 0; at = suggested.findIndex((x) => normalise(baseSkillName(x.name)).trim() === key)) suggested.splice(at, 1);
  }
  // A job-post keyword their own work shows in other words ("onboarding drop-offs" → Funnel analysis) is something they
  // have done, not something to learn: never under "Learn, or add only if true".
  // The same for any keyword the job match already counts for the original (a "Computer Science degree" for a BTech in CSE):
  // it is theirs, so it is never something to learn, even where it is not a skill to list.
  const theirs = factsText(src);
  for (let at = suggested.findIndex((x) => holdsDegree(x.name, theirs)); at >= 0; at = suggested.findIndex((x) => holdsDegree(x.name, theirs))) suggested.splice(at, 1);
  for (const id of [...otherWordsKeywordIds(src), ...matchedKeywordIds(src)]) {
    for (let at = suggested.findIndex((x) => learnKeyOf(x.name, id)); at >= 0; at = suggested.findIndex((x) => learnKeyOf(x.name, id))) suggested.splice(at, 1);
  }
  // Never fewer skills than they had: every skill they list (typos fixed), every Tech Stack term and every tool their
  // own About names stays, unless it is one of the "Learn, or add only if true" ones.
  if (src.profileText.trim()) {
    const all = skillUnion(verified, src, suggested.map((x) => x.name));
    jmTry("STAGE validator", () => jmLog("STAGE validator", { ranIn: WHERE, check: "skillUnion (original skills with typos fixed + Tech Stack terms + About tools; none dropped)", before: [...verified], added: all.filter((x) => !verified.includes(x)) }));
    verified.splice(0, verified.length, ...all);
  }
  const ordered = orderSkills(verified, skillCtx).slice(0, MAX_SKILLS);
  verified.splice(0, verified.length, ...ordered);
  if (section(out, "Skills").trim() || lines.verified.length || lines.suggested.length) out = replaceSection(out, "Skills", renderSkills(verified, suggested, skillPins(verified, skillCtx)));
  out = fixSkillCounts(out, verified.length);
  out = labelHeadlines(out, angles);
  const { md: done, before, after } = settleScore(out, src);
  // An About that is the original with a few words changed: flagged (finalizeMakeover has already asked once more).
  const warnings: string[] = [];
  const origAbout = parseOriginalProfile(src.profileText)?.about ?? "";
  const newAbout = section(done, "About section").trim();
  const similarity = origAbout && newAbout ? aboutSimilarity(origAbout, newAbout) : 0;
  if (similarity > ABOUT_SIMILAR) warnings.push(ABOUT_WARNING);
  jmTry("STAGE validator", () => jmLog("STAGE validator", { ranIn: WHERE, check: "About really rewritten (similarity to the original, contractions expanded: max of word Jaccard and edit ratio)", similarity, limit: ABOUT_SIMILAR, warning: similarity > ABOUT_SIMILAR ? ABOUT_WARNING : null }));
  if (jmEnabled() && src.profileText.trim()) {
    logFallbackCheck(WHERE, done, src.profileText);
    jmLog("STAGE validator", { ranIn: WHERE, check: "finalizeDeterministic done", learnOrAddOnlyIfTrue: suggested.map((x) => x.name), verifiedSkills: [...verified], scoreBefore: before?.total ?? null, scoreAfter: after.total, ms: Date.now() - jmT0 });
  }
  return { md: done, factChecked, skillsChecked, verifiedSkills: verified, suggestedSkills: suggested, before, after, experienceMode: mode, projects, noExperienceAdvice: advice, profileIssues: issues, warnings };
}

/** A ## section's body replaced, or the section added before the first of `before` that exists. */
function upsertSection(md: string, heading: string, body: string, before: string[]): string {
  return new RegExp(`^##\\s+\\**${heading}`, "im").test(md) ? replaceSection(md, heading, body) : insertSectionBefore(md, before, heading, body);
}

/** No list mark left alone by a removed line, and no runs of blank lines. */
const tidyMd = (md: string) => md.replace(/^[ \t]*(?:[-*•]|\d+[.)])[ \t]*$\n?/gm, "").replace(/\n{3,}/g, "\n\n").trim() + "\n";
const sameScore = (a: ProfileScore, b: ProfileScore) => a.total === b.total && a.areas.every((x, i) => x.value === b.areas[i]?.value);

/**
 * Writes the score into the report and makes sure it is the score of the text as returned: the finished report is
 * scored again exactly as "Check again" scores it (same function, same text), and while that differs from what was
 * written, the score is written again from the finished text. The score section itself is never read by the scorer,
 * so this settles at once; the loop is the guarantee that the promised "after" and "Check again" never disagree.
 */
export function settleScore(md: string, src: MakeoverSources): { md: string; before: ProfileScore | null; after: ProfileScore } {
  let { before, after } = scoresFor(md, src);
  let out = tidyMd(injectScore(md, before, after));
  for (let i = 0; i < 3; i++) {
    const again = scoresFor(out, src);
    if (sameScore(again.after, after) && (!before || !again.before || sameScore(again.before, before))) break;
    ({ before, after } = again);
    out = tidyMd(injectScore(out, before, after));
  }
  return { md: out, before, after };
}

// ─── Every role rewritten, the oldest too ───

export const DEEPEN_SYSTEM = "You rewrite the experience bullets of one role on a LinkedIn profile. You use only the facts you are given and never add a tool, number, team, duty or outcome.";

export interface WeakRole {
  heading: string;
  /** The bullets as they came back, most of them still the person's own wording. */
  bullets: string[];
}

/** Roles whose bullets are still mostly the person's own words (half or more): the rewrite did not really touch them. */
export function weakRoles(md: string, src: MakeoverSources): WeakRole[] {
  const own = ownLineKeys(src.profileText);
  const parts = section(md, "Experience rewrites").split(/^(?=###\s)/m).filter((p) => /^###\s/.test(p));
  const out: WeakRole[] = [];
  for (const part of parts) {
    const lines = part.split("\n");
    const bullets = lines.filter((l) => BULLET_LINE.test(l)).map((l) => l.match(BULLET_LINE)![3].trim());
    if (!bullets.length) continue;
    const same = bullets.filter((b) => own.has(lineKey(b))).length;
    if (same / bullets.length >= 0.5) out.push({ heading: lines[0].replace(/^###\s+/, "").trim(), bullets });
  }
  return out;
}

/** The request to rewrite one role's bullets, one for one. */
export function deepenMessages(role: WeakRole, src: MakeoverSources): FcMessage[] {
  const answers = src.impactAnswers.map((a, i) => (a?.trim() ? `${IMPACT_LABELS[i] ?? "Answer"}: ${a.trim()}` : "")).filter(Boolean);
  const text = [
    "SOURCE — the only facts you may use:",
    `=== THEIR PROFILE ===\n${src.profileText.trim().slice(0, 20_000)}`,
    answers.length ? `=== THEIR OWN ANSWERS ===\n${answers.join("\n")}` : "",
    "=== END OF SOURCE ===",
    `ROLE: ${role.heading}`,
    `Their bullets for this role, still in their own words:\n${role.bullets.map((b) => `- ${b}`).join("\n")}`,
    [
      `Rewrite these ${role.bullets.length} bullet${role.bullets.length === 1 ? "" : "s"}, one for one and in the same order. Each new bullet: a strong past-tense action verb + what they did + for whom, where or with what (only as the source says) + the result they gave, or a gap such as [add number] or [add result] where they gave none.`,
      'Example: "Built SQL dashboards on merchant onboarding drop-offs" → "Built [add number] SQL dashboards that tracked merchant onboarding drop-offs, [add result]".',
      'Never keep a bullet word for word. Never add a tool, number, team, duty or outcome the source does not state, and never use a stronger verb that claims more ("Worked on" is not "Led").',
      `Return only a "-" list of exactly ${role.bullets.length} bullet${role.bullets.length === 1 ? "" : "s"}.`,
    ].join("\n"),
  ]
    .filter(Boolean)
    .join("\n\n");
  return [
    { role: "system", content: DEEPEN_SYSTEM },
    { role: "user", content: text },
  ];
}

/** A role's rewritten bullets put into the result, each only when it is a real rewrite (not their wording, not a one-word
 *  swap unless it carries a gap) that adds nothing the source does not say; anything else keeps the bullet it had. */
export function applyDeepened(md: string, role: WeakRole, reply: string, src: MakeoverSources): string {
  const list = items(reply);
  if (list.length !== role.bullets.length) return md;
  const own = ownLineKeys(src.profileText);
  const facts = factsText(src);
  const accept = list.map((nb, i) => {
    const was = role.bullets[i];
    const real = !own.has(lineKey(nb)) && lineKey(nb) !== lineKey(was) && (GAPS.test(nb.replace(/\s+$/, "")) || !isNearCopy(nb, was));
    GAPS.lastIndex = 0;
    return real && bulletGrounded(nb, facts) ? nb : null;
  });
  if (!accept.some(Boolean)) return md;
  const parts = section(md, "Experience rewrites").split(/^(?=###\s)/m);
  const fixed = parts.map((part) => {
    if (!/^###\s/.test(part) || part.split("\n")[0].replace(/^###\s+/, "").trim() !== role.heading) return part;
    let k = -1;
    return part
      .split("\n")
      .map((line) => {
        const m = line.match(BULLET_LINE);
        if (!m) return line;
        k++;
        return accept[k] ? `${m[1]}${m[2]} ${accept[k]}` : line;
      })
      .join("\n");
  });
  return replaceSection(md, "Experience rewrites", fixed.join(""));
}

export const HEADLINE_RETRY_SYSTEM = "You write LinkedIn headline options. You use only the facts you are given and never add a tool, skill, number or claim.";

/** The request for more headline options when the first ones came back too few, repeated, or as their current one. */
export function headlineRetryMessages(src: MakeoverSources, keep: string[], need: number): FcMessage[] {
  const p = parseOriginalProfile(src.profileText);
  const answers = src.impactAnswers.map((a, i) => (a?.trim() ? `${IMPACT_LABELS[i] ?? "Answer"}: ${a.trim()}` : "")).filter(Boolean);
  const text = [
    "SOURCE — the only facts you may use:",
    `=== THEIR PROFILE ===\n${src.profileText.trim().slice(0, 20_000)}`,
    answers.length ? `=== THEIR OWN ANSWERS ===\n${answers.join("\n")}` : "",
    src.target?.trim() ? `=== THE ROLE THEY ARE AIMING FOR (a goal, not experience) ===\n${src.target.trim()}` : "",
    "=== END OF SOURCE ===",
    `Their current headline (do not repeat it): ${p?.headline ?? "(none)"}`,
    keep.length ? `Options they already have (do not repeat them):\n${keep.map((h) => `- ${h}`).join("\n")}` : "",
    `Write ${need} new LinkedIn headline option${need === 1 ? "" : "s"}, each clearly different from the others and from the ones above, each 150 to 215 characters: their target role, their domain and skills, and a result or number only where they gave one. Never end two options with the same phrase. Return only a numbered list.`,
  ]
    .filter(Boolean)
    .join("\n\n");
  return [
    { role: "system", content: HEADLINE_RETRY_SYSTEM },
    { role: "user", content: text },
  ];
}

/** Everything after the model answers: the fact-check pass (when deps are given), more headlines if fewer than five
 *  different ones are left, then steps 2–4. */
export async function finalizeMakeover(mdIn: string, src: MakeoverSources, deps?: FactCheckDeps): Promise<Finalised> {
  // The headline angle labels are kept aside for the checks below and put back by finalizeDeterministic.
  const { md, angles } = stripHeadlineAngles(tidyHeadings(mdIn));
  let draft = md;
  let factChecked: string[] = [];
  if (deps && (src.profileText.trim() || deps.images?.length) && DRAFT_PARTS.some((p) => section(md, p.start).trim())) {
    const jmT = Date.now();
    const jmMsgs = factCheckMessages(md, src, deps.images ?? []);
    const reply = await within(
      deps.chat(jmMsgs, { model: deps.model, maxTokens: 4000, temperature: 0 }),
      deps.timeoutMs ?? 40_000,
    );
    if (reply?.trim()) ({ md: draft, replaced: factChecked } = spliceFactChecked(md, reply, src));
    jmTry("STAGE validator", () =>
      jmLog("STAGE validator", {
        ranIn: WHERE,
        check: "fact-check pass (model call: rewrite any line that claims what the profile does not show)",
        settings: { model: deps.model, maxTokens: 4000, temperature: 0, timeoutMs: deps.timeoutMs ?? 40_000 },
        prompt: jmMsgs.map((m) => ({ role: m.role, content: typeof m.content === "string" ? m.content : m.content })),
        result: reply?.trim() ? "reply received" : "no reply (timeout, error or empty): draft kept as is",
        reply: reply ?? null,
        linesReplaced: factChecked,
        draftChanged: draft !== md,
        retries: 0,
        ms: Date.now() - jmT,
      }),
    );
  }
  // Fewer than five different headlines that are not their current one: ask once more, keep only the options that
  // add nothing of their own (the rest are made from their facts in finalizeDeterministic).
  const heads = section(draft, "Headlines");
  if (deps && heads.trim() && src.profileText.trim()) {
    const good = distinctHeadlines(items(heads), src).filter((h) => headlineSafe(h, src));
    jmTry("STAGE validator", () => {
      const all = items(heads);
      jmLog("STAGE validator", {
        ranIn: WHERE,
        check: "headlines: distinct, not their current headline, no tool or number they never gave (target role allowed)",
        headlines: all.map((h) => ({
          headline: h,
          pass: good.includes(h),
          reason: good.includes(h) ? "ok" : !headlineSafe(h, src) ? "adds a tool/skill or number not in profile + numbers + target" : "repeat, their current headline (or near copy), another line of theirs, or too long",
        })),
        retryNeeded: good.length < 5,
      });
    });
    if (good.length < 5) {
      const jmT = Date.now();
      const reply = await within(
        deps.chat(headlineRetryMessages(src, good, 5 - good.length), { model: deps.model, maxTokens: 800, temperature: 0.7 }),
        Math.min(deps.timeoutMs ?? 40_000, 20_000),
      );
      const more = items(reply ?? "").filter((h) => headlineSafe(h, src) && (profileDetail(src.profileText).hasExperience || grounded(h, factsText(src))));
      const list = distinctHeadlines([...good, ...more], src).slice(0, 5);
      if (list.length > good.length) draft = replaceSection(draft, "Headlines", list.map((h, i) => `${i + 1}. ${h}`).join("\n"));
      jmTry("STAGE validator", () =>
        jmLog("STAGE validator", {
          ranIn: WHERE,
          check: "headline retry (model call, once)",
          settings: { model: deps.model, maxTokens: 800, temperature: 0.7 },
          prompt: headlineRetryMessages(src, good, 5 - good.length),
          reply: reply ?? null,
          rejected: items(reply ?? "").filter((h) => !more.includes(h)),
          accepted: list.slice(good.length),
          retries: 1,
          ms: Date.now() - jmT,
        }),
      );
    }
  }
  // Roles that still read like their own wording (the oldest one, usually): one more request each, for just that role.
  if (deps && profileDetail(src.profileText).hasExperience) {
    const weak = weakRoles(draft, src);
    jmTry("STAGE validator", () => jmLog("STAGE validator", { ranIn: WHERE, check: "weakRoles (roles still in their own wording get one more model request each)", weakRoles: weak }));
    if (weak.length) {
      const jmT = Date.now();
      const replies = await Promise.all(weak.map((w) => within(deps.chat(deepenMessages(w, src), { model: deps.model, maxTokens: 900, temperature: 0.4 }), Math.min(deps.timeoutMs ?? 40_000, 20_000))));
      weak.forEach((w, i) => {
        const jmBefore = draft;
        if (replies[i]?.trim()) draft = applyDeepened(draft, w, replies[i]!, src);
        jmTry("STAGE validator", () =>
          jmLog("STAGE validator", {
            ranIn: WHERE,
            check: "deepen weak role (model call)",
            settings: { model: deps.model, maxTokens: 900, temperature: 0.4 },
            role: w,
            prompt: deepenMessages(w, src),
            reply: replies[i] ?? null,
            applied: draft !== jmBefore,
            result: !replies[i]?.trim() ? "no reply: role kept as is" : draft !== jmBefore ? "applied" : "reply rejected by the checks: role kept as is",
            ms: Date.now() - jmT,
          }),
        );
      });
    }
  }
  // An About that is the original with a few words changed ("I'm" → "I am"): asked for once more, with their own proof
  // points (projects or roles). The new one is used only when it is really less like the original, adds no tool or
  // number they never gave and fits LinkedIn's limit; otherwise finalizeDeterministic flags "About barely changed".
  if (deps && src.profileText.trim()) {
    const original = parseOriginalProfile(src.profileText)?.about ?? "";
    const about = section(draft, "About section").trim();
    const sim = original && about ? aboutSimilarity(original, about) : 0;
    if (sim > ABOUT_SIMILAR) {
      const messages = aboutRetryMessages(src, about, original);
      const jmT = Date.now();
      const reply = await within(deps.chat(messages, { model: deps.model, maxTokens: 1200, temperature: 0.5 }), Math.min(deps.timeoutMs ?? 40_000, 20_000));
      const next = aboutFromReply(reply ?? "");
      const nextSim = next ? aboutSimilarity(original, next) : 1;
      const adds = !!next && addsTermOrNumber(next, [factsText(src), src.target ?? ""].join("\n"));
      const used = !!next && nextSim < sim && !adds && Array.from(next).length <= LIMITS.about;
      if (used) draft = replaceSection(draft, "About section", next);
      jmTry("STAGE about-retry", () =>
        jmLog("STAGE about-retry", {
          ranIn: WHERE,
          check: `About similarity to the original ${sim} > ${ABOUT_SIMILAR}: asked once more with their proof points`,
          prompt: messages,
          reply: reply ?? null,
          similarityAfter: next ? nextSim : null,
          result: used ? "used" : !next ? "no reply: kept, will be flagged" : adds ? "rejected: adds a tool or number they never gave" : nextSim >= sim ? "rejected: not less like the original" : "rejected: over LinkedIn's limit",
          ms: Date.now() - jmT,
        }),
      );
    }
  }
  // Anything that still claims a title, employer, degree, award, project, abbreviation, tenure or number they never
  // gave: those lines are asked for again (twice at most), each answer checked the same way before it is used. What
  // is still unsupported after that is taken out by enforceGrounding in finalizeDeterministic.
  if (deps && (src.profileText.trim() || src.impactAnswers.some((a) => a?.trim()))) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const issues = groundingIssues(draft, src);
      jmTry("STAGE validator", () => jmLog("STAGE validator", { ranIn: WHERE, check: `grounding validator, attempt ${attempt + 1} of 2 (claims nobody gave)`, result: issues.length ? "fail" : "pass", issues }));
      if (!issues.length) break;
      const { messages, lines } = groundingRepairMessages(src, issues);
      const jmT = Date.now();
      const reply = await within(deps.chat(messages, { model: deps.model, maxTokens: 1500, temperature: 0 }), Math.min(deps.timeoutMs ?? 40_000, 20_000));
      const jmBefore = draft;
      if (reply?.trim()) draft = applyGroundingRepair(draft, src, lines, reply);
      jmTry("STAGE validator", () =>
        jmLog("STAGE validator", {
          ranIn: WHERE,
          check: `grounding repair (model call), attempt ${attempt + 1}`,
          settings: { model: deps.model, maxTokens: 1500, temperature: 0 },
          prompt: messages,
          reply: reply ?? null,
          draftChanged: draft !== jmBefore,
          ms: Date.now() - jmT,
        }),
      );
      if (!reply?.trim()) break;
    }
  }
  return finalizeDeterministic(draft, src, factChecked, angles);
}
