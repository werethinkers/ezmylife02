/*
 * A headline score read from an AI result, for apps whose result opens with one
 * (e.g. "**Profile Score: 68 / 100**" followed by a sub-score table). Shown as a badge
 * above the result (./ScoreCard.tsx) and as tiles on the PDF's first page (./buildDoc.ts).
 */

/** Apps whose result carries a score out of 100: the name it goes by in the result, and a line shown under the badge. */
export const SCORE_APPS: Record<string, { label: string; note?: string }> = {
  "linkedin-profile-makeover": {
    label: "Profile Score",
    note: "Scored only from the profile text you shared. Photo, banner and custom URL are not scored. Check them on LinkedIn.",
  },
};

export interface ResultScore {
  label: string;
  note?: string;
  /** 0–100. */
  total: number;
  /** Sub-scores from the score table, in order (e.g. Headline 15 / 25). */
  parts: { label: string; value: number; max: number }[];
  /** The score after the suggested changes, when the result states one ("→ 88 / 100 after these changes"). */
  after?: number;
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const clean = (s: string) => s.replace(/[*_`]/g, "").trim();

/** The score section's text: from its ## heading to the next ## heading (or the whole text if there is no such heading). */
function sectionText(text: string, label: string): string {
  const lines = text.split("\n");
  const start = lines.findIndex((l) => new RegExp(`^##\\s+\\**${esc(label)}\\b`, "i").test(l.trim()));
  if (start < 0) return text;
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => /^##\s/.test(l.trim()));
  return rest.slice(0, end < 0 ? undefined : end).join("\n");
}

/** The result's score, or null when this app has none or the result does not state one. */
export function parseScore(toolId: string, text: string): ResultScore | null {
  const app = SCORE_APPS[toolId];
  if (!app || !text) return null;
  const { label, note } = app;
  const section = sectionText(text, label);

  // Sub-scores: table rows like "| Headline | 15 / 25 | why… |" (bold or "out of" also accepted).
  const parts: ResultScore["parts"] = [];
  for (const line of section.split("\n")) {
    const m = line.match(/^\s*\|([^|]+)\|\s*\**\s*(\d{1,3})\s*(?:\/|out of)\s*(\d{1,3})\s*\**\s*\|/i);
    if (!m) continue;
    const name = clean(m[1]);
    const value = Number(m[2]);
    const max = Number(m[3]);
    if (!name || /^(area|total|overall)/i.test(name) || !max || value > max) continue;
    parts.push({ label: name, value, max });
  }

  // The total: "Profile Score: 68 / 100" (any bold, colon or dash between), first in the section, then anywhere.
  const totalRe = new RegExp(`${esc(label)}[^\\d\\n]{0,16}(\\d{1,3})\\s*(?:\\/|out of)\\s*100\\b`, "i");
  const m = section.match(totalRe) ?? text.match(totalRe);
  let total = m ? Number(m[1]) : NaN;
  // No stated total, but the sub-scores add up to a score out of 100: use their sum.
  if (!Number.isFinite(total) && parts.length && parts.reduce((n, p) => n + p.max, 0) === 100) {
    total = parts.reduce((n, p) => n + p.value, 0);
  }
  if (!Number.isFinite(total) || total < 0 || total > 100) return null;
  const after = section.match(/(\d{1,3})\s*\/\s*100\**\s*after these changes/i);
  return { label, note, total: Math.round(total), parts, ...(after && Number(after[1]) <= 100 ? { after: Number(after[1]) } : {}) };
}

/** A word for the score band, shown beside the number. */
export function scoreBand(total: number): string {
  if (total >= 80) return "Strong";
  if (total >= 60) return "Good, with gaps";
  if (total >= 40) return "Needs work";
  return "Weak";
}
