import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { FOCUS_RING } from "./styles";

/** The item's icon: a rounded square (about 22% corner, like the Play Store), or its first letter if there is none or it fails to load. */
function CardIcon({ src, name }: { src?: string | null; name: string }) {
  const [failed, setFailed] = useState(false);
  const box = "h-10 w-10 shrink-0 rounded-[9px] ring-1 ring-white/15 shadow-soft-sm sm:h-12 sm:w-12 sm:rounded-[11px]";
  if (src && !failed) {
    return <img src={src} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} className={cn(box, "bg-white/5 object-cover")} />;
  }
  return (
    <span aria-hidden className={cn(box, "flex items-center justify-center bg-gradient-to-br from-violet-500/40 to-fuchsia-500/20 font-display text-lg font-bold text-white")}>
      {name.trim()[0]?.toUpperCase() ?? "•"}
    </span>
  );
}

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
  icon,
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
  /** The item's own app icon (rounded square, Play Store style), shown left of the name. */
  icon?: string | null;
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
    "group relative flex flex-col overflow-hidden rounded-[20px] border border-white/[0.07] bg-[#0d0b13] text-left shadow-soft-sm transition-[transform,box-shadow,border-color] duration-300 hover:border-violet-400/40 hover:shadow-soft-xl",
    size === "lg" ? "min-h-[260px]" : "min-h-[240px]",
    className,
  );

  const content = (
    <>
      {/* The picture has its own area, and the name, price and button sit on a plain bar under it,
          so nothing is ever printed over the picture. The card link (z-20) and its button (z-30)
          stay in one stacking context so the button stays clickable. */}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <div className="pointer-events-none absolute inset-0 transition-transform duration-700 ease-out group-hover:scale-[1.03]">{media}</div>
        {rank != null && (
          <span className="absolute bottom-2.5 left-2.5 inline-flex h-7 min-w-[28px] items-center justify-center rounded-full border border-white/15 bg-zinc-950/80 px-2 font-display text-[11px] font-semibold tabular-nums text-white backdrop-blur-md">
            {String(rank).padStart(2, "0")}
          </span>
        )}
      </div>
      <div className="relative flex shrink-0 items-center justify-between gap-3 border-t border-white/[0.06] px-4 py-3 text-white">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <CardIcon src={icon} name={title} />
          <div className="min-w-0">
          <span className="block truncate text-[10px] font-semibold uppercase tracking-[0.08em] text-violet-300/90">
            {[chip, price].filter(Boolean).map((x, i) => (
              <span key={i}>
                {i > 0 && <span className="text-white/30"> · </span>}
                {x}
              </span>
            ))}
          </span>
          <h3 className={cn("mt-0.5 truncate font-display font-semibold leading-snug tracking-[-0.01em]", size === "lg" ? "text-base" : "text-sm")}>{title}</h3>
          </div>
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
