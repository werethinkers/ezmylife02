import { ArrowLeftRight, X } from "lucide-react";
import { cn } from "@/lib/utils";

/** A quiet note at the top of a form that another app filled in ("Use in…"), with what is still to add. */
export function HandoffBanner({ fromName, stillNeeded, onDismiss, className }: { fromName: string; stillNeeded?: string; onDismiss: () => void; className?: string }) {
  return (
    <div role="status" className={cn("flex items-start gap-2 rounded-xl border-2 border-ink bg-lime px-3 py-2 text-sm text-ink", className)}>
      <ArrowLeftRight className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <p className="min-w-0 flex-1">
        <span className="font-bold">Loaded from {fromName}.</span>
        {stillNeeded ? <> Still to add: {stillNeeded}.</> : " Check the details, then run it."}
      </p>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss"
        className="-my-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-ink hover:bg-ink/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}
