import { goalOf, type GoalId } from "@/data/goals";
import { CREDIT_PACKS } from "@/data/creditPacks";
import { STUDIO_IDS } from "@/data/studios";
import type { CatalogTool } from "@/hooks/useToolsCatalog";
import { cn } from "@/lib/utils";

/*
 * Shared class names for the editorial bento look (docs/design.md). The surfaces and motion they name are in
 * src/editorial.css. Text on pink and lime is always black.
 */

/* Page width and side padding: use <Container> from "@/components/Container" (header, every section, footer). */

export const FOCUS_RING = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background";

/** Quiet text colours: a line under a heading, and a smaller note. */
export const TEXT_SOFT = "text-black/65 dark:text-white/65";
export const TEXT_FAINT = "text-black/60 dark:text-white/60";

/** Small orange capitals over a section title. */
export const EYEBROW = "text-xs font-bold uppercase tracking-wider text-orangeCta";
/** The lime sticker over a page's h1. */
export const STICKER = "sticker-tilt inline-flex items-center gap-1.5 rounded-full bg-limePill px-3.5 py-1 text-xs font-extrabold uppercase text-black";
/** Flat lime label on a card. */
export const LIME_CHIP = "inline-flex items-center rounded-full bg-limePill px-2.5 py-1 text-[11px] font-bold text-black";
/** Flat grey label on a card. */
export const QUIET_CHIP = "inline-flex items-center rounded-full bg-black/[0.06] px-2.5 py-1 text-[11px] font-bold dark:bg-white/10";

export const BTN_BASE = cn("inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full transition", FOCUS_RING);
/** The one main action of a page or section: shimmering pink and lime. */
export const BTN_PRIMARY = cn(BTN_BASE, "cta-crazy magnetic-btn px-6 py-3 text-sm font-extrabold");
/** Ink button: near-black on the light page, lime on the dark page. */
export const BTN_INK = cn(BTN_BASE, "bg-[#111111] px-5 py-2.5 text-sm font-bold text-white hover:opacity-90 dark:bg-limePill dark:text-black");
export const BTN_OUTLINE = cn(BTN_BASE, "border border-black/15 bg-white/85 px-5 py-2.5 text-sm font-bold text-foreground hover:border-black/30 dark:border-white/15 dark:bg-surfaceDark dark:hover:border-white/30");
/** Grey button that turns lime under the pointer (export strip, small actions). */
export const BTN_QUIET = cn(BTN_BASE, "bg-black/[0.06] px-4 py-2 text-xs font-bold hover:bg-limePill hover:text-black dark:bg-white/10 dark:hover:bg-limePill dark:hover:text-black");

/** Rounded filter pill: ink (lime on dark) when on, white when off. */
export const pillClass = (on: boolean) =>
  cn(
    "chip-pop inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 py-2 text-xs font-semibold",
    FOCUS_RING,
    on
      ? "border-transparent bg-[#111111] text-white dark:bg-limePill dark:text-black"
      : "border-black/[0.08] bg-white text-foreground hover:bg-black/[0.04] dark:border-white/10 dark:bg-surfaceDark dark:hover:bg-white/10",
  );

/** Smaller pill for a second row of filters: lime when on. */
export const subPillClass = (on: boolean) =>
  cn(
    "chip-pop inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-medium",
    FOCUS_RING,
    on ? "border-transparent bg-limePill text-black" : "border-black/[0.08] bg-white/70 text-foreground hover:bg-white dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10",
  );
/** A row of filter pills: one line that scrolls sideways. The padding leaves room for a pill to rise. */
export const PILL_ROW = "no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 py-1.5 sm:-mx-6 sm:px-6";

/** A picture that fills a whole showcase card, with a slow zoom while the card is hovered. */
export const CARD_PHOTO = "absolute inset-0 h-full w-full object-cover object-center transition-transform duration-300 motion-safe:group-hover:scale-[1.03]";

/** Frosted card. Add CARD_MOTION for one that reveals, leans and lights up under the pointer. */
export const CARD = "card-surface rounded-3xl";
export const CARD_MOTION = "card-reveal spotlight-card motion-card tilt-card";
/** The dark showcase card. */
export const CARD_DARK = "bento-dark rounded-3xl text-white";
/** A tile inside a card: a number and what it counts, or one fact. */
export const TILE = "kpi-tile-motion rounded-2xl border border-black/[0.06] bg-cream p-4 dark:border-white/10 dark:bg-black/30";

/** The two-column hero panel at the top of a directory page; add CARD, CARD_DARK or a tint. */
export const HERO_PANEL = "hero-stagger grid grid-cols-1 items-center gap-6 rounded-3xl p-6 sm:p-9 lg:grid-cols-12";
export const HERO_TITLE = "text-balance font-display text-2xl font-bold leading-tight sm:text-4xl";

/** One gradient per business goal (same order as the brand colours in docs/design.md). */
export const GOAL_GRADIENT: Record<GoalId, string> = {
  customers: "from-fuchsia-500 to-rose-600",
  business: "from-amber-500 to-orange-600",
  content: "from-emerald-500 to-green-600",
  helpers: "from-blue-500 to-indigo-600",
  learn: "from-violet-500 to-purple-600",
  more: "from-zinc-500 to-zinc-700",
};

/** A panel in two colours, behind the picture of a design. */
export const stageGradient = (from: string, to: string) => `linear-gradient(145deg, ${from}, ${to})`;

/** Gradients for the things that are not apps. */
export const KIND_GRADIENT = {
  website: "from-violet-500 to-indigo-600",
  card: "from-rose-500 to-fuchsia-600",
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

/** What a run costs in rupees, at the smallest pack's rate (the most a credit ever costs). */
export const rupeesFor = (credits: number) => Math.max(1, Math.round((credits * CREDIT_PACKS[0].inr) / CREDIT_PACKS[0].credits));
/** "25 cr", for badges. */
export const creditsShort = (n: number) => (n > 0 ? `${n.toLocaleString("en-IN")} cr` : "Free");
/** "25 cr · ₹17", the price badge on a card. */
export const priceBadge = (n: number) => (n > 0 ? `${creditsShort(n)} · ₹${rupeesFor(n).toLocaleString("en-IN")}` : "Free");

export const creditsLabel = (n: number) => `${n.toLocaleString("en-IN")} credit${n === 1 ? "" : "s"}`;
