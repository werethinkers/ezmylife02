// Music Video Storyboard (batch 6, F122): three tries over two days never finished, always "busy". Song lyrics are
// published text, and Gemini stops an answer that would repeat them (finish reason RECITATION), which reached the
// customer as "busy". The model now gets each section's label, its length and a few opening words, never the
// whole lyrics, and quotes at most a short phrase per section.
export const MUSIC_VIDEO_APP = "music-video-storyboard";
const LYRICS_FIELD = /lyrics/i;
/** Words of a section's opening line passed on, so a scene can still be matched to where it falls. */
const OPENING_WORDS = 5;

const isLabel = (line: string) => /^\s*[[(]?\s*(verse|chorus|pre[- ]?chorus|hook|bridge|intro|outro|refrain|antara|mukhda|interlude|rap|drop|post[- ]?chorus)\b[^\]\n]{0,20}[\])]?\s*:?\s*$/i.test(line);

export function lyricsOutline(lyrics: string): string {
  const lines = String(lyrics ?? "").split(/\r?\n/).map((l) => l.trim());
  const sections: { label: string; lines: string[] }[] = [];
  let cur: { label: string; lines: string[] } | null = null;
  for (const line of lines) {
    if (!line) continue;
    if (isLabel(line)) {
      cur = { label: line.replace(/^[[(]\s*|\s*[\])]\s*:?$|:\s*$/g, "").trim(), lines: [] };
      sections.push(cur);
    } else {
      if (!cur) {
        cur = { label: `Part ${sections.length + 1}`, lines: [] };
        sections.push(cur);
      }
      cur.lines.push(line);
    }
  }
  const used = sections.filter((s) => s.lines.length);
  if (!used.length) return "";
  const out = used.map((s, i) => {
    const words = s.lines[0].replace(/[.…,;!?]+$/, "").split(/\s+/);
    const opening = words.slice(0, OPENING_WORDS).join(" ") + (words.length > OPENING_WORDS ? "…" : "");
    return `${i + 1}. [${s.label}] ${s.lines.length} line${s.lines.length === 1 ? "" : "s"}, opens "${opening}"`;
  });
  return `${out.join("\n")}\n(The lyrics are shown as an outline: each section, its length and its first words. Match scenes to these sections; quote at most these few opening words, never more of the lyrics.)`;
}

/** The form with the lyrics replaced by their outline; unchanged when there are no lyrics to outline. */
export function withLyricsOutline(inputs: Record<string, unknown> | undefined): Record<string, unknown> | undefined {
  if (!inputs) return inputs;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(inputs)) {
    if (LYRICS_FIELD.test(k) && typeof v === "string" && v.trim()) {
      const outline = lyricsOutline(v);
      out[outline ? "Lyrics outline (section, length, first words)" : k] = outline || v;
    } else out[k] = v;
  }
  return out;
}
