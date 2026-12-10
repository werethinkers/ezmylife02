import { goalOf, type GoalId } from "@/data/goals";
import { STUDIO_IDS } from "@/data/studios";
import type { CatalogTool } from "@/hooks/useToolsCatalog";
import { cn } from "@/lib/utils";

/*
 * Shared class names for the modern look (src/components/modern/), premium finish (Dec 2026):
 * cream page, hairline borders (border-border), real soft shadows, pink buttons
 * (brand pink, ink text) and yellow highlights; `ember` is the pink accent colour.
 * `zinc` stays the neutral scale for text and structure.
 */

/** Page width and side padding. */
export const CONTAINER = "mx-auto max-w-7xl px-4 sm:px-6 lg:px-8";

export const FOCUS_RING = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember focus-visible:ring-offset-2 focus-visible:ring-offset-background";

/** Small label over a section title: an ember dot and quiet caps. */
export const EYEBROW =
  "inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground before:h-1.5 before:w-1.5 before:rounded-full before:bg-ember before:content-['']";

export const BTN_BASE = cn(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold transition duration-200 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50",
  FOCUS_RING,
);
/** Main action: brand pink with ink text and a soft pink glow. */
export const BTN_PRIMARY = cn(BTN_BASE, "bg-primary px-5 py-2.5 text-sm text-primary-foreground shadow-[0_8px_24px_-10px_hsl(var(--ember)/0.9)] hover:bg-pink-hover hover:shadow-[0_10px_30px_-8px_hsl(var(--ember)/0.9)]");
/** Ink action: black on cream (white on dark panels). */
export const BTN_INK = cn(BTN_BASE, "bg-foreground px-4 py-2 text-sm text-background hover:opacity-90");
export const BTN_OUTLINE = cn(BTN_BASE, "border border-border bg-card/40 px-4 py-2 text-sm text-foreground backdrop-blur hover:border-zinc-400 hover:bg-secondary dark:hover:border-zinc-600");

/** Rounded filter pill: solid when on, hairline when off. */
export const pillClass = (on: boolean) =>
  cn(
    "inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition",
    FOCUS_RING,
    on ? "border-transparent bg-foreground text-background" : "border-border bg-card/40 text-muted-foreground hover:border-zinc-400 hover:text-foreground dark:hover:border-zinc-600",
  );

/** Smaller pill for a second row of filters (categories, types, groups): ember tint when on. */
export const subPillClass = (on: boolean) =>
  cn(
    "inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition",
    FOCUS_RING,
    on ? "border-orange-400/60 bg-orange-100 text-foreground dark:bg-orange-500/15" : "border-border text-muted-foreground hover:text-foreground",
  );

/** Card surface with a hairline border. */
export const CARD = "rounded-3xl border border-border bg-card";

/** One gradient per business goal (same order as the brand colours in docs/design.md). */
export const GOAL_GRADIENT: Record<GoalId, string> = {
  customers: "from-[#1E0A24] via-[#701A75] to-[#C026D3]",
  business: "from-[#140A2A] via-[#4C1D95] to-[#8B5CF6]",
  content: "from-[#0E0B2A] via-[#3730A3] to-[#6366F1]",
  helpers: "from-[#100B2A] via-[#4338CA] to-[#818CF8]",
  learn: "from-[#160E30] via-[#5B21B6] to-[#A78BFA]",
  more: "from-zinc-950 via-zinc-800 to-zinc-600",
};

/** Gradients for the things that are not apps. */
export const KIND_GRADIENT = {
  website: "from-[#0E0B2A] via-[#3B2280] to-[#7C3AED]",
  card: "from-[#1E0A24] via-[#6B1E7A] to-[#D946EF]",
} as const;

/** Badge and no-picture gradient for an app or studio: its goal's colour (studios span several goals). */
export const toolGradient = (tool: Pick<CatalogTool, "category">) => GOAL_GRADIENT[goalOf(tool.category).id];

/** Text colour that passes WCAG AA on a gradient: the yellow-orange "business" one needs #111111, the rest take white. */
export const gradientInk = (gradient: string | undefined): "dark" | "light" => (gradient === GOAL_GRADIENT.business ? "dark" : "light");
export const toolInk = (tool: Pick<CatalogTool, "category">) => gradientInk(toolGradient(tool));

/** The card chip for an app: "Studio" for studios (the catalogue also has a raw lowercase "studios" category), else its category. */
export const toolChip = (tool: Pick<CatalogTool, "id" | "category">) =>
  STUDIO_IDS.has(tool.id) || /^studios?$/i.test(tool.category ?? "") ? "Studio" : tool.category;

/** "440+" style label for a count, like the app count. */
export const roundedLabel = (n: number) => (n >= 10 ? `${Math.floor(n / 10) * 10}+` : String(n));

export const creditsLabel = (n: number) => `${n.toLocaleString("en-IN")} credit${n === 1 ? "" : "s"}`;
