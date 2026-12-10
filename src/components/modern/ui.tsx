import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { BTN_PRIMARY, EYEBROW } from "./styles";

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
    <div className={cn("mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end", className)}>
      <div className="min-w-0">
        {eyebrow && <span className={EYEBROW}>{eyebrow}</span>}
        <h2 id={id} className="mt-3 font-display text-[28px] font-semibold leading-[1.1] tracking-[-0.035em] sm:text-4xl">
          {title}
        </h2>
        {line && <p className="mt-2.5 max-w-2xl text-[15px] leading-relaxed text-muted-foreground">{line}</p>}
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
        <h1 className="mt-3 font-display text-4xl font-semibold leading-[1.05] tracking-[-0.04em] sm:text-5xl">{title}</h1>
        {line && <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-muted-foreground">{line}</p>}
        {children}
      </div>
      {aside && <div className={cn("w-full shrink-0 md:w-80", asideClassName)}>{aside}</div>}
    </div>
  );
}

/** Dashed box shown when a search or filter finds nothing. */
export function EmptyState({ message, action, onAction }: { message: ReactNode; action?: string; onAction?: () => void }) {
  return (
    <div className="rounded-3xl border border-dashed border-border py-14 text-center">
      <p className="text-sm text-muted-foreground">{message}</p>
      {action && onAction && (
        <button type="button" onClick={onAction} className={cn(BTN_PRIMARY, "mt-3 px-4 py-1.5 text-xs")}>
          {action}
        </button>
      )}
    </div>
  );
}

/** The closing band: a lit panel with a chip, a big line and buttons. Always dark, in both modes. */
export function CtaBand({ chip, title, line, children, className }: { chip?: string; title: ReactNode; line?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "ez-on-dark relative isolate flex flex-col items-start justify-between gap-6 overflow-hidden rounded-[28px] border border-white/10 bg-[#0E0E12] p-8 text-white sm:p-12 md:flex-row md:items-center",
        className,
      )}
    >
      <div aria-hidden className="pointer-events-none absolute -right-24 -top-32 -z-10 h-80 w-80 rounded-full bg-[radial-gradient(circle,hsl(var(--ember)/0.45),transparent_65%)]" />
      <div aria-hidden className="pointer-events-none absolute -bottom-40 left-1/4 -z-10 h-80 w-[28rem] rounded-full bg-[radial-gradient(circle,hsl(var(--glow2)/0.30),transparent_65%)]" />
      <div className="max-w-xl space-y-3">
        {chip && (
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/80">
            <span className="h-1.5 w-1.5 rounded-full bg-ember" aria-hidden />
            {chip}
          </span>
        )}
        <h2 className="font-display text-3xl font-semibold leading-[1.08] tracking-[-0.035em] sm:text-4xl">{title}</h2>
        {line && <p className="text-[15px] leading-relaxed text-white/65">{line}</p>}
      </div>
      {children && <div className="flex shrink-0 flex-wrap gap-3 [&_a]:shadow-none">{children}</div>}
    </div>
  );
}

/** Grey placeholder the size of a showcase card, while its data loads. */
export function CardSkeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("min-h-[240px] animate-pulse rounded-2xl border border-border bg-secondary", className)} />;
}
