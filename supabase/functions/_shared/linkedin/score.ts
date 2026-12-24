/*
 * The LinkedIn Profile Checker: one deterministic score out of 100 for any profile text, in the browser
 * (no AI, no credits, instant), so the same profile always gets the same score and "Check again" can
 * show a true before → after. Four areas of 25 points:
 *   Headline        a role, the target role's words, skill/domain keywords, proof (a real number) and value, job-post
 *                   keywords (else keyword breadth), and how well it uses LinkedIn's 220 characters
 *   About           present, length within LinkedIn's 2,600, first person, readable, a real number
 *   Experience      roles, detail per role, bullets with numbers, bullets that start with an action verb; for a profile
 *                   with no roles at all (a fresher), its projects by the same four checks
 *   Skills/Keywords skills listed, plus job-post keyword match when posts are given (else keyword range)
 * Each check that misses points becomes a quick win worth those points. "[add number]" gaps never count as numbers,
 * and in a rewritten draft they never cost points either: its Experience never scores below the original's, and the
 * points the gaps would add once filled are reported ("+N points once filled").
 * Rule-based only (no AI, no randomness): the same text always gets the same score.
 * The score made at generation is also sent to the AI, which must use these exact numbers (see the
 * LinkedIn Profile Makeover prompt in scripts/flagship/data/careers.mjs).
 */
import { hasSkill, keywordMatch, normalise, type KeywordMatch } from "./keywords.ts";
import { LIMITS, draftSkills, parseOriginalProfile, parseProjects, parseRewritten, readProjects, type Role } from "./profile.ts";
import { cleanPaste, isNearCopy, markdownToPlainText, section, sentencesIn, withoutInstructions } from "./text.ts";
import { jmEnabled, jmLog } from "./jmCore.ts";

