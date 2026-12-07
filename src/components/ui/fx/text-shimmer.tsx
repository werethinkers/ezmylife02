/*
 * Text Shimmer, from 21st.dev (Motion Primitives): https://21st.dev/@ibelick/components/text-shimmer
 * Base colour is quiet ink, the sweep is pink by default. The motion component is made once per tag
 * (the original made it on every render).
 */
import { useMemo, type CSSProperties, type ElementType } from "react";
import type React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyMotion = React.ComponentType<any>;
const cache = new Map<ElementType, AnyMotion>();
const motionFor = (tag: ElementType): AnyMotion => {
  if (!cache.has(tag)) cache.set(tag, motion.create(tag as never) as AnyMotion);
  return cache.get(tag)!;
};

export function TextShimmer({ children, as = "p", className, duration = 2.4, spread = 2 }: { children: string; as?: ElementType; className?: string; duration?: number; spread?: number }) {
  const still = useReducedMotion();
  const M = motionFor(as);
  const dynamicSpread = useMemo(() => children.length * spread, [children, spread]);
  return (
    <M
      className={cn(
        "relative inline-block bg-[length:250%_100%,auto] bg-clip-text text-transparent",
        "[--base-color:hsl(var(--ink)/0.6)] [--base-gradient-color:hsl(var(--pink))]",
        "[--bg:linear-gradient(90deg,#0000_calc(50%-var(--spread)),var(--base-gradient-color),#0000_calc(50%+var(--spread)))] [background-repeat:no-repeat,padding-box]",
        className,
      )}
      initial={{ backgroundPosition: "100% center" }}
      animate={still ? undefined : { backgroundPosition: "0% center" }}
      transition={{ repeat: Infinity, duration, ease: "linear" }}
      style={{ "--spread": `${dynamicSpread}px`, backgroundImage: "var(--bg), linear-gradient(var(--base-color), var(--base-color))" } as CSSProperties}
    >
      {children}
    </M>
  );
}
