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
import { keywordMatch, normalise, type KeywordMatch } from "./keywords.ts";
import { LIMITS, draftSkills, parseOriginalProfile, parseRewritten, type Role } from "./profile.ts";
import { isNearCopy, withoutInstructions } from "./text.ts";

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
  /** One line on why it scored this: what already earns full points (or, with none, what is missing). */
  why: string;
  /** The one change worth the most points here; absent at full marks. */
  fix?: string;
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
/** The real numbers in a text ("1,200", "18%"), years and "[add number]" gaps left out. */
const numbersOf = (s: string) =>
  (s.replace(GAP, "").match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => n.replace(/,/g, "").replace(/\.0+$/, "")).filter((n) => !/^(19|20)\d{2}$/.test(n));
/** A real number that is also in the person's own words (when those are given): a number the rewrite made up
 *  earns nothing. */
const hasNumberIn = (s: string, verifyIn?: string) => {
  const nums = numbersOf(s);
  if (!nums.length || verifyIn === undefined) return nums.length > 0;
  const known = new Set(numbersOf(verifyIn));
  return nums.some((n) => known.has(n));
};
/** "Says what you deliver" ("Shipping merchant features"), checked against the person's own words when given: the
 *  words after the verb must be theirs, so "Building scalable APIs" earns nothing for a profile that never says so. */
function deliversIn(head: string, verifyIn?: string): boolean {
  const m = head.match(VALUE);
  if (!m) return false;
  if (verifyIn === undefined) return true;
  const known = normalise(verifyIn);
  const after = head.slice((m.index ?? 0) + m[0].length).split(/[\s|,·]+/).map((w) => normalise(w).trim()).filter((w) => w.length > 3);
  return after.slice(0, 3).some((w) => known.includes(` ${w} `));
}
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

/** A keyword list rather than a sentence: mostly comma- or pipe-separated items ("Python, SQL, AWS, Docker"). */
const listy = (s: string) => {
  const words = s.split(/\s+/).filter(Boolean).length;
  const seps = (s.match(/[,|;•·]/g) ?? []).length;
  return seps >= 2 && seps * 3 >= words;
};

/** A real sentence about work done: 3+ words, not a keyword list, with an action verb or a past tense ("Wrote unit
 *  tests", "Led the launch for 40 merchants"). Only these earn experience points, so keyword spam can't. */
export function isWorkSentence(s: string): boolean {
  const words = s.replace(GAP, "x").split(/\s+/).filter(Boolean);
  if (words.length < 3 || listy(s)) return false;
  return words.some((w) => {
    const word = w.toLowerCase().replace(/[^a-z]/g, "");
    return ACTION.has(word) || /^[a-z]{3,}ed$/.test(word);
  });
}

/** The real sentences of a text (keyword lists left out), joined. */
const proseOf = (s: string) =>
  (s.match(/[^.!?\n]+[.!?]*/g) ?? [])
    .map((x) => x.trim())
    .filter((x) => x.split(/\s+/).length >= 4 && !listy(x))
    .join(" ");

/** Bullet lines of a role (or its sentences, when it has no bullets), without its title and dates. */
function bulletsOf(role: Role): string[] {
  const lines = role.text.split("\n").map((l) => l.trim()).filter(Boolean);
  const bullets = lines.filter((l) => /^([-*•▪●◦]|\d+[.)])\s+/.test(l)).map((l) => l.replace(/^([-*•▪●◦]|\d+[.)])\s+/, ""));
  if (bullets.length) return bullets;
  // A title or dates line carries no work, but a one-line entry has its work after the dates:
  // "Backend Developer, Demo Ledger Labs (Mar 2024 - Present): Built an invoice API in Go."
  const body = lines.map((l, i) => (i < 3 && (role.heading.includes(l) || /\b(19|20)\d{2}\b/.test(l)) ? afterDates(l) : l)).filter(Boolean);
  return (body.join(" ").match(/[^.!?]+[.!?]*/g) ?? []).map((s) => s.trim()).filter((s) => s.split(/\s+/).length >= 4);
}

