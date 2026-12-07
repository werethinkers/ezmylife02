import { createRef, useEffect, useMemo, useRef, useState, type FormEvent, type RefObject } from "react";
import { useNavigate } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, CornerDownLeft, Sparkles } from "lucide-react";
import type { CatalogTool } from "@/hooks/useToolsCatalog";
import { usePricingMap } from "@/hooks/usePricingMap";
import { useQuickLook } from "@/components/store/QuickLook";
import { resolveToolMedia } from "@/lib/toolMedia";
import { LogoMark } from "@/components/brand/Logo";
import { AnimatedBeam } from "@/components/ui/fx/animated-beam";
import { OrbitingCircles } from "@/components/ui/fx/orbiting-circles";
import { DotPattern } from "@/components/ui/fx/dot-pattern";
import { GlowingEffect } from "@/components/ui/fx/glowing-effect";
import { cn } from "@/lib/utils";
import { creditsLabel } from "../styles";
import { EXAMPLE_PROBLEMS, matchProblem } from "./problemMatch";

/*
 * The home page's "problem router": the search box is the first node of a live wiring diagram.
 * Type a problem in your own words and beams of light carry it through the EZ hub to the apps that
 * solve it, re-routing on every key press. While nobody types, it routes example problems by itself.
 *
 * Built from 21st.dev pieces: Animated Beam and Orbiting Circles (Magic UI), Glowing Effect
 * (Aceternity UI), Dot Pattern (Magic UI). Matching runs in the browser (problemMatch.ts): no AI call.
 */

const initials = (name: string) =>
  name.replace(/[^A-Za-z0-9 ]/g, " ").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "EZ";

function AppIcon({ tool, className }: { tool: CatalogTool; className?: string }) {
  const media = useMemo(() => resolveToolMedia(tool.id, tool.category, tool), [tool]);
  const [failed, setFailed] = useState(false);
  return (
    <span className={cn("flex shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-ink bg-sun font-display text-xs font-bold text-ink", className)}>
      {media.iconUrl && !failed ? (
        <img src={media.iconUrl} alt="" loading="lazy" onError={() => setFailed(true)} className="h-full w-full bg-white object-cover" />
      ) : (
        initials(tool.name)
      )}
    </span>
  );
}

/** Types an example problem out letter by letter, holds it, then moves to the next. */
function useTypedExamples(paused: boolean) {
  const still = useReducedMotion();
  const [idx, setIdx] = useState(0);
  const [shown, setShown] = useState(still ? EXAMPLE_PROBLEMS[0] : "");
  useEffect(() => {
    if (paused) return;
    const full = EXAMPLE_PROBLEMS[idx];
    if (still) {
      setShown(full);
      const t = window.setTimeout(() => setIdx((i) => (i + 1) % EXAMPLE_PROBLEMS.length), 3600);
      return () => window.clearTimeout(t);
    }
    if (shown.length < full.length) {
      const t = window.setTimeout(() => setShown(full.slice(0, shown.length + 1)), 45);
      return () => window.clearTimeout(t);
    }
    const t = window.setTimeout(() => {
      setShown("");
      setIdx((i) => (i + 1) % EXAMPLE_PROBLEMS.length);
    }, 2600);
    return () => window.clearTimeout(t);
  }, [paused, idx, shown, still]);
  return { example: EXAMPLE_PROBLEMS[idx], typed: shown };
}

