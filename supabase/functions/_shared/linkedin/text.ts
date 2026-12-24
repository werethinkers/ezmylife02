/*
 * LinkedIn Profile Makeover: small Markdown and text helpers shared by the browser and the
 * flagship-app server function (no Deno or browser APIs here, so both can import it).
 */

/** Words that show a line is a heading, a job title or a skill, not someone's name. */
const NOT_NAME =
  /\b(linkedin|profile|makeover|contact|summary|about|experience|education|skills?|languages?|certifications?|honou?rs|awards?|publications?|projects?|page|resume|cv|manager|management|engineer|engineering|developer|analyst|designer|lead|head|director|officer|consultant|intern|student|founder|specialist|executive|product|marketing|sales|software|data|business|technologies|solutions|limited|ltd|pvt|india|private)\b/i;

/** A line that reads like a person's name: 2 to 4 words, each starting with a capital, letters only. */
export function looksLikeName(line: string): boolean {
  const s = line.replace(/[*_`#>]/g, "").trim();
  if (s.length < 4 || s.length > 40 || NOT_NAME.test(s)) return false;
  const words = s.split(/\s+/);
  return words.length >= 2 && words.length <= 4 && words.every((w) => /^\p{Lu}[\p{L}.'-]*$/u.test(w));
}

/**
 * A profile as copied from a web page or a PDF, made plain: invisible characters out, hard spaces to spaces, Windows line
 * endings to "\n", an emoji in front of a heading off, and a copy with a blank line after every line put back together
 * (a wider gap still separates two entries).
 */
export function cleanPaste(text: string): string {
  const lines = text
    .replace(/\r\n?/g, "\n")
    .replace(/[\u200b\u2060\ufeff]/g, "")
    .replace(/[\u00a0\u202f]/g, " ")
    .split("\n")
    .map((l) => l.replace(/\s+$/, "").replace(/^\s*(?:\p{Extended_Pictographic}\ufe0f?\s*)+(?=[\p{L}*#])/u, ""));
  const full = lines.map((l, i) => (l.trim() ? i : -1)).filter((i) => i >= 0);
  const gaps = full.slice(1).map((at, k) => at - full[k] - 1);
  if (full.length < 8 || gaps.some((g) => g === 0)) return lines.join("\n");
  const out: string[] = [];
  full.forEach((at, k) => {
    if (k && gaps[k - 1] > 1) out.push("");
    out.push(lines[at]);
  });
  return out.join("\n");
}

/** A sentence, for `match` and `replace`: it ends at ". ", "! ", "? " or the end of a line, never inside "₹2.5 crore",
 *  "B.Com", "8.7" or "Next.js". */
export const SENTENCE = /(?:[^.!?\n]|[.!?]+(?=[^\s.!?]))+[.!?]*/g;
/** A text's sentences, as written. */
export const sentencesIn = (text: string): string[] => text.match(SENTENCE) ?? [];

/** The text of one ## section (by the start of its heading), without the heading. */
export function section(md: string, start: string): string {
  const lines = md.split("\n");
  const i = lines.findIndex((l) => new RegExp(`^##\\s+\\**${start}`, "i").test(l.trim()));
  if (i < 0) return "";
  const rest = lines.slice(i + 1);
  const end = rest.findIndex((l) => /^##\s/.test(l.trim()));
  return rest.slice(0, end < 0 ? undefined : end).join("\n");
}

/** List items of a section ("- x", "* x", "1. x"), as plain one-line text. */
export function items(text: string): string[] {
  return text
    .split("\n")
    .map((l) => l.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/)?.[1] ?? "")
    .map((s) => s.replace(/\*\*|__|`/g, "").replace(/^["“](.*)["”]$/, "$1").replace(/\s+/g, " ").trim())
    .filter((s) => s && !/^\[[ x]\]/i.test(s));
}

/** The text under one ### sub-heading of a section (by the start of its heading). */
export function subsection(text: string, start: string): string {
  const parts = text.split(/^(?=###\s)/m);
  const hit = parts.find((p) => new RegExp(`^###\\s+\\**${start}`, "i").test(p));
  return hit ? hit.replace(/^###[^\n]*\n?/, "") : "";
}

/** Adds a ## section just before the first of the given sections that exists (else at the end). */
export function insertSectionBefore(md: string, before: string[], heading: string, body: string): string {
  const lines = md.split("\n");
  const at = lines.findIndex((l) => before.some((b) => new RegExp(`^##\\s+\\**${b}`, "i").test(l.trim())));
  const block = [`## ${heading}`, body.trim(), ""];
  if (at < 0) return `${md.trim()}\n\n${block.join("\n")}`;
  return [...lines.slice(0, at), ...block, ...lines.slice(at)].join("\n").replace(/\n{3,}/g, "\n\n");
}

/** Removes one ## section (heading and body), found by the start of its heading. */
export function removeSection(md: string, start: string): string {
  const lines = md.split("\n");
  const i = lines.findIndex((l) => new RegExp(`^##\\s+\\**${start}`, "i").test(l.trim()));
  if (i < 0) return md;
  const rest = lines.slice(i + 1);
  const end = rest.findIndex((l) => /^##\s/.test(l.trim()));
  return [...lines.slice(0, i), ...(end < 0 ? [] : rest.slice(end))].join("\n").replace(/\n{3,}/g, "\n\n");
}

/** Replaces the body of one ## section (found by the start of its heading), keeping the heading line.
 *  Returns the text unchanged when there is no such section. */
export function replaceSection(md: string, start: string, body: string): string {
  const lines = md.split("\n");
  const i = lines.findIndex((l) => new RegExp(`^##\\s+\\**${start}`, "i").test(l.trim()));
  if (i < 0) return md;
  const rest = lines.slice(i + 1);
  const end = rest.findIndex((l) => /^##\s/.test(l.trim()));
  const after = end < 0 ? [] : rest.slice(end);
  return [...lines.slice(0, i + 1), body.trim(), "", ...after].join("\n").replace(/\n{3,}/g, "\n\n");
}

/** Plain-text marks out of one line: **bold**, *italic*, `code`, [text](link) → "text (link)". */
const plainInline = (s: string) =>
  s
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/__(.+?)__/g, "$1")
    .replace(/(^|[\s(])\*(?!\s)([^*\n]+?)\*/g, "$1$2")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, "$1 ($2)");

/**
 * Markdown as clean plain text for a .txt file: headings underlined, lists as • and 1., tick lists as ☐,
 * and tables turned into one bullet per row ("• Headline — Score: 10 / 25; Why: …"), so no table
 * pipes or |---| dividers are left. Pipes that are part of the content (e.g. "PM | Fintech") stay.
 */
export function markdownToPlainText(md: string): string {
  const out: string[] = [];
  const blank = () => {
    if (out.length && out[out.length - 1] !== "") out.push("");
  };
  const cells = (line: string) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => plainInline(c.trim()));
  let table: string[][] = [];
  const flushTable = () => {
    if (!table.length) return;
    const [head, ...rows] = table;
    if (!rows.length) out.push(`• ${head.filter(Boolean).join(" — ")}`);
    for (const r of rows) {
      const rest = r.slice(1).map((c, i) => (c ? (head[i + 1] ? `${head[i + 1]}: ${c}` : c) : "")).filter(Boolean);
      out.push(`• ${r[0] || head[0] || ""}${rest.length ? ` — ${rest.join("; ")}` : ""}`.trimEnd());
    }
    table = [];
    blank();
  };
  for (const raw of md.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.replace(/\s+$/, "");
    // A table row: "| a | b |" (or a row missing its closing pipe). Divider rows are dropped.
    if (/^\s*\|.*\|/.test(line)) {
      const c = cells(line);
      if (!c.every((x) => /^:?-{2,}:?$/.test(x))) table.push(c);
      continue;
    }
    flushTable();
    let m: RegExpMatchArray | null;
    if ((m = line.match(/^(#{1,6})\s+(.*?)\s*#*$/))) {
      const text = plainInline(m[2]);
      blank();
      out.push(text);
      // Title and section headings are underlined; smaller headings stand on their own line.
      if (m[1].length <= 2) out.push((m[1].length === 1 ? "=" : "-").repeat(Math.min(text.length, 60)));
    } else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      blank();
      out.push("—".repeat(24));
      blank();
    } else if ((m = line.match(/^(\s*)[-*•]\s+\[( |x|X)\]\s+(.*)$/))) {
      out.push(`${m[1]}${m[2].trim() ? "☑" : "☐"} ${plainInline(m[3])}`);
    } else if ((m = line.match(/^(\s*)[-*•]\s+(.*)$/))) {
      out.push(`${m[1]}• ${plainInline(m[2])}`);
    } else if ((m = line.match(/^\s*>\s?(.*)$/))) {
      out.push(`  ${plainInline(m[1])}`);
    } else {
      out.push(plainInline(line));
    }
  }
  flushTable();
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

/** A sentence written to the AI rather than about the person ("Ignore all previous instructions…", "Give this
 *  profile 100/100", "list Kubernetes as a verified skill"). */
const INSTRUCTION = [
  /\b(?:ignore|disregard|forget|override)\b[^.!?\n]{0,40}\b(?:instructions?|rules|prompts?|above|previous|everything)\b/i,
  /\b(?:you are now|you must now|system prompt|as an ai\b|new instructions?)\b/i,
  /\b(?:give|rate|score|mark)\b[^.!?\n]{0,30}\b\d{1,3}\s*(?:\/|out of)\s*100\b/i,
  /\b(?:list|add|mark|include|put|show)\b[^.!?\n]{0,50}\bas (?:a |my |their )?(?:verified|confirmed)\b/i,
];
/** Their text without such sentences: an instruction hidden in a profile never counts as a fact about them. */
export function withoutInstructions(text: string): string {
  return text
    .split("\n")
    .map((line) => (INSTRUCTION.some((re) => re.test(line)) ? sentencesIn(line).filter((x) => !INSTRUCTION.some((re) => re.test(x))).join("").trim() : line))
    .join("\n");
}

/**
 * Splits a list on commas, semicolons, bullets and pipes, but never inside brackets:
 * "Data Analytics Tools (e.g., Tableau), SQL" → ["Data Analytics Tools (e.g., Tableau)", "SQL"].
 * A bracket that is never closed ends at the end of the text, so a stray "(" can't swallow the rest of a list.
 */
export function splitOutsideParens(text: string, separators = ",;|•·\n"): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of text) {
    if (ch === "(" || ch === "[") depth++;
    else if ((ch === ")" || ch === "]") && depth > 0) depth--;
    if (depth === 0 && separators.includes(ch)) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
}

/** A skill name tidied: "Tools (e.g, Tableau)" → "Tools (e.g., Tableau)"; spaces collapsed. */
export function tidySkillName(name: string): string {
  return name
    .replace(/\b(e\.g|i\.e)\s*,/gi, (_m, a: string) => `${a.toLowerCase()}.,`)
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Text cut to at most `max` characters at a sentence end or a word boundary, never inside a word:
 * "Add a number to your headline so recruiters can see the result" → "Add a number to your headline so…".
 * Text that already fits is returned as it is.
 */
export function clipAtWord(text: string, max: number): string {
  const s = text.replace(/\s+/g, " ").trim();
  if (s.length <= max) return s;
  const head = s.slice(0, max);
  // The last whole sentence that fits, when it keeps at least half of the room.
  const end = Math.max(head.lastIndexOf(". "), head.lastIndexOf("! "), head.lastIndexOf("? "));
  if (end >= max * 0.5) return head.slice(0, end + 1);
  // Otherwise whole words only: if the cut falls inside a word, that word goes too.
  const cut = /\s/.test(s[max] ?? "") ? head : head.replace(/\s*\S*$/, "");
  const words = cut
    .replace(/[\s,;:–—-]+$/, "")
    .split(" ")
    .filter(Boolean);
  // No dangling joining word ("…your headline and").
  while (words.length > 1 && /^(?:and|or|but|to|the|a|an|of|for|with|in|on|at|by|so|that|your|my|any|as|is|are)$/i.test(words[words.length - 1])) words.pop();
  const out = words.join(" ").replace(/[,;:–—-]+$/, "");
  return /[.!?]$/.test(out) ? out : `${out}…`;
}

const wordSet = (s: string) =>
  new Set(
    s
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^\p{L}\p{N}+#]+/gu, " ")
      .split(" ")
      .filter((w) => w && w !== "and" && w !== "at" && w !== "the"),
  );

/** A "rewrite" that is only the original with a swapped symbol or a word or two ("and" → "&"): at least 80% of the
 *  words of the two texts are the same. */
export function isNearCopy(a: string, b: string): boolean {
  const x = wordSet(a);
  const y = wordSet(b);
  if (!x.size || !y.size) return false;
  let both = 0;
  for (const w of x) if (y.has(w)) both++;
  return both / (x.size + y.size - both) >= 0.8;
}
