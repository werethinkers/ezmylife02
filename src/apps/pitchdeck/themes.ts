/*
 * The five investor-ready deck themes and how a person's own brand colour and logo sit on top of them.
 * One resolved theme feeds the on-screen slides, the slide PDF and the PowerPoint file, so all three match.
 * Plain TypeScript with no DOM or React, so the PowerPoint builder and its tests can run in Node.
 */

export type ThemeId = "dark-tech" | "clean-minimal" | "impact-agri" | "consumer-brand" | "executive-navy";

export interface DeckTheme {
  id: ThemeId;
  name: string;
  /** One line on what the theme suits. */
  suits: string;
  bg: string;
  /** Cards, chart panels, table header bands. */
  surface: string;
  text: string;
  muted: string;
  accent: string;
  accent2: string;
  /** CSS font stacks for the on-screen slides and the PDF. */
  headingFont: string;
  bodyFont: string;
  /** The font names shown to people. */
  headingName: string;
  bodyName: string;
  /** Google Fonts to load for the on-screen slides, when the font is not already on the site. */
  googleFonts?: string[];
  /** Fonts for the .pptx: ones PowerPoint, Keynote and Google Slides all have, so the file looks right anywhere. */
  pptxHeading: string;
  pptxBody: string;
}

export const THEMES: DeckTheme[] = [
  {
    id: "dark-tech",
    name: "Dark Tech",
    suits: "Software, AI and deep-tech",
    bg: "#0B1020",
    surface: "#161C33",
    text: "#F4F6FF",
    muted: "#A3ACC9",
    accent: "#7C5CFF",
    accent2: "#22D3EE",
    headingFont: "'Space Grotesk', 'Inter', system-ui, sans-serif",
    bodyFont: "'Inter', system-ui, sans-serif",
    headingName: "Space Grotesk",
    bodyName: "Inter",
    pptxHeading: "Trebuchet MS",
    pptxBody: "Calibri",
  },
  {
    id: "clean-minimal",
    name: "Clean Minimal",
    suits: "Any startup; lets the numbers lead",
    bg: "#FFFFFF",
    surface: "#F3F4F6",
    text: "#111827",
    muted: "#6B7280",
    accent: "#2563EB",
    accent2: "#F59E0B",
    headingFont: "'Inter', system-ui, sans-serif",
    bodyFont: "'Inter', system-ui, sans-serif",
    headingName: "Inter",
    bodyName: "Inter",
    pptxHeading: "Calibri",
    pptxBody: "Calibri",
  },
  {
    id: "impact-agri",
    name: "Impact / Agri",
    suits: "Agri, climate, health and social impact",
    bg: "#F7F3E3",
    surface: "#E6EFC9",
    text: "#1B2A12",
    muted: "#596A48",
    accent: "#2F8F3A",
    accent2: "#E8A317",
    headingFont: "'Unbounded', 'Hind', system-ui, sans-serif",
    bodyFont: "'Hind', system-ui, sans-serif",
    headingName: "Unbounded",
    bodyName: "Hind",
    pptxHeading: "Arial Black",
    pptxBody: "Verdana",
  },
  {
    id: "consumer-brand",
    name: "Consumer Brand",
    suits: "D2C, food, fashion and consumer apps",
    bg: "#FFF6F0",
    surface: "#FFFFFF",
    text: "#2B1A16",
    muted: "#7A6159",
    accent: "#F0493F",
    accent2: "#FFB400",
    headingFont: "'Poppins', 'Inter', system-ui, sans-serif",
    bodyFont: "'Poppins', 'Inter', system-ui, sans-serif",
    headingName: "Poppins",
    bodyName: "Poppins",
    googleFonts: ["Poppins:wght@400;600;700"],
    pptxHeading: "Verdana",
    pptxBody: "Verdana",
  },
  {
    id: "executive-navy",
    name: "Executive Navy",
    suits: "Fintech, B2B and enterprise",
    bg: "#0F2747",
    surface: "#183862",
    text: "#FFFFFF",
    muted: "#B7C4DA",
    accent: "#C9A24B",
    accent2: "#5BA4E6",
    headingFont: "'Playfair Display', Georgia, serif",
    bodyFont: "'Inter', system-ui, sans-serif",
    headingName: "Playfair Display",
    bodyName: "Inter",
    googleFonts: ["Playfair Display:wght@600;700"],
    pptxHeading: "Georgia",
    pptxBody: "Calibri",
  },
];

export const DEFAULT_THEME: ThemeId = "dark-tech";

/** What a person picks: a theme, an optional brand colour, an optional logo (a small PNG as a data: URL). */
export interface DeckStyle {
  themeId: ThemeId;
  /** "#rrggbb"; replaces the theme's accent everywhere. */
  primary?: string;
  logo?: string;
}

export const DEFAULT_STYLE: DeckStyle = { themeId: DEFAULT_THEME };

export interface ResolvedTheme extends DeckTheme {
  /** Readable text colour for anything drawn on the accent. */
  onAccent: string;
  /** Chart colours, strongest first. */
  chart: string[];
  logo?: string;
  /** True when the person's own colour replaced the theme's. */
  customAccent: boolean;
}

export const isHex = (s: unknown): s is string => typeof s === "string" && /^#[0-9a-f]{6}$/i.test(s.trim());

const rgb = (hex: string): [number, number, number] => {
  const h = hex.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
};
const toHex = (c: [number, number, number]) => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("")}`.toUpperCase();

/** Mixes `a` towards `b` by `t` (0 = a, 1 = b). */
export function mix(a: string, b: string, t: number): string {
  const x = rgb(a);
  const y = rgb(b);
  return toHex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]);
}

/** WCAG relative luminance. */
export function luminance(hex: string): number {
  const f = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const [r, g, b] = rgb(hex);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

/** WCAG contrast ratio between two colours. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (hi + 0.05) / (lo + 0.05);
}

/** Dark or white text, whichever reads better on `bg`. */
export const onColor = (bg: string) => (contrast(bg, "#FFFFFF") >= contrast(bg, "#111111") ? "#FFFFFF" : "#111111");

export function themeById(id: string | undefined): DeckTheme {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

/** The theme with the person's brand colour and logo applied. */
export function resolveTheme(style: DeckStyle | undefined): ResolvedTheme {
  const base = themeById(style?.themeId);
  const custom = isHex(style?.primary);
  const accent = custom ? style!.primary!.toUpperCase() : base.accent;
  // The second colour must stay apart from a custom first one.
  const accent2 = custom && contrast(accent, base.accent2) < 1.6 ? mix(accent, base.text, 0.45) : base.accent2;
  return {
    ...base,
    accent,
    accent2,
    onAccent: onColor(accent),
    chart: [accent, accent2, mix(accent, base.bg, 0.45), mix(accent2, base.bg, 0.5), mix(accent, base.text, 0.35)],
    logo: style?.logo,
    customAccent: custom,
  };
}
