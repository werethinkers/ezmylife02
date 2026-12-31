import { Check } from "lucide-react";
import { FLOW_STEPS, type Flow } from "@/components/brand/FlowSteps";
import { cn } from "@/lib/utils";

/** The same four steps as <FlowSteps> (same words), drawn in the modern look. */
export function ModernSteps({ flow, step, className }: { flow: Flow; step: 1 | 2 | 3 | 4; className?: string }) {
  return (
    <ol aria-label="Steps" className={cn("grid grid-cols-2 gap-2 sm:grid-cols-4", className)}>
      {FLOW_STEPS[flow].map((t, i) => {
        const n = i + 1;
        const done = n < step;
        const now = n === step;
        return (
          <li
            key={t}
            aria-current={now ? "step" : undefined}
            className={cn(
              "flex min-w-0 items-center gap-2 rounded-full border px-3 py-2 text-xs font-semibold",
              now
                ? "border-transparent bg-[#111111] text-white dark:bg-limePill dark:text-black"
                : "border-black/[0.08] bg-white/80 text-black/65 dark:border-white/10 dark:bg-white/5 dark:text-white/65",
            )}
          >
            <span
              aria-hidden
              className={cn(
                "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold",
                now ? "step-pulse bg-limePill text-black dark:bg-black dark:text-limePill" : done ? "bg-limePill text-black" : "bg-black/[0.07] dark:bg-white/10",
              )}
            >
              {done ? <Check className="h-3 w-3" /> : n}
            </span>
            <span className="min-w-0">{t}</span>
          </li>
        );
      })}
    </ol>
  );
}
