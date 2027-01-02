import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { FIRST_STEP, isDone, placeFor, type StepPlace, type StepStatus } from "./stepLogic";

/*
 * Forms shown one step at a time, on every app, studio, website and card (docs/design.md, "Step by step"). Only the
 * first step shows at first; each next one appears when the one before it is done. useSteps() keeps the place;
 * StepProgress, StepBody and ContinueButton are the parts that look and move the same everywhere.
 */

/** How long a step takes to fold or unfold. Kept in step with .step-body in src/index.css. */
const FOLD_MS = 320;
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Brings a step under the page's bar once the one above it has folded, and moves the keyboard focus to it. */
function showStep(id: string) {
  const still = reducedMotion();
  window.setTimeout(
    () => {
      const el = document.getElementById(id);
      if (!el) return;
      el.querySelector<HTMLElement>("[data-step-head]")?.focus({ preventScroll: true });
      const top = el.getBoundingClientRect().top;
      const bar = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
      const phone = window.matchMedia("(max-width: 1023.98px)").matches;
      if (phone || top < bar || top > window.innerHeight * 0.6) el.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
    },
    still ? 30 : FOLD_MS + 30,
  );
}

/** Puts a field (or the block around it) that needs attention on screen with the cursor in it, once its step is open. */
export function showField(id: string) {
  const still = reducedMotion();
  window.setTimeout(
    () => {
      const el = document.getElementById(id);
      el?.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "center" });
      const box = el?.matches("input, textarea, select, button") ? el : el?.querySelector<HTMLElement>("input, textarea, select, button");
      box?.focus({ preventScroll: true });
    },
    still ? 30 : FOLD_MS + 30,
  );
}

/** One step as its card draws it. */
export interface StepView {
  n: number;
  count: number;
  /** On the page at all. */
  shown: boolean;
  open: boolean;
  done: boolean;
  last: boolean;
  toggle: () => void;
  /** To the step after this one. Check this step's fields first. */
  next: () => void;
}

export function useSteps(steps: StepStatus[]) {
  const [place, setPlace] = useState<StepPlace>(FIRST_STEP);
  const [ask, setAsk] = useState<{ all: boolean; quiet: boolean } | null>(null);
  // The person has moved through the steps: details arriving late no longer move them.
  const moved = useRef(false);
  const latest = useRef(steps);
  latest.current = steps;
  const last = steps.length - 1;
  const reached = Math.min(place.reached, last);

  // Placed after the render that holds the new values, so each step is judged by what is now in it.
  useEffect(() => {
    if (!ask) return;
    setAsk(null);
    if (ask.quiet && moved.current) return;
    const to = placeFor(latest.current, ask.all);
    if (!to) {
      if (!ask.quiet) setPlace(FIRST_STEP);
      return;
    }
    if (!ask.quiet) moved.current = true;
    // Someone is typing in the open step: unlock the others, but don't close it under them.
    const typing = ask.quiet && !!document.activeElement?.closest("[data-step-body]");
    setPlace((p) => (typing ? { open: p.open, reached: Math.max(p.reached, to.reached) } : to));
  }, [ask]);

  const next = (i: number) => {
    if (i >= last) return;
    moved.current = true;
    setPlace((p) => ({ open: i + 1, reached: Math.max(p.reached, i + 1) }));
    showStep(latest.current[i + 1].id);
  };

  return {
    open: place.open,
    reached,
    count: steps.length,
    /** Every step is on the page: time for the button that makes the result. */
    atEnd: reached === last,
    at: (i: number): StepView => ({
      n: i + 1,
      count: steps.length,
      shown: i <= reached,
      open: place.open === i,
      done: isDone(steps, reached, i),
      last: i === last,
      toggle: () => {
        moved.current = true;
        setPlace((p) => ({ ...p, open: p.open === i ? -1 : i }));
        // The step above folds away, which pulls this one up: keep it in view.
        if (place.open >= 0 && place.open < i) showStep(latest.current[i].id);
      },
      next: () => next(i),
    }),
    next,
    /** Opens a step that needs attention, whether or not it was reached. */
    reveal: (i: number) => {
      moved.current = true;
      setPlace((p) => ({ open: i, reached: Math.max(p.reached, i) }));
    },
    /** Back to only the first step ("Clear", "Start again"). */
    reset: () => {
      moved.current = true;
      setAsk(null);
      setPlace(FIRST_STEP);
    },
    /** Call along with setting values from an example: every step is unlocked. */
    unlockAll: () => setAsk({ all: true, quiet: false }),
    /** Call along with setting values the person asked for (a Recent result, "Use in…"): see placeFor(). */
    resume: () => setAsk({ all: false, quiet: false }),
    /** The same for values that arrive by themselves (a draft, saved details): ignored once the person has moved on. */
    arrive: () => setAsk({ all: false, quiet: true }),
  };
}

export type Steps = ReturnType<typeof useSteps>;

/** Enter in a one-line box goes to the next step instead of running the (paid) form. Put it on the <form>. */
export const onEnterKey = (act: () => void) => (e: KeyboardEvent<HTMLElement>) => {
  const t = e.target;
  if (e.key !== "Enter" || e.defaultPrevented || e.nativeEvent.isComposing || !(t instanceof HTMLInputElement)) return;
  if (["checkbox", "radio", "button", "submit", "file", "range"].includes(t.type)) return;
  e.preventDefault();
  act();
};

/** "Step 1 of 3" and a bar. Nothing for a form with one step. */
export function StepProgress({ steps, className }: { steps: Steps; className?: string }) {
  if (steps.count < 2) return null;
  const now = (steps.open >= 0 ? steps.open : steps.reached) + 1;
  return (
    <div className={cn("flex items-center gap-3 px-1", className)} data-step-progress>
      <p className="shrink-0 text-xs font-semibold tabular-nums text-black/65 dark:text-white/65" aria-live="polite">
        Step {now} of {steps.count}
      </p>
      <span className="flex max-w-48 flex-1 gap-1" aria-hidden>
        {Array.from({ length: steps.count }, (_, i) => (
          <span key={i} className={cn("h-1 flex-1 rounded-full transition-colors duration-300", i <= steps.reached ? "bg-limePill" : "bg-black/10 dark:bg-white/15")} />
        ))}
      </span>
    </div>
  );
}

/** The part of a step that folds. It stays in the page while closed, so nothing typed is lost. */
export function StepBody({ id, labelledBy, open, className, children }: { id: string; labelledBy: string; open: boolean; className?: string; children: ReactNode }) {
  return (
    <div id={id} role="region" aria-labelledby={labelledBy} data-step-body data-open={open || undefined} className="step-body">
      <div className="min-h-0 overflow-hidden">
        <div className={className}>{children}</div>
      </div>
    </div>
  );
}

/** "Continue to Step 2 →", at the end of every step but the last. */
export function ContinueButton({ to, onClick, disabled, className }: { to: number; onClick: () => void; disabled?: boolean; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      data-step-continue
      className={cn(
        "mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-[#111111] px-5 py-2.5 text-sm font-bold text-white transition hover:opacity-90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background dark:bg-limePill dark:text-black",
        className,
      )}
    >
      Continue to Step {to} <ArrowRight className="h-4 w-4" aria-hidden />
    </button>
  );
}
