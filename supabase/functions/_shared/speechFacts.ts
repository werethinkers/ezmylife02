// Public Speaking Coach: filler words, pace and the total score worked out in code (dev-site bug report B7-13,
// Jan 1 2027). Ten fillers were counted as 18, 89/160 was shown as 62/100, and 50 words a minute was "rushed".
import { markdownTables } from "./textTables.ts";

export const SPEAKING_APP = "public-speaking-coach";
type Inputs = Record<string, unknown> | undefined;

/** Words that are nearly always filler. "like" and "so" are counted only when set off by commas. */
const FILLERS: [string, string][] = [
  ["um", "u+m+"], ["uh", "u+h+"], ["er", "er+m?"], ["hmm", "h+m+"], ["basically", "basically"], ["actually", "actually"], ["literally", "literally"],
  ["you know", "you know"], ["I mean", "i mean"], ["sort of", "sort of"], ["kind of", "kind of"], ["matlab", "matlab"],
];
const META = /^(?:#{1,6}\s.*|\W*(?:duration|length|time(?: taken)?|recorded|setting|title|topic|transcript|speaker)\b[^\n]{0,80})$/i;
const MINUTES = "(\\d+(?:\\.\\d+)?)\\s*-?\\s*(?:min(?:ute)?s?)\\b(?:\\s*(?:and\\s*)?(\\d{1,2})\\s*-?\\s*sec(?:ond)?s?\\b)?";

/** The words spoken: headings, "Duration: 2 min" lines, [notes] and timestamps left out. */
export const spokenText = (context: string) =>
  context.split("\n").filter((l) => !META.test(l.trim())).join("\n").replace(/[[(][^\])\n]*(?:min|sec|\d:\d\d)[^\])\n]*[\])]/gi, " ").replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, " ").trim();

/** Minutes, from the form, a "Duration:" line or a "(2 min)" note. Time mentioned in the speech itself is not read. */
export function minutesOf(inputs: Inputs, context: string): number | null {
  const field = parseFloat(String(inputs?.["Length in minutes (for a pasted transcript)"] ?? ""));
  if (field > 0) return field;
  const notes = [String(inputs?.["What you want to improve"] ?? ""), ...context.split("\n").filter((l) => META.test(l.trim())), ...(context.match(/[[(][^\])\n]{0,60}[\])]/g) ?? [])];
  for (const n of notes) {
    const m = n.match(new RegExp(MINUTES, "i"));
    if (m) return +m[1] + (m[2] ? +m[2] / 60 : 0);
    const clock = n.match(/\b(\d{1,2}):(\d{2})\b/);
    if (clock && /duration|length|time/i.test(n)) return +clock[1] + +clock[2] / 60;
  }
  return null;
}

export function countFillers(text: string): { word: string; count: number }[] {
  const n = (re: string) => (text.match(new RegExp(`(?<![\\p{L}'’])(?:${re})(?![\\p{L}'’])`, "giu")) ?? []).length;
  const out = FILLERS.map(([word, re]) => ({ word, count: n(re) }));
  out.push({ word: "like", count: (text.match(/,\s*like\s*,/gi) ?? []).length }, { word: "so", count: (text.match(/,\s*so\s*,/gi) ?? []).length });
  return out.filter((f) => f.count);
}

