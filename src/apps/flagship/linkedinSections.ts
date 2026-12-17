/*
 * LinkedIn Profile Makeover, section by section: the person's original profile (as pasted or read from
 * their PDF / .txt) and the rewritten result, cut into the parts LinkedIn has its own boxes for —
 * Headline, About and each Experience role — so the result view can show Before | After, a Copy button
 * and LinkedIn's own character limits for each (see ./LinkedInWorkbench.tsx).
 */
import { markdownToPlainText } from "../lib/files";
import { items, looksLikeName, section } from "./linkedin";

/** LinkedIn's limits, in characters (spaces included). */
export const LIMITS = { headline: 220, about: 2600, role: 2000 } as const;

/** Characters as LinkedIn counts them (an emoji or accented letter is one). */
export const charCount = (s: string) => Array.from(s).length;

/** "[add number]"-style gaps the person still has to fill before pasting. */
export const placeholders = (s: string) => (s.match(/\[add [^\]\n]*\]/gi) ?? []).length;

export interface Role {
  heading: string;
  text: string;
}

export interface OriginalProfile {
  headline?: string;
  about?: string;
  roles: Role[];
  /** From a "Skills" / "Top Skills" section: one per comma, bullet or line. */
  skills: string[];
}

export interface RewrittenProfile {
  headlines: string[];
  about: string;
  roles: Role[];
}