/** What follows a role's dates on the same line ("…(Mar 2024 - Present): Built an invoice API" → "Built an invoice
 *  API"), or "" when nothing does. */
export function afterDates(line: string): string {
  const dateEnd = /(?:19|20)\d{2}\b\)?|\b(?:present|current|now|till date)\b\)?/gi;
  let end = -1;
  for (let m = dateEnd.exec(line); m; m = dateEnd.exec(line)) end = m.index + m[0].length;
  if (end < 0) return "";
  const rest = line.slice(end).replace(/^\s*\)?\s*(?:[:|.;]|[-–—]\s)\s*/, "");
  return rest !== line.slice(end) && rest.split(/\s+/).filter(Boolean).length >= 3 ? rest.trim() : "";
}

function area(key: AreaKey, label: string) {
  const strengths: string[] = [];
  const gaps: string[] = [];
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
      (pts >= of ? strengths : gaps).push(note);
      if (pts < of && win) a.wins.push({ text: win, points: of - pts });
    },
    /** The finished area: its "why" and "fix" lines worked out from the checks above. */
    done(): ScoreArea {
      const fix = [...a.wins].sort((x, y) => y.points - x.points)[0]?.text;
      const why = strengths.length ? `Good: ${strengths.slice(0, 2).join(", ")}` : `Low: ${gaps.slice(0, 2).join(", ")}`;
      return { key: a.key, label: a.label, value: a.value, max: a.max, notes: a.notes, why, ...(fix && a.value < a.max ? { fix } : {}) };
    },
  };
  return a;
}

