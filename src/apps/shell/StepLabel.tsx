import type { ReactNode } from "react";
import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

/** The heading of a part of an app screen. From step 3 on it is a result, marked with the live dot (the page's bar counts the steps). */
export function StepLabel({ n, children, className }: { n: number; children: ReactNode; className?: string }) {
  const result = n >= 3;
  return (
    <p className={cn("mb-4 flex items-center gap-2 font-bold", result ? "text-xs uppercase tracking-wider" : "text-sm", className)}>
      {result && <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" aria-hidden />}
      {children}
    </p>
  );
}

/** The empty result area every app shows before its first run. */
export function ResultPlaceholder({ title = "Your result appears here", children, className }: { title?: string; children?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-h-[280px] flex-col items-center justify-center rounded-3xl border border-dashed border-black/20 bg-white/60 p-8 dark:border-white/20 dark:bg-white/5 text-center", className)}>
      <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-limePill text-black">
        <Sparkles className="h-6 w-6" aria-hidden />
      </span>
      <p className="mt-3 font-bold">{title}</p>
      {children && <div className="mt-1 max-w-sm text-sm text-muted-foreground">{children}</div>}
    </div>
  );
}
