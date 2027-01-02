// Tables and dates inside pasted text and finished results, for the calculators and checks. No imports.

const ROW = /^\s*\|.*\|\s*$/;
const cellsOf = (l: string) => l.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.replace(/\*\*|__/g, "").trim());

export interface Table { head: string[]; rows: string[][] }

/** Every Markdown table in the text. */
export function markdownTables(md: string): Table[] {
  const out: Table[] = [];
  let t: string[][] = [];
  const flush = () => {
    if (t.length > 1) out.push({ head: t[0], rows: t.slice(1) });
    t = [];
  };
  for (const l of md.split("\n")) {
    if (!ROW.test(l)) { flush(); continue; }
    const c = cellsOf(l);
    if (!c.every((x) => /^:?-{2,}:?$/.test(x))) t.push(c);
  }
  flush();
  return out;
}

/** One line of CSV: quotes, doubled quotes, and amounts grouped with commas ("₹1,20,000") kept whole. */
export function csvCells(line: string, sep = ","): string[] {
  const out: string[] = [];
  let cur = "", quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (quoted && line[i + 1] === '"') { cur += '"'; i++; } else quoted = !quoted;
    } else if (c === sep && !quoted) { out.push(cur.trim()); cur = ""; } else cur += c;
  }
  out.push(cur.trim());
  return out;
}

/** Tables pasted as Markdown, tab-separated text or CSV. A row whose cell count differs from its header ends the table. */
export function pastedTables(text: string): Table[] {
  const out = markdownTables(text);
  const lines = text.split("\n");
  for (const sep of ["\t", ";", ","]) {
    for (let i = 0; i < lines.length; i++) {
      if (ROW.test(lines[i])) continue;
      const head = csvCells(lines[i], sep);
      if (head.length < 2 || head.some((h) => !h || /^[₹\d.,%\s]+$/.test(h)) || head.some((h) => h.length > 40)) continue;
      const rows: string[][] = [];
      while (i + 1 < lines.length) {
        const r = csvCells(lines[i + 1], sep);
        if (r.length !== head.length || !r.some((c) => /\d/.test(c))) break;
        rows.push(r);
        i++;
      }
      if (rows.length) out.push({ head, rows });
    }
    if (out.length) break;
  }
  return out;
}

const MONTH = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
/** A calendar date with a day and a year, however it is written. */
export const DATE = new RegExp(`\\b(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day,?\\s+)?(?:\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTH}\\.?,?\\s+20\\d{2}|${MONTH}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+20\\d{2}|\\d{1,2}[/.-]\\d{1,2}[/.-]20\\d{2}|20\\d{2}-\\d{2}-\\d{2})\\b`, "gi");
/** "15 January", "Jan 15th" -> "15 jan"; "" when there is none. */
export function dayMonth(s: string): string {
  const a = s.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTH})\\b`, "i"));
  const b = s.match(new RegExp(`\\b(${MONTH})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, "i"));
  return a ? `${+a[1]} ${a[2].slice(0, 3).toLowerCase()}` : b ? `${+b[2]} ${b[1].slice(0, 3).toLowerCase()}` : "";
}
export const DAY_MONTH = `(?:\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTH}|${MONTH}\\s+\\d{1,2}(?:st|nd|rd|th)?)\\b`;

/** Rewrites the sections whose heading matches: from the heading's next line to the next heading of the same or a higher level. */
export function editSections(md: string, heading: RegExp, edit: (body: string) => string): string {
  const lines = md.split("\n");
  const out: string[] = [];
  let fenced = false;
  for (let i = 0; i < lines.length; i++) {
    out.push(lines[i]);
    if (/^\s*```/.test(lines[i])) fenced = !fenced;
    const h = fenced ? null : /^(#{1,4})\s+(.*)$/.exec(lines[i]);
    if (!h || !heading.test(h[2])) continue;
    let to = i + 1;
    while (to < lines.length && !(/^#{1,6}\s/.test(lines[to]) && /^#+/.exec(lines[to])![0].length <= h[1].length)) to++;
    if (to > i + 1) out.push(edit(lines.slice(i + 1, to).join("\n")));
    i = to - 1;
  }
  return out.join("\n");
}
