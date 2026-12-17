/*
 * The LinkedIn Profile Checker: one deterministic score out of 100 for any profile text, in the browser
 * (no AI, no credits, instant), so the same profile always gets the same score and "Check again" can
 * show a true before → after. Four areas of 25 points:
 *   Headline        length within LinkedIn's 220, a role, skill/domain keywords, what they deliver
 *   About           present, length within LinkedIn's 2,600, first person, readable, a real number
 *   Experience      roles, detail per role, bullets with numbers, bullets that start with an action verb
 *   Skills/Keywords skills listed, plus job-post keyword match when posts are given (else keyword range)
 * Each check that misses points becomes a quick win worth those points. "[add number]" gaps never count.
 * The score made at generation is also sent to the AI, which must use these exact numbers (see the
 * LinkedIn Profile Makeover prompt in scripts/flagship/data/careers.mjs).
 */
import { keywordMatch, normalise, type KeywordMatch } from "./keywordMatch";
import { LIMITS, draftSkills, parseOriginalProfile, parseRewritten, type Role } from "./linkedinSections";

export interface ProfileParts {
  headline?: string;
  about?: string;
  roles: Role[];
  skills: string[];
}

export type AreaKey = "headline" | "about" | "experience" | "skills";

export interface ScoreArea {
  key: AreaKey;
  label: string;
  value: number;
  max: 25;
  /** What the checker saw, in a few words each (also sent to the AI to explain the score). */
  notes: string[];
}

export interface ProfileScore {
  total: number;
  areas: ScoreArea[];
  /** The checks that missed the most points first. */
  wins: { text: string; points: number }[];
}

const GAP = /\[add [^\]\n]*\]/gi;
/** The same, for a yes/no test (a /g pattern remembers where it stopped, which breaks .test in a loop). */
const HAS_GAP = /\[add [^\]\n]*\]/i;
/** A real number in the text: digits that are not a year range, once "[add number]" gaps are taken out. */
const hasNumber = (s: string) => /\d/.test(s.replace(GAP, "").replace(/\b(19|20)\d{2}\b/g, ""));
const ROLE = /\b(manager|engineer|developer|analyst|designer|consultant|lead|head|director|founder|co-founder|specialist|scientist|architect|marketer|accountant|teacher|professor|doctor|lawyer|advocate|writer|officer|executive|associate|intern|student|recruiter|strategist|owner|partner|ca|cfo|ceo|cto|coo|pm|sde|qa)\b/i;
const VALUE = /\b(help|helping|build|building|drive|driving|grow|growing|scale|scaling|launch|launching|ship|shipping|deliver|delivering|turn|turning|cut|reduce|increase|improve|improving)\w*/i;
const ACTION = new Set(
  ("led lead built build launched launch drove drive grew grow increased increase reduced reduce cut managed manage designed design developed develop created create " +
    "delivered deliver improved improve owned own ran run shipped ship scaled scale wrote write analysed analyzed analyse analyze implemented implement negotiated " +
    "trained mentored coached automated automate optimised optimized achieved saved won hired established set started founded spearheaded headed directed " +
    "streamlined redesigned rebuilt migrated introduced partnered collaborated coordinated planned organised organized resolved closed generated secured")
    .split(" "),
);

/** The checker's dictionary terms (skills, tools, domains) a text uses: a rough measure of keyword range. */
function keywordRange(text: string, verifyIn?: string): number {
  const n = normalise(text);
  const v = verifyIn === undefined ? null : normalise(verifyIn);
  const terms = ["python", "sql", "excel", "java", "react", "aws", "jira", "figma", "tableau", "power bi", "payment", "upi", "fintech", "saa", "b2b", "b2c", "seo", "crm",
    "salesforce", "agile", "scrum", "roadmap", "user research", "a/b testing", "analytic", "dashboard", "kpi", "okr", "stakeholder", "go to market", "product strategy",
    "machine learning", "data analysi", "marketing", "sale", "lending", "risk", "compliance", "budget", "forecast", "leadership", "mentor", "api", "cloud", "docker",
    "kubernete", "git", "linux", "javascript", "typescript", "node.js", "ux", "ui", "growth", "retention", "subscription", "e commerce", "operation", "recruitment"];
  return terms.filter((t) => n.includes(` ${t}`) && (!v || v.includes(` ${t}`))).length;
}

/** Bullet lines of a role (or its sentences, when it has no bullets), without its title and dates. */
function bulletsOf(role: Role): string[] {
  const lines = role.text.split("\n").map((l) => l.trim()).filter(Boolean);
  const bullets = lines.filter((l) => /^([-*•▪●◦]|\d+[.)])\s+/.test(l)).map((l) => l.replace(/^([-*•▪●◦]|\d+[.)])\s+/, ""));
  if (bullets.length) return bullets;
  const body = lines.filter((l, i) => !(i < 3 && (role.heading.includes(l) || /\b(19|20)\d{2}\b/.test(l))));
  return (body.join(" ").match(/[^.!?]+[.!?]*/g) ?? []).map((s) => s.trim()).filter((s) => s.split(/\s+/).length >= 4);
}

