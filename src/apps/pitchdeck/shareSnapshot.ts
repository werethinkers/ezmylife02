import type { PitchSnapshot } from "../../../supabase/functions/_shared/pitchShare";
import type { DeckSlide } from "./deck";
import type { ResolvedTheme } from "./themes";

/**
 * The read-only copy of a deck that a shared link shows: slides, charts, theme and logo. Speaker notes are left
 * out unless `includeNotes` is true. (The server leaves them out again when the owner did not choose them, so
 * this is not the only guard.)
 */
export function buildSnapshot(slides: DeckSlide[], theme: ResolvedTheme, name: string, includeNotes: boolean): PitchSnapshot {
  return {
    v: 1,
    name,
    theme: {
      id: theme.id,
      name: theme.name,
      bg: theme.bg,
      surface: theme.surface,
      text: theme.text,
      muted: theme.muted,
      accent: theme.accent,
      accent2: theme.accent2,
      onAccent: theme.onAccent,
      headingFont: theme.headingFont,
      bodyFont: theme.bodyFont,
      ...(theme.googleFonts ? { googleFonts: theme.googleFonts } : {}),
      chart: theme.chart,
      ...(theme.logo ? { logo: theme.logo } : {}),
    },
    slides: slides.map((s) => ({
      n: s.n,
      kicker: s.kicker,
      headline: s.headline,
      bullets: s.bullets,
      ...(s.table ? { table: s.table } : {}),
      ...(s.chart ? { chart: s.chart } : {}),
      ...(includeNotes && s.notes ? { notes: s.notes } : {}),
      words: s.words,
    })),
  };
}

/** A snapshot slide as a DeckSlide, for the same <SlideCard> the owner sees. */
export function toDeckSlide(s: PitchSnapshot["slides"][number]): DeckSlide {
  return { n: s.n, kicker: s.kicker, headline: s.headline, bullets: s.bullets, table: s.table, chart: s.chart, visual: "", notes: s.notes ?? "", words: s.words };
}

/** A snapshot's theme as a ResolvedTheme (the pptx-only font fields are not needed to draw slides). */
export function toTheme(t: PitchSnapshot["theme"]): ResolvedTheme {
  return {
    ...t,
    suits: "",
    headingName: "",
    bodyName: "",
    pptxHeading: "",
    pptxBody: "",
    customAccent: false,
    id: t.id as ResolvedTheme["id"],
  } as ResolvedTheme;
}
