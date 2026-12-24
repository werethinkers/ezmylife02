/*
 * LinkedIn Profile Makeover, section by section: the person's original profile (as pasted or read from
 * their PDF / .txt) and the rewritten result, cut into the parts LinkedIn has its own boxes for —
 * Headline, About and each Experience role — so the result view can show Before | After, a Copy button
 * and LinkedIn's own character limits for each (see ./LinkedInWorkbench.tsx).
 */
import { cleanPaste, items, looksLikeName, markdownToPlainText, section, splitOutsideParens, tidySkillName } from "./text.ts";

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
  /** The headline options as plain text, ready to paste (their angle labels taken off). */
  headlines: string[];
  /** Each option's angle label ("Recruiter Search"…), where it has one. */
  angles: (string | undefined)[];
  about: string;
  roles: Role[];
}

/** The five headline angles the makeover asks for, in order. Each option carries its label in the report
 *  ("1. **Recruiter Search:** …"); the label is shown beside it, never copied into LinkedIn or scored. */
export const HEADLINE_ANGLES = ["Recruiter Search", "Impact & Metrics", "Domain Specialist", "Problem Solver / Value", "Personal Brand / Concise"] as const;
const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
const ANGLE_LEAD = new RegExp(
  `^\\s*(?:option\\s*\\d+\\s*[:.)—–-]?\\s*)?[[(]?\\s*(?:\\*\\*|__)?\\s*(${HEADLINE_ANGLES.map(escRe).join("|")})\\s*(?:\\*\\*|__)?\\s*[\\])]?\\s*(?:\\*\\*|__)?\\s*[:—–|-]\\s*(?:\\*\\*|__)?\\s*`,
  "i",
);

/** "Recruiter Search: Product Manager | …" → { angle: "Recruiter Search", text: "Product Manager | …" }. A line without one
 *  of the five labels is all text. */
export function splitAngle(line: string): { angle?: string; text: string } {
  const m = line.match(ANGLE_LEAD);
  if (!m || !line.slice(m[0].length).trim()) return { text: line.trim() };
  const angle = HEADLINE_ANGLES.find((a) => a.toLowerCase() === m[1].toLowerCase());
  return { angle, text: line.slice(m[0].length).trim() };
}

/** One of the "First 10 posts": its format badge, a ready-to-use hook and a short outline. */
export interface PostIdea {
  format?: string;
  hook: string;
  outline: string[];
}

/**
 * The "First 10 posts" section as post ideas. The prompt asks for "1. **Tactical Breakdown** — "hook"" with three
 * outline bullets under it; older results (one line per idea) read as a hook with no format or outline.
 */
