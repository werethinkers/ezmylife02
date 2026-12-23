// Years of experience worked out from the dates in a resume, so Resume Studio never states a different
// figure (fresh run Dec 23, 2026, F006: a resume with roles from Jul 2020 to the present was called
// "4.5 years"). No imports, so Node tests and Deno can both load it.

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const mon = (s: string) => MONTHS.indexOf(s.slice(0, 3).toLowerCase());
const MONTH = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const RANGE = new RegExp(
  `\\b${MONTH}\\.?\\s*'?(\\d{4})\\s*(?:-|–|—|to|till|until)\\s*(?:(present|current|now|till date|date|ongoing)|${MONTH}\\.?\\s*'?(\\d{4}))`,
  "gi",
);
const MMYYYY = /\b(\d{1,2})\/(\d{4})\s*(?:-|–|—|to)\s*(?:(present|current|now)|(\d{1,2})\/(\d{4}))/gi;

/** The Experience part of a resume: from a heading like "Experience" / "Work history" to the next heading
 *  such as "Education" or "Skills". The whole text when no such heading is found. */
export function experienceSection(text: string): string {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const head = (l: string) => l.replace(/[#*_:|]/g, "").trim();
  const start = lines.findIndex((l) => /^(professional |work |relevant )?(experience|employment( history)?|work history|career history)$/i.test(head(l)));
  if (start < 0) return text;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    if (/^(education|academics?|qualifications?|skills|technical skills|key skills|projects|certifications?|achievements|awards|languages|interests|hobbies|personal details)$/i.test(head(lines[i]))) {
      end = i;
      break;
    }
  }
  return lines.slice(start, end).join("\n");
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/** Total months in dated roles (overlaps counted once), with the earliest start. Null if no dated role. */
export function resumeExperience(text: string, today: string): { months: number; label: string; years: number; from: string } | null {
  const [ty, tm] = today.split("-").map(Number);
  const now = ty * 12 + (tm - 1);
  const spans: [number, number][] = [];
  const section = experienceSection(text);
  for (const m of section.matchAll(RANGE)) {
    const a = Number(m[2]) * 12 + mon(m[1]);
    const b = m[3] ? now : Number(m[5]) * 12 + mon(m[4]);
    if (a > 0 && b >= a && b <= now) spans.push([a, b]);
  }
  for (const m of section.matchAll(MMYYYY)) {
    const a = Number(m[2]) * 12 + Number(m[1]) - 1;
    const b = m[3] ? now : Number(m[5]) * 12 + Number(m[4]) - 1;
    if (b >= a && b <= now) spans.push([a, b]);
  }
  if (!spans.length) return null;
  spans.sort((x, y) => x[0] - y[0]);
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
  const first = spans[0][0];
  return {
    months,
    years: Math.round((months / 12) * 10) / 10,
    from: `${MONTHS[first % 12][0].toUpperCase()}${MONTHS[first % 12].slice(1)} ${Math.floor(first / 12)}`,
    label: [y && plural(y, "year"), mo && plural(mo, "month")].filter(Boolean).join(" ") || "under a month",
  };
}

/** The line added to Resume Studio's prompt, or "" when the resume has no dated roles. */
export function resumeExperienceFacts(text: string, today: string): string {
  const e = resumeExperience(text, today);
  if (!e) return "";
  return `Work experience worked out by the app from the role dates in the resume (first role ${e.from}, overlaps counted once): ${e.label} as of ${today}, about ${e.years} years. Every "N years of experience" in the summary, the cover letter and the analysis must agree with this figure.`;
}
