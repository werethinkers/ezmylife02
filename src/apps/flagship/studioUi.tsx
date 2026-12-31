import { useEffect, useState } from "react";
import { Check, Cloud, HardDrive, Loader2, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { CONTROL, HINT, LABEL, UNBOUNDED } from "./softInputs";

/*
 * Shared pieces of the Studio-tool engines (PlanApp, StudioApp) and the document engine: field labels, the saved
 * state, and the "what you get" card shown before there is a result.
 */

// Re-exported from ./softInputs (zero-dependency leaf module) so every existing importer of these
// four names from here keeps working unchanged.
export { CONTROL, HINT, LABEL, UNBOUNDED };

/** Splits a label like "Business name (or 'need a name')" into a short label plus a muted hint. */
export function splitLabel(label: string): { label: string; hint?: string } {
  const m = label.match(/^(.*?)\s*\((.+)\)\s*$/);
  return m ? { label: m[1], hint: `(${m[2]})` } : { label };
}

const UNIT_IN_LABEL = /\s*\((₹|%)\)/;

/** splitLabel, plus the field's unit shown inside its box (₹ before, % or "/ month" after) instead of
 *  as "(₹)" / "(%)" in the label or under the box. Wherever the unit sits in the label — "Fixed monthly
 *  costs (₹): rent, salaries, bills" too — it is taken out. Money fields are always ₹. */
export function fieldLabelParts(f: { label: string; type?: string }): { label: string; hint?: string; prefix?: string; suffix?: string } {
  const unit = f.label.match(UNIT_IN_LABEL)?.[1] ?? (f.type === "money" ? "₹" : undefined);
  const { label, hint } = splitLabel(f.label.replace(UNIT_IN_LABEL, ""));
  if (unit === "₹") return { label, hint, prefix: "₹" };
  if (unit === "%") return { label, hint, suffix: "%" };
  // A count per month ("Expected sales per month at start"): say the period in the box too.
  if (f.type === "number" && /\bper month\b/i.test(label)) return { label, hint, suffix: "/ month" };
  return { label, hint };
}

export function SyncChip({ state }: { state: "local" | "syncing" | "synced" | "error" }) {
  const map = {
    local: { Icon: HardDrive, text: "Saved on this device", cls: "text-black/50 dark:text-white/50" },
    syncing: { Icon: Loader2, text: "Saving…", cls: "text-black/50 dark:text-white/50" },
    synced: { Icon: Cloud, text: "Saved to your account", cls: "text-emerald-600 dark:text-emerald-400" },
    error: { Icon: HardDrive, text: "Saved on this device (sync failed)", cls: "text-amber-600 dark:text-amber-400" },
  } as const;
  const { Icon, text, cls } = map[state];
  return (
    <span className={cn("inline-flex items-center gap-1 text-[11px]", cls)}>
      <Icon className={cn("h-3.5 w-3.5", state === "syncing" && "animate-spin")} /> {text}
    </span>
  );
}

/** What the finished result contains: a dark, visual-first preview card, before (or while) it exists. */
/** The pairing shown in the sample preview: what the page itself is set in. */
const SAMPLE_FONTS = {
  heading: { name: "Unbounded", css: "'Unbounded', 'Hind', system-ui, sans-serif", text: "Your story, in 12 slides" },
  body: { name: "Inter", css: "'Inter', 'Hind', system-ui, -apple-system, sans-serif", text: "Short, clear words an investor can read in three seconds." },
} as const;

/** A sample preview's look: four colour dots and the heading/body fonts (a deck's chosen theme, for instance). */
export interface SampleStyle {
  colors: string[];
  heading: { name: string; css: string };
  body: { name: string; css: string };
  /** The line under the fonts. */
  caption?: string;
}

export function WhatYouGet({ items, working, sample = true, sampleStyle }: { items: string[]; working: boolean; sample?: boolean; sampleStyle?: SampleStyle }) {
  const fonts = sampleStyle ? { heading: { ...SAMPLE_FONTS.heading, ...sampleStyle.heading }, body: { ...SAMPLE_FONTS.body, ...sampleStyle.body } } : SAMPLE_FONTS;
  const dots = sampleStyle?.colors ?? ["#F472D0", "#FACC15", "#C8E967", "#111111"];
  const [done, setDone] = useState(0);
  useEffect(() => {
    if (!working) {
      setDone(0);
      return;
    }
    const t = setInterval(() => setDone((d) => Math.min(d + 1, items.length - 1)), 2600);
    return () => clearInterval(t);
  }, [working, items.length]);
  return (
    <div className="bento-dark flex flex-col justify-between rounded-2xl p-6 text-white">
      <div>
        <p className="flex items-center gap-2 text-[15px] font-bold">
          {working ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4 text-[#C8E967]" />}
          {working ? "Making your result — usually 20 to 60 seconds" : "What you get"}
        </p>
        <ul className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {items.map((s, i) => (
            <li key={s} className={cn("flex items-start gap-2 text-sm leading-snug", working && i > done && "text-white/40")}>
              {working && i === done ? (
                <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-white/70" />
              ) : (
                <Check className={cn("mt-0.5 h-4 w-4 shrink-0", working && i > done ? "text-white/25" : "text-[#C8E967]")} />
              )}
              {s}
            </li>
          ))}
        </ul>
      </div>
      {sample && (
        <div className="mt-6 rounded-xl border border-white/10 bg-white/5 p-3">
          <div className="flex items-start gap-3">
            <div className="flex shrink-0 -space-x-1 pt-1" aria-hidden>
              {dots.map((c) => (
                <span key={c} className="h-6 w-6 rounded-full border-2 border-white/30" style={{ backgroundColor: c }} />
              ))}
            </div>
            <div className="w-px self-stretch bg-white/10" aria-hidden />
            <div className="min-w-0 flex-1 space-y-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-white/50">Heading · {fonts.heading.name}</p>
                <p className="mt-0.5 text-[15px] font-bold leading-snug text-white" style={{ fontFamily: fonts.heading.css }}>
                  {SAMPLE_FONTS.heading.text}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-white/50">Body · {fonts.body.name}</p>
                <p className="mt-0.5 text-[13px] leading-snug text-white/80" style={{ fontFamily: fonts.body.css }}>
                  {SAMPLE_FONTS.body.text}
                </p>
              </div>
            </div>
          </div>
          <p className="mt-2.5 text-xs text-white/60">
            {sampleStyle?.caption ? sampleStyle.caption : <>Sample output preview — <span className="font-semibold text-white/80">palette + font pairing</span></>}
          </p>
        </div>
      )}
    </div>
  );
}
