/*
 * LinkedIn Profile Makeover's own touches on the shared analyse screen: a Recent title that names
 * the person, the PDF's line under the title, and a short WhatsApp summary instead of the whole report.
 */
import { parseScore, scoreBand } from "../output/score";
import { clipAtWord, items, looksLikeName, section, subsection } from "../../../supabase/functions/_shared/linkedin/text.ts";
import { bestHeadline } from "../../../supabase/functions/_shared/linkedin/score.ts";

// Shared with the server (supabase/functions/_shared/linkedin): one implementation for both.
export { items, looksLikeName, section, subsection };

export const LINKEDIN_APP = "linkedin-profile-makeover";

/**
 * The person's name: from the result's title ("# LinkedIn Profile Makeover: Neha Kulkarni", which the
 * prompt asks for), else the first line of the pasted profile when it reads like a name.
 */
export function profileName(result?: string, profileText?: string): string | undefined {
  const title = result?.split("\n").find((l) => /^#\s/.test(l))?.replace(/^#\s+/, "").trim();
  const fromTitle = title?.split(/\s[:—–-]\s|:\s|\sfor\s/).pop()?.trim();
  if (fromTitle && looksLikeName(fromTitle)) return fromTitle;
  const first = profileText?.split("\n").map((l) => l.trim()).find(Boolean);
  return first && looksLikeName(first) ? first : undefined;
}

type Inputs = Record<string, unknown> | undefined;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** "Neha Kulkarni — Get hired"; without a name, "Senior PM roles in fintech — Get hired". */
export function linkedinTitle(result: string, profileText: string | undefined, inputs: Inputs): string | undefined {
  const goal = str(inputs?.goal);
  const lead = profileName(result, profileText) ?? str(inputs?.target);
  return [lead, goal].filter(Boolean).join(" — ") || undefined;
}

/** The line under the PDF's title; the Profile Score is added after it (see ../output/buildDoc.ts). */
export function linkedinPdfSubtitle(inputs: Inputs): string {
  const goal = str(inputs?.goal);
  return ["LinkedIn Profile Audit & Rewrite", goal && `Goal: ${goal}`].filter(Boolean).join(" · ");
}

/** The profile's own headline: the line after the name when the pasted profile starts with one. */
export function profileHeadline(profileText?: string): string | undefined {
  const lines = (profileText ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  return lines.length > 1 && looksLikeName(lines[0]) && lines[1].length <= 160 ? lines[1] : undefined;
}

/** Longest a quick win may be in the WhatsApp message before it is shortened (at a sentence or word end). */
export const WHATSAPP_WIN_CHARS = 140;

/**
 * A short WhatsApp message: score, the best headline, the top 3 quick wins and one line on what else is
 * in the full report. No tables, so it reads well on a phone. Null when the result has no score yet.
 * The "best" headline is the option the checker scores highest, not simply the first. With the original profile,
 * the job posts and the person's own answers it is checked against what they really said, as in the report.
 * A quick win that is too long ends at a sentence or a whole word: never in the middle of one.
 */
export function linkedinWhatsApp(md: string, ctx: { originalText?: string; jobPosts?: string[]; facts?: string; target?: string } = {}): string | null {
  const text = md.replace(/\r\n?/g, "\n");
  const score = parseScore(LINKEDIN_APP, text);
  if (!score) return null;
  const name = profileName(text);
  const headline = bestHeadline(text, ctx.jobPosts ?? [], ctx.originalText, ctx.facts ?? "", ctx.target ?? "") ?? items(section(text, "Headlines"))[0];
  const wins = items(section(text, "Quick wins")).slice(0, 3);
  const parts = score.parts.map((p) => `${p.label.replace(/\/.*$/, "")} ${p.value}/${p.max}`).join(" · ");
  return [
    `*LinkedIn Profile Makeover${name ? `: ${name}` : ""}*`,
    "",
    `*Profile Score: ${score.total} / 100* (${scoreBand(score.total)})`,
    ...(score.after !== undefined && score.after !== score.total ? [`After these changes: *${score.after} / 100*`] : []),
    ...(parts ? [parts] : []),
    ...(headline ? ["", "*Best new headline*", clipAtWord(headline, 220)] : []),
    ...(wins.length ? ["", "*Top 3 quick wins*", ...wins.map((w, i) => `${i + 1}. ${clipAtWord(w, WHATSAPP_WIN_CHARS)}`)] : []),
    "",
    "The full makeover (About, experience rewrites, 15 skills and 10 post ideas) is in the PDF.",
    "Made with ezyourlife.com",
  ].join("\n");
}
