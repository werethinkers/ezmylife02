import type { ReactNode } from "react";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { BTN_INK, BTN_PRIMARY, CARD, CARD_DARK, EYEBROW, FOCUS_RING, LIME_CHIP, TEXT_SOFT } from "./styles";
import { Kinetic } from "./motion/Kinetic";

/** Eyebrow, title, one plain line, and an optional action on the right (the prototype's section heads). */
export function SectionHead({
  eyebrow,
  title,
  line,
  action,
  id,
  className,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  line?: ReactNode;
  action?: ReactNode;
  id?: string;
  className?: string;
}) {
  return (
    <div className={cn("mb-5 flex flex-col justify-between gap-4 md:flex-row md:items-end", className)}>
      <div className="min-w-0">
        {eyebrow && <span className={EYEBROW}>{eyebrow}</span>}
        <Kinetic as="h2" id={id} className="mt-1 font-display text-xl font-bold sm:text-2xl">
          {title}
        </Kinetic>
        {line && <p className="mt-1 max-w-2xl text-sm text-black/65 dark:text-white/65">{line}</p>}
      </div>
      {action}
    </div>
  );
}

/** Top of a catalogue page: eyebrow, the page's one h1, a line, and a control on the right (search or tabs). */
export function PageHeader({
  eyebrow,
  title,
  line,
  aside,
  asideClassName,
  children,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  line?: ReactNode;
  aside?: ReactNode;
  /** Width of the right-hand control; a search box by default (md:w-80). */
  asideClassName?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
      <div className="min-w-0">
        {eyebrow && <span className={EYEBROW}>{eyebrow}</span>}
        <Kinetic as="h1" className="mt-1 font-display text-2xl font-extrabold sm:text-4xl">
          {title}
        </Kinetic>
        {line && <p className="mt-1 max-w-2xl text-sm text-black/65 dark:text-white/65">{line}</p>}
        {children}
      </div>
      {aside && <div className={cn("w-full shrink-0 md:w-80", asideClassName)}>{aside}</div>}
    </div>
  );
}

/** Dashed box shown when a search or filter finds nothing. */
export function EmptyState({ message, action, onAction }: { message: ReactNode; action?: string; onAction?: () => void }) {
  return (
    <div className="rounded-3xl border border-dashed border-black/20 px-4 py-12 text-center dark:border-white/20">
      <p className={cn("text-sm", TEXT_SOFT)}>{message}</p>
      {action && onAction && (
        <button type="button" onClick={onAction} className={cn(BTN_PRIMARY, "mt-4 px-5 py-2 text-xs")}>
          {action}
        </button>
      )}
    </div>
  );
}

/** The dark strip with a chip, a big line and buttons (the prototype's credits strip). */
export function CtaBand({ chip, title, line, children, className }: { chip?: string; title: ReactNode; line?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "flex flex-col items-start justify-between gap-6 p-6 sm:p-8 md:flex-row md:items-center",
        CARD_DARK,
        "spotlight-card",
        className,
      )}
    >
      <div className="max-w-xl space-y-2">
        {chip && <span className={LIME_CHIP}>{chip}</span>}
        <h2 className="font-display text-xl font-bold sm:text-2xl">{title}</h2>
        {line && <p className="text-sm text-white/70">{line}</p>}
      </div>
      {children && <div className="flex shrink-0 flex-wrap gap-3">{children}</div>}
    </div>
  );
}

/** Placeholder the shape of a catalogue card, on the stage colour its card will have, while its data loads. */
export function CardSkeleton({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("ez-card flex w-full animate-pulse flex-col overflow-hidden rounded-3xl", className)}>
      <div className="card-stage flex min-h-[225px] items-center justify-center p-4">
        <div className="mb-2 mt-6 aspect-video w-[74%] rounded-2xl bg-white/60 dark:bg-white/[0.07]" />
      </div>
      <div className="space-y-3 p-5">
        <div className="h-4 w-2/3 rounded-full bg-black/[0.07] dark:bg-white/10" />
        <div className="h-3 w-full rounded-full bg-black/[0.05] dark:bg-white/[0.07]" />
        <div className="h-3 w-4/5 rounded-full bg-black/[0.05] dark:bg-white/[0.07]" />
        <div className="h-5 w-3/5 rounded-full bg-black/[0.05] dark:bg-white/[0.07]" />
        <div className="ml-auto h-7 w-20 rounded-full bg-black/[0.07] dark:bg-white/10" />
      </div>
    </div>
  );
}

/** The rounded search box of a catalogue page. It filters as you type; there is nothing to submit. */
export function SearchField({ value, onChange, placeholder, label, className }: { value: string; onChange: (value: string) => void; placeholder: string; label: string; className?: string }) {
  return (
    <form
      role="search"
      onSubmit={(e) => e.preventDefault()}
      className={cn(
        "flex min-w-0 flex-1 items-center gap-2.5 rounded-full border border-black/10 bg-cream px-4 py-2.5 transition focus-within:border-transparent focus-within:ring-2 focus-within:ring-pinkCta dark:border-white/15 dark:bg-black/35",
        className,
      )}
    >
      <Search className="h-4 w-4 shrink-0 text-black/50 dark:text-white/50" aria-hidden />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className="w-full min-w-0 bg-transparent text-base outline-none placeholder:text-black/50 sm:text-sm dark:placeholder:text-white/50"
      />
      {value && (
        <button type="button" onClick={() => onChange("")} aria-label="Clear search" className={cn("shrink-0 rounded-full p-0.5 hover:bg-black/[0.06] dark:hover:bg-white/10", FOCUS_RING)}>
          <X className="h-4 w-4" aria-hidden />
        </button>
      )}
    </form>
  );
}

/** Under a long grid: how much is shown, and a button for the next batch. */
export function ShowMore({ shown, total, what, onMore }: { shown: number; total: number; what: string; onMore: () => void }) {
  if (shown >= total) return null;
  return (
    <div className="flex flex-col items-center gap-3 pt-8">
      <p className={cn("text-xs", TEXT_SOFT)}>
        Showing <strong className="text-foreground">{shown}</strong> of <strong className="text-foreground">{total}</strong> {what}
      </p>
      <button type="button" onClick={onMore} className={cn(BTN_INK, "magnetic-btn")}>
        Show more
      </button>
    </div>
  );
}