function area(key: AreaKey, label: string): ScoreArea & { add: (pts: number, of: number, note: string, win?: string) => void; wins: ProfileScore["wins"] } {
  const a = {
    key,
    label,
    value: 0,
    max: 25 as const,
    notes: [] as string[],
    wins: [] as ProfileScore["wins"],
    add(pts: number, of: number, note: string, win?: string) {
      a.value += pts;
      a.notes.push(note);
      if (pts < of && win) a.wins.push({ text: win, points: of - pts });
    },
  };
  return a;
}

/** One score out of 100 for a profile, with the four areas and the quick wins worth the most points. */
export function scoreProfile(p: ProfileParts, matchIn?: KeywordMatch | null, opts: { verifyIn?: string } = {}): ProfileScore {
  // A job-post match with too little to go on scores as if no posts were given.
  const match = matchIn && !matchIn.tooFew && matchIn.percent !== null ? matchIn : null;
  // Headline (25)
  const h = area("headline", "Headline");
  const head = (p.headline ?? "").trim();
  const hLen = Array.from(head).length;
  h.add(head ? 5 : 0, 5, head ? "has a headline" : "no headline", "Write a headline: your role plus 2–3 skills or domains.");
  h.add(hLen > LIMITS.headline ? 0 : hLen >= 30 ? 5 : hLen ? 2 : 0, 5, `${hLen}/${LIMITS.headline} characters`, hLen > LIMITS.headline ? "Cut the headline to 220 characters or fewer." : "Use more of the headline: aim for 60–220 characters.");
  h.add(ROLE.test(head) ? 5 : 0, 5, ROLE.test(head) ? "names a role" : "no role named", "Name your role in the headline (e.g. Product Manager).");
  const hTerms = keywordRange(head);
  h.add(hTerms >= 2 ? 5 : hTerms === 1 ? 3 : 0, 5, `${hTerms} skill/domain keyword${hTerms === 1 ? "" : "s"}`, "Add 2–3 skills or domains to the headline, separated by |.");
  const jdHit = match?.matched.some((k) => normalise(head).includes(` ${k.id} `));
  const delivers = match ? !!jdHit : VALUE.test(head) || hasNumber(head);
  h.add(delivers ? 5 : 0, 5, match ? (jdHit ? "uses a job-post keyword" : "no job-post keyword") : delivers ? "says what you deliver" : "doesn't say what you deliver", match ? "Put one keyword the job posts ask for into your headline." : "Say what you deliver in the headline (e.g. Shipping payment features for merchants).");

  // About (25)
  const ab = area("about", "About");
  const about = (p.about ?? "").trim();
  const aLen = Array.from(about).length;
  ab.add(about ? 5 : 0, 5, about ? "has an About section" : "no About section", "Write an About section: who you help, how, and one result.");
  const lenPts = aLen > LIMITS.about ? 2 : aLen >= 600 ? 8 : aLen >= 300 ? 6 : aLen >= 100 ? 3 : aLen ? 1 : 0;
  ab.add(lenPts, 8, `${aLen.toLocaleString("en-IN")}/${LIMITS.about.toLocaleString("en-IN")} characters`, aLen > LIMITS.about ? "Cut the About section to 2,600 characters." : "Make the About section 600–2,600 characters long.");
  const firstPerson = /\b(i|i'm|im|i've|my|me)\b/i.test(about);
  ab.add(about && firstPerson ? 4 : 0, 4, firstPerson ? "first person" : "not in first person", "Write the About section in first person (I…).");
  const paras = about.split(/\n\s*\n/).filter((x) => x.trim()).length + (about.match(/^\s*[-•*]\s/gm)?.length ? 1 : 0);
  const sentences = about.split(/[.!?]+\s/).filter((x) => x.trim());
  const avgWords = sentences.length ? about.split(/\s+/).length / sentences.length : 0;
  const readable = (paras >= 2 ? 2 : 0) + (about && avgWords <= 28 ? 2 : 0);
  ab.add(readable, 4, `${paras} paragraph${paras === 1 ? "" : "s"}, ~${Math.round(avgWords)} words a sentence`, "Break the About section into short paragraphs or bullets.");
  ab.add(hasNumber(about) ? 4 : 0, 4, hasNumber(about) ? "has a real number" : "no real number", "Add one real number to the About section (users, % growth, team size).");

  // Experience (25)
  const ex = area("experience", "Experience");
  const roles = p.roles.filter((r) => r.text.trim());
  ex.add(roles.length ? 5 : 0, 5, `${roles.length} role${roles.length === 1 ? "" : "s"}`, "Add your roles to Experience, each with a short description.");
  const bullets = roles.flatMap(bulletsOf);
  const perRole = roles.length ? bullets.length / roles.length : 0;
  ex.add(perRole >= 3 ? 5 : perRole >= 2 ? 3 : perRole >= 1 ? 1 : 0, 5, `~${perRole.toFixed(1)} points per role`, "Give each role 3–5 bullet points.");
  const withNumbers = bullets.filter(hasNumber).length;
  const gaps = bullets.filter((b) => HAS_GAP.test(b)).length;
  const qPts = bullets.length ? Math.round((8 * withNumbers) / bullets.length) : 0;
  ex.add(qPts, 8, `${withNumbers} of ${bullets.length} bullets have a number`, gaps ? `Fill the [add number] gaps in your experience bullets (${gaps} bullet${gaps === 1 ? "" : "s"}).` : "Add a number to more experience bullets (users, %, ₹, time saved).");
  const verbs = bullets.filter((b) => ACTION.has((b.match(/^[a-z]+/i)?.[0] ?? "").toLowerCase())).length;
  const vPts = bullets.length ? Math.round((7 * verbs) / bullets.length) : 0;
  ex.add(vPts, 7, `${verbs} of ${bullets.length} bullets start with an action verb`, "Start each experience bullet with an action verb (Led, Built, Cut…).");

  // Skills / Keywords (25)
  const sk = area("skills", "Skills/Keywords");
  const n = p.skills.length;
  if (match) {
    sk.add(n >= 10 ? 10 : n >= 5 ? 6 : n ? 3 : 0, 10, `${n} skills listed`, "List at least 10 skills you really have.");
    const mPts = Math.round((15 * (match.percent ?? 0)) / 100);
    sk.add(mPts, 15, `${match.percent}% job-post keyword match`, match.missing.length ? `Add the job-post keywords you genuinely have (e.g. ${match.missing.slice(0, 3).map((k) => k.name).join(", ")}).` : undefined);
  } else {
    sk.add(n >= 15 ? 15 : n >= 10 ? 12 : n >= 5 ? 8 : n ? 4 : 0, 15, `${n} skills listed`, "List up to 15 skills you really have (LinkedIn shows your top ones).");
    const range = keywordRange([p.headline, p.about, ...p.roles.map((r) => r.text), ...p.skills].filter(Boolean).join("\n"), opts.verifyIn);
    sk.add(range >= 12 ? 10 : range >= 8 ? 7 : range >= 4 ? 4 : range ? 2 : 0, 10, `${range} distinct skill/domain keywords`, "Use the skills and domain words recruiters search for across your profile.");
  }

  const areas = [h, ab, ex, sk];
  return {
    total: areas.reduce((t, a) => t + a.value, 0),
    areas: areas.map(({ key, label, value, max, notes }) => ({ key, label, value, max, notes })),
    wins: areas.flatMap((a) => a.wins).sort((a, b) => b.points - a.points),
  };
}

