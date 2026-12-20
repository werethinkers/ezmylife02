/*
 * Glowing Effect, from 21st.dev (Aceternity UI): https://21st.dev/@manuarora700/components/glowing-effect
 * Changes: brand colours (pink, sun, teal, sky) in the glow, `animate` from framer-motion (already in
 * the app), and off for touch screens and reduced motion. Use on a handful of big cards only: each one
 * listens to the pointer.
 */
import { memo, useCallback, useEffect, useRef, type CSSProperties } from "react";
import { animate } from "framer-motion";
import { cn } from "@/lib/utils";

interface GlowingEffectProps {
  blur?: number;
  inactiveZone?: number;
  proximity?: number;
  spread?: number;
  glow?: boolean;
  className?: string;
  disabled?: boolean;
  movementDuration?: number;
  borderWidth?: number;
}

const GRADIENT = `radial-gradient(circle, hsl(var(--pink)) 10%, transparent 20%),
  radial-gradient(circle at 40% 40%, hsl(var(--sun)) 5%, transparent 15%),
  radial-gradient(circle at 60% 60%, hsl(var(--teal)) 10%, transparent 20%),
  radial-gradient(circle at 40% 60%, hsl(var(--sky)) 10%, transparent 20%),
  repeating-conic-gradient(from 236.84deg at 50% 50%,
    hsl(var(--pink)) 0%,
    hsl(var(--sun)) calc(25% / var(--repeating-conic-gradient-times)),
    hsl(var(--teal)) calc(50% / var(--repeating-conic-gradient-times)),
    hsl(var(--sky)) calc(75% / var(--repeating-conic-gradient-times)),
    hsl(var(--pink)) calc(100% / var(--repeating-conic-gradient-times)))`;

export const GlowingEffect = memo(function GlowingEffect({
  blur = 0,
  inactiveZone = 0.01,
  proximity = 64,
  spread = 40,
  glow = true,
  className,
  movementDuration = 2,
  borderWidth = 3,
  disabled = false,
}: GlowingEffectProps) {
  const ref = useRef<HTMLDivElement>(null);
  const last = useRef({ x: 0, y: 0 });
  const frame = useRef(0);

  const handleMove = useCallback(
    (e?: { x: number; y: number }) => {
      if (!ref.current) return;
      cancelAnimationFrame(frame.current);
      frame.current = requestAnimationFrame(() => {
        const el = ref.current;
        if (!el) return;
        const { left, top, width, height } = el.getBoundingClientRect();
        const mx = e?.x ?? last.current.x;
        const my = e?.y ?? last.current.y;
        if (e) last.current = { x: mx, y: my };
        const cx = left + width * 0.5, cy = top + height * 0.5;
        if (Math.hypot(mx - cx, my - cy) < 0.5 * Math.min(width, height) * inactiveZone) {
          el.style.setProperty("--active", "0");
          return;
        }
        const active = mx > left - proximity && mx < left + width + proximity && my > top - proximity && my < top + height + proximity;
        el.style.setProperty("--active", active ? "1" : "0");
        if (!active) return;
        const cur = parseFloat(el.style.getPropertyValue("--start")) || 0;
        const target = (180 * Math.atan2(my - cy, mx - cx)) / Math.PI + 90;
        const diff = ((target - cur + 180) % 360) - 180;
        animate(cur, cur + diff, { duration: movementDuration, ease: [0.16, 1, 0.3, 1], onUpdate: (v) => el.style.setProperty("--start", String(v)) });
      });
    },
    [inactiveZone, proximity, movementDuration],
  );

  const off = disabled || (typeof window !== "undefined" && (window.matchMedia?.("(pointer: coarse)").matches || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches));

  useEffect(() => {
    if (off) return;
    const onScroll = () => handleMove();
    const onMove = (e: PointerEvent) => handleMove(e);
    window.addEventListener("scroll", onScroll, { passive: true });
    document.body.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      cancelAnimationFrame(frame.current);
      window.removeEventListener("scroll", onScroll);
      document.body.removeEventListener("pointermove", onMove);
    };
  }, [handleMove, off]);

  if (off) return null;
  return (
    <div
      ref={ref}
      aria-hidden
      style={
        {
          "--blur": `${blur}px`,
          "--spread": spread,
          "--start": "0",
          "--active": "0",
          "--glowingeffect-border-width": `${borderWidth}px`,
          "--repeating-conic-gradient-times": "5",
          "--gradient": GRADIENT,
        } as CSSProperties
      }
      className={cn("pointer-events-none absolute inset-0 rounded-[inherit] opacity-100 transition-opacity", glow && "opacity-100", blur > 0 && "blur-[var(--blur)]", className)}
    >
      <div
        className={cn(
          "glow rounded-[inherit]",
          'after:absolute after:inset-[calc(-1*var(--glowingeffect-border-width))] after:rounded-[inherit] after:content-[""]',
          "after:[border:var(--glowingeffect-border-width)_solid_transparent]",
          "after:[background:var(--gradient)] after:[background-attachment:fixed]",
          "after:opacity-[var(--active)] after:transition-opacity after:duration-300",
          "after:[mask-clip:padding-box,border-box] after:[mask-composite:intersect]",
          "after:[mask-image:linear-gradient(#0000,#0000),conic-gradient(from_calc((var(--start)-var(--spread))*1deg),#00000000_0deg,#fff,#00000000_calc(var(--spread)*2deg))]",
        )}
      />
    </div>
  );
});