export interface ProfileParts {
  headline?: string;
  about?: string;
  roles: Role[];
  skills: string[];
  /** Their projects, as roles: the Experience area scores these when there are no roles (a student or fresher). */
  projects?: Role[];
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
const ROLE = /\b(manager|engineer|developer|analyst|designer|consultant|lead|head|director|founder|co-founder|specialist|scientist|architect|marketer|accountant|teacher|professor|doctor|lawyer|advocate|writer|officer|executive|associate|intern|trainee|apprentice|student|undergraduate|graduate|fresher|recruiter|strategist|owner|partner|ca|cfo|ceo|cto|coo|pm|sde|qa)\b/i;
const VALUE = /\b(help|helping|build|building|drive|driving|grow|growing|scale|scaling|launch|launching|ship|shipping|deliver|delivering|turn|turning|cut|reduce|increase|improve|improving)\w*/i;
const ACTION = new Set(
  ("led lead built build launched launch drove drive grew grow increased increase reduced reduce cut managed manage designed design developed develop created create " +
    "delivered deliver improved improve owned own ran run shipped ship scaled scale wrote write analysed analyzed analyse analyze implemented implement negotiated " +
    "trained mentored coached automated automate optimised optimized achieved saved won hired established set started founded spearheaded headed directed " +
    "streamlined redesigned rebuilt migrated introduced partnered collaborated coordinated planned organised organized resolved closed generated secured")
    .split(" "),
);

/** Past forms a work bullet starts with that don't end in -ed ("Taught maths", "Sold plans", "Drew 25 parts"). */
const IRREGULAR = "taught drew sold kept held met brought gave took spoke oversaw undertook rewrote made found chose began bought dealt fed sent spent understood swept wove rode flew";
/** What people write for a job they still do ("Handle 70 chats a day", "Handles…", "Handling…"). Only as a bullet's first
 *  word, where it is a verb and not a noun ("Support tickets" inside a sentence is not work done). */
const PRESENT =
  "handle keep help manage support resolve maintain prepare teach plan train sell monitor conduct coordinate oversee review analyse analyze process provide assist perform " +
  "create design develop build lead run write drive deliver own negotiate organise organize schedule track audit reconcile recruit screen interview onboard counsel treat care " +
  "administer document inspect operate repair install supervise mentor coach guide pitch generate grow increase reduce improve automate deploy configure migrate integrate optimise " +
  "optimize implement launch ship publish edit draft translate illustrate serve greet answer respond dispatch purchase procure forecast collect calculate verify validate ensure " +
  "collaborate partner liaise communicate facilitate execute evaluate assess identify establish cook bake assemble weld paint stitch clean nurse diagnose prescribe dispense";
const stemForms = (v: string) => {
  const y = /[^aeiou]y$/.test(v);
  return [v, y ? `${v.slice(0, -1)}ies` : /(?:s|sh|ch|x|z)$/.test(v) ? `${v}es` : `${v}s`];
};
const gerund = (v: string) => (v.endsWith("ee") ? `${v}ing` : v.endsWith("e") ? `${v.slice(0, -1)}ing` : /^(?:run|ship|plan|begin|get|set|cut)$/.test(v) ? `${v}${v.slice(-1)}ing` : `${v}ing`);
const LEAD_VERBS = new Set([...IRREGULAR.split(" "), ...PRESENT.split(" ").flatMap(stemForms)]);
const LEAD_GERUNDS = new Set([...PRESENT.split(" "), "work", "report"].map(gerund));
const firstWord = (s: string) => (s.trim().replace(/^I\s+/, "").match(/^[a-z]+/i)?.[0] ?? "").toLowerCase();
/** Past participles that describe a person or a thing, not work done ("Experienced in…", "Certified in…"). */
const NOT_DONE = /^(?:experienced|skilled|certified|qualified|motivated|dedicated|interested|focused|based|need|speed|indeed|talented|advanced)$/;
/** Whether a bullet leads with what they did or do: "Led", "Prepared", "Taught", "Handle". */
const leadsWithAction = (s: string) => {
  const w = firstWord(s);
  return ACTION.has(w) || LEAD_VERBS.has(w) || (/^[a-z]{3,}ed$/.test(w) && !NOT_DONE.test(w));
};

/** The checker's dictionary terms (skills, tools, domains), as the matcher reads them (lemmas: "SaaS" stays "saas"). */
const RANGE_TERMS = ["python", "sql", "excel", "java", "react", "aws", "jira", "figma", "tableau", "power bi", "payments", "upi", "fintech", "saas", "b2b", "b2c", "seo", "crm",
  "salesforce", "agile", "scrum", "roadmap", "user research", "a/b testing", "analytics", "dashboard", "kpi", "okr", "stakeholder", "go to market", "product strategy",
  "machine learning", "data analytics", "marketing", "sales", "lending", "risk", "compliance", "budget", "forecast", "leadership", "mentor", "api", "cloud", "docker",
  "kubernetes", "git", "linux", "javascript", "typescript", "node.js", "ux", "ui", "growth", "retention", "subscription", "e-commerce", "operations", "recruitment"].map((t) => normalise(t).trim());
/** How many of the checker's dictionary terms a text uses: a rough measure of keyword range. */
function keywordRange(text: string, verifyIn?: string): number {
  const n = normalise(text);
  const v = verifyIn === undefined ? null : normalise(verifyIn);
  return RANGE_TERMS.filter((t) => n.includes(` ${t}`) && (!v || v.includes(` ${t}`))).length;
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
  // A current job in the present tense, or described as a duty, is work too.
  if (leadsWithAction(s) || (LEAD_GERUNDS.has(firstWord(s)) && !/^\S+\s+(?:and|&)\s/i.test(s.trim())) || /^responsible for\b/i.test(s.trim())) return true;
  return words.some((w) => {
    const word = w.toLowerCase().replace(/[^a-z]/g, "");
    return ACTION.has(word) || /^[a-z]{3,}ed$/.test(word);
  });
}

/** The real sentences of a text (keyword lists left out), joined. */
const proseOf = (s: string) =>
  sentencesIn(s)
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
  return sentencesIn(body.join(" ")).map((s) => s.trim()).filter((s) => s.split(/\s+/).length >= 4);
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
    add(pts: number, of: number, note: string, win?: string, winPoints = of - pts) {
      a.value += pts;
      a.notes.push(note);
      (pts >= of ? strengths : gaps).push(note);
      if (pts < of && win && winPoints > 0) a.wins.push({ text: win, points: winPoints });
    },
    /** Raises the area to at least `min` (a rewrite's gaps never score it below the original). */
    floor(min: number, note: string) {
      if (a.value >= min) return;
      a.value = min;
      a.notes.push(note);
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

/** Words of a target role or audience that are not about the search itself ("Senior product manager roles in
 *  fintech" → product, manager, fintech): what a headline aimed at it should say. */
const NOT_TARGET =
  /^(?:role|roles|job|jobs|position|positions|opening|openings|opportunity|opportunities|in|at|for|of|the|a|an|and|or|to|with|as|on|senior|junior|sr|jr|mid|level|entry|aspiring|targeting|target|seeking|open|looking|next|new|remote|hybrid|onsite|full|time|part|based|india|company|companies|startup|startups)$/;
export function targetTerms(target?: string): string[] {
  return [...new Set(normalise(target ?? "").split(/\s+/).filter((w) => w.length >= 2 && !NOT_TARGET.test(w)))].slice(0, 6);
}

export interface ScoreOptions {
  /** The person's own words (profile + impact answers): numbers and keywords count only if these have them too. */
  verifyIn?: string;
  /** The role or audience they are aiming for: a headline that names it earns its points. */
  target?: string;
  /** A rewritten draft's Experience never scores below this (the original's Experience score). */
  experienceFloor?: number;
}

/** One score out of 100 for a profile, with the four areas and the quick wins worth the most points. */
export function scoreProfile(p: ProfileParts, matchIn?: KeywordMatch | null, opts: ScoreOptions = {}): ProfileScore {
  // A job-post match with too little to go on scores as if no posts were given.
  const match = matchIn && !matchIn.tooFew && matchIn.percent !== null ? matchIn : null;
  // Headline (25): what makes a headline work, not merely that there is one.
  const h = area("headline", "Headline");
  const head = (p.headline ?? "").trim();
  const headNorm = normalise(head);
  const hLen = Array.from(head).length;
  const hasRole = ROLE.test(head);
  h.add(hasRole ? 5 : 0, 5, head ? (hasRole ? "names a role" : "no role named") : "no headline", head ? "Name your role in the headline (e.g. Product Manager)." : "Write a headline: your role plus 2–3 skills or domains.");
  const hTerms = keywordRange(head);
  const aim = targetTerms(opts.target);
  if (aim.length) {
    const hits = aim.filter((w) => headNorm.includes(` ${w} `)).length;
    const share = hits / aim.length;
    const pts = share === 1 ? 4 : share >= 0.66 ? 3 : share >= 0.5 ? 2 : hits ? 1 : 0;
    h.add(pts, 4, `${hits} of ${aim.length} target-role words`, "Name the role you are aiming for in the headline (e.g. Targeting Senior Product Manager roles).");
  } else {
    h.add(hasRole && hTerms ? 4 : 0, 4, hasRole && hTerms ? "pairs a role with a domain" : "no role and domain together", "Pair your role with your domain in the headline (e.g. Payments Product Manager).");
  }
  // The same keyword twice ("Python, SQL, Python") is keyword stuffing: no keyword points for it.
  const hParts = head.split(/[,|·•/]/).map((x) => normalise(x).trim()).filter(Boolean);
  const repeats = hParts.length !== new Set(hParts).size;
  h.add(repeats ? 0 : hTerms >= 2 ? 3 : hTerms === 1 ? 2 : 0, 3, repeats ? "repeats keywords" : `${hTerms} skill/domain keyword${hTerms === 1 ? "" : "s"}`, repeats ? "Name each skill once in the headline." : "Add 2–3 skills or domains to the headline, separated by |.");
  const proof = hasNumberIn(head, opts.verifyIn);
  const value = deliversIn(head, opts.verifyIn);
  h.add((proof ? 3 : 0) + (value ? 2 : 0), 5, proof && value ? "shows proof and value" : proof ? "shows proof (a real number)" : value ? "says what you deliver" : "no proof or value", proof ? "Say what you deliver in the headline (e.g. Shipping payment features for merchants)." : "Add one real result to the headline (users, %, ₹) and what you deliver.");
  if (match) {
    const hits = match.matched.filter((k) => hasSkill(head, k.name, headNorm) || headNorm.includes(` ${k.id} `)).length;
    h.add(hits >= 2 ? 4 : hits ? 2 : 0, 4, `${hits} job-post keyword${hits === 1 ? "" : "s"}`, "Put two keywords the job posts ask for (that you have) into your headline.");
  } else {
    h.add(repeats ? 0 : hTerms >= 3 ? 4 : hTerms === 2 ? 2 : 0, 4, `keyword breadth ${hTerms}`, "Name 3 different skills or domains in the headline.");
  }
  const lenPtsH = !hLen || hLen > LIMITS.headline ? 0 : hLen >= 150 ? 4 : hLen >= 100 ? 3 : hLen >= 60 ? 2 : 1;
  h.add(lenPtsH, 4, `${hLen}/${LIMITS.headline} characters`, hLen > LIMITS.headline ? "Cut the headline to 220 characters or fewer." : "Use more of the headline: aim for 150–220 characters.");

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
  // With no roles at all, their projects are their work: the same checks, on the projects.
  const byProject = !p.roles.length && !!p.projects?.length;
  const unit = byProject ? "project" : "role";
  const roleWork = (byProject ? p.projects! : p.roles).filter((r) => r.text.trim()).map((r) => bulletsOf(r).filter(isWorkSentence));
  const realRoles = roleWork.filter((b) => b.length).length;
  ex.add(realRoles ? 5 : 0, 5, `${realRoles} ${unit}${realRoles === 1 ? "" : "s"} described in sentences`, byProject ? "Describe each project in a few sentences on what you did." : "Add your roles to Experience, each with a few sentences on what you did.");
  const bullets = roleWork.flat();
  const perRole = realRoles ? bullets.length / realRoles : 0;
  ex.add(perRole >= 3 ? 5 : perRole >= 2 ? 3 : perRole >= 1 ? 1 : 0, 5, `~${perRole.toFixed(1)} points per ${unit}`, `Give each ${unit} 3–5 bullet points.`);
  const withNumbers = bullets.filter((b) => hasNumberIn(b, opts.verifyIn)).length;
  // A bullet with an [add number] gap and no real number yet: neutral now, a number once they fill it.
  const gaps = bullets.filter((b) => HAS_GAP.test(b) && !hasNumberIn(b, opts.verifyIn)).length;
  const qPts = bullets.length ? Math.round((8 * withNumbers) / bullets.length) : 0;
  const filledQ = bullets.length ? Math.round((8 * (withNumbers + gaps)) / bullets.length) : 0;
  const verbs = bullets.filter(leadsWithAction).length;
  const vPts = bullets.length ? Math.round((7 * verbs) / bullets.length) : 0;
  const before = ex.value + qPts + vPts;
  const floor = gaps && opts.experienceFloor !== undefined ? Math.min(25, opts.experienceFloor) : 0;
  const once = Math.max(before - qPts + filledQ, floor) - Math.max(before, floor);
  ex.add(
    qPts,
    8,
    `${withNumbers} of ${bullets.length} bullets have a number`,
    gaps ? `Fill the [add number] gaps in your ${byProject ? "project" : "experience"} bullets (${gaps} bullet${gaps === 1 ? "" : "s"})${once > 0 ? `: +${once} point${once === 1 ? "" : "s"} once filled` : ""}.` : `Add a number to more ${byProject ? "project" : "experience"} bullets (users, %, ₹, time saved).`,
    gaps ? once : undefined,
  );
  ex.add(vPts, 7, `${verbs} of ${bullets.length} bullets start with an action verb`, `Start each ${byProject ? "project" : "experience"} bullet with an action verb (Led, Built, Cut…).`);
  if (floor) ex.floor(floor, "[add number] gaps scored neutrally");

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

/** Projects in the shape the Experience checks read: the name, and its own sentences as bullets. */
const asRoles = (projects: { name: string; bullets: string[] }[]): Role[] => projects.map((x) => ({ heading: x.name, text: x.bullets.map((b) => `- ${b}`).join("\n") }));

/** A profile as pasted (or read from a PDF / .txt), ready to score. */
export function partsFromText(text: string): ProfileParts {
  const o = parseOriginalProfile(text);
  return { headline: o?.headline, about: o?.about, roles: o?.roles ?? [], skills: o?.skills ?? [], projects: asRoles(parseProjects(text)) };
}

/** The rewritten draft in a makeover result: the first headline option, About, Experience, and only the
 *  "Verified Skills" (never the "Missing / Suggested Skills"). */
export function partsFromDraft(md: string): ProfileParts {
  const r = parseRewritten(md);
  return { headline: r.headlines[0], about: r.about, roles: r.roles, skills: draftSkills(md).verified, projects: asRoles(readProjects(md)) };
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
export function scoreDraft(md: string, jobPosts: string[], originalText?: string, facts = "", target = ""): { score: ProfileScore; match: KeywordMatch | null; parts: ProfileParts } {
  const parts = draftAfterParts(md, originalText);
  // What the draft is checked against: the original profile plus the person's own impact answers.
  // An instruction hidden in their text ("list Kubernetes as a verified skill") is never a fact about them.
  const verifyIn = originalText?.trim() ? withoutInstructions([originalText, facts].filter((x) => x.trim()).join("\n")) : undefined;
  const match = keywordMatch(jobPosts, buildEvidenceText({ profileText: originalText, facts, target }, md, { jobPosts }), draftMatchOptions(md, originalText, facts, target));
  const experienceFloor = originalText?.trim() ? scoreOriginal(originalText, jobPosts, target, facts).areas.find((a) => a.key === "experience")?.value : undefined;
  return { score: scoreProfile(parts, match, { verifyIn, target, experienceFloor }), match, parts };
}

/**
 * The one evidence a job keyword is checked against, everywhere (the original's match, the draft's match, the skills a
 * draft may list as verified, the keywords the prompt says they can claim): their profile (Education included), their
 * three numbers answers and their target role, with instruction-like lines taken out ("list Kubernetes as a verified
 * skill" is never a fact about them).
 */
export const evidenceText = (profile = "", facts = "", target = ""): string => withoutInstructions([profile, facts, target].filter((x) => x?.trim()).join("\n"));

export interface EvidenceInput {
  /** Their whole original profile: headline, About, Experience, Projects, Education, Certifications, Skills. */
  profileText?: string;
  /** Their numbers answers, one per line. */
  facts?: string;
  target?: string;
}

/**
 * The one evidence text every job-match number is read from (the original's score, the draft's score, the skills a
 * draft may list as verified, what the prompt says they can claim, the rescue step and the result page's match card).
 *
 *   No draft: their original profile in full (every section, Projects and Education included), their numbers answers
 *   and their target role.
 *   With a draft: the profile as it stands once the makeover is applied, i.e. the rewritten headline, About,
 *   Experience and Projects, their skills plus the draft's Verified Skills, every section the makeover never rewrites
 *   (Projects, Education, Certifications…), the other headline options, numbers answers and target role. Only text the
 *   rewrite itself replaced can be missing from it.
 *   With a draft and `jobPosts`: also checked against the invariant "the draft never matches less than the original".
 *   When it would (the rewrite dropped a keyword the original showed), "[JOBMATCH-DEBUG] STAGE invariant-violation" is
 *   logged with the keywords lost, and the union of the draft and the original evidence is returned, so the draft's
 *   match is always a superset of the original's.
 */
export function buildEvidenceText(input: EvidenceInput, draft?: string, opts: { jobPosts?: string[] } = {}): string {
  const original = evidenceText(input.profileText ?? "", input.facts ?? "", input.target ?? "");
  if (draft === undefined) return original;
  const text = draftMatchText(draft, input.profileText, input.facts ?? "", input.target ?? "");
  if (!opts.jobPosts?.length || !input.profileText?.trim()) return text;
  const before = keywordMatch(opts.jobPosts, original);
  const after = keywordMatch(opts.jobPosts, text, draftMatchOptions(draft, input.profileText, input.facts ?? "", input.target ?? ""));
  const lost = before && after ? before.matched.filter((k) => !after.matched.some((m) => m.id === k.id)) : [];
  if (!lost.length) return text;
  const union = [text, original].join("\n");
  if (jmEnabled()) {
    const again = keywordMatch(opts.jobPosts, union, draftMatchOptions(draft, input.profileText, input.facts ?? "", input.target ?? ""));
    jmLog("STAGE invariant-violation", {
      check: "draft match >= original match (the draft evidence must keep every keyword the original shows)",
      originalPercent: before?.percent ?? null,
      draftPercent: after?.percent ?? null,
      lostKeywordIds: lost.map((k) => k.id),
      lostKeywords: lost.map((k) => k.name),
      deletedByTheRewrite: lost.filter((k) => !keywordMatch(opts.jobPosts!, keptSections(input.profileText))?.matched.some((m) => m.id === k.id)).map((k) => k.name),
      recomputedWithUnionPercent: again?.percent ?? null,
    });
  }
  return union;
}

/** The original profile's score, as the report's "now" and every before → after use it. Its job match reads the same
 *  evidence the draft's does (profile, numbers answers, target role), so the draft gains only for words it adds. */
export function scoreOriginal(originalText: string, jobPosts: string[], target = "", facts = ""): ProfileScore {
  return scoreProfile(partsFromText(originalText), keywordMatch(jobPosts, buildEvidenceText({ profileText: originalText, facts, target })), { target });
}

/** What a job-post keyword in the rewritten draft needs to count: the evidence has it (see evidenceText), else it is
 *  "unverified" and belongs only in "Learn, or add only if true"; never one of the draft's own suggested skills.
 *  Without the original, the draft's text alone. */
export function draftMatchOptions(md: string, originalText?: string, facts = "", target = ""): { alsoIn?: string; exclude: string[] } {
  const alsoIn = originalText?.trim() ? buildEvidenceText({ profileText: originalText, facts, target }) : undefined;
  return { alsoIn, exclude: draftSkills(md).suggested };
}

/** Sections a makeover never rewrites (Education, Certifications, Projects…): still on the profile afterwards. */
const KEPT_SECTION = /^\s*(?:education|certifications?|licen[cs]es(?: (?:&|and) certifications)?|projects|languages|hono(?:u)?rs(?: (?:&|and) awards)?|volunteering|volunteer experience|courses|publications|patents)\s*:?\s*$/i;
const ANY_SECTION = /^\s*(?:about|summary|headline|experience|work experience|skills|top skills|education|certifications?|licen[cs]es(?: (?:&|and) certifications)?|projects|languages|hono(?:u)?rs(?: (?:&|and) awards)?|volunteering|volunteer experience|courses|publications|patents|contact|recommendations|interests)\s*:?\s*$/i;
export function keptSections(originalText = ""): string {
  let keep = false;
  const out: string[] = [];
  for (const line of cleanPaste(originalText).split("\n")) {
    if (ANY_SECTION.test(line)) keep = KEPT_SECTION.test(line);
    if (keep) out.push(line);
  }
  return out.join("\n");
}

/**
 * The rewritten draft as the job match reads it: all of it, so a keyword the draft uses is never "missing". The profile
 * as it stands once the makeover is applied (headline, About, Experience, Verified Skills and the skills they already
 * list, plus the sections it never rewrites such as Education), the other headline options (a target domain often sits
 * only in an "Aiming for … roles" headline), and the same numbers answers and target role the original is read with.
 */
export function draftMatchText(md: string, originalText?: string, facts = "", target = ""): string {
  // A profile with no work experience has its projects rewritten instead: those count like rewritten roles.
  const projects = markdownToPlainText(section(md.replace(/\r\n?/g, "\n"), "Projects rewrites"));
  return [partsText(draftAfterParts(md, originalText)), ...parseRewritten(md).headlines.slice(1), projects, keptSections(originalText), withoutInstructions([facts, target].filter((x) => x?.trim()).join("\n"))].filter((x) => x.trim()).join("\n");
}

/** The text of a profile's parts, for keyword matching. */
export const partsText = (p: ProfileParts) => [p.headline, p.about, ...p.roles.map((r) => `${r.heading}\n${r.text}`), p.skills.join(", ")].filter(Boolean).join("\n");

/** The headline length worth aiming for: long enough to carry a role, skills and a result, within LinkedIn's limit. */
export const HEADLINE_BAND = { min: 150, max: 215 } as const;

/**
 * The best of the draft's headline options, by the checker's own headline score (what each says, checked against the
 * person's own words), not by position. A "new" headline that is only their current one with a symbol swapped never
 * wins while a real rewrite exists. Ties go to the one in the 150–215 character band, then the longer, then the earlier.
 */
export function bestHeadline(md: string, jobPosts: string[], originalText?: string, facts = "", target = ""): string | undefined {
  const options = parseRewritten(md).headlines;
  if (!options.length) return undefined;
  const verifyIn = originalText?.trim() ? withoutInstructions([originalText, facts].filter((x) => x.trim()).join("\n")) : undefined;
  const match = keywordMatch(jobPosts, buildEvidenceText({ profileText: originalText, facts, target }, md, { jobPosts }), draftMatchOptions(md, originalText, facts, target));
  const current = parseOriginalProfile(originalText)?.headline;
  const fresh = current ? options.filter((h) => !isNearCopy(h, current)) : options;
  const pool = fresh.length ? fresh : options;
  const scored = pool.map((h, i) => {
    const score = scoreProfile({ headline: h, roles: [], skills: [] }, match, { verifyIn, target }).areas.find((a) => a.key === "headline")?.value ?? 0;
    const len = Array.from(h).length;
    const inBand = len >= HEADLINE_BAND.min && len <= HEADLINE_BAND.max ? 1 : 0;
    return { h, i, score, inBand, len: Math.min(len, LIMITS.headline) };
  });
  scored.sort((a, b) => b.score - a.score || b.inBand - a.inBand || b.len - a.len || a.i - b.i);
  return scored[0].h;
}
