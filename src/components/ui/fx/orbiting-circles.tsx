/*
 * Orbiting Circles, from 21st.dev (Magic UI): https://21st.dev/@dillionverma/components/orbiting-circles
 * Needs the `orbit` animation in tailwind.config.ts. Path ring drawn in ink.
 */
import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface OrbitingCirclesProps {
  className?: string;
  children?: ReactNode;
  reverse?: boolean;
  duration?: number;
  delay?: number;
  radius?: number;
  path?: boolean;
}

export function OrbitingCircles({ className, children, reverse, duration = 20, delay = 10, radius = 50, path = true }: OrbitingCirclesProps) {
  return (
    <>
      {path && (
        <svg xmlns="http://www.w3.org/2000/svg" version="1.1" className="pointer-events-none absolute inset-0 size-full" aria-hidden>
          <circle className="stroke-current stroke-1 opacity-20" strokeDasharray="4 6" cx="50%" cy="50%" r={radius} fill="none" />
        </svg>
      )}
      <div
        style={{ "--duration": duration, "--radius": radius, "--delay": -delay } as CSSProperties}
        className={cn(
          "absolute flex transform-gpu animate-orbit items-center justify-center rounded-full [animation-delay:calc(var(--delay)*1000ms)] motion-reduce:animate-none",
          reverse && "[animation-direction:reverse]",
          className,
        )}
      >
        {children}
      </div>
    </>
  );
}
