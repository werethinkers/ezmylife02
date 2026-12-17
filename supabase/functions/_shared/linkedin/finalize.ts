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
import { hasSkill, keywordMatch, normalise } from "./keywords.ts";
import { isSkillName, parseOriginalProfile, profileDetail, skillLineText } from "./profile.ts";
import { partsFromText, scoreDraft, scoreProfile, type ProfileScore } from "./score.ts";
import { removeSection, replaceSection, section } from "./text.ts";

export const LINKEDIN_APP = "linkedin-profile-makeover";

/** The three optional impact answers, by the labels the form sends them under (checked against the app
 *  definition in the tests). Their facts count as the person's own, like the profile. */
export const IMPACT_LABELS = ["What did you build or own?", "How many users / customers / team members?", "What measurable result did you get?"];
export const VERIFIED_HEADING = "Verified Skills (from your profile — ready to add to LinkedIn)";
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
}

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
  return [
    `Today's date: ${today}. Work out every duration from the role's dates and this date; never write one that contradicts them (a role that started in March 2024 is not "over the past year").`,
    roles.length ? `Role durations, worked out by the app from the dates in the profile (use these):\n${roles.map((r) => `- ${r}`).join("\n")}` : "",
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
    let l = skillLineText(raw) ?? "";
    if (!l) continue;
    // "Languages: Go, Python" — a label, then the list.
    const label = l.match(/^[A-Za-z][A-Za-z /&]{1,24}:\s+(.*,.*)$/);
    if (label) l = label[1];
    const [head, ...why] = l.split(/\s+[—–-]\s+|:\s+/);
    const note = why.join(" — ").trim() || undefined;
    for (const name of head.split(/\s*[,;|•·]\s*/)) {
      const n = name.replace(/\s*\((?:mentioned|in|asked)\b.*?\)/gi, "").replace(/[.]+$/, "").trim();
      if (isSkillName(n)) out.push({ name: n, note: head.includes(",") ? undefined : note });
    }
  }
  return out;
}

/** The Skills section as the model wrote it: its "verified" and its "suggested" lines (older headings too). */
export function readSkillLines(md: string): { verified: SkillLine[]; suggested: SkillLine[] } {
  const text = section(md.replace(/\r\n?/g, "\n"), "Skills");
  const parts = text.split(/^(?=###\s)/m);
  const isSuggested = (p: string) => /^###\s+\**\s*(missing|suggest|learn)/i.test(p);
  const body = (p: string) => p.replace(/^###[^\n]*\n?/, "");
  return {
    verified: skillLines(parts.filter((p) => !isSuggested(p)).map((p) => (/^###\s/.test(p) ? body(p) : p)).join("\n")),
    suggested: skillLines(parts.filter(isSuggested).map(body).join("\n")),
  };
}

/** Every skill the model listed, sorted by the person's own text: found → verified, otherwise → suggested. */
export function verifySkills(lines: { verified: SkillLine[]; suggested: SkillLine[] }, sourceText: string): { verified: string[]; suggested: SkillLine[] } {
  const norm = normalise(sourceText);
  const seen = new Set<string>();
  const verified: string[] = [];
  const suggested: SkillLine[] = [];
  for (const s of [...lines.verified, ...lines.suggested]) {
    const id = normalise(s.name).trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    if (hasSkill(sourceText, s.name, norm)) verified.push(s.name);
    else suggested.push(lines.suggested.find((x) => normalise(x.name).trim() === id) ?? { name: s.name, note: "not in your profile yet" });
  }
  return { verified, suggested };
}

/** The rebuilt Skills section: the verified ones, then the ones to learn or add only if true. */
export function renderSkills(verified: string[], suggested: SkillLine[]): string {
  return [
    `### ${VERIFIED_HEADING}`,
    verified.length ? verified.map((s) => `- ${s}`).join("\n") : "- None found in the profile text you shared yet.",
    "",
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
export function scoresFor(md: string, src: Pick<MakeoverSources, "profileText" | "jobPosts">): { before: ProfileScore | null; after: ProfileScore } {
  const original = src.profileText.trim() ? src.profileText : undefined;
  return {
    before: original ? scoreProfile(partsFromText(original), keywordMatch(src.jobPosts, original)) : null,
    after: scoreDraft(md, src.jobPosts, original).score,
  };
}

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
      '1. Delete or revert every claim, metric, number, tool, technology, duty, deliverable or outcome the SOURCE does not directly state. Do not replace it with something else. Example: if the source only says "Wrote unit tests", keep that bullet about writing unit tests and remove additions such as "integration test suites", "fixing critical bugs in old code" or "zero-regression deployments". [add number] and [add detail] gaps may stay.',
      "2. Make every duration match the role's dates and today's date (use the role durations above). Remove or fix any that contradict them.",
      "3. Fix spelling and grammar mistakes (for example \"Authore\" → \"Authored\").",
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
 *  list, the same number of roles); anything missing or broken keeps the first draft's version. */
export function spliceFactChecked(md: string, reply: string): { md: string; replaced: string[] } {
  let out = md;
  const replaced: string[] = [];
  for (const p of DRAFT_PARTS) {
    const was = section(md, p.start).trim();
    const now = section(reply.replace(/\r\n?/g, "\n"), p.start).trim();
    if (!was || !now) continue;
    if (p.start === "Headlines" && !/^\s*(?:[-*•]|\d+[.)])\s+\S/m.test(now)) continue;
    if (p.start === "Experience rewrites" && roleCount(now) !== roleCount(was)) continue;
    if (now.length < was.length * 0.3) continue;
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
}

/** Steps 2–4: skills, skill counts and the score. Deterministic: same input, same output. */
export function finalizeDeterministic(md: string, src: MakeoverSources, factChecked: string[] = []): Finalised {
  const source = [src.profileText, ...src.impactAnswers].filter((x) => x?.trim()).join("\n");
  const lines = readSkillLines(md);
  const skillsChecked = !!source.trim();
  const { verified, suggested } = skillsChecked ? verifySkills(lines, source) : { verified: lines.verified.map((s) => s.name), suggested: lines.suggested };
  let out = md;
  // No work experience in what they gave (no role, dates or Experience heading): no Experience section, whatever
  // the model wrote, so a thin profile never gets invented bullets.
  if (src.profileText.trim() && !profileDetail(src.profileText).hasExperience) out = removeSection(out, "Experience rewrites");
  if (section(out, "Skills").trim() || lines.verified.length || lines.suggested.length) out = replaceSection(out, "Skills", renderSkills(verified, suggested));
  out = fixSkillCounts(out, verified.length);
  const { before, after } = scoresFor(out, src);
  out = injectScore(out, before, after);
  return { md: out.replace(/\n{3,}/g, "\n\n").trim() + "\n", factChecked, skillsChecked, verifiedSkills: verified, suggestedSkills: suggested, before, after };
}

/** Everything after the model answers: the fact-check pass (when deps are given), then steps 2–4. */
export async function finalizeMakeover(md: string, src: MakeoverSources, deps?: FactCheckDeps): Promise<Finalised> {
  let draft = md;
  let factChecked: string[] = [];
  if (deps && (src.profileText.trim() || deps.images?.length) && DRAFT_PARTS.some((p) => section(md, p.start).trim())) {
    const reply = await within(
      deps.chat(factCheckMessages(md, src, deps.images ?? []), { model: deps.model, maxTokens: 4000, temperature: 0 }),
      deps.timeoutMs ?? 40_000,
    );
    if (reply?.trim()) ({ md: draft, replaced: factChecked } = spliceFactChecked(md, reply));
  }
  return finalizeDeterministic(draft, src, factChecked);
}
