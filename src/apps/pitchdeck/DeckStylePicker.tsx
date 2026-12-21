import { useId, useRef, useState } from "react";
import { ImagePlus, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ScaledSlide } from "./SlideCard";
import type { DeckSlide } from "./deck";
import { processLogo } from "./logo";
import { THEMES, isHex, resolveTheme, themeById, type DeckStyle } from "./themes";

/*
 * Step 2's "Deck style": five investor-ready themes, an optional logo and a brand colour, with a live preview.
 * What is chosen here styles the Slides tab, the PDF and the PowerPoint file alike.
 */

const sampleSlides = (name: string, line: string): DeckSlide[] => [
  { n: 1, kicker: "Title", headline: name || "Your startup", bullets: [line || "What you do, in one line"], visual: "", notes: "", words: 12 },
  {
    n: 7,
    kicker: "Business Model",
    headline: "Your numbers become charts",
    bullets: ["Drawn from your own answers", "Same look in the PDF and PowerPoint"],
    visual: "",
    notes: "",
    words: 14,
    chart: {
      kind: "unit",
      total: "Sample sale",
      segments: [
        { label: "Partner share", value: 60, display: "60", share: 0.6 },
        { label: "Net revenue", value: 40, display: "40", share: 0.4 },
      ],
      caption: "Sample chart. Yours uses your numbers.",
    },
  },
];

