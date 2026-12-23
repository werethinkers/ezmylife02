// Pitch Deck Builder: what a finished deck must look like, and a WhatsApp-sized digest of it.
//
// Used by the `flagship-app` function (to check the model really wrote the 12 promised slides before the
// customer is charged for them) and by the app screen (src/apps/flagship/parts.tsx, for the WhatsApp tab).
// Plain TypeScript with no imports, so both Deno and the browser can load it.
//
// The slide list is the single source for the code. The same twelve names are written out in the prompt
// (scripts/flagship/data/business.mjs, the "Slides 1 to 12" section and rules) and in "What you get"
// (its `youGet` line); keep all three in step.

export const PITCH_DECK_APP = "pitch-deck-builder";

/** The 12 slides the app promises, in order. Slide 12 also carries the contact line. */
export const PITCH_SLIDES = [
  "Title",
  "Problem",
  "Solution",
  "Product",
  "Market",
  "Traction",
  "Business Model",
  "Competition",
  "Go-to-Market",
  "Team",
  "Financials",
  "The Ask & Contact",
] as const;

export interface PitchSlide {
  n: number;
  title: string;
  /** Everything under the slide's heading, up to the next heading. */
  body: string;
}

export interface PitchQA {
  q: string;
  a: string;
}

/**
 * Repairs what the model sometimes leaks into a deck, in the deck's Markdown:
 *  - a literal "Key message:" label in front of a slide's first line (it is the message itself that belongs on the slide);
 *  - "[placeholder: founder email]" → "[founder email]" (a blank is just its label in brackets).
 * Safe to run on any deck, any number of times, including decks saved before this existed.
 */
export function cleanDeckText(md: string): string {
  return md
    .replace(/^([ \t]*(?:[-*•][ \t]+)?)(?:\*\*|__)?key[ \t]+message(?:\*\*|__)?[ \t]*(?:\*\*|__)?[ \t]*[:\-–—][ \t]*(?:\*\*|__)?[ \t]*/gim, "$1")
    .replace(/\[[ \t]*placeholder[ \t]*[:\-–—][ \t]*([^\]\n]+?)[ \t]*\]/gi, "[$1]");
}

/** The same two repairs for one short piece of text (a headline, a bullet, a label). */
export function cleanLine(s: string): string {
  return cleanDeckText(s).replace(/^[ \t]*key[ \t]+message[ \t]*[:\-–—][ \t]*/i, "").trim();
}

const SLIDE_HEADING = /^[ \t]*#{2,4}[ \t]*(?:\*\*)?[ \t]*Slide[ \t]+(\d{1,2})[ \t]*[:.\-–—)][ \t]*(.+?)[ \t]*(?:\*\*)?[ \t]*$/gim;

const clean = (s: string) =>
  s
    .replace(/\*\*/g, "")
    .replace(/__/g, "")
    .replace(/^[\s>*•\-–]+/, "")
    .replace(/\s+/g, " ")
    .trim();

/** Cuts text to at most `max` characters on a word boundary, adding "…" only when something was dropped. */
export function clipWords(text: string, max: number): string {
  const s = text.trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, Math.max(1, max - 1));
  // If the character after the cut is a space the cut already ends on a whole word.
  const atBoundary = /\s/.test(s[Math.max(1, max - 1)] ?? "");
  const head = atBoundary ? cut : cut.replace(/\s+\S*$/, "");
  return `${(head || cut).replace(/[\s,;:–—\-(]+$/, "")}…`;
}