/** Section headings in a pasted profile or a LinkedIn "Save to PDF" export. */
const HEADINGS = new Set([
  "about",
  "summary",
  "experience",
  "work experience",
  "education",
  "skills",
  "top skills",
  "licenses & certifications",
  "licenses and certifications",
  "certifications",
  "languages",
  "honors & awards",
  "honors-awards",
  "honours & awards",
  "projects",
  "volunteer experience",
  "volunteering",
  "publications",
  "contact",
  "recommendations",
  "interests",
  "courses",
  "featured",
  "activity",
  "organizations",
  "patents",
  "test scores",
]);
const headingOf = (line: string) => {
  const k = line.replace(/[#*_:]/g, "").trim().toLowerCase();
  return HEADINGS.has(k) ? k : null;
};

const MONTH = "jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec";
/** A line with a job's dates: "Apr 2022 – Present", "2019 - 2022", "Jul 2019 - Mar 2022 (2 years 9 months)". */
const DATES = new RegExp(`\\b(${MONTH})[a-z]*\\.?\\s+(19|20)\\d{2}\\b|\\b(19|20)\\d{2}\\s*[-–—]\\s*(present|current|(19|20)\\d{2})\\b`, "i");
const isBullet = (l: string) => /^\s*([-*•▪●◦]|\d+[.)])\s+/.test(l);

/** Our own markers and PDF page furniture, which are not part of the profile. */
const clean = (text: string) =>
  text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .filter((l) => !/^\s*--- Page \d+ ---\s*$/.test(l) && !/^\s*Page \d+ of \d+\s*$/i.test(l))
    .map((l) => l.replace(/\s+$/, ""));

const tidy = (lines: string[]) => lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();

/** Experience lines → one chunk per role: by blank lines when the text has them, else by the dates line of each role. */
function splitRoles(lines: string[]): Role[] {
  const body = [...lines];
  while (body.length && !body[0].trim()) body.shift();
  while (body.length && !body[body.length - 1].trim()) body.pop();
  if (!body.length) return [];
  const chunks: string[][] = [];
  if (body.some((l) => !l.trim())) {
    let cur: string[] = [];
    for (const l of body) {
      if (l.trim()) cur.push(l);
      else if (cur.length) {
        chunks.push(cur);
        cur = [];
      }
    }
    if (cur.length) chunks.push(cur);
    // A chunk that is only bullets belongs to the role above it.
    for (let i = chunks.length - 1; i > 0; i--) if (isBullet(chunks[i][0])) chunks.splice(i - 1, 2, [...chunks[i - 1], ...chunks[i]]);
  } else {
    const dated = body.map((l, i) => (DATES.test(l) ? i : -1)).filter((i) => i >= 0);
    if (dated.length < 2) chunks.push(body);
    else {
      // A role starts at its dates line when that line also carries the title, else up to 2 header lines above it.
      const starts = dated.map((d, k) => {
        // What is left once every date and duration word is gone ("July 2019 - March 2022 (2 years 9 months)" → nothing).
        const own = body[d]
          .replace(new RegExp(`\\b(${MONTH})[a-z]*\\.?`, "gi"), " ")
          .replace(/\b(\d+|years?|yrs?|months?|mos?|present|current|till|date|now)\b/gi, " ")
          .replace(/[()\-–—,|·]/g, " ");
        if (/[a-z]{3,}.*[a-z]{3,}/i.test(own)) return d;
        let s = d;
        const floor = k ? dated[k - 1] + 1 : 0;
        while (s - 1 >= floor && d - (s - 1) <= 2 && !isBullet(body[s - 1])) s--;
        return s;
      });
      starts[0] = 0;
      starts.forEach((s, k) => chunks.push(body.slice(s, k + 1 < starts.length ? starts[k + 1] : undefined)));
    }
  }
  return chunks
    .map((c) => {
      const d = c.findIndex((l) => DATES.test(l));
      const head = c.slice(0, d >= 0 && d < 3 ? d + 1 : 1).map((l) => l.trim());
      return { heading: head.join(" · "), text: tidy(c) };
    })
    .filter((r) => r.text);
}

/** The person's own profile, cut into Headline, About and Experience roles. Null when there is no text. */
export function parseOriginalProfile(text?: string): OriginalProfile | null {
  if (!text?.trim()) return null;
  const lines = clean(text);
  const heads = lines.map((l, i) => (headingOf(l) ? i : -1)).filter((i) => i >= 0);
  const block = (...names: string[]) => {
    const i = lines.findIndex((l) => names.includes(headingOf(l) ?? ""));
    if (i < 0) return null;
    const next = heads.find((h) => h > i) ?? lines.length;
    return lines.slice(i + 1, next);
  };
  // Name then headline. In LinkedIn's PDF the side column (Contact, Top Skills…) comes first, so take the
  // last name-like line before the About / Experience part, and the line after it as the headline.
  const main = lines.findIndex((l) => ["about", "summary", "experience", "work experience"].includes(headingOf(l) ?? ""));
  const scanTo = main >= 0 ? main : Math.min(lines.length, 40);
  let headline: string | undefined;
  for (let i = 0; i < scanTo; i++) {
    if (!looksLikeName(lines[i].trim())) continue;
    const next = lines.slice(i + 1, scanTo).find((l) => l.trim());
    if (next && !headingOf(next) && next.trim().length >= 8 && next.trim().length <= 240) {
      headline = next.trim();
      if (main < 0) break;
    }
  }
  const about = block("about", "summary");
  const exp = block("experience", "work experience");
  return {
    headline,
    about: about ? tidy(about) || undefined : undefined,
    roles: exp ? splitRoles(exp) : [],
    skills: splitSkills([...(block("skills") ?? []), ...(block("top skills") ?? [])].join("\n")),
  };
}

/** "Python, SQL • Excel" / one per line → ["Python", "SQL", "Excel"]. */
export const splitSkills = (text: string) => [
  ...new Set(
    text
      .split(/[\n,;•·|]+/)
      .map((s) => s.replace(/^\s*[-*]\s+/, "").replace(/\(.*?\)/g, "").replace(/\*\*/g, "").trim())
      .filter((s) => s.length >= 2 && s.length <= 40),
  ),
];

const plain = (md: string) => markdownToPlainText(md).trim();

/** The rewritten Headline options, About section and Experience roles from a makeover result. */
export function parseRewritten(md: string): RewrittenProfile {
  const text = md.replace(/\r\n?/g, "\n");
  const exp = section(text, "Experience rewrites");
  const roles = exp
    .split(/^(?=###\s)/m)
    .filter((p) => /^###\s/.test(p))
    .map((p) => {
      const [head, ...rest] = p.split("\n");
      return { heading: head.replace(/^###\s+/, "").replace(/\*\*/g, "").trim(), text: plain(rest.join("\n")) };
    })
    .filter((r) => r.text);
  return {
    headlines: items(section(text, "Headlines")).slice(0, 5),
    about: plain(section(text, "About section")),
    roles,
  };
}

const STOP = new Set(["the", "and", "for", "with", "present", "current", "years", "year", "months", "month", "india", "remote", "full", "time", "part"]);
const MONTHS = new RegExp(`^(${MONTH})`, "i");
const tokens = (s: string) =>
  (s.toLowerCase().match(/[a-z0-9&]{3,}/g) ?? []).filter((w) => !STOP.has(w) && !MONTHS.test(w) && !/^(19|20)\d{2}$/.test(w));

/**
 * The original role each rewritten role came from, by the words of its title and company (heading lines
 * count double when ranking). A match needs at least two distinct words in common, so a shared city alone
 * ("Pune") never pairs two different jobs; each original role is used once. -1 when nothing matches.
 */
export function matchRoles(rewritten: Role[], original: Role[]): number[] {
  const used = new Set<number>();
  return rewritten.map((r) => {
    const want = [...new Set(tokens(r.heading))];
    const pick = original
      .map((o, i) => {
        const head = o.heading.toLowerCase();
        const body = o.text.toLowerCase();
        const hits = want.filter((w) => head.includes(w) || body.includes(w));
        return { i, distinct: hits.length, score: hits.reduce((n, w) => n + (head.includes(w) ? 2 : 1), 0) };
      })
      .filter((s) => !used.has(s.i) && s.distinct >= 2)
      .sort((a, b) => b.score - a.score)[0];
    if (!pick) return -1;
    used.add(pick.i);
    return pick.i;
  });
}
