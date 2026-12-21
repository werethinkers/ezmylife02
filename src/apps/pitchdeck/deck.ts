import { parsePitchSlides, slideParts } from "../../../supabase/functions/_shared/pitchDeck";
import { fundsChart, marketChart, tractionChart, unitChart, type DeckChart } from "./charts";

/** One slide, ready to draw: its kicker, headline, bullets, optional chart or table, and speaker notes. */
export interface DeckSlide {
  n: number;
  /** The slide's name ("Problem"). */
  kicker: string;
  /** The key message, shown big. On the title slide: the startup's name. */
  headline: string;
  /** On the title slide: the tagline, as the first bullet. */
  bullets: string[];
  table?: { head: string[]; rows: string[][] };
  chart?: DeckChart;
  visual: string;
  notes: string;
  /** Words a viewer has to read on the slide (headline and bullets; charts and tables are not counted). */
  words: number;
}

/** Where a content slide's body starts, and how tall its chart panel may be (the slide is 720 high, 92 kept for the footer). */
export const bodyTop = (s: Pick<DeckSlide, "headline">) => (s.headline.length > 76 ? 296 : 258);
/** Headline size in design px: long key messages step down so they wrap inside the space above the body. */
export const headlineSize = (s: Pick<DeckSlide, "headline">) => (s.headline.length > 76 ? 34 : s.headline.length > 52 ? 40 : 48);
export const chartPanelH = (s: Pick<DeckSlide, "headline">) => Math.min(420, 720 - 92 - bodyTop(s) - 40);

export const countWords = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);

export type Readability = { level: "green" | "amber" | "red"; label: string };

/** The 3-second read check: up to 45 words scans, 46 to 70 needs tightening, more is too dense. */
export function readability(words: number): Readability {
  if (words <= 45) return { level: "green", label: "Scannable" };
  if (words <= 70) return { level: "amber", label: "Tighten" };
  return { level: "red", label: "Too dense" };
}

/** What the result panel needs to show a deck: the form answers, the chosen style and how to change it. */
export interface DeckContext {
  /** The saved deck this result is (its history id): one share link per deck. */
  ref?: string;
  inputs: DeckInputs;
  style: import("./themes").DeckStyle;
  onStyleChange?: (next: import("./themes").DeckStyle) => void;
}

/** The form answers the charts and the hand-offs draw on (strings only). */
export type DeckInputs = Partial<Record<"startup" | "oneLiner" | "problem" | "solution" | "audience" | "market" | "traction" | "model" | "competition" | "team" | "ask", string>>;

/** The deck's slides, from its Markdown and the person's Step 2 answers. Empty when the text is not a deck. */
export function buildDeck(md: string, inputs: DeckInputs = {}): DeckSlide[] {
  const parsed = parsePitchSlides(md)
    .filter((s) => s.n >= 1 && s.n <= 12)
    .sort((a, b) => a.n - b.n);
  const seen = new Set<number>();
  return parsed
    .filter((s) => (seen.has(s.n) ? false : (seen.add(s.n), true)))
    .map((s) => {
      const parts = slideParts(s);
      let lines = parts.lines;
      let chart: DeckChart | undefined;
      let used: string[] = [];
      if (s.n === 5) {
        const r = marketChart(lines, inputs.market ?? "");
        chart = r.chart ?? undefined;
        used = r.used;
      } else if (s.n === 6) {
        chart = tractionChart(lines, inputs.traction ?? "") ?? undefined;
      } else if (s.n === 7) {
        const r = unitChart(lines, inputs.model ?? "");
        chart = r.chart ?? undefined;
        used = r.used;
      } else if (s.n === 12) {
        const r = fundsChart(lines, inputs.ask ?? "");
        chart = r.chart;
        used = r.used;
      }
      // Lines a chart now draws are not repeated as text.
      if (chart && used.length) lines = lines.filter((l) => !used.includes(l));
      // The contact line stays on the ask slide as text.
      const headline = lines[0] ?? s.title;
      const bullets = lines.slice(1);
      return {
        n: s.n,
        kicker: s.title,
        headline,
        bullets,
        table: parts.table,
        chart,
        visual: parts.visual,
        notes: parts.notes,
        words: countWords(headline) + bullets.reduce((a, b) => a + countWords(b), 0),
      };
    });
}
