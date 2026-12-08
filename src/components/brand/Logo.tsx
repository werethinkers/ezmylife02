import { useId } from "react";
import { cn } from "@/lib/utils";

/**
 * The ezyourlife mark: an "e" whose crossbar runs on into an arrow, on an ember tile.
 * It reads as the tagline, think it → done. Same drawing as /favicon.svg.
 */
export function LogoMark({ className, mono = false }: { className?: string; /** One-colour version (inherits currentColor). */ mono?: boolean }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={cn("h-9 w-9 shrink-0", className)}>
      {!mono && (
        <defs>
          <linearGradient id={`ez-tile-${id}`} x1="0" y1="0" x2="0.4" y2="1">
            <stop offset="0" stopColor="#FF8F55" />
            <stop offset="1" stopColor="#F2541B" />
          </linearGradient>
        </defs>
      )}
      <rect x="2" y="2" width="60" height="60" rx="18" fill={mono ? "currentColor" : `url(#ez-tile-${id})`} />
      <g fill="none" stroke={mono ? "hsl(var(--background))" : "#fff"} strokeWidth="5.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M15.5 32H50.5M44.5 26L50.5 32L44.5 38" />
        <path d="M37.5 32A11 11 0 1 0 34.3 39.8" />
      </g>
    </svg>
  );
}

/** The ezyourlife logo: the mark, the name in lower case, and (unless compact) "Think it → done". */
export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 text-foreground", className)}>
      <LogoMark className={compact ? "h-7 w-7" : "h-8 w-8"} />
      <span className="flex flex-col leading-none">
        <span className="font-['Space_Grotesk',sans-serif] text-[19px] font-semibold tracking-[-0.045em]">ezyourlife</span>
        {!compact && <span className="mt-1 text-[10px] font-medium tracking-[0.02em] text-muted-foreground">Think it → done</span>}
      </span>
    </span>
  );
}
