import type { MouseEvent, ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { CardDoodles } from "./CardDoodles";
import type { CardFacts } from "./cardFacts";
import { useFromHub } from "./hubs";
import { FOCUS_RING, TEXT_SOFT } from "./styles";

/** One of a card's actions: a link when it has `to`, else a button. */
export interface CardAction {
  label: string;
  to?: string;
  onClick?: () => void;
  /** Accessible name, when the label alone does not say what it opens. */
  name?: string;
}

function Action({ action, className, arrow }: { action: CardAction; className: string; arrow?: boolean }) {
  const content = (
    <>
      {action.label} {arrow && <ArrowUpRight className="cta-arrow h-3.5 w-3.5" aria-hidden />}
    </>
  );
  return action.to ? (
    <Link to={action.to} aria-label={action.name} className={className}>
      {content}
    </Link>
  ) : (
    <button type="button" onClick={action.onClick} aria-label={action.name} className={className}>
      {content}
    </button>
  );
}

/** Three colours beside the name: a design's own palette, or the stage's. */
export type CardPalette = readonly [string, string, string];
export const STAGE_DOTS: CardPalette = ["var(--dot-1)", "var(--dot-2)", "#141413"];

/**
 * The one catalogue card, for apps, studios, websites and cards alike: a pastel stage with the category, the price, the
 * framed picture, its doodles and a badge; then the name, two lines on what you get, three chips and the actions. The
 * picture, the name and "View page" go to the item's own landing page (`page`), "Quick preview" shows it here (`preview`),
 * and the button goes straight in (`open`). With no action it is a still card (something coming soon).
 * The stage colours go round by the card's place among its neighbours (src/editorial.css), so put cards straight into the grid.
 */
export function ShowcaseCard({
  media,
  title,
  facts,
  price,
  free,
  live,
  tag,
  colors,
  line,
  page,
  preview,
  open,
  note,
  label,
  className,
}: {
  /** Fills the 16:9 frame on the stage. */
  media: ReactNode;
  title: string;
  /** Category pill, badge, chips and doodles (cardFacts.ts). */
  facts: CardFacts;
  /** Dark pill on the stage, e.g. "25 cr · ₹17"; lime when `free`. */
  price?: string;
  free?: boolean;
  /** A green pulsing dot before the badge: the page goes online. */
  live?: boolean;
  /** Small pill beside the name (apps); the others show `colors` there. */
  tag?: string;
  colors?: CardPalette | null;
  line?: ReactNode;
  /** Address of the item's landing page. */
  page?: string;
  preview?: CardAction;
  open?: CardAction;
  /** Quiet words in place of the actions of a still card. */
  note?: string;
  /** Accessible name of the card. */
  label: string;
  className?: string;
}) {
  const Icon = facts.icon;
  const fromHub = useFromHub();
  const acts = !!(page || preview || open);
  const quiet = cn("whitespace-nowrap rounded py-1 text-xs font-semibold transition", FOCUS_RING);
  const stageClass = "card-stage relative flex min-h-[225px] w-full flex-col items-center justify-center overflow-hidden border-b border-black/[0.06] p-4 dark:border-white/10";
  // The words of the card lead to its page too; the links and buttons on it keep their own jobs.
  const onCard = (e: MouseEvent<HTMLElement>) => {
    if (!page || (e.target as HTMLElement).closest("a, button")) return;
    e.currentTarget.querySelector<HTMLElement>("[data-page-link]")?.click();
  };
  const stage = (
    <>
      <span className="absolute inset-x-3.5 top-3.5 z-20 flex items-center justify-between gap-2">
        <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-black/[0.06] bg-white/95 px-2.5 py-1 text-[10.5px] font-bold leading-4 text-black shadow-sm dark:border-white/10 dark:bg-[#141416]/90 dark:text-white">
          <Icon className="h-3 w-3 shrink-0 text-orangeCta" aria-hidden />
          <span className="truncate">{facts.label}</span>
        </span>
        {price && (
          <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[10.5px] font-extrabold leading-4 shadow-sm", free ? "bg-limePill text-black" : "bg-[#111111]/85 text-white dark:bg-limePill dark:text-black")}>{price}</span>
        )}
      </span>
      <CardDoodles set={facts.doodles} />
      <span className="preview-frame relative z-10 mb-2 mt-6 block aspect-video w-[74%] overflow-hidden rounded-2xl border border-black/15 bg-white shadow-lg dark:border-white/15 dark:bg-zinc-900">{media}</span>
      <span className="absolute bottom-3 right-3.5 z-20 inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-white/95 px-2.5 py-1 text-[10px] font-bold leading-4 text-black shadow-md dark:border-white/15 dark:bg-[#161618]/95 dark:text-white">
        {live && <span className="live-dot" aria-hidden />}
        {facts.badge}
      </span>
    </>
  );
  return (
    <article aria-label={label} onClick={onCard} className={cn("ez-card card-reveal spotlight-card group flex flex-col overflow-hidden rounded-3xl [container-type:inline-size]", page && "cursor-pointer", className)}>
      {/* The name below is the same link, so keyboards and screen readers get it once. */}
      {page ? (
        <Link to={page} state={fromHub} tabIndex={-1} aria-hidden className={stageClass}>
          {stage}
        </Link>
      ) : (
        <div className={stageClass}>{stage}</div>
      )}
      <div className="flex flex-1 flex-col justify-between gap-3.5 p-5 [@container(max-width:310px)]:p-4">
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-2">
            <h3 className="line-clamp-2 min-w-0 break-words font-display text-[15px] font-bold leading-snug [@container(max-width:310px)]:text-sm">
              {page ? (
                <Link to={page} state={fromHub} data-page-link className={cn("rounded transition hover:text-orangeCta", FOCUS_RING)}>
                  {title}
                </Link>
              ) : (
                title
              )}
            </h3>
            {tag ? (
              <span className="shrink-0 rounded-full bg-black/[0.06] px-2 py-0.5 text-[10px] font-bold leading-4 text-black/70 dark:bg-white/10 dark:text-white/75">{tag}</span>
            ) : (
              colors && (
                <span className="flex shrink-0 items-center gap-1 pt-1" aria-hidden>
                  {colors.map((c, i) => (
                    <span key={i} className="h-3 w-3 rounded-full border border-black/15 dark:border-white/20" style={{ background: c }} />
                  ))}
                </span>
              )
            )}
          </div>
          {line && <p className={cn("line-clamp-2 text-xs leading-relaxed sm:text-[13px]", TEXT_SOFT)}>{line}</p>}
          {facts.chips.length > 0 && (
            <ul className="flex flex-wrap gap-1.5 pt-1">
              {facts.chips.map((chip) => (
                <li key={chip} className="rounded-full border border-black/[0.05] bg-black/[0.045] px-2.5 py-0.5 text-[11px] font-medium text-black/70 dark:border-white/10 dark:bg-white/[0.07] dark:text-white/75">
                  {chip}
                </li>
              ))}
            </ul>
          )}
        </div>
        {acts ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.06] pt-3 dark:border-white/10">
            <div className="flex items-center gap-3 [@container(max-width:340px)]:gap-2">
              {page && (
                <Link to={page} state={fromHub} aria-label={`View page: ${title}`} className={cn(quiet, "text-black/70 hover:text-orangeCta dark:text-white/75 dark:hover:text-orangeCta [@container(max-width:340px)]:text-[11px]")}>
                  View page
                </Link>
              )}
              {preview && <Action action={preview} className={cn(quiet, "text-black/60 hover:text-black dark:text-white/60 dark:hover:text-white [@container(max-width:340px)]:text-[11px]")} />}
            </div>
            {open && (
              <Action
                action={open}
                arrow
                className={cn(
                  "ml-auto inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full bg-[#111111] px-4 py-1.5 text-xs font-bold text-white transition hover:opacity-90 dark:bg-limePill dark:text-black [@container(max-width:340px)]:px-2.5 [@container(max-width:340px)]:text-[11px]",
                  FOCUS_RING,
                )}
              />
            )}
          </div>
        ) : (
          note && <p className={cn("border-t border-black/[0.06] pt-3 text-xs font-semibold dark:border-white/10", TEXT_SOFT)}>{note}</p>
        )}
      </div>
    </article>
  );
}