export function postIdeas(text: string): PostIdea[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const numbered = lines.some((l) => /^\s{0,1}\d+[.)]\s+\S/.test(l));
  const clean = (t: string) => t.replace(/\*\*|__|`/g, "").replace(/\s+/g, " ").trim();
  const out: PostIdea[] = [];
  for (const line of lines) {
    const top = numbered ? line.match(/^\s{0,1}\d+[.)]\s+(.*)$/) : line.match(/^[-*•]\s+(.*)$/);
    const sub = line.match(/^\s*(?:[-*•]|[a-c][.)])\s+(.*)$/);
    if (top) {
      const head = clean(top[1]);
      const m = head.match(/^(?:format:\s*)?([A-Za-z][A-Za-z /&-]{2,30}?)\s*(?:[—–|:]|\s-\s)\s*(?:hook:\s*)?(.+)$/i);
      const format = m && m[1].trim().split(/\s+/).length <= 4 && !/^hook$/i.test(m[1].trim()) ? m[1].trim() : undefined;
      const hook = (format ? m![2] : head.replace(/^hook:\s*/i, "")).replace(/^["“'‘]+|["”'’]+$/g, "").trim();
      out.push({ format, hook, outline: [] });
    } else if (sub && out.length) {
      const t = clean(sub[1]);
      const cur = out[out.length - 1];
      if (/^hook:/i.test(t) && !cur.hook) cur.hook = t.replace(/^hook:\s*/i, "").replace(/^["“]|["”]$/g, "");
      else if (t) cur.outline.push(t.replace(/^(?:outline|cover):\s*/i, ""));
    }
  }
  return out.filter((p) => p.hook || p.outline.length);
}

/**
 * Whether the makeover's Verified Skills give them something to do on LinkedIn: a skill their profile doesn't list yet,
 * or a different top 3 to pin. The same skills with the same top 3 (just reordered lower down) is nothing to change.
 * Without their original skills it can't tell, so it says yes.
 */
export function skillsChange(original: string[], verified: string[]): "add" | "pin" | null {
  if (!verified.length) return null;
  const key = (x: string) => x.toLowerCase().replace(/[^a-z0-9+#]+/g, " ").replace(/s\b/g, "").trim();
  if (!original.length) return "add";
  const own = new Set(original.map(key));
  if (verified.some((v) => !own.has(key(v)))) return "add";
  const top = (xs: string[]) => [...xs.slice(0, 3).map(key)].sort().join("|");
  return top(verified) === top(original) ? null : "pin";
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
/** Job titles, for telling a role's first line from its description. */
const TITLE = /\b(intern|internship|trainee|apprentice|engineer|developer|programmer|manager|analyst|designer|consultant|lead|associate|executive|officer|specialist|founder|co-founder|director|head|architect|scientist|administrator|coordinator|representative|assistant|teacher|lecturer|accountant|writer|editor|marketer|recruiter|strategist|owner|partner|president|vp|sde)\b/i;
/** A line that names a role and where: a job title plus " at ", "@", a dash, a comma or "|" (one-line entries). */
const isRoleLine = (l: string) => l.trim().length <= 140 && TITLE.test(l) && /\s(at|@)\s|\s[—–-]\s|,|\|/.test(l);
const isBullet = (l: string) => /^\s*([-*•▪●◦]|\d+[.)])\s+/.test(l);

/** Our own markers and PDF page furniture, which are not part of the profile. */
const clean = (text: string) =>
  cleanPaste(text)
    .split("\n")
    .filter((l) => !/^\s*--- Page \d+ ---\s*$/.test(l) && !/^\s*Page \d+ of \d+\s*$/i.test(l))
    .map((l) => l.replace(/\s+$/, ""));

/** "About: …", "SUMMARY — …", "Skills - …" on one line: a heading word, then ":", " - ", " – " or " — ", then the content. */
const INLINE = /^\s*(about|summary|headline|skills|top skills|experience|work experience|education|certifications|languages|projects)\s*(?::|\s[-–—]\s|[–—])\s*(\S.*)$/i;

/** Lines with inline headings split into the heading on its own line and its content after it; a
 *  "Headline: …" line is returned separately (it is the headline itself, not a section). */
function splitInline(lines: string[]): { lines: string[]; headline?: string } {
  const out: string[] = [];
  let given: string | undefined;
  for (const l of lines) {
    const m = l.match(INLINE);
    if (!m) out.push(l);
    else if (m[1].toLowerCase() === "headline") given ??= m[2].trim();
    else out.push(m[1], m[2].trim());
  }
  return { lines: out, headline: given };
}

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
    if (dated.length < 2) {
      // No dates to go by: a line naming a job title and a company ("Intern at Zeta Labs", "Zeta Labs — Intern",
      // "Intern, Zeta Labs (2023)") starts a new role; bullets and other lines belong to the role above.
      let cur: string[] = [];
      for (const l of body) {
        if (!isBullet(l) && isRoleLine(l) && cur.length) {
          chunks.push(cur);
          cur = [];
        }
        cur.push(l);
      }
      if (cur.length) chunks.push(cur);
    }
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

/** Roles in a profile with no Experience heading: each line that has a job title and job dates ("Backend Developer,
 *  Demo Ledger Labs (Mar 2024 - Present): Built an invoice API in Go."), with the lines under it up to a blank line,
 *  a heading or the next such line. Lines inside Education, Skills and the like never count. */
function datedRoles(lines: string[]): Role[] {
  const roles: Role[] = [];
  let skip = false;
  let cur: string[] | null = null;
  const close = () => {
    if (cur?.length) roles.push({ heading: cur[0].trim(), text: tidy(cur) });
    cur = null;
  };
  for (const l of lines) {
    const h = headingOf(l);
    if (h) {
      close();
      skip = h !== "about" && h !== "summary";
      continue;
    }
    if (!l.trim()) {
      close();
      continue;
    }
    if (skip) continue;
    if (!isBullet(l) && DATES.test(l) && (TITLE.test(l) || CAMPUS_JOB.test(l))) {
      close();
      cur = [l];
    } else if (cur) cur.push(l);
  }
  close();
  return roles;
}

/** A degree, school or grade: education, never a job ("Bachelor of Technology - BTech, CSE, IES IPS Academy Indore"). */
const EDUCATION = /\b(?:b\.?\s?tech|m\.?\s?tech|b\.?\s?sc|m\.?\s?sc|b\.?\s?com|bachelor(?:['’]?s)?|master(?:['’]?s)?|mba|bba|bca|mca|ph\.?\s?d|university|college|academy|institute|school|diploma|grade|cgpa|gpa|hsc|ssc)\b/i;
/** A place people study, but also work: a teacher's employer is a school. */
const PLACE_OF_STUDY = /\b(?:university|college|academy|institute|school)\b/gi;
/** Jobs in a school, college or hospital that TITLE doesn't list. "Faculty of Engineering" is a department, not a job. */
const CAMPUS_JOB = /\b(?:pgt|tgt|prt|ntt|professor|principal|vice[- ]principal|headmaster|headmistress|tutor|faculty(?!\s+of)|librarian|warden|registrar|dean|counsell?or|instructor|trainer|educator|coach|technician|nurse|clerk|receptionist|invigilator)\b/i;
/** Lines that say what they did there as a job, not what they studied. */
const didWork = (text: string) =>
  text.split("\n").slice(1).some((l) => /^\s*(?:[-*•▪●◦]\s+)?(?:taught|teach(?:es|ing)?|ran|led|built|drew|sold|kept|held|wrote|made|managed?|handled?|[a-z]{3,}ed)\b/i.test(l) && !/^\s*(?:[-*•▪●◦]\s+)?(?:studied|learne?d|completed|graduated|secured|scored|passed|cleared|speciali[sz]ed|majored)\b/i.test(l));
/** Work that is employment even without a job title: an internship, freelance or contract work. */
const EMPLOYMENT = /\b(?:intern|internship|freelance|freelancer|freelancing|contract|contractor|part[- ]time|full[- ]time|self[- ]employed|employed)\b/i;
/** Education written where a job would be (under Experience, or a dated line with no heading): not a role, unless it
 *  also names a job ("Teaching Assistant, IIT Bombay", "Research Intern, IISc"). */
export function isEducationRole(r: Role): boolean {
  const head = [r.heading, ...r.text.split("\n").slice(0, 2)].join(" ");
  if (!EDUCATION.test(head) || TITLE.test(r.heading) || CAMPUS_JOB.test(r.heading) || EMPLOYMENT.test(head)) return false;
  // Only the place reads as education ("Sunrise Public School"), and the lines under it say what they did there: a job.
  return EDUCATION.test(head.replace(PLACE_OF_STUDY, " ")) || !didWork(r.text);
}

/** The person's own profile, cut into Headline, About and Experience roles. Null when there is no text. */
export function parseOriginalProfile(text?: string): OriginalProfile | null {
  if (!text?.trim()) return null;
  const { lines, headline: given } = splitInline(clean(text));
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
  // A "Headline: …" line wins; otherwise the line after the name.
  let headline: string | undefined = given;
  for (let i = 0; i < scanTo && !given; i++) {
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
    // Only employment counts as a role: a degree or a school is Education wherever it was written.
    roles: (exp ? splitRoles(exp) : datedRoles(lines)).filter((r) => !isEducationRole(r)),
    skills: splitSkills([...(block("skills") ?? []), ...(block("top skills") ?? [])].join("\n")),
  };
}

/** Sections whose dates are never job dates (a project's months, a degree's years, a certificate's issue date). */
const NOT_WORK = new Set(["education", "projects", "licenses & certifications", "licenses and certifications", "certifications", "courses", "honors & awards", "honors-awards", "honours & awards", "publications", "patents", "test scores", "skills", "top skills", "languages", "volunteer experience", "volunteering", "organizations", "featured", "activity", "recommendations", "interests", "contact"]);
/** A job's dates outside Education, Projects, Certifications and the like, on a line that is not a degree. */
function workDates(text: string): boolean {
  let section: string | null = null;
  for (const l of splitInline(clean(text)).lines) {
    const h = headingOf(l);
    if (h) {
      section = h;
      continue;
    }
    if (section && NOT_WORK.has(section)) continue;
    if (DATES.test(l) && (!EDUCATION.test(l) || CAMPUS_JOB.test(l)) && !isBullet(l)) return true;
  }
  return false;
}

/** How much a profile gives to work with. "thin": no About and no work experience (e.g. a name, a title and a skills
 *  line), so the makeover would have little to rewrite: the app warns before charging. "hasExperience": a job (title and
 *  employer, internship, freelance or contract work), job dates outside Education / Projects / Certifications, or an
 *  Experience heading; a degree or a project is never experience. Without one the result has no Experience section. */
export function profileDetail(text: string): { hasAbout: boolean; roles: number; hasExperience: boolean; thin: boolean } {
  const p = parseOriginalProfile(text);
  const roles = p?.roles.length ?? 0;
  const hasAbout = !!p?.about && p.about.split(/\s+/).length >= 8;
  const hasExperience = roles > 0 || workDates(text) || /^\s*(?:work\s+)?experience\s*(?::|$)/im.test(text);
  return { hasAbout, roles, hasExperience, thin: !!text.trim() && !hasAbout && !hasExperience };
}

/** "roles": the profile has work experience to rewrite. "none": no job, internship, freelance or contract work at all
 *  (a student or fresher): no Experience section, its Projects rewritten instead. */
export type ExperienceMode = "roles" | "none";
export const experienceMode = (text: string): ExperienceMode => (profileDetail(text).hasExperience ? "roles" : "none");

export interface Project {
  /** "Smart Bookmark App" */
  name: string;
  /** "Feb 2026", "Sep 2025 – Jan 2026" */
  dates?: string;
  /** All of its lines as written, the stack line too. */
  text: string;
  /** Its own sentences and bullets, without the name and stack lines. */
  bullets: string[];
  /** From its "Tech Stack:" line, as written ("React 19" → "React 19"). */
  stack: string[];
}

/** "Tech Stack: Python, LangGraph" / "Stack - …" / "Built with: …" / "Technologies used: …". */
const STACK_LINE = /^\s*(?:[-*•]\s*)?\**\s*(?:tech(?:nology|nical)?\s*stack|stack|tech|tools(?:\s+used)?|technologies(?:\s+used)?|built\s+with|skills\s+used)\s*\**\s*[:–—-]\s*(.+)$/i;
/** A project's dates at the end of its first line: "Smart Bookmark App (Feb 2026)", "… — Sep 2025 – Jan 2026". */
const TRAILING_DATES = new RegExp(`\\s*(?:\\(([^()]*(?:${MONTH}|19|20)[^()]*\\d{2}[^()]*)\\)|[—–|·-]\\s*((?:${MONTH})[a-z]*\\.?\\s+(?:19|20)\\d{2}(?:\\s*[-–—]\\s*(?:present|current|(?:${MONTH})[a-z]*\\.?\\s+(?:19|20)\\d{2}|(?:19|20)\\d{2}))?))\\s*$`, "i");

/** One project's lines → its name, dates, own sentences and stack. */
function projectOf(lines: string[]): Project | null {
  const body = lines.map((l) => l.trim()).filter(Boolean);
  if (!body.length) return null;
  const first = body[0].replace(/^[-*•]\s+/, "");
  const m = first.match(TRAILING_DATES);
  const name = (m ? first.slice(0, m.index) : first).replace(/[:\s]+$/, "").trim();
  const dates = m ? (m[1] ?? m[2] ?? "").trim() : undefined;
  const stack: string[] = [];
  const own: string[] = [];
  for (const l of body.slice(1)) {
    const st = l.match(STACK_LINE);
    if (st) stack.push(...splitOutsideParens(st[1], ",;|•·").map((x) => x.trim().replace(/[.]+$/, "")).filter(Boolean));
    else if (isBullet(l)) own.push(l.replace(/^\s*([-*•▪●◦]|\d+[.)])\s+/, "").trim());
    // Sentences end at ". " before a capital, so "Next.js App Router" stays whole.
    else own.push(...l.split(/(?<=[.!?])\s+(?=[A-Z])/).map((x) => x.trim()).filter((x) => x.split(/\s+/).length >= 3));
  }
  return name ? { name, dates: dates || undefined, text: body.join("\n"), bullets: own, stack } : null;
}

/** The Projects section, one entry per project: by blank lines when it has them (a block of only bullets belongs to the
 *  project above it), else a new project at each dated line that is not a bullet or a stack line. */
export function parseProjects(text?: string): Project[] {
  if (!text?.trim()) return [];
  const { lines } = splitInline(clean(text));
  const at = lines.findIndex((l) => headingOf(l) === "projects");
  if (at < 0) return [];
  const end = lines.findIndex((l, i) => i > at && headingOf(l));
  const body = lines.slice(at + 1, end < 0 ? undefined : end);
  const chunks: string[][] = [];
  if (body.some((l) => !l.trim()) && body.filter((l) => l.trim()).length) {
    let cur: string[] = [];
    for (const l of body) {
      if (l.trim()) cur.push(l);
      else if (cur.length) {
        chunks.push(cur);
        cur = [];
      }
    }
    if (cur.length) chunks.push(cur);
    for (let i = chunks.length - 1; i > 0; i--) if (isBullet(chunks[i][0]) || STACK_LINE.test(chunks[i][0])) chunks.splice(i - 1, 2, [...chunks[i - 1], ...chunks[i]]);
  } else {
    let cur: string[] = [];
    // Without dates or blank lines, a short title starts the next project once the one above has ended: after its stack
    // line, or between two bullets. A sentence never does (it may be a bullet's second line).
    const titled = (l: string, i: number) => {
      const before = body[i - 1] ?? "";
      const after = body[i + 1] ?? "";
      if (!/^[A-Z]/.test(l.trim()) || /[.,;:]$/.test(l.trim()) || l.trim().split(/\s+/).length > 8) return false;
      return STACK_LINE.test(before) || (isBullet(before) && isBullet(after));
    };
    for (const [i, l] of body.entries()) {
      if (l.trim() && !isBullet(l) && !STACK_LINE.test(l) && (DATES.test(l) || titled(l, i)) && cur.length) {
        chunks.push(cur);
        cur = [];
      }
      if (l.trim()) cur.push(l);
    }
    if (cur.length) chunks.push(cur);
  }
  return chunks.map(projectOf).filter((p): p is Project => !!p);
}

/** A project as the makeover rewrites it. */
export interface ProjectRewrite {
  name: string;
  dates?: string;
  bullets: string[];
  /** Their Tech Stack line, typos fixed. */
  stack: string[];
}

/** Each project's rewrite out of the report's "## Projects rewrites" section. */
export function readProjects(md: string): ProjectRewrite[] {
  const body = section(md.replace(/\r\n?/g, "\n"), "Projects rewrites");
  return body
    .split(/^(?=###\s)/m)
    .filter((p) => /^###\s/.test(p))
    .map((p) => {
      const [head, ...rest] = p.split("\n");
      const h = head.replace(/^###\s+/, "").replace(/\*\*/g, "").trim();
      const m = h.match(/^(.*?)\s*\(([^()]*\d{4}[^()]*)\)\s*$/);
      const stackLine = rest.find((l) => /^\s*(?:\*\*)?tech\s*stack(?:\*\*)?\s*:/i.test(l));
      return {
        name: (m ? m[1] : h).trim(),
        dates: m?.[2].trim(),
        bullets: rest.map((l) => l.match(/^\s*[-*•]\s+(.*)$/)?.[1]?.trim() ?? "").filter(Boolean),
        stack: stackLine ? stackLine.replace(/^\s*(?:\*\*)?tech\s*stack(?:\*\*)?\s*:\s*/i, "").split(/\s*,\s*/).filter(Boolean) : [],
      };
    })
    .filter((p) => p.name);
}

/** A stack entry as a skill name: a version number off ("React 19" → "React", "Python 3.11" → "Python"). */
export const stackSkill = (s: string) => s.replace(/\s+v?\d+(?:\.\d+)*(?:\.x)?$/i, "").trim();

/** The shortest text worth making a paid makeover from. */
export const PROFILE_MIN = { chars: 60, words: 10 } as const;
/** Shown under the paste box and returned by the server when the text is not a LinkedIn profile. */
export const NOT_A_PROFILE = "Please paste your actual LinkedIn profile (role, experience, or skills).";
const ROLE_WORD =
  /\b(manager|engineer|developer|analyst|designer|consultant|lead|head|director|founder|co-?founder|specialist|scientist|architect|marketer|accountant|teacher|lecturer|professor|doctor|nurse|pharmacist|lawyer|advocate|writer|editor|officer|executive|associate|intern|student|graduate|recruiter|strategist|owner|partner|ceo|cto|cfo|coo|vp|president|administrator|coordinator|technician|programmer|researcher|producer|trainer|coach|freelancer|entrepreneur|sde|pm)\b/i;
const SECTION_LINE = /^\s*(?:about|summary|headline|experience|work experience|skills|top skills|education|certifications?|licenses(?: & certifications)?|projects|languages|honors(?: & awards)?|volunteering|contact)\s*(?::|$)/im;
const CAREER_WORDS =
  /\b(experience|experienced|worked|working|career|company|companies|team|teams|client|clients|customer|customers|project|projects|skill|skills|degree|university|college|graduated|b\.?tech|mba|bachelor|master|years|led|managed|built|launched|delivered|hired|promoted|linkedin|stakeholders?|product|business|software|marketing|sales|finance|startup|employer|internship|certified|responsible)\b/gi;

/**
 * Whether a pasted text can be a LinkedIn profile, before anything is charged: long enough (60+ characters and 10+
 * words) and shaped like one, with a strong sign (a job title, a profile section heading such as Experience or Skills,
 * or job dates) and at least one more (another strong sign, two career words, or "at Company"). A recipe, a chat
 * message or random text fails; so does a 2-character paste. Run in the browser (the form) and on the server (before
 * the model is called, so a rejected text is never charged).
 */
export function profileInputProblem(text: string): { reason: "short" | "not-profile"; message: string } | null {
  const t = text.trim();
  const words = t.split(/\s+/).filter(Boolean).length;
  if (t.length < PROFILE_MIN.chars || words < PROFILE_MIN.words) {
    return { reason: "short", message: `That's too short to be a profile. ${NOT_A_PROFILE}` };
  }
  const career = new Set((t.match(CAREER_WORDS) ?? []).map((w) => w.toLowerCase())).size;
  const strong = [ROLE_WORD.test(t), SECTION_LINE.test(t), DATES.test(t)].filter(Boolean).length;
  const extra = (career >= 2 ? 1 : 0) + (/\b(?:at|@)\s+[A-Z][\w&.-]+/.test(t) ? 1 : 0);
  return strong >= 1 && strong + extra >= 2 ? null : { reason: "not-profile", message: NOT_A_PROFILE };
}

