import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useReducedMotion } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { HeroShot, ShotLayout } from "@/data/heroShots";
import { cn } from "@/lib/utils";

/*
 * The tall portrait preview beside the hero of a landing page (apps, studios, websites, cards). It shows an item's
 * store pictures (src/data/heroShots.ts) with the headline at the top of each one cropped away, so only the devices
 * are left. The files are not changed: it is all positioning and clipping.
 */

const PIC_W = 1080;
const PIC_H = 1920;
const CARD_RATIO = 9 / 15;
/** The first row of a picture that is safe to show: the lowest headline pixel is on row 515, the highest device on row 541. */
const CLEAN_TOP = 524;
/** The picture fades in from CLEAN_TOP to here, still above every device, so it melts into the band above it. */
const FADE_END = 540;
/** Rows of plain background stretched to fill the card where the picture has nothing left to show. */
const EDGE = 2;
/** The bands are blurred (stretching shows the picture's compression as faint stripes) and run past the card and under the picture by this many px, so the blur has no visible edge. */
const SPILL = 32;

/** The part of the picture that fills the card, in picture pixels. Its height follows from the card's shape. */
const FRAME: Record<ShotLayout, { x: number; y: number; w: number }> = {
  phone: { x: 119, y: 492, w: 842 },
  pair: { x: 0, y: 217, w: 1080 },
  laptop: { x: 352, y: 656, w: 700 },
};

const pct = (n: number) => `${n * 100}%`;

/** Only what is on the phone's screen, below its status bar: for a picture that is shown inside a phone frame of its own. */
const PHONE_SCREEN = { x: 278, y: 624, w: 524 };

/** One picture with its headline cropped away, filling a card of the given shape (width / height). */
export function CroppedShot({ src, layout, alt, ratio = CARD_RATIO, screenOnly, onLoad, onError }: { src: string; layout: ShotLayout; alt: string; ratio?: number; screenOnly?: boolean; onLoad?: () => void; onError: () => void }) {
  const { x, y, w } = screenOnly && layout === "phone" ? PHONE_SCREEN : FRAME[layout];
  const h = w / ratio;
  const above = Math.max(0, CLEAN_TOP - y);
  const below = Math.max(0, y + h - PIC_H);
  const fade = above > 0 ? `linear-gradient(to bottom, transparent ${pct(CLEAN_TOP / PIC_H)}, black ${pct(FADE_END / PIC_H)})` : undefined;
  // A thin band of the picture's own background, starting at `row`, stretched over a gap so it runs on without a seam.
  const band = (row: number, gap: number): CSSProperties => ({
    height: `calc(${pct(gap / h)} + ${SPILL * 2}px)`,
    left: -SPILL,
    right: -SPILL,
    filter: "blur(14px)",
    backgroundImage: `url("${src}")`,
    backgroundSize: `${pct(PIC_W / w)} ${pct(PIC_H / EDGE)}`,
    backgroundPosition: `${pct(w < PIC_W ? x / (PIC_W - w) : 0)} ${pct(row / (PIC_H - EDGE))}`,
  });
  return (
    <>
      {above > 0 && <div aria-hidden className="absolute" style={{ ...band(CLEAN_TOP, above), top: -SPILL }} />}
      {below > 0 && <div aria-hidden className="absolute" style={{ ...band(PIC_H - EDGE, below), bottom: -SPILL }} />}
      <img
        src={src}
        alt={alt}
        width={PIC_W}
        height={PIC_H}
        draggable={false}
        decoding="async"
        onLoad={onLoad}
        onError={onError}
        className="absolute max-w-none select-none"
        style={{
          width: pct(PIC_W / w),
          height: pct(PIC_H / h),
          left: pct(-x / w),
          top: pct(-y / h),
          clipPath: `inset(${pct(Math.max(CLEAN_TOP, y) / PIC_H)} 0 0 0)`,
          maskImage: fade,
          WebkitMaskImage: fade,
        }}
      />
    </>
  );
}

const ARROW =
  "absolute top-1/2 z-20 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-black/55 text-white backdrop-blur-md transition hover:bg-black/80 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/showcase:opacity-100";

