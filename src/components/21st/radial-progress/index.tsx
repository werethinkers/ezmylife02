// Adapted from 21st.dev: Radial Progress — https://21st.dev/@infiniterraetincelle/components/radial-progress
// Source code by its author on 21st.dev; imports and Tailwind classes adjusted for this app.
/**
 * PrequelUI Animate — MIT — https://prequeluianimate.terravidhal.me
 */

import * as React from "react";
import {
  animate,
  motion,
  useInView,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
} from "motion/react";

type ClassValue = string | number | null | false | undefined;

function cn(...inputs: ClassValue[]): string {
  return inputs.filter(Boolean).join(" ");
}

const subscribe = () => () => {};

function useHydratedReducedMotion() {
  const reduce = useReducedMotion() ?? false;
  const mounted = React.useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  return mounted ? reduce : false;
}

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? React.useLayoutEffect : React.useEffect;

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export type RadialProgressProps = React.ComponentProps<"div"> & {
  /** Current value between 0 and 100. */
  value: number;
  /** Outer diameter of the ring, in pixels. @default 180 */
  size?: number;
  /** Ring thickness, in pixels. @default 12 */
  strokeWidth?: number;
  /** Value the counter starts from. @default 0 */
  from?: number;
  /** Caption below the number. @default "complete" */
  label?: string;
  /** Show the caption. @default true */
  showLabel?: boolean;
  /** Draw tick marks around the ring. @default true */
  showTicks?: boolean;
  /** Number of tick marks. @default 48 */
  ticks?: number;
  /** Start the arc and counter only once visible. @default true */
  inView?: boolean;
  /** Arc colour, any CSS colour including currentColor. @default "currentColor" */
  color?: string;
  /** Track colour. @default "currentColor" */
  trackColor?: string;
  /** Accessible name announced for the progress bar. @default "Progress" */
  ariaLabel?: string;
  /** Counting duration in seconds. @default 1.4 */
  duration?: number;
};

/**
 * A circular progress ring with a gradient arc, optional tick marks and a
 * spring-free count-up number in the centre. The marker and number animate
 * once when the ring enters the viewport.
 *
 * @requires react, motion/react
 */
export function RadialProgress({
  value,
  size = 180,
  strokeWidth = 12,
  from = 0,
  label = "complete",
  showLabel = true,
  showTicks = true,
  ticks = 48,
  inView = true,
  color = "currentColor",
  trackColor = "currentColor",
  ariaLabel = "Progress",
  duration = 1.4,
  className,
  style,
  ...props
}: RadialProgressProps) {
  const ref = React.useRef<HTMLDivElement>(null);
  const numberRef = React.useRef<HTMLSpanElement>(null);
  const visible = useInView(ref, { margin: "0px 0px -10% 0px" });
  const seen = inView ? visible : true;
  const reduce = useHydratedReducedMotion();
  const id = React.useId().replace(/[^a-zA-Z0-9-]/g, "");
  const safe = clamp(value, 0, 100);
  const start = clamp(from, 0, 100);
  const radius = Math.max(1, (size - strokeWidth) / 2);
  const center = size / 2;
  const tickCount = Math.max(4, Math.round(ticks));
  const animatedValue = useMotionValue(start);

  useMotionValueEvent(animatedValue, "change", (latest) => {
    const node = numberRef.current;
    if (node) node.textContent = String(Math.round(latest));
  });

  useIsomorphicLayoutEffect(() => {
    const node = numberRef.current;
    if (node) node.textContent = String(Math.round(start));
  }, [start]);

  React.useEffect(() => {
    if (!seen) {
      animatedValue.jump(start);
      return;
    }
    if (reduce) {
      animatedValue.jump(safe);
      return;
    }
    const controls = animate(animatedValue, safe, {
      duration: Math.max(0.2, duration),
      ease: [0.22, 1, 0.36, 1],
    });
    return () => controls.stop();
  }, [animatedValue, duration, reduce, safe, seen, start]);

  return (
    <div
      ref={ref}
      data-slot="radial-progress"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(safe)}
      aria-valuetext={`${Math.round(safe)}%`}
      aria-label={ariaLabel}
      className={cn("relative inline-flex items-center justify-center", className)}
      style={{ width: size, height: size, ...style }}
      {...props}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`radial-${id}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={color} stopOpacity="0.45" />
            <stop offset="100%" stopColor={color} stopOpacity="1" />
          </linearGradient>
        </defs>
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeOpacity="0.12"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
        />
        <motion.circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={`url(#radial-${id})`}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: seen ? safe / 100 : 0 }}
          transition={
            reduce
              ? { duration: 0 }
              : {
                  type: "spring",
                  stiffness: 85,
                  damping: 20,
                  mass: 0.9,
                }
          }
        />
        {showTicks
          ? Array.from({ length: tickCount }, (_, index) => {
              const angle = (index / tickCount) * 360;
              const major = index % 6 === 0;
              const active = (index / tickCount) * 100 <= safe;
              const inner = radius + strokeWidth / 2 + 4;
              const outer = inner + (major ? 6 : 3);
              return (
                <line
                  key={index}
                  x1={center}
                  y1={center - inner}
                  x2={center}
                  y2={center - outer}
                  stroke={color}
                  strokeOpacity={active ? 0.55 : 0.12}
                  strokeWidth={major ? 1.5 : 1}
                  strokeLinecap="round"
                  transform={`rotate(${angle} ${center} ${center})`}
                />
              );
            })
          : null}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-center">
        <span
          ref={numberRef}
          className="font-semibold leading-none tracking-[-0.05em] tabular-nums"
          style={{ fontSize: Math.max(24, Math.round(size * 0.26)) }}
        />
        {showLabel ? (
          <span className="text-sm leading-4 text-muted-foreground">{label}</span>
        ) : null}
      </div>
    </div>
  );
}

export default RadialProgress;
