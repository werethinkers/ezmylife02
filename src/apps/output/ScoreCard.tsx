import { cn } from "@/lib/utils";
import { parseScore, scoreBand } from "./score";

/** Fill for a score as a share of its maximum. lime, sun and coral stay light in both themes, so text on them is always ink. */
const fillFor = (ratio: number) => (ratio >= 0.8 ? "bg-lime" : ratio >= 0.6 ? "bg-sun" : "bg-coral");

/**
 * The result's score out of 100 as a badge, with its sub-scores as bars, shown above the result.
 * Renders nothing for apps without a score (see SCORE_APPS) or a result that does not state one.
 */
export function ScoreCard({ toolId, text, className }: { toolId: string; text: string; className?: string }) {
  const score = parseScore(toolId, text);
  if (!score) return null;
  const { label, note, total, parts } = score;
  return (
    <section aria-label={`${label}: ${total} out of 100`} className={cn("rounded-2xl border-2 border-ink bg-card p-4 shadow-block sm:p-5", className)}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className={cn("flex shrink-0 flex-col rounded-xl border-2 border-ink px-5 py-3 text-ink shadow-block-sm", fillFor(total / 100))}>
          <p className="text-xs font-bold uppercase tracking-wide">{label}</p>
          <p className="mt-1 font-display text-5xl font-bold leading-none tabular-nums">
            {total}
            <span className="text-xl font-bold"> / 100</span>
          </p>
          <p className="mt-1.5 text-sm font-bold">{scoreBand(total)}</p>
        </div>
        {parts.length > 0 && (
          <ul className="grid flex-1 gap-x-5 gap-y-2.5 sm:grid-cols-2">
            {parts.map((p) => (
              <li key={p.label}>
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="font-semibold">{p.label}</span>
                  <span className="font-bold tabular-nums">
                    {p.value} / {p.max}
                  </span>
                </div>
                <div className="mt-1 h-2.5 overflow-hidden rounded-full border-2 border-ink bg-sand" aria-hidden>
                  <div className={cn("h-full", fillFor(p.value / p.max))} style={{ width: `${Math.round((p.value / p.max) * 100)}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      {note && <p className="mt-3 text-xs text-muted-foreground">{note}</p>}
    </section>
  );
}