export function HeroShowcaseCarousel({
  shots,
  name,
  cropTopText = true,
  className,
}: {
  shots: HeroShot[];
  /** The item's name, for the picture descriptions. */
  name: string;
  /** False for plain screenshots with no headline on them: they fill the card uncropped at the top. */
  cropTopText?: boolean;
  className?: string;
}) {
  const [broken, setBroken] = useState<ReadonlySet<string>>(new Set());
  const list = shots.filter((s) => !broken.has(s.src));
  const count = list.length;
  const [{ current, last }, setPosition] = useState({ current: 0, last: 0 });
  const index = count ? current % count : 0;
  // The first picture loads alone, so it shows as early as possible; the ones beside it follow, ready for the next turn.
  const [firstReady, setFirstReady] = useState(false);
  const opened = useRef(new Set<string>());
  const [held, setHeld] = useState({ hover: false, touch: false, focus: false });
  const paused = held.hover || held.touch || held.focus;
  const reducedMotion = useReducedMotion();
  const touch = useRef<{ x: number; y: number } | null>(null);

  const go = (next: number) => setPosition({ current: ((next % count) + count) % count, last: index });

  useEffect(() => {
    if (count < 2 || paused || reducedMotion) return;
    const t = setTimeout(() => setPosition({ current: (index + 1) % count, last: index }), 4500);
    return () => clearTimeout(t);
  }, [count, index, paused, reducedMotion]);

  if (!count) return null;
  const many = count > 1;

  return (
    <div
      role="group"
      aria-roledescription={many ? "carousel" : undefined}
      aria-label={`${name}: preview`}
      tabIndex={many ? 0 : undefined}
      onKeyDown={(e) => {
        if (!many || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
        e.preventDefault();
        go(index + (e.key === "ArrowRight" ? 1 : -1));
      }}
      onPointerEnter={(e) => e.pointerType === "mouse" && setHeld((h) => ({ ...h, hover: true }))}
      onPointerLeave={() => setHeld((h) => ({ ...h, hover: false }))}
      // Only keyboard focus holds it: a tapped arrow keeps focus on a phone, which would stop the slides for good.
      onFocus={(e) => e.target.matches(":focus-visible") && setHeld((h) => ({ ...h, focus: true }))}
      onBlur={() => setHeld((h) => ({ ...h, focus: false }))}
      onTouchStart={(e) => {
        touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        setHeld((h) => ({ ...h, touch: true }));
      }}
      onTouchEnd={(e) => {
        const from = touch.current;
        touch.current = null;
        setHeld((h) => ({ ...h, touch: false }));
        if (!many || !from) return;
        const dx = e.changedTouches[0].clientX - from.x;
        const dy = e.changedTouches[0].clientY - from.y;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) go(index + (dx < 0 ? 1 : -1));
      }}
      onTouchCancel={() => {
        touch.current = null;
        setHeld((h) => ({ ...h, touch: false }));
      }}
      className={cn(
        "group/showcase relative mx-auto aspect-[9/15] w-full max-w-[360px] touch-pan-y overflow-hidden rounded-[28px] border border-black/10 bg-[#111111] shadow-[0_24px_60px_rgba(0,0,0,0.22)] dark:border-white/15 xl:max-w-[400px]",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        className,
      )}
    >
      {list.map((s, i) => {
        const on = i === index;
        const beside = firstReady && (i === (index + 1) % count || i === (index - 1 + count) % count);
        if (on || beside) opened.current.add(s.src);
        if (!opened.current.has(s.src)) return null;
        const alt = `${name}: preview ${i + 1} of ${count}`;
        const fail = () => setBroken((b) => new Set(b).add(s.src));
        return (
          <div
            key={s.src}
            aria-hidden={!on}
            // The new picture fades in over the one before it, which stays solid underneath, so the card never dips to black.
            className={cn("absolute inset-0 overflow-hidden", on ? "z-10 duration-500 animate-in fade-in" : i === last ? "z-0" : "z-0 opacity-0")}
          >
            {cropTopText ? (
              <CroppedShot src={s.src} layout={s.layout} alt={alt} onLoad={() => setFirstReady(true)} onError={fail} />
            ) : (
              <img src={s.src} alt={alt} draggable={false} decoding="async" onLoad={() => setFirstReady(true)} onError={fail} className="h-full w-full select-none object-cover object-top" />
            )}
          </div>
        );
      })}

      {many && (
        <>
          <button type="button" aria-label="Previous picture" onClick={() => go(index - 1)} className={cn(ARROW, "left-2.5")}>
            <ChevronLeft className="h-5 w-5" aria-hidden />
          </button>
          <button type="button" aria-label="Next picture" onClick={() => go(index + 1)} className={cn(ARROW, "right-2.5")}>
            <ChevronRight className="h-5 w-5" aria-hidden />
          </button>
          <div className="absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center rounded-full border border-white/15 bg-black/55 px-2 py-1.5 backdrop-blur-md">
            {list.map((s, i) => (
              <button
                key={s.src}
                type="button"
                aria-label={`Show picture ${i + 1}`}
                aria-current={i === index}
                onClick={() => i !== index && go(i)}
                className="-my-1.5 flex h-7 min-w-6 items-center justify-center px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <span className={cn("block h-1.5 rounded-full transition-all duration-300", i === index ? "w-5 bg-[#FFD426]" : "w-1.5 bg-white/60 hover:bg-white")} />
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
