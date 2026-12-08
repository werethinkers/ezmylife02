import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { FOCUS_RING } from "./styles";

/**
 * The modern catalogue card: the picture on top, and under it a plain bar with the group and price,
 * the name and one white button.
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
  fit = "fill",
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
  /** "video": the picture keeps its 16:9 shape (app previews, never cropped) and the card takes its height from it. */
  fit?: "fill" | "video";
  className?: string;
}) {
  const split = !!to && !!actionTo;
  const still = !onOpen && !to;
  const actionClass = still
    ? "shrink-0 rounded-full bg-secondary px-3 py-1.5 text-xs font-semibold text-muted-foreground"
    : "shrink-0 rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-semibold text-foreground transition";
  const box = cn(
    !still && "ez-lift",
    "group relative flex flex-col overflow-hidden rounded-[20px] border border-border bg-card text-left shadow-soft-sm transition-[transform,box-shadow,border-color] duration-300 hover:border-foreground/15 hover:shadow-soft-lg",
    fit === "video" ? "" : size === "lg" ? "min-h-[260px]" : "min-h-[240px]",
    className,
    fit === "video" && "!h-auto !min-h-0",
  );

  const content = (
    <>
      {/* The picture has its own area, and the name, price and button sit on a plain bar under it,
          so nothing is ever printed over the picture. The card link (z-20) and its button (z-30)
          stay in one stacking context so the button stays clickable. */}
      <div className={cn("relative overflow-hidden", fit === "video" ? "aspect-video w-full shrink-0" : "min-h-0 flex-1")}>
        <div className="pointer-events-none absolute inset-0 transition-transform duration-700 ease-out group-hover:scale-[1.03]">{media}</div>
        {rank != null && (
          <span className="absolute bottom-2.5 left-2.5 inline-flex h-7 min-w-[28px] items-center justify-center rounded-full border border-border bg-background/90 px-2 font-display text-[11px] font-semibold tabular-nums text-foreground shadow-soft-sm backdrop-blur-md">
            {String(rank).padStart(2, "0")}
          </span>
        )}
      </div>
      <div className="relative flex shrink-0 items-center justify-between gap-3 border-t border-border px-4 py-3 text-foreground">
        <div className="min-w-0">
          <span className="block truncate text-[10px] font-semibold uppercase tracking-[0.08em] text-[hsl(var(--ember-ink))]">
            {[chip, price].filter(Boolean).map((x, i) => (
              <span key={i}>
                {i > 0 && <span className="text-muted-foreground/50"> · </span>}
                {x}
              </span>
            ))}
          </span>
          <h3 className={cn("mt-0.5 truncate font-display font-semibold leading-snug tracking-[-0.01em]", size === "lg" ? "text-base" : "text-sm")}>{title}</h3>
        </div>
        {split ? (
          <Link to={actionTo!} className={cn(actionClass, "relative z-30 hover:border-transparent hover:bg-primary hover:text-primary-foreground", FOCUS_RING)}>
            {action}
          </Link>
        ) : (
          <span aria-hidden={!still} className={cn(actionClass, !still && "group-hover:border-transparent group-hover:bg-primary group-hover:text-primary-foreground")}>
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
