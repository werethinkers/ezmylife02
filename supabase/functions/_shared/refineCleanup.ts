// Virasat: a tidied answer goes straight into the family's book, so a line the model wrote about its own
// work ("Here is the refined narrative, keeping the warmth of a father's voice: ...") must not come with it
// (dev-site re-test, Dec 27 2026). No imports, so the tests run it under Node as well as Deno.

const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();

// "Here is …:", "Sure! Here's …:", "Refined version:", "Yeh raha … text:", ending in a colon or at the line's end.
const OPENING =
  /^[\s*_#>"“']*(?:(?:sure|certainly|of course|absolutely|okay|ok|yes)\b[,!.\s]*)?(?:here(?:['’]s|\s+is|\s+are)|below\s+is|this\s+is|refined|tidied|cleaned|polished|corrected|edited|(?:yeh?|ye)\s+(?:raha|rahi|hai)|(?:यह|ये)\s+(?:रहा|रही|है))(?![\p{L}\p{M}])[^:\n]{0,240}(?::|\n)[\s*_]*/iu;
// The opening has to talk about the tidied text itself, so a story that starts "Here is where…" stays.
const ABOUT_THE_TEXT = /\b(?:refined|tidied|tidy|clean(?:ed)?|polished|corrected|edited|rewritten|revised|narrative|version|transcript|response|text|paragraph|answer)\b|पाठ|संस्करण/i;

/** The tidied answer alone: no opening line about the text, no quotes put around it. What the person really
 *  said is never cut: an opening whose words are in the raw answer is theirs. */
export function cleanRefined(out: string, raw: string): string {
  let text = out.trim();
  const m = text.match(OPENING);
  if (m && ABOUT_THE_TEXT.test(m[0]) && !plain(raw).includes(plain(m[0]))) text = text.slice(m[0].length).trim();
  const quoted = text.match(/^["“]([\s\S]+)["”]$/);
  if (quoted && !/["“”]/.test(quoted[1]) && !/^\s*["“]/.test(raw)) text = quoted[1].trim();
  return text || raw;
}
