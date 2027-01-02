import { useId, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Check, ChevronDown, Loader2, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { FORMAT_TEXT, formatsFor, useOutputChoice } from "../output/choice";
import { YouGet } from "./parts";
import { ContinueButton, StepBody, type StepView } from "../shell/steps";
import { STALE_SCORE_LINE, type ChipKind, type StepInfo } from "./intakeSteps";
import { FOCUS, SURFACE } from "./intakeStyles";

/*
 * LinkedIn Profile Makeover's form pieces: accordion steps, the example card, the goal and format pills and the
 * sticky "what you get / before you start" rail. Surfaces follow the theme (cream and white in light mode, #0A0A0C /
 * #121215 / #2A2A31 in dark mode); the accents are fixed: pink #F472D0 for focus and the main button, lime #C6EA5F for
 * a chosen pill, green #2DD4A7 for a finished step. Every pairing below keeps its text at 4.5:1 or better.
 */

export { FOCUS, SURFACE };
const INK = "text-[#111111] dark:text-[#F4F4F7]";
const MUTED = "text-black/70 dark:text-[#C9C9D2]";

/** This page's own wording for a format's line ("Ready to print, send or sign" suits a form to sign, not a profile). */
const FORMAT_LINE: Partial<Record<string, string>> = { pdf: "Ready to print, save, or share" };

const CHIP: Record<ChipKind, string> = {
  required: "bg-[#FCE7F6] text-[#831843] dark:bg-[#4A1F3F] dark:text-[#FFB8E8]",
  done: "bg-[#DCFCE7] text-[#14532D] dark:bg-[#11382F] dark:text-[#2DD4A7]",
  optional: "bg-black/[0.06] text-[#3F3F46] dark:bg-[#26262D] dark:text-[#D4D4DC]",
  set: "bg-[#EEF7C9] text-[#3F4D0A] dark:bg-[#26300F] dark:text-[#C6EA5F]",
};

/** One step: numbered badge (a green tick once done), title, live summary, status chip and chevron. It is on the page
 *  once it was reached, and ends in "Continue to Step N" (../shell/steps.tsx, like every other form). */
export function Step({
  id,
  step,
  title,
  info,
  onContinue,
  children,
}: {
  id: string;
  step: StepView;
  title: string;
  info: StepInfo;
  /** Checks this step, then calls step.next(). Left out: nothing here can be wrong. */
  onContinue?: () => void;
  children: ReactNode;
}) {
  const { n, open, toggle: onToggle } = step;
  const uid = useId();
  const head = `${uid}-h`;
  const panel = `${uid}-p`;
  if (!step.shown) return null;
  return (
    <section id={id} data-step={n} className={cn(SURFACE, "scroll-mt-[var(--tool-top,6rem)] overflow-hidden", n > 1 && "step-in")}>
      <h2 className="m-0">
        <button
          type="button"
          id={head}
          data-step-head
          aria-expanded={open}
          aria-controls={panel}
          onClick={onToggle}
          className={cn("flex min-h-[76px] w-full items-center gap-4 px-5 py-4 text-left transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.04]", FOCUS)}
        >
          <span
            aria-hidden
            className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-display text-lg font-bold text-[#111111]", info.done ? "bg-[#2DD4A7]" : "bg-[#FBD524]")}
          >
            {info.done ? "✓" : n}
          </span>
          <span className="min-w-0 flex-1">
            <span className={cn("block font-display text-[19px] font-semibold leading-tight sm:text-[21px]", INK)}>{title}</span>
            <span className={cn("mt-0.5 block text-[15px] leading-snug [overflow-wrap:anywhere]", MUTED)}>{info.sub}</span>
            {/* On a phone the chip goes under the title, which needs the width. */}
            <span className={cn("mt-2 inline-block rounded-full px-3 py-1 text-[13px] font-bold sm:hidden", CHIP[info.kind])}>{info.chip}</span>
          </span>
          <span className={cn("hidden shrink-0 rounded-full px-3 py-1 text-[13px] font-bold sm:inline-block", CHIP[info.kind])}>{info.chip}</span>
          <ChevronDown className={cn("h-6 w-6 shrink-0 transition-transform", INK, open && "rotate-180")} aria-hidden />
        </button>
      </h2>
      {/* Kept in the page when closed (StepBody), so what was typed and the fields stay where they are. */}
      <StepBody id={panel} labelledBy={head} open={open} className={cn("px-5 pb-6 pt-1", INK)}>
        {children}
        {!step.last && <ContinueButton to={n + 1} onClick={onContinue ?? step.next} className="mt-6 min-h-12 text-[16px]" />}
      </StepBody>
    </section>
  );
}

/** "Not sure what to enter?": fills the example in. */
export function ExampleCard({ onFill, disabled }: { onFill: () => void; disabled?: boolean }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3 rounded-[20px] border border-dashed border-black/25 bg-white px-5 py-4 dark:border-[#3A3A42] dark:bg-[#121215]">
      <div className="min-w-0 flex-1 basis-64">
        <p className={cn("font-display text-[18px] font-semibold", INK)}>Not sure what to enter?</p>
        <p className={cn("text-[16px]", MUTED)}>See how it works with a ready-made example.</p>
      </div>
      <button
        type="button"
        onClick={onFill}
        disabled={disabled}
        className={cn(
          "min-h-12 rounded-full border-2 border-[#F472D0] bg-transparent px-6 text-[16px] font-bold text-[#B21F85] transition-colors hover:bg-[#F472D0]/10 disabled:opacity-50 dark:text-[#F472D0]",
          FOCUS,
        )}
      >
        Fill in an example
      </button>
    </div>
  );
}

/** A single-choice group of rounded pills (the goal). The chosen one is lime with dark text in both themes. */
export function PillRadios({ label, options, value, onChange, disabled }: { label: string; options: string[]; value: string; onChange: (v: string) => void; disabled?: boolean }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-3">
      {options.map((o) => {
        const on = value === o;
        return (
          <button
            key={o}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            onClick={() => onChange(o)}
            className={cn(
              "min-h-12 rounded-full border-2 px-5 text-[16px] font-semibold transition-colors",
              on
                ? "border-[#C6EA5F] bg-[#C6EA5F] text-[#111111]"
                : "border-black/20 bg-black/[0.03] text-[#111111] hover:border-[#F472D0] dark:border-[#4A4A54] dark:bg-[#18181C] dark:text-[#F4F4F7] dark:hover:border-[#F472D0]",
              FOCUS,
            )}
          >
            {o}
          </button>
        );
      })}
    </div>
  );
}

/** The four "open first as" formats as 2 × 2 cards. The chosen card is lime with dark text, icon and subtitle. */
export function FormatCards({ toolId }: { toolId: string }) {
  const formats = formatsFor(toolId);
  const [choice, setChoice] = useOutputChoice(toolId);
  if (formats.length < 2) return null;
  return (
    <div>
      <div role="radiogroup" aria-label="Open first as" className="grid gap-3 sm:grid-cols-2">
        {formats.map((f) => {
          const on = f === choice;
          return (
            <button
              key={f}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setChoice(f)}
              className={cn(
                "flex min-h-[80px] items-start gap-3.5 rounded-2xl border-2 px-4 py-4 text-left transition-colors",
                on ? "border-[#C6EA5F] bg-[#C6EA5F] text-[#111111]" : "border-black/20 bg-white text-[#111111] hover:border-[#F472D0] dark:border-[#4A4A54] dark:bg-[#0E0E11] dark:text-[#F4F4F7] dark:hover:border-[#F472D0]",
                FOCUS,
              )}
            >
              <span aria-hidden className={cn("mt-1 h-5 w-5 shrink-0 rounded-full border-2", on ? "border-[#111111] bg-[#111111]" : "border-black/40 bg-transparent dark:border-[#8E8E99]")} />
              <span className="min-w-0">
                <span className="block text-[17px] font-bold leading-tight">{FORMAT_TEXT[f].label}</span>
                <span className={cn("block text-[15px] leading-snug", on ? "text-[#2B2B2F]" : MUTED)}>{FORMAT_LINE[f] ?? FORMAT_TEXT[f].line}</span>
              </span>
            </button>
          );
        })}
      </div>
      <p className={cn("mt-3.5 text-[15px]", MUTED)}>All 4 formats are included. This only picks which one opens first.</p>
    </div>
  );
}