/** A profile as pasted (or read from a PDF / .txt), ready to score. */
export function partsFromText(text: string): ProfileParts {
  const o = parseOriginalProfile(text);
  return { headline: o?.headline, about: o?.about, roles: o?.roles ?? [], skills: o?.skills ?? [] };
}

/** The rewritten draft in a makeover result: the first headline option, About, Experience, and only the
 *  "Verified Skills" (never the "Missing / Suggested Skills"). */
export function partsFromDraft(md: string): ProfileParts {
  const r = parseRewritten(md);
  return { headline: r.headlines[0], about: r.about, roles: r.roles, skills: draftSkills(md).verified };
}

/**
 * "Check again" on a rewritten draft, honestly: the draft's "Missing / Suggested Skills" never count, and
 * when the original profile is known a keyword or skill term counts only if the original has it too, so a
 * rewrite that slips a suggested tool into About ("…used in my projects") earns nothing for it.
 */
export function scoreDraft(md: string, jobPosts: string[], originalText?: string): { score: ProfileScore; match: KeywordMatch | null; parts: ProfileParts } {
  const parts = partsFromDraft(md);
  const verifyIn = originalText?.trim() ? originalText : undefined;
  const match = keywordMatch(jobPosts, partsText(parts), { alsoIn: verifyIn, exclude: draftSkills(md).suggested });
  return { score: scoreProfile(parts, match, { verifyIn }), match, parts };
}

/** The text of a profile's parts, for keyword matching. */
export const partsText = (p: ProfileParts) => [p.headline, p.about, ...p.roles.map((r) => `${r.heading}\n${r.text}`), p.skills.join(", ")].filter(Boolean).join("\n");
