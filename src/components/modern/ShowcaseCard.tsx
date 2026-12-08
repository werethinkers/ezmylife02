import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { FOCUS_RING } from "./styles";

/**
 * The modern catalogue card: a picture fills the card, a number and a chip sit on top, and a dark
 * fade at the bottom carries the price, the name and one white button.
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
  action,
  onOpen,
  to,
  actionTo,
  label,
  size = "md",
  className,
}: {
  media: ReactNode;
  title: string;
  price?: ReactNode;
  chip?: string;
  rank?: number;
  /** Gradient classes for the number badge (kept for older callers; the badge is now a quiet glass pill). */
  gradient?: string;
  action: string;
  onOpen?: () => void;
  to?: string;
  actionTo?: string;
  /** Accessible name of the card. */
  label: string;
  size?: "md" | "lg";
  className?: string;
}) {
  const split = !!to && !!actionTo;
  const still = !onOpen && !to;
  const actionClass = still
    ? "shrink-0 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold text-white"
    : "shrink-0 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-zinc-950 transition";
  const box = cn(
    !still && "ez-lift",
    "group relative flex flex-col justify-between overflow-hidden rounded-[20px] border border-border bg-secondary text-left shadow-soft-sm transition-[transform,box-shadow,border-color] duration-300 hover:border-orange-500/40 hover:shadow-soft-xl",
    size === "lg" ? "min-h-[260px]" : "min-h-[240px]",
    className,
  );

  const content = (
    <>
      {/* The rows have no z-index on purpose: they paint over the picture in source order, and the
          card link (z-20) and its button (z-30) stay in one stacking context so the button stays clickable. */}
      <div className="pointer-events-none absolute inset-0 transition-transform duration-700 ease-out group-hover:scale-[1.04]">{media}</div>
      <div className="relative flex items-center justify-between gap-2 p-3">
        {rank != null ? (
          <span
            className="inline-flex h-7 min-w-[28px] items-center justify-center rounded-full border border-white/15 bg-zinc-950/70 px-2 font-display text-[11px] font-semibold tabular-nums text-white backdrop-blur-md"
          >
            {String(rank).padStart(2, "0")}
          </span>
        ) : (
          <span />
        )}
        {chip && <span className="truncate rounded-full border border-white/10 bg-zinc-950/60 px-2.5 py-0.5 text-[11px] font-medium text-white/90 backdrop-blur-md">{chip}</span>}
      </div>
      <div className="relative flex items-end justify-between gap-2 bg-gradient-to-t from-zinc-950 via-zinc-950/85 via-40% to-transparent p-4 pt-16 text-white">
        <div className="min-w-0">
          {price && <span className="block text-[10px] font-semibold uppercase tracking-[0.08em] text-[#FFA47A]">{price}</span>}
          <h3 className={cn("mt-0.5 line-clamp-2 font-display font-semibold leading-snug tracking-[-0.01em]", size === "lg" ? "text-base" : "text-sm")}>{title}</h3>
        </div>
        {split ? (
          <Link to={actionTo!} className={cn(actionClass, "relative z-30 hover:bg-ember hover:text-zinc-950", FOCUS_RING)}>
            {action}
          </Link>
        ) : (
          <span aria-hidden={!still} className={cn(actionClass, !still && "group-hover:bg-ember group-hover:text-zinc-950")}>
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
        <Link to={to!} aria-label={label} className={cn("absolute inset-0 z-20 rounded-[20px]", FOCUS_RING)} />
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
