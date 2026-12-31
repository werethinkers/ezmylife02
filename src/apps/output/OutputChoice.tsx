import { FileText, MessageCircle, Monitor, FileType2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { FORMAT_TEXT, formatsFor, useOutputChoice } from "./choice";
import type { OutputFormat } from "./types";

const ICON: Record<OutputFormat, typeof FileText> = {
  text: Monitor,
  pdf: FileText,
  word: FileType2,
  whatsapp: MessageCircle,
};

/**
 * "How do you want your result?" — shown beside an app's run button.
 * Every format is made anyway; this picks the one that opens first. Remembered per app.
 */
export function OutputChoice({
  toolId,
  className,
  compact,
}: {
  toolId: string;
  className?: string;
  compact?: boolean;
  /** Kept for callers that still pass it; there is one look now. */
  tone?: "block" | "soft";
}) {
  const formats = formatsFor(toolId);
  const [choice, setChoice] = useOutputChoice(toolId);
  if (formats.length < 2) return null;
  return (
    <fieldset className={cn("min-w-0", className)}>
      <legend className={"mb-2 text-xs font-semibold"}>Open first as</legend>
      <div className={cn("grid gap-2", "grid-cols-2")} role="radiogroup" aria-label="Open first as">
        {formats.map((f) => {
          const Icon = ICON[f];
          const on = f === choice;
          return (
            <button
              key={f}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setChoice(f)}
              className={cn(
                "flex min-w-0 items-start gap-2 rounded-xl px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                // The chosen card is solid lime in light and dark mode alike, so its text is always black.
                on ? "bg-limePill text-black ring-1 ring-black/15" : "border border-black/10 bg-cream hover:border-black/30 dark:border-white/15 dark:bg-black/30 dark:hover:border-white/40",
              )}
            >
              <Icon className={"mt-0.5 h-4 w-4 shrink-0"} aria-hidden />
              <span className="min-w-0">
                <span className={"block text-[13px] font-bold leading-tight"}>{FORMAT_TEXT[f].label}</span>
                {!compact && <span className={cn("block text-[11px] leading-snug", on ? "text-black/75" : "text-muted-foreground")}>{FORMAT_TEXT[f].line}</span>}
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-1.5 text-[11px] text-muted-foreground">All 4 formats are included — pick which view opens first.</p>
    </fieldset>
  );
}