export function ProblemRouter({ tools, loading }: { tools: CatalogTool[]; loading?: boolean }) {
  const navigate = useNavigate();
  const { openQuickLook } = useQuickLook();
  const { costOf } = usePricingMap();
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  const typing = text.trim().length > 0;
  const { example, typed } = useTypedExamples(typing || focused);

  const problem = typing ? text : example;
  const matches = useMemo(() => matchProblem(problem, tools, 3), [problem, tools]);
  // A few apps circle the hub: the first apps of the catalogue that have an icon.
  const orbit = useMemo(() => tools.filter((t) => resolveToolMedia(t.id, t.category, t).iconUrl).slice(0, 6), [tools]);

  const containerRef = useRef<HTMLDivElement>(null);
  const problemRef = useRef<HTMLDivElement>(null);
  const hubRef = useRef<HTMLDivElement>(null);
  const appRefs = useMemo<RefObject<HTMLButtonElement>[]>(() => [createRef(), createRef(), createRef()], []);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const q = (typing ? text : example).trim();
    if (q) navigate(`/ai-apps?q=${encodeURIComponent(q)}`);
  };

  return (
    <div className="relative rounded-[28px] border-2 border-ink bg-card p-2 shadow-block-lg">
      <GlowingEffect />
      <div ref={containerRef} className="relative overflow-hidden rounded-[22px] bg-cream/60 px-4 py-6 sm:px-6 sm:py-8">
        <DotPattern width={18} height={18} className="fill-ink/20 [mask-image:radial-gradient(420px_circle_at_center,white,transparent)]" />

        <div className="relative grid items-center gap-8 md:grid-cols-[minmax(0,1.15fr)_auto_minmax(0,1fr)] md:gap-6">
          {/* 1. The problem: a search box that is also the first node of the diagram */}
          <div ref={problemRef} className="relative z-10 min-w-0">
            <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-ink/60">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-pink opacity-75 motion-reduce:animate-none" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-pink" />
              </span>
              Your problem
            </p>
            <form onSubmit={submit} role="search" className="rounded-2xl border-2 border-ink bg-card p-3 shadow-block-sm focus-within:ring-2 focus-within:ring-ring">
              <label htmlFor="problem-input" className="sr-only">
                Type your problem in your own words
              </label>
              <div className="relative">
                <textarea
                  id="problem-input"
                  rows={2}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onFocus={() => setFocused(true)}
                  onBlur={() => setFocused(false)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) submit(e);
                  }}
                  className="peer block w-full resize-none bg-transparent font-display text-base font-semibold leading-snug text-ink placeholder:text-transparent focus:outline-none sm:text-lg"
                  placeholder="Type your problem"
                />
                {!typing && (
                  <span aria-hidden className="pointer-events-none absolute inset-0 font-display text-base font-semibold leading-snug text-ink/45 sm:text-lg">
                    {focused ? "Type it in your own words…" : typed}
                    {!focused && <span className="ml-0.5 inline-block h-[1.1em] w-[2px] translate-y-[3px] animate-pulse bg-pink motion-reduce:animate-none" />}
                  </span>
                )}
              </div>
              <div className="mt-2 flex items-center justify-between gap-2 border-t-2 border-dashed border-ink/15 pt-2">
                <span className="text-[11px] font-medium text-muted-foreground">English or Hinglish, both work</span>
                <button type="submit" className="inline-flex items-center gap-1 rounded-lg border-2 border-ink bg-ink px-2.5 py-1 text-xs font-bold text-cream transition hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  All matches <CornerDownLeft className="h-3 w-3" aria-hidden />
                </button>
              </div>
            </form>
          </div>

          {/* 2. The hub, with a few apps in orbit */}
          <div className="relative mx-auto flex h-[150px] w-[150px] items-center justify-center">
            <OrbitingCircles radius={64} duration={26} path>
              {null}
            </OrbitingCircles>
            {orbit.map((t, i) => (
              <OrbitingCircles key={t.id} radius={64} duration={26} delay={(26 / orbit.length) * i} path={false} className="size-7">
                <AppIcon tool={t} className="size-7 rounded-lg border-[1.5px]" />
              </OrbitingCircles>
            ))}
            <div ref={hubRef} className="relative z-10 flex h-16 w-16 items-center justify-center rounded-full border-2 border-ink bg-card shadow-block-sm">
              <LogoMark className="h-11 w-11" />
            </div>
          </div>

          {/* 3. Where it goes: the apps that solve it */}
          <div className="relative z-10 min-w-0">
            <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-ink/60">
              <Sparkles className="h-3.5 w-3.5 text-pink" aria-hidden /> {typing ? "Routed to" : "For example"}
            </p>
            <ul className="grid min-w-0 gap-2.5" aria-live="polite">
              {[0, 1, 2].map((i) => {
                const t = matches[i];
                return (
                  <li key={i} className="min-w-0">
                      {t ? (
                        <motion.button
                          key={t.id}
                          ref={appRefs[i]}
                          type="button"
                          onClick={() => openQuickLook(t.id)}
                          initial={{ opacity: 0, x: 12 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ duration: 0.25, delay: i * 0.06 }}
                          className="group flex w-full items-center gap-3 rounded-2xl border-2 border-ink bg-card p-2.5 text-left shadow-block-sm transition hover:-translate-y-0.5 hover:bg-sun/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <AppIcon tool={t} className="size-10" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[15px] font-bold leading-tight">{t.name}</span>
                            <span className="block text-xs text-muted-foreground">{costOf(t.id) > 0 ? `${creditsLabel(costOf(t.id))} a result` : "Free"}</span>
                          </span>
                          <ArrowRight className="h-4 w-4 shrink-0 transition group-hover:translate-x-0.5" aria-hidden />
                        </motion.button>
                      ) : (
                        <motion.div
                          key={`empty-${i}`}
                          ref={appRefs[i] as unknown as RefObject<HTMLDivElement>}
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          className="flex h-[64px] items-center gap-3 rounded-2xl border-2 border-dashed border-ink/25 p-2.5 text-sm text-muted-foreground"
                        >
                          {i === 0 && !loading && typing ? "No exact match yet. Press Enter to search every app." : loading && i === 0 ? "Loading apps…" : ""}
                        </motion.div>
                      )}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        {/* The light: problem → hub → each app */}
        <AnimatedBeam key={`p-${problem}`} containerRef={containerRef} fromRef={problemRef} toRef={hubRef} duration={2.6} />
        {matches.map((t, i) => (
          <AnimatedBeam
            key={`${t.id}-${i}`}
            containerRef={containerRef}
            fromRef={hubRef}
            toRef={appRefs[i] as unknown as RefObject<HTMLElement>}
            curvature={(1 - i) * 30}
            delay={0.3 + i * 0.15}
            duration={2.6}
            gradientStartColor="hsl(var(--pink))"
            gradientStopColor="hsl(var(--teal))"
          />
        ))}
      </div>
    </div>
  );
}