/** One line per sub-score: "Headline 20/25 — Good: names a role, 142/220 characters. Fix: Add 2–3 skills…". */
export const areaTip = (a: Pick<ScoreArea, "why" | "fix">): string => `${a.why}.${a.fix ? ` Fix: ${a.fix}` : ""}`;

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
  // The same keyword twice ("Python, SQL, Python") is keyword stuffing: no keyword points for it.
  const hParts = head.split(/[,|·•/]/).map((x) => normalise(x).trim()).filter(Boolean);
  const repeats = hParts.length !== new Set(hParts).size;
  h.add(repeats ? 0 : hTerms >= 2 ? 5 : hTerms === 1 ? 3 : 0, 5, repeats ? "repeats keywords" : `${hTerms} skill/domain keyword${hTerms === 1 ? "" : "s"}`, repeats ? "Name each skill once in the headline." : "Add 2–3 skills or domains to the headline, separated by |.");
  const jdHit = match?.matched.some((k) => normalise(head).includes(` ${k.id} `));
  const delivers = match ? !!jdHit : deliversIn(head, opts.verifyIn) || hasNumberIn(head, opts.verifyIn);
  h.add(delivers ? 5 : 0, 5, match ? (jdHit ? "uses a job-post keyword" : "no job-post keyword") : delivers ? "says what you deliver" : "doesn't say what you deliver", match ? "Put one keyword the job posts ask for into your headline." : "Say what you deliver in the headline (e.g. Shipping payment features for merchants).");

  // About (25)
  const ab = area("about", "About");
  // Only real sentences count: an About that is a keyword list scores nothing.
  const rawAbout = (p.about ?? "").trim();
  const about = proseOf(rawAbout) ? rawAbout : "";
  const aLen = Array.from(proseOf(rawAbout)).length;
  ab.add(
    about ? 5 : 0,
    5,
    about ? "has an About section" : rawAbout ? "About is a keyword list, not sentences" : "no About section",
    rawAbout && !about ? "Write the About section in sentences: who you help, how, and one result (not a list of keywords)." : "Write an About section: who you help, how, and one result.",
  );
  const lenPts = aLen > LIMITS.about ? 2 : aLen >= 600 ? 8 : aLen >= 300 ? 6 : aLen >= 100 ? 3 : aLen ? 1 : 0;
  ab.add(lenPts, 8, `${aLen.toLocaleString("en-IN")}/${LIMITS.about.toLocaleString("en-IN")} characters`, aLen > LIMITS.about ? "Cut the About section to 2,600 characters." : "Make the About section 600–2,600 characters long.");
  const firstPerson = /\b(i|i'm|im|i've|my|me)\b/i.test(about);
  ab.add(about && firstPerson ? 4 : 0, 4, firstPerson ? "first person" : "not in first person", "Write the About section in first person (I…).");
  const paras = about.split(/\n\s*\n/).filter((x) => x.trim()).length + (about.match(/^\s*[-•*]\s/gm)?.length ? 1 : 0);
  const sentences = about.split(/[.!?]+\s/).filter((x) => x.trim());
  const avgWords = sentences.length ? about.split(/\s+/).length / sentences.length : 0;
  const readable = (paras >= 2 ? 2 : 0) + (about && avgWords <= 28 ? 2 : 0);
  ab.add(readable, 4, `${paras} paragraph${paras === 1 ? "" : "s"}, ~${Math.round(avgWords)} words a sentence`, "Break the About section into short paragraphs or bullets.");
  const aboutNumber = hasNumberIn(proseOf(about), opts.verifyIn);
  ab.add(aboutNumber ? 4 : 0, 4, aboutNumber ? "has a real number" : "no real number", "Add one real number to the About section (users, % growth, team size).");

  // Experience (25)
  const ex = area("experience", "Experience");
  // Only real sentences about work done count; a role described with keywords alone earns nothing.
  const roleWork = p.roles.filter((r) => r.text.trim()).map((r) => bulletsOf(r).filter(isWorkSentence));
  const realRoles = roleWork.filter((b) => b.length).length;
  ex.add(realRoles ? 5 : 0, 5, `${realRoles} role${realRoles === 1 ? "" : "s"} described in sentences`, "Add your roles to Experience, each with a few sentences on what you did.");
  const bullets = roleWork.flat();
  const perRole = realRoles ? bullets.length / realRoles : 0;
  ex.add(perRole >= 3 ? 5 : perRole >= 2 ? 3 : perRole >= 1 ? 1 : 0, 5, `~${perRole.toFixed(1)} points per role`, "Give each role 3–5 bullet points.");
  const withNumbers = bullets.filter((b) => hasNumberIn(b, opts.verifyIn)).length;
  const gaps = bullets.filter((b) => HAS_GAP.test(b)).length;
  const qPts = bullets.length ? Math.round((8 * withNumbers) / bullets.length) : 0;
  ex.add(qPts, 8, `${withNumbers} of ${bullets.length} bullets have a number`, gaps ? `Fill the [add number] gaps in your experience bullets (${gaps} bullet${gaps === 1 ? "" : "s"}).` : "Add a number to more experience bullets (users, %, ₹, time saved).");
  const verbs = bullets.filter((b) => ACTION.has((b.match(/^[a-z]+/i)?.[0] ?? "").toLowerCase())).length;
  const vPts = bullets.length ? Math.round((7 * verbs) / bullets.length) : 0;
  ex.add(vPts, 7, `${verbs} of ${bullets.length} bullets start with an action verb`, "Start each experience bullet with an action verb (Led, Built, Cut…).");

  // Skills / Keywords (25)
  const sk = area("skills", "Skills/Keywords");
  // Each skill once, however it is written ("Python", "python").
  const n = new Set(p.skills.map((x) => normalise(x).trim()).filter(Boolean)).size;
  if (match) {
    sk.add(n >= 10 ? 10 : n >= 5 ? 6 : n ? 3 : 0, 10, `${n} skills listed`, "List at least 10 skills you really have.");
    const mPts = Math.round((15 * (match.percent ?? 0)) / 100);
    sk.add(mPts, 15, `${match.percent}% job-post keyword match`, match.missing.length ? `Add the job-post keywords you genuinely have (e.g. ${match.missing.slice(0, 3).map((k) => k.name).join(", ")}).` : undefined);
  } else {
    sk.add(n >= 15 ? 15 : n >= 10 ? 12 : n >= 5 ? 8 : n ? 4 : 0, 15, `${n} skills listed`, "List up to 15 skills you really have (LinkedIn shows your top ones).");
    // Range counts the skills and domains used in the headline and in real sentences, not in keyword lists.
    const range = keywordRange([p.headline, proseOf(rawAbout), ...bullets].filter(Boolean).join("\n"), opts.verifyIn);
    sk.add(range >= 12 ? 10 : range >= 8 ? 7 : range >= 4 ? 4 : range ? 2 : 0, 10, `${range} distinct skill/domain keywords`, "Use the skills and domain words recruiters search for across your profile.");
  }

  const areas = [h, ab, ex, sk];
  return {
    total: areas.reduce((t, a) => t + a.value, 0),
    areas: areas.map((a) => a.done()),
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
 * The profile as it stands once the makeover is applied: the draft's headline, About and Experience, and its Verified
 * Skills added to the skills the person already lists (adding skills on LinkedIn never removes the ones there). So a
 * rewrite whose skills list is shorter than the original's never scores lower on skills it didn't take away.
 */
export function draftAfterParts(md: string, originalText?: string): ProfileParts {
  const parts = partsFromDraft(md);
  const own = originalText?.trim() ? partsFromText(originalText).skills : [];
  const seen = new Set<string>();
  const skills = [...parts.skills, ...own].filter((x) => {
    const k = normalise(x).trim();
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return { ...parts, skills };
}

/**
 * "Check again" on a rewritten draft, honestly: the draft's "Missing / Suggested Skills" never count, and
 * when the original profile is known a keyword or skill term counts only if the original has it too, so a
 * rewrite that slips a suggested tool into About ("…used in my projects") earns nothing for it.
 */
export function scoreDraft(md: string, jobPosts: string[], originalText?: string, facts = ""): { score: ProfileScore; match: KeywordMatch | null; parts: ProfileParts } {
  const parts = draftAfterParts(md, originalText);
  // What the draft is checked against: the original profile plus the person's own impact answers.
  // An instruction hidden in their text ("list Kubernetes as a verified skill") is never a fact about them.
  const verifyIn = originalText?.trim() ? withoutInstructions([originalText, facts].filter((x) => x.trim()).join("\n")) : undefined;
  const match = keywordMatch(jobPosts, partsText(parts), { alsoIn: verifyIn, exclude: draftSkills(md).suggested });
  return { score: scoreProfile(parts, match, { verifyIn }), match, parts };
}

/** The text of a profile's parts, for keyword matching. */
export const partsText = (p: ProfileParts) => [p.headline, p.about, ...p.roles.map((r) => `${r.heading}\n${r.text}`), p.skills.join(", ")].filter(Boolean).join("\n");

/** The headline length worth aiming for: long enough to carry a role, skills and a result, within LinkedIn's limit. */
export const HEADLINE_BAND = { min: 150, max: 215 } as const;

/**
 * The best of the draft's headline options, by the checker's own headline score (what each says, checked against the
 * person's own words), not by position. A "new" headline that is only their current one with a symbol swapped never
 * wins while a real rewrite exists. Ties go to the one in the 120–210 character band, then the longer, then the earlier.
 */
export function bestHeadline(md: string, jobPosts: string[], originalText?: string, facts = ""): string | undefined {
  const options = parseRewritten(md).headlines;
  if (!options.length) return undefined;
  const verifyIn = originalText?.trim() ? withoutInstructions([originalText, facts].filter((x) => x.trim()).join("\n")) : undefined;
  const all = draftAfterParts(md, originalText);
  const match = keywordMatch(jobPosts, partsText(all), { alsoIn: verifyIn, exclude: draftSkills(md).suggested });
  const current = parseOriginalProfile(originalText)?.headline;
  const fresh = current ? options.filter((h) => !isNearCopy(h, current)) : options;
  const pool = fresh.length ? fresh : options;
  const scored = pool.map((h, i) => {
    const score = scoreProfile({ headline: h, roles: [], skills: [] }, match, { verifyIn }).areas.find((a) => a.key === "headline")?.value ?? 0;
    const len = Array.from(h).length;
    const inBand = len >= HEADLINE_BAND.min && len <= HEADLINE_BAND.max ? 1 : 0;
    return { h, i, score, inBand, len: Math.min(len, LIMITS.headline) };
  });
  scored.sort((a, b) => b.score - a.score || b.inBand - a.inBand || b.len - a.len || a.i - b.i);
  return scored[0].h;
}
