// Founder Story Video Studio: the voice-over must fit the time it has.
// Dev-site bug report, batch 5 (Dec 29 2026, F100): the voice-over column held the founder's raw answers and the
// "end on..." direction, far more words than the film's seconds can carry. Narration runs at about 2.3 words a
// second (60 seconds ≈ 140 words), so each script row and the whole film are checked here, and a result that runs
// over is sent back once.
// No imports, so the tests run it under Node as well as Deno.

export const FOUNDER_FILM_APP = "founder-story-video-studio";
export const WORDS_PER_SECOND = 2.3;

const seconds = (t: string) => {
  const m = t.match(/(\d+):(\d{2})/);
  return m ? +m[1] * 60 + +m[2] : /^\d+(\.\d+)?\s*s?$/.test(t.trim()) ? parseFloat(t) : null;
};
const words = (s: string) => s.replace(/\*\*|__|[“”"]/g, "").split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

/** Script rows: a time range in the first cell, and the voice-over cell found by its header. */
export function scriptRows(md: string): { time: string; secs: number; vo: string; words: number }[] {
  const out: { time: string; secs: number; vo: string; words: number }[] = [];
  let voCol = -1;
  for (const line of md.split("\n")) {
    if (!/^\s*\|/.test(line)) { voCol = -1; continue; }
    const cells = line.split("|").slice(1, -1).map((c) => c.trim());
    const vo = cells.findIndex((c) => /voice[\s-]*over|\bvo\b|narration/i.test(c));
    if (vo >= 0 && /time/i.test(cells[0] ?? "")) { voCol = vo; continue; }
    if (voCol < 0 || /^:?-{2,}/.test(cells[0] ?? "")) continue;
    const range = (cells[0] ?? "").match(/(\d+:\d{2}|\d+\s*s?)\s*[–—-]\s*(\d+:\d{2}|\d+\s*s?)/);
    if (!range) continue;
    const a = seconds(range[1]), b = seconds(range[2]);
    if (a === null || b === null || b <= a) continue;
    const text = cells[voCol] ?? "";
    out.push({ time: cells[0], secs: b - a, vo: text, words: words(text) });
  }
  return out;
}

/** "60 seconds", "2 minutes", "3–4 minutes" -> the longest length in seconds. */
export function filmSeconds(label: string): number | null {
  const n = [...label.matchAll(/\d+/g)].map((m) => +m[0]);
  if (!n.length) return null;
  const top = Math.max(...n);
  return /min/i.test(label) ? top * 60 : top;
}

export function voiceOverProblems(md: string, lengthLabel: string): string[] {
  const rows = scriptRows(md);
  if (!rows.length) return [];
  const problems: string[] = [];
  const long = rows.filter((r) => r.words > Math.ceil(r.secs * WORDS_PER_SECOND) + 2);
  if (long.length) {
    problems.push(`The voice-over is too long for its time in ${long.length} row(s): ${long.slice(0, 5).map((r) => `${r.time} has ${r.words} words for ${r.secs} seconds (at most ${Math.round(r.secs * WORDS_PER_SECOND)})`).join("; ")}. Rewrite each as short narration that fits, about 2.3 words a second.`);
  }
  const total = rows.reduce((s, r) => s + r.words, 0);
  const film = filmSeconds(lengthLabel);
  if (film && total > Math.round(film * WORDS_PER_SECOND * 1.05)) {
    problems.push(`The whole voice-over is ${total} words; a ${lengthLabel} film holds about ${Math.round(film * WORDS_PER_SECOND)}.`);
  }
  const raw = rows.filter((r) => /\bend on\b|\bopen on\b|\bcut to\b|\?\s*$/i.test(r.vo));
  if (raw.length) problems.push(`Some voice-over cells hold directions or questions instead of narration (${raw.slice(0, 3).map((r) => r.time).join(", ")}): move directions to the Visual column and write the narration.`);
  return problems;
}
