import { AlertTriangle, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * "Not made, you were not charged, try again" in the result area (batch 6, F115). Shown whenever a run returns an
 * error or an empty answer, so the customer never sees only a toast or a silent return to the empty preview.
 */
export function RunFailed({ message, onRetry, className }: { message: string; onRetry?: () => void; className?: string }) {
  return (
    <div
      role="alert"
      className={cn(
        "flex items-start gap-2.5 rounded-2xl border-[1.5px] border-red-600/60 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-400/50 dark:bg-red-950/40 dark:text-red-200",
        className,
      )}
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{message}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-red-700/40 px-3 py-1 text-xs font-semibold hover:bg-red-100 dark:border-red-300/40 dark:hover:bg-red-900/40"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Try again
          </button>
        )}
      </div>
    </div>
  );
}
