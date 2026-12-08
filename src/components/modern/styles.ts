import { goalOf, type GoalId } from "@/data/goals";
import type { CatalogTool } from "@/hooks/useToolsCatalog";
import { cn } from "@/lib/utils";

/*
 * Shared class names for the modern look (src/components/modern/), "Noir & Ember" (Dec 2026):
 * dark-first page, hairline borders (border-border), real soft shadows, monochrome buttons
 * (bg-primary is white on the dark page and ink on the light one) and one ember accent
 * (`orange-*` classes resolve to the ember scale inside .ez-modern; see src/index.css).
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
/** Main action: white on the dark page, ink on the light page. */
export const BTN_PRIMARY = cn(BTN_BASE, "bg-primary px-5 py-2.5 text-sm text-primary-foreground shadow-soft-sm hover:bg-pink-hover");
/** Ember action, for the one thing a section wants people to do. */
export const BTN_EMBER = cn(BTN_BASE, "bg-ember px-5 py-2.5 text-sm text-zinc-950 shadow-[0_8px_30px_-8px_hsl(var(--ember)/0.6)] hover:brightness-110");
/** Ink button: same as primary (kept as its own name for older call sites). */
export const BTN_INK = cn(BTN_BASE, "bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-pink-hover");
export const BTN_OUTLINE = cn(BTN_BASE, "border border-border bg-card/40 px-4 py-2 text-sm text-foreground backdrop-blur hover:border-zinc-400 hover:bg-secondary dark:hover:border-zinc-600");

/** Rounded filter pill: solid when on, hairline when off. */
export const pillClass = (on: boolean) =>
  cn(
    "inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition",
    FOCUS_RING,
    on ? "border-transparent bg-primary text-primary-foreground" : "border-border bg-card/40 text-muted-foreground hover:border-zinc-400 hover:text-foreground dark:hover:border-zinc-600",
  );

/** Smaller pill for a second row of filters (categories, types, groups): ember tint when on. */
export const subPillClass = (on: boolean) =>
  cn(
    "inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition",
    FOCUS_RING,
    on ? "border-orange-500/40 bg-orange-500/10 text-foreground" : "border-border text-muted-foreground hover:text-foreground",
  );

/** Card surface with a hairline border. */
export const CARD = "rounded-3xl border border-border bg-card";

/** One gradient per business goal (same order as the brand colours in docs/design.md). */
export const GOAL_GRADIENT: Record<GoalId, string> = {
  customers: "from-[#2B1022] via-[#5B1A45] to-[#B83A78]",
  business: "from-[#2A1406] via-[#6B2F0C] to-[#E2551B]",
  content: "from-[#06201A] via-[#0F4A3A] to-[#1F9E7A]",
  helpers: "from-[#0B1430] via-[#1C2E6E] to-[#4B6BEF]",
  learn: "from-[#1A1033] via-[#3B2280] to-[#8B6CF6]",
  more: "from-zinc-950 via-zinc-800 to-zinc-600",
};

/** Gradients for the things that are not apps. */
export const KIND_GRADIENT = {
  website: "from-[#0B1430] via-[#2A2470] to-[#7C6CFF]",
  card: "from-[#2B1022] via-[#6B1E4A] to-[#FF6A2B]",
} as const;

/** Badge and no-picture gradient for an app or studio: its goal's colour (studios span several goals). */
export const toolGradient = (tool: Pick<CatalogTool, "category">) => GOAL_GRADIENT[goalOf(tool.category).id];

/** "440+" style label for a count, like the app count. */
export const roundedLabel = (n: number) => (n >= 10 ? `${Math.floor(n / 10) * 10}+` : String(n));

export const creditsLabel = (n: number) => `${n.toLocaleString("en-IN")} credit${n === 1 ? "" : "s"}`;
