import { cn } from "@/lib/utils";

/** Concentric sun-and-pink circular brand mark for EZYOURLIFE. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 100 100"
      aria-hidden="true"
      className={cn("h-9 w-9 shrink-0", className)}
    >
      <circle cx="50" cy="50" r="44" fill="#FFC200" stroke="#111111" strokeWidth="4.5" />
      <circle cx="50" cy="50" r="19.5" fill="#FF7AEF" stroke="#111111" strokeWidth="4.5" />
    </svg>
  );
}

/** The EZYOURLIFE logo: concentric sun/pink mark, bold name, and "THINK IT → DONE" tagline. */
export function Logo({ className, compact = false, mark = true }: { className?: string; compact?: boolean; /** The round mark before the name (the modern pages show the name alone). */ mark?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 text-foreground", className)}>
      {mark && <LogoMark className={compact ? "h-7 w-7" : "h-9 w-9"} />}
      <span className="flex flex-col leading-none">
        <span className="font-display text-[17px] font-extrabold tracking-tight">EZYOURLIFE</span>
        {!compact && (
          <span className="mt-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            THINK IT <span className="text-[hsl(var(--ember-ink,0_0%_40%))]">→</span> DONE
          </span>
        )}
      </span>
    </span>
  );
}