/** "What you get": a score preview and what the report holds; while the report is being made, the live progress card.
 *  `stale`: the profile was edited since the open report, so its score is not shown. */
export function WhatYouGet({ items, working, score, stale }: { items: string[]; working: boolean; score?: { now: number; after?: number }; stale?: boolean }) {
  if (working) return <YouGet items={items} working />;
  return (
    <section className={cn(SURFACE, "p-6")} aria-label="What you get">
      <h2 className={cn("mb-5 flex items-center gap-2.5 font-display text-[22px] font-semibold", INK)}>
        <Sparkles className="h-5 w-5 text-[#D946A8] dark:text-[#F472D0]" aria-hidden /> What you get
      </h2>
      <div className="mb-5 flex items-center gap-4 rounded-2xl border border-dashed border-black/25 p-4 dark:border-[#4A4A54]">
        <div
          aria-hidden
          className={cn("flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-full border-[7px] border-black/10 border-r-[#F472D0] border-t-[#F472D0] font-display text-[18px] font-bold dark:border-[#2A2A31] dark:border-r-[#F472D0] dark:border-t-[#F472D0]", INK)}
        >
          {score && !stale ? <span className="text-center leading-none">{score.after ?? score.now}<span className="block text-[11px] font-semibold opacity-70">/ 100</span></span> : stale ? "—" : "/100"}
        </div>
        <p className={cn("text-[16px] leading-snug", MUTED)} aria-live="polite">
          {stale
            ? STALE_SCORE_LINE
            : score
            ? score.after !== undefined && score.after !== score.now
              ? `Your profile score: ${score.now} now → ${score.after} after these changes.`
              : `Your profile score: ${score.now} / 100.`
            : "Your profile score, with sub-scores, shows up here."}
        </p>
      </div>
      <ul className="space-y-3 text-[16px] leading-snug">
        {items.map((t) => (
          <li key={t} className={cn("flex items-start gap-3", INK)}>
            <Check className="mt-0.5 h-5 w-5 shrink-0 text-[#0E9F77] dark:text-[#2DD4A7]" strokeWidth={2.75} aria-hidden />
            <span>{t}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** One line of "Before you start": a grey dot until done, a green tick when done, coral once a submit found it missing. */
function ReadyRow({ ok, yes, no, flagged }: { ok: boolean; yes: string; no: string; flagged: boolean }) {
  return (
    <li className="flex items-center gap-3 text-[16px]">
      <span
        aria-hidden
        className={cn(
          "flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full text-[14px] font-bold",
          ok ? "bg-[#2DD4A7] text-[#111111]" : flagged ? "bg-[#FF8A5B] text-[#111111]" : "bg-black/15 text-[#111111] dark:bg-[#3A3A42] dark:text-[#F4F4F7]",
        )}
      >
        {ok ? "✓" : "!"}
      </span>
      <span className={cn(ok ? cn("font-semibold", INK) : flagged ? "font-semibold text-[#B4350E] dark:text-[#FF9B7A]" : MUTED)}>{ok ? yes : no}</span>
    </li>
  );
}

/** "Before you start": what is still needed, the button that makes the report, and the small print. */
export function BeforeYouStart({
  hasProfile,
  hasGoal,
  flagged,
  ctaLabel,
  formId,
  ready,
  busy,
  working,
  onClear,
  clearDisabled,
  warning,
}: {
  hasProfile: boolean;
  hasGoal: boolean;
  /** A submit has found something missing: the rows still open turn coral. */
  flagged: boolean;
  ctaLabel: string;
  /** The id of the form the button submits (the rail sits beside the form, not inside it). */
  formId: string;
  ready: boolean;
  busy: boolean;
  /** The report is being made right now. */
  working: boolean;
  onClear: () => void;
  clearDisabled: boolean;
  /** The "very little detail" warning, shown right above the button. */
  warning?: ReactNode;
}) {
  return (
    <section className={cn(SURFACE, "flex flex-col gap-3.5 p-6")} aria-label="Before you start">
      <h2 className={cn("font-display text-[20px] font-semibold", INK)}>Before you start</h2>
      <ul className="space-y-2.5">
        <ReadyRow ok={hasProfile} yes="Profile added" no="Add your profile (step 1)" flagged={flagged && !hasProfile} />
        <ReadyRow ok={hasGoal} yes="Goal chosen" no="Choose a goal (step 2)" flagged={flagged && !hasGoal} />
      </ul>
      {warning}
      <button
        type="submit"
        form={formId}
        disabled={busy}
        aria-disabled={!ready || busy ? true : undefined}
        className={cn(
          "mt-1.5 flex min-h-[56px] items-center justify-center gap-2 rounded-full px-5 text-base font-extrabold transition",
          ready ? "cta-crazy magnetic-btn text-[#111111]" : "bg-black/10 text-[#3F3F46] dark:bg-[#2A2A31] dark:text-[#D4D4DC]",
          FOCUS,
        )}
      >
        {working && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />}
        {ctaLabel}
      </button>
      <button
        type="button"
        onClick={onClear}
        disabled={clearDisabled}
        className={cn("min-h-12 bg-transparent text-[16px] font-semibold underline underline-offset-4 disabled:opacity-50", MUTED, FOCUS)}
      >
        Clear everything
      </button>
      <p className={cn("text-[15px] leading-snug", MUTED)}>
        Files are read on your device and sent only to make this report. They are not stored. Pasted text is saved with the result in Recent, so you can reopen it.
      </p>
      <Link to="/credits" className={cn("inline-flex min-h-12 items-center text-[16px] font-bold text-[#B21F85] hover:underline dark:text-[#F472D0]", FOCUS)}>
        See prices →
      </Link>
    </section>
  );
}

/** With a finished report open, the form folds into this bar so the report comes first; "Edit inputs" brings the form back. */
export function ResultSummary({ title, line, open, onToggle, controls }: { title: string; line: string; open: boolean; onToggle: () => void; controls: string }) {
  return (
    <section aria-label="What this report was made from" className={cn(SURFACE, "flex flex-wrap items-center justify-between gap-x-5 gap-y-3 px-5 py-4")}>
      <div className="min-w-0 flex-1 basis-72">
        <p className={cn("truncate font-display text-[19px] font-semibold", INK)} title={title}>
          {title}
        </p>
        <p className={cn("text-[15px] leading-snug [overflow-wrap:anywhere]", MUTED)}>{line}</p>
      </div>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={controls}
        className={cn(
          "inline-flex min-h-12 items-center gap-2 rounded-full border-2 border-black/25 bg-transparent px-5 text-[16px] font-bold text-[#111111] transition-colors hover:border-[#F472D0] dark:border-[#4A4A54] dark:text-[#F4F4F7] dark:hover:border-[#F472D0]",
          FOCUS,
        )}
      >
        {open ? "Hide inputs" : "Edit inputs"}
        <ChevronDown className={cn("h-5 w-5 transition-transform", open && "rotate-180")} aria-hidden />
      </button>
    </section>
  );
}