export function DeckStylePicker({
  style,
  onChange,
  startup,
  oneLiner,
  className,
}: {
  style: DeckStyle;
  onChange: (next: DeckStyle) => void;
  startup?: string;
  oneLiner?: string;
  className?: string;
}) {
  const gid = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const theme = resolveTheme(style);
  const base = themeById(style.themeId);
  const [hexText, setHexText] = useState(style.primary ?? "");
  const slides = sampleSlides(startup?.trim() ?? "", oneLiner?.trim() ?? "");

  const setPrimary = (v: string | undefined) => {
    setHexText(v ?? "");
    onChange({ ...style, primary: v });
  };

  return (
    <fieldset className={cn("rounded-2xl border border-black/10 bg-[#FAF7F2] p-4 dark:border-white/15 dark:bg-[#1B1B20]", className)}>
      <legend className="px-2 text-[15px] font-bold text-[#111111] dark:text-white">Deck style</legend>
      <p className="mb-3 text-xs text-black/55 dark:text-white/55">
        Pick a look. It styles your slides, the PDF and the PowerPoint file. You can change it after your deck is made.
      </p>

      <div role="radiogroup" aria-label="Deck theme" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {THEMES.map((t) => {
          const on = t.id === style.themeId;
          const accent = style.primary && isHex(style.primary) && on ? style.primary : t.accent;
          return (
            <label
              key={t.id}
              className={cn(
                "group relative flex min-w-0 cursor-pointer flex-col gap-1.5 rounded-xl border-2 bg-white p-2.5 text-left transition focus-within:ring-2 focus-within:ring-[#F472D0] dark:bg-[#16161A]",
                on ? "border-[#111111] shadow-[3px_3px_0_#111111] dark:border-white dark:shadow-[3px_3px_0_rgba(255,255,255,0.25)]" : "border-black/10 hover:border-black/40 dark:border-white/15 dark:hover:border-white/50",
              )}
            >
              <input type="radio" name={`${gid}-theme`} value={t.id} checked={on} onChange={() => onChange({ ...style, themeId: t.id })} className="sr-only" />
              <span className="relative block aspect-video overflow-hidden rounded-md" style={{ background: t.bg }} aria-hidden>
                <span className="absolute inset-x-0 top-0 h-1.5" style={{ background: accent }} />
                <span className="absolute left-2 top-3.5 text-[15px] font-extrabold leading-none" style={{ color: t.text, fontFamily: t.headingFont }}>
                  Aa
                </span>
                <span className="absolute left-2 right-6 top-[34px] h-1 rounded" style={{ background: t.muted, opacity: 0.55 }} />
                <span className="absolute left-2 right-10 top-[42px] h-1 rounded" style={{ background: t.muted, opacity: 0.35 }} />
                <span className="absolute bottom-1.5 right-1.5 flex gap-0.5">
                  {[accent, t.accent2, t.surface].map((c, i) => (
                    <span key={i} className="h-2.5 w-2.5 rounded-full border border-black/20" style={{ background: c }} />
                  ))}
                </span>
              </span>
              <span className="break-words text-[13px] font-bold leading-tight text-[#111111] dark:text-white">{t.name}</span>
              <span className="break-words text-[11px] leading-snug text-black/55 dark:text-white/55">{t.suits}</span>
              {on && <span className="absolute right-2 top-2 rounded-full bg-[#111111] px-1.5 py-0.5 text-[10px] font-bold text-white dark:bg-white dark:text-[#111111]">Selected</span>}
            </label>
          );
        })}
      </div>
      <p className="mt-2 text-[11px] text-black/50 dark:text-white/50">
        {base.name}: headings in <b>{base.headingName}</b>, body in <b>{base.bodyName}</b>.
      </p>

      {/* One column, each block wrapping on its own: a long label, the hex box and two buttons never share a row that is too narrow for them. */}
      <div className="mt-4 space-y-5">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[#111111] dark:text-white">
            Startup logo <span className="font-normal text-black/50 dark:text-white/50">(optional)</span>
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-3">
            <span className="flex h-14 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-black/10 bg-white dark:border-white/15 dark:bg-[#0D0D0F]">
              {style.logo ? <img src={style.logo} alt="Your logo" className="max-h-full max-w-full object-contain" /> : <ImagePlus className="h-5 w-5 text-black/35 dark:text-white/35" aria-hidden />}
            </span>
            <div className="flex min-w-0 flex-wrap gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/svg+xml,image/webp,.png,.jpg,.jpeg,.svg,.webp"
                className="sr-only"
                aria-label="Upload your startup logo"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  setBusy(true);
                  try {
                    const logo = await processLogo(f);
                    onChange({ ...style, logo });
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : "That image could not be used.");
                  } finally {
                    setBusy(false);
                  }
                }}
              />
              <Button type="button" size="sm" variant="outline" className="min-h-[40px] gap-1.5" disabled={busy} onClick={() => fileRef.current?.click()}>
                <ImagePlus className="h-3.5 w-3.5" aria-hidden /> {style.logo ? "Change logo" : "Upload logo"}
              </Button>
              {style.logo && (
                <Button type="button" size="sm" variant="ghost" className="min-h-[40px] gap-1.5" onClick={() => onChange({ ...style, logo: undefined })}>
                  <Trash2 className="h-3.5 w-3.5" aria-hidden /> Remove
                </Button>
              )}
            </div>
          </div>
          <p className="mt-1 text-[11px] text-black/50 dark:text-white/50">PNG, JPG or SVG. It stays in this browser; nothing is uploaded.</p>
        </div>

        <div className="min-w-0">
          <label htmlFor={`${gid}-hex`} className="text-sm font-semibold text-[#111111] dark:text-white">
            Primary brand colour <span className="font-normal text-black/50 dark:text-white/50">(optional)</span>
          </label>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <input
              type="color"
              aria-label="Pick your brand colour"
              value={isHex(style.primary) ? style.primary : base.accent}
              onChange={(e) => setPrimary(e.target.value.toUpperCase())}
              className="h-11 w-14 shrink-0 cursor-pointer rounded-lg border border-black/15 bg-white p-1 dark:border-white/20 dark:bg-[#0D0D0F]"
            />
            <input
              id={`${gid}-hex`}
              type="text"
              inputMode="text"
              spellCheck={false}
              maxLength={7}
              placeholder={base.accent}
              value={hexText}
              onChange={(e) => {
                const v = e.target.value.startsWith("#") || !e.target.value ? e.target.value : `#${e.target.value}`;
                setHexText(v);
                if (isHex(v)) onChange({ ...style, primary: v.toUpperCase() });
                else if (!v) onChange({ ...style, primary: undefined });
              }}
              aria-invalid={!!hexText && !isHex(hexText)}
              className={cn(
                "h-11 w-28 rounded-lg border bg-white px-3 font-mono text-sm uppercase text-[#111111] dark:bg-[#0D0D0F] dark:text-white",
                hexText && !isHex(hexText) ? "border-red-600" : "border-black/15 dark:border-white/20",
              )}
            />
            {style.primary && (
              <Button type="button" size="sm" variant="ghost" className="min-h-[40px] gap-1.5" onClick={() => setPrimary(undefined)}>
                <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Reset
              </Button>
            )}
          </div>
          <p className="mt-1 text-[11px] text-black/50 dark:text-white/50" aria-live="polite">
            {hexText && !isHex(hexText) ? "Use a 6-digit hex like #2F8F3A." : "Replaces the theme's accent on slides, charts, PDF and PowerPoint."}
          </p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2.5" aria-label="Live preview of your deck style">
        {slides.map((s) => (
          <div key={s.n} className="overflow-hidden rounded-lg border border-black/15 shadow-sm dark:border-white/20">
            <ScaledSlide slide={s} theme={theme} name={startup?.trim() || "Your startup"} total={12} />
          </div>
        ))}
      </div>
    </fieldset>
  );
}
