// Keeps a social post inside its platform's character limit (retest B011: an X post came back at 290 of 280).
// No imports, so it runs under Node in the tests as well as in Deno.

/** Characters as people and platforms count them (an emoji is one, not two). */
export const charCount = (s: string) => [...s].length;

/**
 * The post cut to `limit` characters: trailing hashtags are dropped first (last ones first), then the
 * text is ended at the last full sentence that fits, or the last whole word with "…". Never mid-word.
 */
export function fitToLimit(text: string, limit: number): string {
  let t = text.trim();
  if (!limit || charCount(t) <= limit) return t;
  // 1. Drop hashtags from the end, one at a time.
  while (charCount(t) > limit && /\s#[\p{L}\p{N}_]+\s*$/u.test(t)) t = t.replace(/\s*#[\p{L}\p{N}_]+\s*$/u, "").trimEnd();
  if (charCount(t) <= limit) return t;
  const chars = [...t];
  const head = chars.slice(0, limit).join("");
  // 2. The last full sentence (or line) that fits, if it keeps at least half the room.
  const sentenceEnd = Math.max(head.lastIndexOf(". "), head.lastIndexOf("! "), head.lastIndexOf("? "), head.lastIndexOf("\n"));
  if (sentenceEnd >= head.length * 0.5) return head.slice(0, sentenceEnd + 1).trimEnd();
  // 3. The last whole word, with an ellipsis.
  const room = chars.slice(0, limit - 1).join("");
  const space = room.lastIndexOf(" ");
  return `${(space > 0 ? room.slice(0, space) : room).replace(/[\s,;:–—-]+$/, "")}…`;
}

/** A caption as it is pasted into Instagram, WhatsApp or LinkedIn, which show Markdown marks as they are:
 *  **bold**, __bold__, *italic*, _italic_, `code` and "# heading" marks go; #hashtags, names_with_underscores
 *  and line breaks stay. */
export function plainCaption(text: string): string {
  return text
    .replace(/\*\*([^*\n]+?)\*\*/g, "$1")
    .replace(/(?<![\p{L}\p{N}_#@])__([^_\n]+?)__(?![\p{L}\p{N}_])/gu, "$1")
    .replace(/(?<![\p{L}\p{N}*])\*(?!\s)([^*\n]+?)(?<!\s)\*(?![\p{L}\p{N}*])/gu, "$1")
    .replace(/(?<![\p{L}\p{N}_#@/.])_(?!\s)([^_\n]+?)(?<!\s)_(?![\p{L}\p{N}_])/gu, "$1")
    .replace(/`([^`\n]+)`/g, "$1")
    .replace(/^[ \t]*#{1,6}[ \t]+/gm, "")
    .replace(/\*\*/g, "")
    .trim();
}

/** "VOICEVOCH", which the model writes for the spoken lines of a script now and then. */
export const fixVoiceover = (text: string): string => text.replace(/\bvoice[ -]?voch\b/gi, (m) => (m === m.toUpperCase() ? "VOICEOVER" : m[0] === "V" ? "Voiceover" : "voiceover"));
