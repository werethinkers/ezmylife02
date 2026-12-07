/*
 * Shimmer Button, from 21st.dev (Magic UI): https://21st.dev/@dillionverma/components/shimmer-button
 * Ink background with a sun-coloured spark by default; needs the `shimmer-slide` and `spin-around`
 * animations in tailwind.config.ts. `asChild`-free: wrap a Link inside, or use `ShimmerLink`.
 */
import { forwardRef, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from "react";
import { Link, type LinkProps } from "react-router-dom";
import { cn } from "@/lib/utils";

type ShimmerStyle = { shimmerColor?: string; shimmerSize?: string; borderRadius?: string; shimmerDuration?: string; background?: string };

const vars = ({ shimmerColor = "hsl(var(--sun))", shimmerSize = "0.08em", shimmerDuration = "3s", borderRadius = "999px", background = "hsl(var(--ink))" }: ShimmerStyle) =>
  ({ "--spread": "90deg", "--shimmer-color": shimmerColor, "--radius": borderRadius, "--speed": shimmerDuration, "--cut": shimmerSize, "--bg": background }) as CSSProperties;

const shell =
  "group relative z-0 inline-flex cursor-pointer items-center justify-center gap-2 overflow-hidden whitespace-nowrap border-2 border-ink px-6 py-3 font-bold text-cream [background:var(--bg)] [border-radius:var(--radius)] transform-gpu transition-transform duration-300 ease-in-out hover:-translate-y-0.5 active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

function Inner({ children }: { children: ReactNode }) {
  return (
    <>
      <span className="absolute inset-0 -z-30 overflow-visible blur-[2px] [container-type:size]" aria-hidden>
        <span className="absolute inset-0 h-[100cqh] animate-shimmer-slide [aspect-ratio:1] [border-radius:0] [mask:none] motion-reduce:animate-none">
          <span className="absolute -inset-full w-auto rotate-0 animate-spin-around [background:conic-gradient(from_calc(270deg-(var(--spread)*0.5)),transparent_0,var(--shimmer-color)_var(--spread),transparent_var(--spread))] [translate:0_0] motion-reduce:animate-none" />
        </span>
      </span>
      {children}
      <span aria-hidden className="absolute inset-0 size-full rounded-[inherit] shadow-[inset_0_-8px_10px_#ffffff1f] transition-all duration-300 group-hover:shadow-[inset_0_-6px_10px_#ffffff3f] group-active:shadow-[inset_0_-10px_10px_#ffffff3f]" />
      <span aria-hidden className="absolute -z-20 [background:var(--bg)] [border-radius:var(--radius)] [inset:var(--cut)]" />
    </>
  );
}

export interface ShimmerButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, ShimmerStyle {}

export const ShimmerButton = forwardRef<HTMLButtonElement, ShimmerButtonProps>(
  ({ shimmerColor, shimmerSize, shimmerDuration, borderRadius, background, className, children, style, ...props }, ref) => (
    <button ref={ref} style={{ ...vars({ shimmerColor, shimmerSize, shimmerDuration, borderRadius, background }), ...style }} className={cn(shell, className)} {...props}>
      <Inner>{children}</Inner>
    </button>
  ),
);
ShimmerButton.displayName = "ShimmerButton";

/** The same button as a router link. */
export function ShimmerLink({ shimmerColor, shimmerSize, shimmerDuration, borderRadius, background, className, children, style, ...props }: LinkProps & ShimmerStyle) {
  return (
    <Link style={{ ...vars({ shimmerColor, shimmerSize, shimmerDuration, borderRadius, background }), ...style }} className={cn(shell, className)} {...props}>
      <Inner>{children}</Inner>
    </Link>
  );
}
