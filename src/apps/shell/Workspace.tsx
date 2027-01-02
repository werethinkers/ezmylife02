import { useEffect, type ReactNode } from "react";
import { Check, ChevronDown, ShieldCheck } from "lucide-react";
import { GUIDE_DOCK_EVENT, GUIDE_DOCK_ID } from "@/components/guide/dock";
import { cn } from "@/lib/utils";
import { ContinueButton, StepBody, type StepView } from "./steps";

/*
 * The parts every app screen is made of (docs/design.md, "App screens"): one line under the page's bar, a form of
 * numbered sections on the left, and the live preview with its export strip on the right.
 */

/** The two columns. Put data-pane="edit" on the first child and data-pane="preview" on the second. */
export const SPLIT = "grid grid-cols-1 items-start gap-6 lg:grid-cols-12";
export const EDIT_COL = "min-w-0 space-y-3 lg:col-span-5";
/** The result. Beside a long form it stays pinned in view and scrolls inside itself (.preview-pane in index.css). */
export const PREVIEW_COL = "preview-pane min-w-0 scroll-mt-[var(--tool-top,6rem)] space-y-4 lg:col-span-7";
export const PANEL = "panel-surface rounded-2xl";
export const MICRO = "text-xs font-bold uppercase tracking-wider text-black/60 dark:text-white/60";
export const MAIN_CTA =
  "flex w-full items-center justify-center gap-2 rounded-full bg-pinkCta px-6 py-3 text-sm font-bold text-black transition hover:brightness-95 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background";
export const TEXT_BTN =
  "inline-flex min-h-8 items-center gap-1.5 rounded-full px-2 text-xs font-bold hover:underline disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";
export const EXAMPLE_BTN = cn(TEXT_BTN, "text-orangeCta");

/** What the app does in one line, its saved state, and Tik's place (components/guide/Guide.tsx). */
export function WorkspaceIntro({ intro, free, children }: { intro: string; free?: boolean; children?: ReactNode }) {
  // Tell the guide its place exists (and, on leaving, that it is gone).
  useEffect(() => {
    window.dispatchEvent(new Event(GUIDE_DOCK_EVENT));
    return () => {
      window.setTimeout(() => window.dispatchEvent(new Event(GUIDE_DOCK_EVENT)), 0);
    };
  }, []);
  return (
    <div className="flex flex-col gap-2 px-1 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <p className="max-w-2xl text-sm text-black/65 dark:text-white/65">{intro}</p>
      <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-black/60 dark:text-white/60">
        {children}
        <span className="inline-flex items-center gap-1">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" aria-hidden /> {free ? "Free to use" : "Credits only when it works"}
        </span>
        <span id={GUIDE_DOCK_ID} className="inline-flex" />
      </div>
    </div>
  );
}

/** The small heading over the form, with its helpers ("Fill an example") on the right. */
export function FormHead({ title = "Your details", children }: { title?: string; children?: ReactNode }) {
  return (
    <div className="flex min-h-8 items-center justify-between gap-2 px-1">
      <span className={MICRO}>{title}</span>
      <span className="flex items-center gap-1">{children}</span>
    </div>
  );
}

/**
 * One step of a form (steps.tsx). It is on the page only once it was reached. Closed and done, it is one line: a green
 * tick, its title and what was entered. Every step but the last ends in "Continue to Step N".
 */
export function FormSection({
  id,
  step,
  title,
  note,
  summary,
  onContinue,
  disabled,
  children,
}: {
  id: string;
  step: StepView;
  title: string;
  /** Said quietly beside the title, like "Optional". */
  note?: string;
  /** What was entered, in one line, shown while the step is done and closed. */
  summary?: string;
  /** Checks this step's fields, then calls step.next(). Left out: nothing here can be wrong. */
  onContinue?: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  if (!step.shown) return null;
  const { n, open, done } = step;
  const line = done && !open ? summary : undefined;
  return (
    <div id={id} data-step={n} className={cn(PANEL, "scroll-mt-[var(--tool-top,6rem)]", n > 1 && "step-in")}>
      <button
        type="button"
        id={`${id}-h`}
        data-step-head
        aria-expanded={open}
        aria-controls={`${id}-p`}
        onClick={step.toggle}
        className="flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3.5 text-left transition hover:bg-black/[0.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary dark:hover:bg-white/[0.03]"
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <span
            className={cn(
              "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold",
              done ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" : "bg-black/[0.07] dark:bg-white/10",
            )}
          >
            {done ? <Check className="h-3.5 w-3.5" aria-hidden /> : n}
            {done && <span className="sr-only">Done</span>}
          </span>
          <span className="min-w-0">
            <span className="flex items-center gap-2.5">
              <span className="text-sm font-semibold">{title}</span>
              {note && !line && <span className="shrink-0 text-xs text-black/60 dark:text-white/60">{note}</span>}
            </span>
            {line && <span className="mt-0.5 block truncate text-xs text-black/60 dark:text-white/60">{line}</span>}
          </span>
        </span>
        <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      <StepBody id={`${id}-p`} labelledBy={`${id}-h`} open={open} className="border-t border-black/[0.06] px-4 pb-4 pt-3 dark:border-white/10">
        {children}
        {!step.last && <ContinueButton to={n + 1} onClick={onContinue ?? step.next} disabled={disabled} />}
      </StepBody>
    </div>
  );
}

/** The result card's top line: a green dot, its name, and the export strip. */
export function PreviewHead({ title = "Live output preview", children }: { title?: string; children?: ReactNode }) {
  return (
    <div className="preview-head flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.07] pb-3 dark:border-white/10">
      <p className="flex min-w-0 items-center gap-2">
        <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" aria-hidden />
        <span className="truncate text-xs font-bold uppercase tracking-wider">{title}</span>
      </p>
      {children}
    </div>
  );
}

/** The result card, for an app's preview before (or without) a written result. */
export function PreviewFrame({ title, actions, children, className }: { title?: string; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn("preview-card panel-surface space-y-4 rounded-3xl p-4 sm:p-5 lg:min-h-0", className)}>
      <PreviewHead title={title}>{actions}</PreviewHead>
      <div className="preview-body">{children}</div>
    </div>
  );
}

/** A button in the export strip; `on` is the one that opens first. */
export const exportBtn = (on = false) =>
  cn(
    "inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
    on
      ? "bg-[#111111] text-white hover:opacity-90 dark:bg-limePill dark:text-black"
      : "bg-black/[0.06] text-foreground hover:bg-limePill hover:text-black dark:bg-white/10 dark:hover:bg-limePill dark:hover:text-black",
  );

/** Brings a new part of the preview into view: inside the pinned column on a wide screen, in the page on a phone. */
export const showInPreview = (id: string) =>
  requestAnimationFrame(() =>
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: window.matchMedia("(min-width: 1024px)").matches ? "nearest" : "start" }),
  );