const wordsIn = (s: string) => (s.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'’-]*/gu) ?? []).length;

export function speechFacts(inputs: Inputs, context: string): string {
  const text = spokenText(context);
  const words = wordsIn(text);
  if (words < 20) return "";
  const fillers = countFillers(text);
  const total = fillers.reduce((s, f) => s + f.count, 0);
  const minutes = minutesOf(inputs, context);
  const wpm = minutes ? Math.round(words / minutes) : null;
  const first = text.replace(/\s+/g, " ").match(/^.{20,}?[.!?।](?=\s|$)/)?.[0] ?? text.replace(/\s+/g, " ").split(" ").slice(0, 25).join(" ");
  return [
    "Counted in code from the pasted transcript (use these exactly, and give no other count):",
    `Filler words: ${fillers.length ? `${fillers.map((f) => `"${f.word}" ${f.count}`).join(", ")}; ${total} in all` : "none of the usual ones"}.`,
    `Length: ${words} words.`,
    wpm
      ? `Pace: ${words} words ÷ ${+minutes!.toFixed(2)} minutes = ${wpm} words a minute, which is ${wpm < 110 ? "slow (110–160 is comfortable): never call it rushed or fast, even if the customer said they feel rushed; tell them the count shows the opposite" : wpm > 160 ? "fast (110–160 is comfortable)" : "comfortable (110–160)"}.`
      : "Pace: the length in minutes was not given, so words a minute can't be worked out: say so, and never call the pace fast, slow or rushed.",
    `Their opening, word for word: "${first}". Quote it exactly like this, filler words included, before rewriting it.`,
    "This is text. Unless a recording is attached as well, say nothing about audio quality, tone of voice, volume, pitch, pauses or how energetic they sounded: judge \"energy\" from the words alone and say so.",
  ].join("\n");
}

/** "12/20", "12 / 20", or "12" under a "Score (out of 20)" heading. */
function skillScores(md: string): { got: number; max: number } | null {
  for (const t of markdownTables(md)) {
    const col = t.head.findIndex((h) => /score|marks|rating/i.test(h));
    if (col < 0 || !t.rows.some((r) => /clarity|filler|structure|storytelling/i.test(r[0] ?? ""))) continue;
    const headMax = +(t.head[col].match(/(?:out of|\/)\s*(\d+)/i)?.[1] ?? 0);
    let got = 0, max = 0;
    const rows = t.rows.filter((r) => !/total|overall/i.test(r[0] ?? ""));
    for (const r of rows) {
      const m = (r[col] ?? "").match(/^(\d+(?:\.\d+)?)\s*(?:(?:\/|out of)\s*(\d+))?/i);
      // "Not scored" leaves the skill out of both sides; a bare number with no maximum anywhere can't be added up.
      if (!m) continue;
      const outOf = m[2] ? +m[2] : headMax || (rows.every((x) => parseFloat(x[col] ?? "0") <= 10 || isNaN(parseFloat(x[col]))) ? 10 : 0);
      if (!outOf) return null;
      got += +m[1];
      max += outOf;
    }
    if (max) return { got, max };
  }
  return null;
}

/** The total out of 100, made from the skill scores. */
export function fixSpeechScore(md: string): string {
  const s = skillScores(md);
  if (!s) return md;
  const overall = Math.round((s.got / s.max) * 100);
  let done = false;
  return md
    .split(/(?=^#{1,3}\s)/m)
    .map((part) => {
      const head = part.split("\n")[0];
      if (done || !/overall|total score/i.test(head)) return part;
      const body = part.slice(head.length);
      const at = body.match(/\b\d+(?:\.\d+)?(\**\s*(?:\/|out of)\s*\**100\b)/i);
      const inHead = head.match(/\b\d+(?:\.\d+)?(\**\s*(?:\/|out of)\s*\**100\b)/i);
      if (!at && !inHead) return part;
      done = true;
      const put = (t: string) => t.replace(/\b\d+(?:\.\d+)?(\**\s*(?:\/|out of)\s*\**100\b)/gi, `${overall}$1`);
      const note = `\n\nThis is the skill scores added up: ${s.got} out of ${s.max} = ${overall}%.`;
      return `${put(head)}${put(body).trimEnd()}${part.includes("added up:") ? "" : note}\n\n`;
    })
    .join("");
}

export function speechProblems(md: string, context: string, media: boolean): string[] {
  const text = spokenText(context);
  if (wordsIn(text) < 20) return [];
  const problems: string[] = [];
  const count = new Map(countFillers(text).map((f) => [f.word.toLowerCase(), f.count]));
  const section = md.split(/^(?=##?\s)/m).find((s) => /^##?\s[^\n]*filler/i.test(s)) ?? "";
  for (const [word] of FILLERS) {
    const have = count.get(word.toLowerCase()) ?? 0;
    const line = section.split("\n").find((l) => new RegExp(`(?<![\\p{L}])${word}(?![\\p{L}])`, "iu").test(l) && /\d/.test(l));
    // Only a line about this one word is read, not "um, uh and basically: 12 in all".
    if (!line || FILLERS.filter(([w]) => new RegExp(`(?<![\\p{L}])${w}(?![\\p{L}])`, "iu").test(line)).length > 1) continue;
    const said = (line.match(/\d+/g) ?? []).map(Number);
    if (!said.includes(have)) problems.push(`"${word}" is said ${have} times in the transcript, not ${said[0]}`);
  }
  if (!media) {
    const audio = md.match(/\b(?:audio|sound|recording) quality\b|\b(?:background noise|monotone|tone of voice|vocal (?:tone|variety|energy)|your (?:tone|volume|pitch) (?:is|was|sounds?|sounded))\b/i);
    if (audio) problems.push(`"${audio[0]}" can't be judged from pasted text: take it out`);
  }
  return problems;
}
