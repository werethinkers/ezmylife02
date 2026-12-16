/*
 * LinkedIn Profile Makeover's own touches on the shared analyse screen: a Recent title that names
 * the person, the PDF's line under the title, and a short WhatsApp summary instead of the whole report.
 */
import { parseScore, scoreBand } from "../output/score";

export const LINKEDIN_APP = "linkedin-profile-makeover";

/** Words that show a line is a heading, a job title or a skill, not someone's name. */
const NOT_NAME =
  /\b(linkedin|profile|makeover|contact|summary|about|experience|education|skills?|languages?|certifications?|honou?rs|awards?|publications?|projects?|page|resume|cv|manager|management|engineer|engineering|developer|analyst|designer|lead|head|director|officer|consultant|intern|student|founder|specialist|executive|product|marketing|sales|software|data|business|technologies|solutions|limited|ltd|pvt|india|private)\b/i;

/** A line that reads like a person's name: 2 to 4 words, each starting with a capital, letters only. */
export function looksLikeName(line: string): boolean {
  const s = line.replace(/[*_`#>]/g, "").trim();
  if (s.length < 4 || s.length > 40 || NOT_NAME.test(s)) return false;
  const words = s.split(/\s+/);
  return words.length >= 2 && words.length <= 4 && words.every((w) => /^\p{Lu}[\p{L}.'-]*$/u.test(w));
}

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

/** The text of one ## section (by the start of its heading), without the heading. */
export function section(md: string, start: string): string {
  const lines = md.split("\n");
  const i = lines.findIndex((l) => new RegExp(`^##\\s+\\**${start}`, "i").test(l.trim()));
  if (i < 0) return "";
  const rest = lines.slice(i + 1);
  const end = rest.findIndex((l) => /^##\s/.test(l.trim()));
  return rest.slice(0, end < 0 ? undefined : end).join("\n");
}

/** List items of a section ("- x", "* x", "1. x"), as plain one-line text. */
export function items(text: string): string[] {
  return text
    .split("\n")
    .map((l) => l.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/)?.[1] ?? "")
    .map((s) => s.replace(/\*\*|__|`/g, "").replace(/^["“](.*)["”]$/, "$1").replace(/\s+/g, " ").trim())
    .filter((s) => s && !/^\[[ x]\]/i.test(s));
}

/** The text under one ### sub-heading of a section (by the start of its heading). */
export function subsection(text: string, start: string): string {
  const parts = text.split(/^(?=###\s)/m);
  const hit = parts.find((p) => new RegExp(`^###\\s+\\**${start}`, "i").test(p));
  return hit ? hit.replace(/^###[^\n]*\n?/, "") : "";
}

/** The profile's own headline: the line after the name when the pasted profile starts with one. */
export function profileHeadline(profileText?: string): string | undefined {
  const lines = (profileText ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  return lines.length > 1 && looksLikeName(lines[0]) && lines[1].length <= 160 ? lines[1] : undefined;
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/**
 * A short WhatsApp message: score, the best headline, the top 3 quick wins and one line on what else is
 * in the full report. No tables, so it reads well on a phone. Null when the result has no score yet.
 */
export function linkedinWhatsApp(md: string): string | null {
  const text = md.replace(/\r\n?/g, "\n");
  const score = parseScore(LINKEDIN_APP, text);
  if (!score) return null;
  const name = profileName(text);
  const headline = items(section(text, "Headlines"))[0];
  const wins = items(section(text, "Quick wins")).slice(0, 3);
  const parts = score.parts.map((p) => `${p.label.replace(/\/.*$/, "")} ${p.value}/${p.max}`).join(" · ");
  return [
    `*LinkedIn Profile Makeover${name ? `: ${name}` : ""}*`,
    "",
    `*Profile Score: ${score.total} / 100* (${scoreBand(score.total)})`,
    ...(parts ? [parts] : []),
    ...(headline ? ["", "*Best new headline*", clip(headline, 220)] : []),
    ...(wins.length ? ["", "*Top 3 quick wins*", ...wins.map((w, i) => `${i + 1}. ${clip(w, 160)}`)] : []),
    "",
    "The full makeover (About, experience rewrites, 15 skills and 10 post ideas) is in the PDF.",
    "Made with ezyourlife.com",
  ].join("\n");
}
