import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Loader2, Maximize2, MessageSquareText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { NoteBody } from "./NoteBody";
import { ScaledSlide } from "./SlideCard";
import { readability, type DeckSlide } from "./deck";
import { THEMES, type DeckStyle, type ResolvedTheme } from "./themes";

/*
 * The "Slides" tab: 16:9 slide cards in the chosen theme, with arrows, ← / → keys, thumbnails, a speaker-notes drawer,
 * a live 3-second read check for each slide, a full-screen Present mode and the PowerPoint download.
 */

const BADGE: Record<"green" | "amber" | "red", { box: string; dot: string }> = {
  green: { box: "bg-emerald-200 text-emerald-950 border-emerald-700", dot: "bg-emerald-700" },
  amber: { box: "bg-amber-200 text-amber-950 border-amber-700", dot: "bg-amber-600" },
  red: { box: "bg-red-200 text-red-950 border-red-700", dot: "bg-red-700" },
};

const ARROW = "flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ink text-white ring-2 ring-white/40 shadow transition hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30";

const isTyping = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return !!el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable);
};

export function SlidesView({
  slides,
  theme,
  name,
  style,
  onStyleChange,
  onDownloadPptx,
  pptxBusy,
}: {
  slides: DeckSlide[];
  theme: ResolvedTheme;
  name: string;
  style: DeckStyle;
  onStyleChange?: (next: DeckStyle) => void;
  onDownloadPptx: () => void;
  pptxBusy: boolean;
}) {
  const [i, setI] = useState(0);
  const [notesOpen, setNotesOpen] = useState(false);
  const [present, setPresent] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const last = slides.length - 1;
  const idx = Math.min(i, Math.max(last, 0));
  const slide = slides[idx];

  const go = useCallback((to: number) => setI(Math.max(0, Math.min(last, to))), [last]);

  // ← / → (and Home / End) change slide, unless the person is typing or a menu or dialog is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || isTyping(e.target)) return;
      if (document.querySelector("[role='menu'], [role='alertdialog'], [role='dialog'][data-state='open']")) return;
      if (e.key === "ArrowRight" || e.key === "PageDown") go(idx + 1);
      else if (e.key === "ArrowLeft" || e.key === "PageUp") go(idx - 1);
      else if (e.key === "Home") go(0);
      else if (e.key === "End") go(last);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, idx, last]);

  // Keep the current thumbnail in view (scrolls the strip only, never the page).
  useEffect(() => {
    const s = strip.current;
    const el = s?.children[idx] as HTMLElement | undefined;
    if (s && el) s.scrollTo({ left: el.offsetLeft - (s.clientWidth - el.clientWidth) / 2, behavior: "smooth" });
  }, [idx]);

  useEffect(() => {
    const onFs = () => setPresent(document.fullscreenElement === stage.current);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const togglePresent = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void stage.current?.requestFullscreen?.().catch(() => undefined);
  };

  if (!slide) {
    return <p className="rounded-xl border-2 border-dashed border-ink/30 p-4 text-sm text-muted-foreground">The Slides view needs the 12-slide format. Make a new version of your deck to see it here.</p>;
  }

  const r = readability(slide.words);
  const b = BADGE[r.level];
  const pct = Math.min(100, Math.round((slide.words / 90) * 100));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {onStyleChange ? (
          <div role="radiogroup" aria-label="Deck theme" className="flex flex-wrap items-center gap-1.5">
            {THEMES.map((t) => {
              const on = t.id === style.themeId;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => onStyleChange({ ...style, themeId: t.id })}
                  className={cn(
                    "flex min-h-[36px] items-center gap-1.5 rounded-full border-2 px-2.5 text-xs font-bold transition",
                    on ? "border-ink bg-ink text-white" : "border-ink/25 bg-card text-foreground hover:border-ink/60",
                  )}
                >
                  <span className="flex -space-x-1" aria-hidden>
                    {[t.bg, style.primary && on ? style.primary : t.accent, t.accent2].map((c, k) => (
                      <span key={k} className="h-3.5 w-3.5 rounded-full border border-black/30" style={{ background: c }} />
                    ))}
                  </span>
                  {t.name}
                </button>
              );
            })}
          </div>
        ) : (
          <span />
        )}
        <div className="flex flex-wrap items-center gap-1.5">
          <Button type="button" size="sm" variant="outline" className="min-h-[40px] gap-1.5" onClick={togglePresent} aria-label="Present full screen">
            <Maximize2 className="h-3.5 w-3.5" aria-hidden /> Present
          </Button>
          <Button type="button" size="sm" className="min-h-[40px] gap-1.5" onClick={onDownloadPptx} disabled={pptxBusy} aria-label="Download PowerPoint (.pptx)">
            {pptxBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Download className="h-3.5 w-3.5" aria-hidden />}
            Download PowerPoint (.pptx)
          </Button>
        </div>
      </div>

      <div
        ref={stage}
        className={cn("group relative overflow-hidden rounded-xl border-2 border-ink/20 bg-black shadow-sm", present && "flex items-center justify-center rounded-none border-0")}
        role="group"
        aria-roledescription="slide"
        aria-label={`Slide ${slide.n} of ${slides.length}: ${slide.kicker}`}
      >
        <div style={{ width: present ? "min(100vw, calc(100vh * 16 / 9))" : "100%" }}>
          <ScaledSlide slide={slide} theme={theme} name={name} total={slides.length} />
        </div>
        {/* Full-screen Present has no toolbar, so the arrows sit on the slide there. */}
        {present && (
          <>
            <button type="button" onClick={() => go(idx - 1)} disabled={idx === 0} aria-label="Previous slide" className={ARROW + " absolute left-3 top-1/2 -translate-y-1/2"}>
              <ChevronLeft className="h-6 w-6" aria-hidden />
            </button>
            <button type="button" onClick={() => go(idx + 1)} disabled={idx === last} aria-label="Next slide" className={ARROW + " absolute right-3 top-1/2 -translate-y-1/2"}>
              <ChevronRight className="h-6 w-6" aria-hidden />
            </button>
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => go(idx - 1)} disabled={idx === 0} aria-label="Previous slide" className={ARROW}>
            <ChevronLeft className="h-5 w-5" aria-hidden />
          </button>
          <button type="button" onClick={() => go(idx + 1)} disabled={idx === last} aria-label="Next slide" className={ARROW}>
            <ChevronRight className="h-5 w-5" aria-hidden />
          </button>
          <p className="text-sm font-bold text-foreground" aria-live="polite">
            Slide {slide.n} of {slides.length} <span className="font-normal text-muted-foreground">· {slide.kicker}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            role="status"
            title="3-second read check: up to 45 words scans in about 3 seconds, 46 to 70 needs tightening, more is too dense. Counts the headline and bullets; charts and tables are not counted."
            className={cn("inline-flex min-h-[32px] items-center gap-2 rounded-full border px-3 text-xs font-bold", b.box)}
          >
            <span className={cn("h-2.5 w-2.5 rounded-full", b.dot)} aria-hidden />
            3-second read: {slide.words} {slide.words === 1 ? "word" : "words"} · {r.label}
            <span className="hidden h-1.5 w-14 overflow-hidden rounded-full bg-black/15 sm:block" aria-hidden>
              <span className={cn("block h-full", b.dot)} style={{ width: `${pct}%` }} />
            </span>
          </span>
          <Button type="button" size="sm" variant={notesOpen ? "default" : "outline"} className="min-h-[36px] gap-1.5" aria-expanded={notesOpen} aria-controls="deck-notes" onClick={() => setNotesOpen((o) => !o)}>
            <MessageSquareText className="h-3.5 w-3.5" aria-hidden /> Speaker notes
          </Button>
        </div>
      </div>

      {notesOpen && (
        <div id="deck-notes" className="rounded-xl border-2 border-ink/20 bg-card p-3 text-sm leading-relaxed text-foreground">
          <p className="mb-1 text-xs font-bold uppercase tracking-wide text-muted-foreground">Say this · slide {slide.n}</p>
          {slide.notes ? <NoteBody text={slide.notes} /> : <p>No speaker notes were written for this slide.</p>}
          {slide.visual && (
            <div className="mt-2 text-xs text-muted-foreground">
              <b>Visual idea:</b>
              <NoteBody text={slide.visual} />
            </div>
          )}
        </div>
      )}

      <div ref={strip} className="flex snap-x gap-2 overflow-x-auto pb-2" role="tablist" aria-label="Slide thumbnails">
        {slides.map((s, k) => (
          <button
            key={s.n}
            type="button"
            role="tab"
            aria-selected={k === idx}
            aria-label={`Go to slide ${s.n}: ${s.kicker}`}
            onClick={() => go(k)}
            className={cn("relative w-[112px] shrink-0 snap-start overflow-hidden rounded-md border-2 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink sm:w-[132px]", k === idx ? "border-ink shadow-block-sm" : "border-ink/20 opacity-80 hover:opacity-100")}
          >
            <span className="pointer-events-none block">
              <ScaledSlide slide={s} theme={theme} name={name} total={slides.length} />
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
