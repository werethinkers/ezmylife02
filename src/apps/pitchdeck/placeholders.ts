import { cleanDeckText } from "../../../supabase/functions/_shared/pitchDeck";

/*
 * "[bracketed placeholders]" left in a finished deck (a missing email, website, figure…) and how to fill them for free.
 * Pure text work: no AI, so no credits. Everything the deck shows (Text, Slides, PDF, PowerPoint, WhatsApp) is made from the
 * deck's text, so filling it here updates them all at once.
 */

export interface Placeholder {
  /** Normalised text inside the brackets (lower case, single spaces): what two spellings of one blank share. */
  key: string;
  /** The text as first written, without brackets: "founder email / phone". */
  token: string;
  /** Where it first appears: "Slide 12 · The Ask & Contact". */
  where: string;
  /** The line it sits in, brackets kept and Markdown marks removed. */
  context: string;
  /** How many times it appears in the deck. */
  count: number;
}

const BRACKETS = /\[([^[\]\n]{1,80})\](?!\()/g;
const norm = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();
const plain = (line: string) => line.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, "").replace(/^#{1,6}\s*/, "").replace(/\*\*|__/g, "").trim();

/** Checkboxes ("- [ ] item", "- [x] done") and empty brackets are not blanks. "[X]" anywhere else is a figure left
 *  to fill ("₹[X] lakh", "[X]%"), so it is a blank (retest B001: the Financials table of [X] cells was skipped). */
const isCheckbox = (inner: string, before: string) => /^\s*$/.test(inner) || (/^\s*[xX]\s*$/.test(inner) && /^\s*(?:[-*+]|\d+[.)])?\s*$/.test(before));

/** Splits text into pieces that may be edited (even index) and pieces left alone: code and images (odd index). */
const SKIP = /(```[\s\S]*?```|`[^`\n]*`|!\[[^\]\n]*\]\([^)\n]*\))/g;

export function findPlaceholders(rawMd: string): Placeholder[] {
  // "[placeholder: x]" is just "[x]": the label never carries the word.
  const md = cleanDeckText(rawMd);
  const found = new Map<string, Placeholder>();
  let slide = "";
  let section = "";
  let inFence = false;
  for (const raw of md.replace(/\r\n?/g, "\n").split("\n")) {
    if (/^\s*```/.test(raw)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const sh = raw.match(/^\s*#{2,4}\s*(?:\*\*)?\s*Slide\s+(\d{1,2})\s*[:.\-–—)]\s*(.+?)\s*(?:\*\*)?\s*$/i);
    if (sh) {
      slide = `Slide ${sh[1]} · ${sh[2].replace(/\*\*/g, "")}`;
      section = "";
      continue;
    }
    const h = raw.match(/^\s*#{1,2}\s+(.+?)\s*$/);
    if (h) {
      section = h[1].replace(/\*\*/g, "");
      slide = "";
      continue;
    }
    const clean = raw.split(SKIP).filter((_, i) => i % 2 === 0).join(" ");
    for (const m of clean.matchAll(BRACKETS)) {
      if (isCheckbox(m[1], clean.slice(0, m.index))) continue;
      const key = norm(m[1]);
      const hit = found.get(key);
      if (hit) hit.count += 1;
      else found.set(key, { key, token: m[1].trim(), where: slide || section || "Deck", context: plain(raw).slice(0, 140), count: 1 });
    }
  }
  return [...found.values()];
}

/** A value that is safe to drop into the deck's Markdown. */
export function cleanValue(v: string): string {
  return v.replace(/[[\]]/g, "").replace(/\s*\n+\s*/g, " ").replace(/\|/g, "/").replace(/\s+/g, " ").trim().slice(0, 200);
}

/** The deck with each filled blank replaced everywhere it appears. Blanks left empty stay as they were. */
export function fillPlaceholders(rawMd: string, values: Record<string, string>): string {
  const md = cleanDeckText(rawMd);
  const byKey = new Map<string, string>();
  for (const [k, v] of Object.entries(values)) {
    const c = cleanValue(v);
    if (c) byKey.set(norm(k), c);
  }
  if (!byKey.size) return md;
  return md
    .split(SKIP)
    .map((part, i) => (i % 2 ? part : part.replace(BRACKETS, (whole, inner: string, at: number, str: string) => {
      const lineStart = str.lastIndexOf("\n", at - 1) + 1;
      return isCheckbox(inner, str.slice(lineStart, at)) ? whole : (byKey.get(norm(inner)) ?? whole);
    })))
    .join("");
}

/** A hint for the input: what kind of value it likely wants. */
export function inputKind(token: string): { type: "email" | "url" | "tel" | "text"; inputMode?: "email" | "url" | "tel" | "decimal" } {
  const t = token.toLowerCase();
  if (/^\s*(?:founder |your |contact )?e-?mail\s*(?:id|address)?\s*$/.test(t)) return { type: "email", inputMode: "email" };
  if (/\b(website|url|link|site)\b/.test(t) && !/email/.test(t)) return { type: "url", inputMode: "url" };
  if (/^\s*(?:founder |your |contact )?(phone|mobile|whatsapp)(?: number)?\s*$/.test(t)) return { type: "tel", inputMode: "tel" };
  return { type: "text" };
}