/** The deck's `### Slide n: Name` blocks, in the order they appear. */
export function parsePitchSlides(md: string): PitchSlide[] {
  const text = cleanDeckText(md.replace(/\r\n?/g, "\n"));
  const marks = [...text.matchAll(SLIDE_HEADING)];
  return marks.map((m, i) => {
    const end = i + 1 < marks.length ? (marks[i + 1].index ?? text.length) : text.length;
    let body = text.slice((m.index ?? 0) + m[0].length, end);
    // The last slide's block must not swallow the next "## " section (investor questions, design tips).
    const nextSection = body.search(/^[ \t]*#{1,2}[ \t]+\S/m);
    if (nextSection >= 0) body = body.slice(0, nextSection);
    return { n: Number(m[1]), title: clean(m[2]), body: body.trim() };
  });
}

export interface SlideParts {
  /** What is printed on the slide, one cleaned line each (bullets and bold removed), without any table. */
  lines: string[];
  /** A Markdown table written under "On the slide", if any. */
  table?: { head: string[]; rows: string[][] };
  /** The "Visual:" note: what picture or chart the slide wants. */
  visual: string;
  /** The "Say this:" speaker notes. */
  notes: string;
}

const isRow = (l: string) => /^\s*\|.*\|\s*$/.test(l);

/** Joins a note's lines: sentences run together; a Markdown table keeps one row per line. */
function joinNote(lines: string[]): string {
  let out = "";
  for (const l of lines) {
    const row = isRow(l);
    out += out ? (row || /\n$/.test(out) || isRow(out.slice(out.lastIndexOf("\n") + 1)) ? "\n" : " ") : "";
    out += row ? l.trim() : l;
  }
  return out;
}

/** Splits one slide into what is on it, its table, its visual note and its speaker notes. */
export function slideParts(slide: PitchSlide): SlideParts {
  const MARK = /^\W*(on the slide|visual|say this|speaker notes?)\b\W*(.*)$/i;
  const on: string[] = [];
  const visual: string[] = [];
  const notes: string[] = [];
  const tableRows: string[][] = [];
  let state: "on" | "visual" | "notes" = "on";
  for (const raw of slide.body.split("\n")) {
    const m = raw.match(MARK);
    if (m && !/^\s*\|/.test(raw)) {
      const key = m[1].toLowerCase();
      state = key.startsWith("on") ? "on" : key.startsWith("visual") ? "visual" : "notes";
      const rest = clean(m[2]);
      if (rest) (state === "on" ? on : state === "visual" ? visual : notes).push(rest);
      continue;
    }
    if (isRow(raw)) {
      if (state === "on") {
        const rawCells = raw.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
        if (!rawCells.every((c) => /^:?-{2,}:?$/.test(c))) tableRows.push(rawCells.map((c) => clean(c)));
      } else (state === "visual" ? visual : notes).push(raw);
      continue;
    }
    const c = clean(raw);
    if (!c) continue;
    (state === "on" ? on : state === "visual" ? visual : notes).push(c);
  }
  return {
    lines: on,
    table: tableRows.length >= 2 ? { head: tableRows[0], rows: tableRows.slice(1) } : undefined,
    visual: joinNote(visual),
    notes: joinNote(notes),
  };
}

export type NoteBlock = { t: "p"; text: string } | { t: "table"; head: string[]; rows: string[][] };

/** Splits a speaker note or visual idea into paragraphs and tables, so a Markdown table can be drawn as a table. */
export function parseNoteBlocks(text: string): NoteBlock[] {
  const blocks: NoteBlock[] = [];
  let rows: string[][] = [];
  const flush = () => {
    if (rows.length >= 2) blocks.push({ t: "table", head: rows[0], rows: rows.slice(1) });
    else if (rows.length === 1) blocks.push({ t: "p", text: rows[0].join(" · ") });
    rows = [];
  };
  for (const line of text.split("\n")) {
    if (isRow(line)) {
      const cells = line.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      if (!cells.every((c) => /^:?-{2,}:?$/.test(c))) rows.push(cells.map((c) => c.replace(/\*\*/g, "")));
    } else {
      flush();
      if (line.trim()) blocks.push({ t: "p", text: line.trim() });
    }
  }
  flush();
  return blocks;
}

/** A speaker note as plain text (a table becomes one line per row, cells joined with " · "), for places that cannot draw a table. */
export function notesToPlain(text: string): string {
  return parseNoteBlocks(text)
    .map((b) => (b.t === "p" ? b.text : [b.head, ...b.rows].map((r) => r.join(" · ")).join("\n")))
    .join("\n");
}

/** The lines written under "On the slide" (what is actually printed on the slide), cleaned of bullets and bold. */
export function onSlideLines(slide: PitchSlide): string[] {
  return slideParts(slide).lines;
}

/** The investor Q&A: numbered questions with the answer text that follows each. */
export function parseInvestorQA(md: string): PitchQA[] {
  const text = md.replace(/\r\n?/g, "\n");
  const start = text.search(/^[ \t]*#{1,3}[ \t]+.*investor.*question.*$/im);
  if (start < 0) return [];
  const after = text.slice(start).split("\n").slice(1).join("\n");
  const stop = after.search(/^[ \t]*#{1,2}[ \t]+\S/m);
  const section = stop >= 0 ? after.slice(0, stop) : after;

  const START = /^[ \t]*(?:#{1,4}[ \t]*)?(?:[-*•][ \t]+)?(?:\*\*)?[ \t]*(?:Q[ \t]*)?(\d{1,2})[ \t]*[.):][ \t]*(.+)$/i;
  const items: { q: string; a: string[] }[] = [];
  for (const line of section.split("\n")) {
    const m = line.match(START);
    if (m) {
      let q = clean(m[2]);
      let a = "";
      // "Question? — answer" on one line
      const cut = q.indexOf("?");
      if (cut >= 0 && cut < q.length - 1) {
        a = q.slice(cut + 1).replace(/^[\s:–—-]+(?:A\s*[:.)]\s*)?/i, "").trim();
        q = q.slice(0, cut + 1);
      }
      items.push({ q, a: a ? [a] : [] });
    } else if (items.length) {
      const c = clean(line).replace(/^(?:A|Answer)\s*[:.)]\s*/i, "");
      if (c) items[items.length - 1].a.push(c);
    }
  }
  return items.map((i) => ({ q: i.q, a: i.a.join(" ") }));
}

/**
 * What is wrong with a finished deck, in plain words (empty when it is fine): all 12 slides present once, in
 * order, with Go-to-Market as Slide 9, The Ask & Contact as Slide 12 (with a contact line), and 10 investor questions.
 */
/** Bracketed blanks standing for a number: single letters ([X], [Y], [Z], [N]), anything with a digit, ₹, % or a
 *  money/size word. A blank for a name, website or contact detail is not a figure blank. */
export function figureBlanks(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(/\[([^\]\n]{1,60})\](?!\()/g)) {
    const inner = m[1].trim();
    if (/^[A-Za-z]$/.test(inner) || /[\d₹%$]/.test(inner) || /\b(revenue|gmv|margin|cost|price|amount|figure|number|lakh|crore|cr|users|customers|growth|cac|ltv|burn|runway|ebitda|profit|valuation|raise|tam|sam|som|insert|tbd)\b/i.test(inner)) out.add(m[0]);
  }
  return [...out];
}

export function pitchDeckProblems(md: string): string[] {
  const problems: string[] = [];
  const slides = parsePitchSlides(md);
  const seen = new Map<number, PitchSlide[]>();
  for (const s of slides) seen.set(s.n, [...(seen.get(s.n) ?? []), s]);

  for (let n = 1; n <= PITCH_SLIDES.length; n++) {
    const found = seen.get(n) ?? [];
    if (!found.length) problems.push(`Slide ${n} (${PITCH_SLIDES[n - 1]}) is missing`);
    else if (found.length > 1) problems.push(`Slide ${n} appears ${found.length} times`);
  }
  const extra = slides.filter((s) => s.n < 1 || s.n > PITCH_SLIDES.length);
  if (extra.length) problems.push(`There must be exactly ${PITCH_SLIDES.length} slides, but there is also Slide ${extra[0].n}`);

  const s9 = seen.get(9)?.[0];
  if (s9 && !/go[\s-]*to[\s-]*market|\bgtm\b/i.test(s9.title)) problems.push(`Slide 9 must be Go-to-Market, not "${s9.title}"`);
  const s12 = seen.get(12)?.[0];
  if (s12) {
    if (!/\bask\b/i.test(s12.title)) problems.push(`Slide 12 must be The Ask & Contact, not "${s12.title}"`);
    if (!/^\W*contacts?\b[ \t]*[:\-–—]/im.test(s12.body)) problems.push(`Slide 12 needs a "Contact:" line`);
  }
  if (slides.length && parseInvestorQA(md).length < 10) problems.push("The investor questions must be exactly 10, each numbered Q1 to Q10 with its answer");
  // Blanks where a figure belongs ("[X]", "[Y]%", "[₹X lakh]", "[Year 2 revenue]") on Slides 1 to 11 (fresh run
  // Dec 23, 2026, F001: every Financials cell was [X]/[Y]/[Z] although the inputs gave price, volume and growth).
  for (const s of slides) {
    if (s.n >= 12) continue;
    const blanks = figureBlanks(s.body);
    if (blanks.length) problems.push(`Slide ${s.n} (${s.title}) has blanks where figures belong (${blanks.slice(0, 6).join(", ")}): work each one out from the founder's inputs, or drop that line`);
  }
  return problems;
}

const MAX_MESSAGE = 3500;

/**
 * The deck as one WhatsApp message: a one-liner, the key numbers, one crisp line per slide and the top investor
 * questions, in WhatsApp's *bold* style. Built from whole lines and clipped only at word boundaries, so it never
 * stops mid-word. Returns null when the text is not a deck (the caller then falls back to the generic message).
 */
export function pitchDeckWhatsApp(md: string): string | null {
  const slides = parsePitchSlides(md);
  if (slides.length < 3) return null;
  const bySlide = (n: number) => slides.find((s) => s.n === n);
  const lines = (n: number) => {
    const s = bySlide(n);
    return s ? onSlideLines(s) : [];
  };

  const heading = md.match(/^[ \t]*#[ \t]+(.+)$/m)?.[1];
  const titleLines = lines(1);
  const name = clean(heading ?? "") || titleLines[0] || "Pitch deck";
  const nameShort = clean(name.replace(/\s*[-–—:|]\s*(investor\s+)?pitch\s*deck.*$/i, "").replace(/\bpitch\s*deck\b/i, "")) || name;
  const oneLiner = titleLines.find((l, i) => i > 0 && l.toLowerCase() !== nameShort.toLowerCase()) ?? lines(3)[0] ?? "";

  const first = (n: number) => lines(n)[0] ?? "";
  const numbers: string[] = [];
  for (const l of lines(6).slice(0, 3)) numbers.push(`• ${clipWords(l, 90)}`);
  const askLines = lines(12).filter((l) => !/^contact\b/i.test(l));
  if (askLines[0]) numbers.push(`• *Ask:* ${clipWords(askLines[0].replace(/^(the\s+)?ask\s*[:\-–—]\s*/i, ""), 100)}`);

  const digest = slides
    .filter((s) => s.n >= 1 && s.n <= PITCH_SLIDES.length)
    .sort((a, b) => a.n - b.n)
    .map((s) => {
      const key = s.n === 1 ? oneLiner || first(1) : first(s.n);
      return `${s.n}. *${s.title}* — ${clipWords(key || onSlideLines(s)[0] || "", 105)}`;
    });

  const qa = parseInvestorQA(md);
  const build = (qCount: number) => {
    const parts: string[] = [`*${clipWords(nameShort, 60)}* — investor pitch`];
    if (oneLiner) parts.push(`_${clipWords(oneLiner, 140)}_`);
    if (numbers.length) parts.push(`*Key numbers*\n${numbers.join("\n")}`);
    parts.push(`*The ${digest.length} slides*\n${digest.join("\n")}`);
    if (qCount > 0 && qa.length) {
      parts.push(
        `*Questions investors will ask*\n${qa
          .slice(0, qCount)
          .map((x, i) => `Q${i + 1}. ${clipWords(x.q, 110)}${x.a ? `\n${clipWords(x.a, 170)}` : ""}`)
          .join("\n\n")}`,
      );
    }
    parts.push("_Full slide text and speaker notes are in the PDF / Word file._");
    return parts.join("\n\n");
  };

  for (const n of [4, 3, 2, 1, 0]) {
    const msg = build(n);
    if (msg.length <= MAX_MESSAGE) return msg;
  }
  return clipWords(build(0), MAX_MESSAGE);
}
