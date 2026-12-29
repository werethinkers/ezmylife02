import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { FOCUS_RING, gradientInk } from "./styles";

/**
 * The modern catalogue card: the picture fills the whole card, edge to edge, with the number and chip over a dark
 * fade at the top and the price, the name and one white button over a deeper fade at the foot. Every card is 16:9,
 * the shape of the preview artwork: the picture shows whole, and cards in a row are the same height.
 *
 * It works one of three ways:
 * - `onOpen`: the whole card is one button (apps open Quick Look);
 * - `to`: the whole card is one link;
 * - `to` and `actionTo`: the card links to `to`, and the white button is its own link to `actionTo`
 *   (designs: the card shows the design, the button starts making it);
 * - neither: a still card (something coming soon), with the button text shown as a quiet label.
 */
export function ShowcaseCard({
  media,
  title,
  price,
  chip,
  rank,
  gradient,
  action,
  onOpen,
  to,
  actionTo,
  label,
  className,
}: {
  media: ReactNode;
  title: string;
  price?: ReactNode;
  chip?: string;
  rank?: number;
  /** Gradient classes for the number badge, e.g. "from-amber-500 to-orange-600". */
  gradient?: string;
  action: string;
  onOpen?: () => void;
  to?: string;
  actionTo?: string;
  /** Accessible name of the card. */
  label: string;
  className?: string;
}) {
  const split = !!to && !!actionTo;
  const still = !onOpen && !to;
  const actionClass = still
    ? "shrink-0 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-bold text-white"
    : "shrink-0 rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-zinc-950 transition";
  const box = cn(
    !still && "ez-lift",
    "group relative flex aspect-video w-full flex-col justify-between overflow-hidden rounded-2xl border border-black/10 bg-[#111111] text-left text-white shadow-soft-sm dark:border-white/10",
    className,
  );

  const content = (
    <>
      {/* Layered by order: picture, fades, then the rows. The rows have no z-index on purpose: the card link (z-20)
          and its button (z-30) stay in one stacking context so the button stays clickable. */}
      <div className="pointer-events-none absolute inset-0">{media}</div>
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/55 to-transparent" />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/95 via-black/70 via-60% to-transparent" />
      <div className="relative flex items-center justify-between gap-2 p-2.5 sm:p-3">
        {rank != null ? (
          <span
            className={cn(
              "inline-flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br font-display text-xs font-bold shadow-soft",
              gradientInk(gradient) === "dark" ? "text-zinc-950" : "text-white",
              gradient,
            )}
          >
            #{rank}
          </span>
        ) : (
          <span />
        )}
        {chip && <span className="min-w-0 truncate rounded-full border border-white/15 bg-black/60 px-2.5 py-1 text-[11px] font-medium text-white/95 backdrop-blur-md">{chip}</span>}
      </div>
      <div className="relative mt-auto flex items-end justify-between gap-3 px-3 pb-2.5 pt-2">
        <div className="min-w-0">
          {price && <span className="block text-[11px] font-semibold leading-tight text-[#FACC15]">{price}</span>}
          <h3 className="truncate font-display text-sm font-bold leading-snug sm:text-[15px]">{title}</h3>
        </div>
        {split ? (
          <Link to={actionTo!} className={cn(actionClass, "relative z-30 hover:bg-primary hover:text-primary-foreground", FOCUS_RING)}>
            {action}
          </Link>
        ) : (
          <span aria-hidden={!still} className={cn(actionClass, !still && "group-hover:bg-primary group-hover:text-primary-foreground")}>
            {action}
          </span>
        )}
      </div>
    </>
  );

  if (onOpen) {
    return (
      <div
        role="button"
        tabIndex={0}
        aria-label={label}
        onClick={onOpen}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onOpen();
          }
        }}
        className={cn(box, "cursor-pointer", FOCUS_RING)}
      >
        {content}
      </div>
    );
  }
  if (split) {
    return (
      <div className={box}>
        <Link to={to!} aria-label={label} className={cn("absolute inset-0 z-20 rounded-2xl", FOCUS_RING)} />
        {content}
      </div>
    );
  }
  if (still) {
    return (
      <article aria-label={label} className={box}>
        {content}
      </article>
    );
  }
  return (
    <Link to={to!} aria-label={label} className={cn(box, FOCUS_RING)}>
      {content}
    </Link>
  );
}