/** "Python, SQL • Excel" / one per line → ["Python", "SQL", "Excel"]. Brackets stay whole ("Tools (e.g., Tableau, SQL)")
 *  and are then taken off the name. */
export const splitSkills = (text: string) => [
  ...new Set(
    splitOutsideParens(text)
      .map((s) => s.replace(/^\s*[-*]\s+/, "").replace(/\(.*?\)/g, "").replace(/\*\*/g, "").replace(/\s+/g, " ").trim())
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
  const heads = items(section(text, "Headlines")).slice(0, 5).map(splitAngle);
  return {
    headlines: heads.map((h) => h.text),
    angles: heads.map((h) => h.angle),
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
 * ("Pune") never pairs two different jobs; each original role is used once. Roles still unpaired after
 * that are paired in order when as many rewritten as original roles are left (the rewrite keeps one
 * "###" per original role, in the same order). -1 only when no original role is left for it.
 */
export function matchRoles(rewritten: Role[], original: Role[]): number[] {
  const used = new Set<number>();
  const out = rewritten.map((r) => {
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
  const leftRewritten = out.map((v, i) => (v < 0 ? i : -1)).filter((i) => i >= 0);
  const leftOriginal = original.map((_, i) => i).filter((i) => !used.has(i));
  if (leftRewritten.length && leftRewritten.length === leftOriginal.length) leftRewritten.forEach((ri, k) => (out[ri] = leftOriginal[k]));
  return out;
}

/** A skills list's lines as skill names: bullets, commas and " — why" notes taken off. */
/** A line of a skills list with its list mark and *emphasis* taken off; null for a note, tip or instruction line
 *  ("*Note: these come from your profile.*", "Add these only if true"), which is never a skill. */
export function skillLineText(raw: string): string | null {
  const l = raw
    .replace(/^\s*([-*•]|\d+[.)])\s+/, "")
    .replace(/^[*_~`\s]+|[*_~`\s]+$/g, "")
    .replace(/\*\*|__/g, "")
    .trim();
  if (!l || l.length > 160) return null;
  if (/^(?:notes?|n\.?b\.?|tips?|important|remember|disclaimer|please|caution|warning|add|learn|only|these|this|those|your|you|none|nothing|if|all|each|every|make sure)\b/i.test(l)) return null;
  if (/:\s*$/.test(l)) return null; // a label line ("From your profile:")
  return l;
}

/** A real skill name: one to five words (a bracketed example such as "(e.g., Tableau)" doesn't count), not a sentence,
 *  not an instruction or label. */
export function isSkillName(name: string): boolean {
  const n = name.trim();
  const base = n.replace(/\s*[([][^)\]]*[)\]]/g, " ").replace(/\s+/g, " ").trim();
  if (base.length < 1 || base.length > 40 || n.length > 70 || !/^[\p{L}\p{N}.#+]/u.test(n)) return false;
  if (base.split(/\s+/).length > 5) return false;
  if (/[!?]|\.\s/.test(base)) return false; // a sentence, not a name ("Node.js" and ".NET" pass)
  return !/^(?:notes?|tips?|important|remember|disclaimer|please|add|learn|only|these|this|your|you|none|nothing|the|a|an)$/i.test(base.split(/\s+/)[0]);
}

/** A skill name without its bracketed example: "Data Analytics Tools (e.g., Tableau)" → "Data Analytics Tools". */
export const baseSkillName = (name: string) => name.replace(/\s*[([][^)\]]*[)\]]/g, " ").replace(/\s+/g, " ").trim();

/** Words that start a description, never a skill name ("which complements…", "Helpful for…"). */
const NOTE_START = /^(?:which|that|and|or|but|helpful|useful|needed|asked|required|requested|common|popular|great|good|important|for|to|it|this|as|so|because|since|often|used|in)\b/i;

/**
 * One line of a skills list split into its skill names and an optional note, without ever cutting a note at its
 * commas: "Kubernetes: Helpful for container orchestration, which complements your Docker experience" → names
 * ["Kubernetes"], the note whole. A "Label: a, b, c" line ("Languages: Go, Python") is a label and its list.
 */
export function skillLineParts(line: string): { names: string[]; note?: string } {
  let l = line.trim();
  const colon = l.match(/^([^:]{1,40}):\s+(.+)$/);
  if (colon) {
    const list = splitOutsideParens(colon[2], ",;|•·");
    const isList = list.length >= 2 && list.every((x) => x.split(/\s+/).length <= 3 && !NOTE_START.test(x));
    if (isList) l = colon[2];
    else return { names: splitNames(colon[1]), note: colon[2].trim() || undefined };
  }
  const dash = l.match(/^(.+?)\s+[—–-]\s+(.+)$/);
  if (dash) {
    const names = splitNames(dash[1]);
    return { names, note: names.length === 1 ? dash[2].trim() : undefined };
  }
  return { names: splitNames(l) };
}

/** Names in a skills line, split only on commas outside brackets; a bracketed example stays with its name. */
const splitNames = (head: string) =>
  splitOutsideParens(head, ",;|•·")
    .map((n) => tidySkillName(n.replace(/\s*\((?:mentioned|in|asked)\b.*?\)/gi, "").replace(/[.]+$/, "")))
    .filter((n) => n && !NOTE_START.test(n));

const skillNames = (text: string) =>
  [
    ...new Set(
      text
        .split("\n")
        .map((l) => skillLineText(l) ?? "")
        .flatMap((l) => (l ? skillLineParts(l).names : []))
        .map((n) => baseSkillName(n))
        .filter((n) => n.length >= 2 && n.length <= 40),
    ),
  ].filter(isSkillName);

/** The rewritten Skills section in two: the person's own skills ("Verified Skills", older results: "From your
 *  profile") and the "Missing / Suggested Skills" (older: "Suggested Additions") that must never count as theirs. */
export function draftSkills(md: string): { verified: string[]; suggested: string[] } {
  const text = section(md.replace(/\r\n?/g, "\n"), "Skills");
  const parts = text.split(/^(?=###\s)/m);
  const isSuggested = (p: string) => /^###\s+\**\s*(missing|suggest|learn)/i.test(p);
  const isVerified = (p: string) => /^###\s+\**\s*(verified|from your profile)/i.test(p);
  const body = (p: string) => p.replace(/^###[^\n]*\n?/, "");
  const verified = parts.filter(isVerified).map(body);
  // No "Verified" heading: whatever is not under a suggested heading is theirs.
  const isPin = (p: string) => /^###\s+\**\s*top\s*\d*\s*skills/i.test(p);
  const own = verified.length ? verified : parts.filter((p) => !isSuggested(p) && !isPin(p)).map((p) => (/^###\s/.test(p) ? body(p) : p));
  return { verified: skillNames(own.join("\n")), suggested: skillNames(parts.filter(isSuggested).map(body).join("\n")) };
}
