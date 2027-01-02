import { useState, type CSSProperties, type ReactNode } from "react";
import { ArrowUpRight, Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Kinetic } from "./motion/Kinetic";
import { LandingBackButton } from "./LandingBackButton";
import { ShareButton } from "./ShareButton";
import { BTN_PRIMARY, CARD, CARD_DARK, CARD_MOTION, FOCUS_RING, LIME_CHIP, STICKER, TEXT_FAINT, TEXT_SOFT, TILE } from "./styles";

/*
 * The parts of an item's own landing page, shared by apps and studios (src/pages/PromoPage.tsx) and by websites and
 * cards (src/pages/instant/ProductPromo.tsx), so all four kinds of page read the same way.
 */

/** Section title of a landing page, with an optional note or link on the right. */
export function LandingTitle({ id, children, aside }: { id?: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <Kinetic as="h2" id={id} className="font-display text-xl font-bold sm:text-2xl">
        {children}
      </Kinetic>
      {aside}
    </div>
  );
}

/** The brand's own glow, as on the first design of every website and card. */
const GLOW = "radial-gradient(120% 90% at 100% 0%, #F472D066, transparent 60%), radial-gradient(90% 80% at 0% 100%, #C8E96733, transparent 60%), #17130F";

/** What the hero's phone shows behind and over its picture; the frame, the pills and the button are the same on every page. */
export interface HeroPhone {
  /** The left pill: the design's name, or what the screen shows. */
  label: string;
  /** Fills the screen. A gradient over it keeps the words readable. */
  picture?: ReactNode;
  /** Opens the picture at full size. */
  onPicture?: () => void;
  pictureLabel?: string;
  /** Kicker, title and text. */
  children: ReactNode;
  /** Where the words sit: over a photo in the middle, or low, clear of a picture of an app. */
  low?: boolean;
  button: string;
  onButton: () => void;
  /** Colours and lettering of the chosen design. Left out: white words and a pink button on near-black. */
  screenStyle?: CSSProperties;
  buttonStyle?: CSSProperties;
}

/**
 * The hero of every landing page: apps, studios, websites and cards all use this one, so they cannot drift apart.
 * Over it: the Back button. Left: three pills and share, name, text, four ticks, the main button with the price beside it. Right: the phone and its dots.
 */
export function LandingHero({
  backTo,
  type,
  tag,
  sharePath,
  name,
  text,
  checks,
  cta,
  onCta,
  priceNote,
  phone,
  slides,
  at,
  onSlide,
}: {
  /** The section this page belongs to: where its Back button goes. */
  backTo: string;
  /** "Studio", "Business app", "Website" or "Card & invite". */
  type: string;
  /** The pink pill: its category or kind. */
  tag?: string;
  sharePath: string;
  name: string;
  text: string;
  checks: string[];
  cta: string;
  onCta: () => void;
  priceNote: string;
  phone: HeroPhone;
  /** What each slide is, for the dots under the phone. */
  slides: string[];
  at: number;
  onSlide: (i: number) => void;
}) {
  return (
    <div className="space-y-3">
      <LandingBackButton hub={backTo} />
      <section className={cn(CARD, "hero-stagger spotlight-card motion-card grid grid-cols-1 items-center gap-8 p-6 sm:p-9 lg:grid-cols-12")}>
        <div className="min-w-0 space-y-4 lg:col-span-7">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span className={cn(STICKER, "px-3 text-[11px]")}>{type}</span>
              <span className="rounded-full bg-black/[0.06] px-2.5 py-1 text-[11px] font-semibold dark:bg-white/10">By EZYOURLIFE</span>
              {tag && <span className="rounded-full bg-pinkCta/25 px-2.5 py-1 text-[11px] font-bold uppercase text-black dark:text-pinkCta">{tag}</span>}
            </div>
            <ShareButton
              path={sharePath}
              className={cn("chip-pop flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/[0.05] hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/20", FOCUS_RING)}
            />
          </div>

          <Kinetic as="h1" className="text-balance break-words font-display text-2xl font-extrabold leading-[1.1] sm:text-4xl">
            {name}
          </Kinetic>
          {text && <p className="max-w-xl text-sm leading-relaxed text-black/70 dark:text-white/70 sm:text-base">{text}</p>}

          <ul className="grid grid-cols-1 gap-2 text-xs font-medium text-black/80 dark:text-white/80 sm:grid-cols-2 sm:text-sm">
            {checks.map((x) => (
              <li key={x} className="flex items-center gap-2">
                <span aria-hidden className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-limePill text-black"><Check className="h-3 w-3" strokeWidth={3} /></span>
                {x}
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button type="button" onClick={onCta} className={cn(BTN_PRIMARY, "min-h-11 whitespace-normal")}>
              {cta} <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden />
            </button>
            <span className={cn("text-xs font-semibold", TEXT_FAINT)}>{priceNote}</span>
          </div>
        </div>

        <div className="flex min-w-0 flex-col items-center gap-3 lg:col-span-5">
          <div className="browser-float w-full max-w-[270px] rounded-[2rem] border-2 border-white/15 bg-[#111111] p-2.5 shadow-2xl">
            <div
              className="relative flex h-[400px] flex-col justify-between overflow-hidden rounded-[1.4rem] bg-neutral-950 p-5 text-white transition-colors duration-300"
              style={phone.screenStyle ?? { background: GLOW }}
            >
              {phone.picture && (
                <>
                  <div key={at} className="absolute inset-0 overflow-hidden duration-300 animate-in fade-in">{phone.picture}</div>
                  <span
                    aria-hidden
                    className={cn(
                      "absolute inset-0 bg-gradient-to-t",
                      phone.low ? "from-[#17130F] from-30% via-[#17130F]/85 via-[42%] to-transparent to-65%" : "from-black/85 via-black/45 to-black/30",
                    )}
                  />
                </>
              )}
              {phone.onPicture && (
                <button
                  type="button"
                  onClick={phone.onPicture}
                  aria-label={phone.pictureLabel}
                  className="absolute inset-0 cursor-zoom-in rounded-[1.4rem] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-limePill"
                />
              )}
              <div className="pointer-events-none relative flex items-center justify-between gap-2 font-sans text-[10px] font-bold">
                <span className={cn("min-w-0 truncate rounded-full px-2 py-0.5 text-white", phone.low ? "bg-black/80" : "bg-black/60")}>{phone.label}</span>
                {slides.length > 1 && (
                  <span aria-live="polite" className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-white", phone.low ? "bg-black/80" : "bg-black/60")}>
                    <span className="live-dot-pulse" /> Slide {at + 1}/{slides.length}
                  </span>
                )}
              </div>
              <div key={at} className={cn("pointer-events-none relative my-4 min-h-0 space-y-2 overflow-hidden duration-300 animate-in fade-in slide-in-from-bottom-2", phone.low && "mt-auto")}>
                {phone.children}
              </div>
              <button
                type="button"
                onClick={phone.onButton}
                className={cn("relative w-full shrink-0 rounded-full bg-pinkCta px-3 py-2 text-center text-xs font-extrabold text-black transition hover:brightness-95", FOCUS_RING)}
                style={phone.buttonStyle}
              >
                {phone.button}
              </button>
            </div>
          </div>
          {slides.length > 1 && (
            <div role="group" aria-label="Slides" className="flex items-center">
              {slides.map((s, i) => (
                <button key={s + i} type="button" onClick={() => onSlide(i)} aria-label={`Slide ${i + 1}: ${s}`} aria-pressed={i === at} className={cn("flex h-7 min-w-6 items-center justify-center rounded px-1", FOCUS_RING)}>
                  <span className={cn("block h-2 rounded-full transition-all", i === at ? "w-6 bg-[#111111] dark:bg-limePill" : "w-2 bg-black/20 dark:bg-white/25")} />
                </button>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

/** "What you get": numbered cards, four across. */
export function FeatureCards({ items }: { items: { title: string; text: string }[] }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((f, i) => (
        <div key={f.title} className={cn(CARD, CARD_MOTION, "space-y-2 p-5")}>
          <span className="text-xs font-bold text-orangeCta">{String(i + 1).padStart(2, "0")}</span>
          <h3 className="font-display text-base font-bold leading-snug">{f.title}</h3>
          <p className={cn("text-xs leading-relaxed", TEXT_SOFT)}>{f.text}</p>
        </div>
      ))}
    </div>
  );
}

/** "How it works": three steps. */
export function StepCards({ items }: { items: { title: string; text: string }[] }) {
  return (
    <ol className="grid grid-cols-1 gap-5 md:grid-cols-3">
      {items.map((s, i) => (
        <li key={s.title + i} className={cn(CARD, CARD_MOTION, "space-y-2 p-6")}>
          <span className={cn(LIME_CHIP, "py-0.5 font-extrabold")}>STEP {String(i + 1).padStart(2, "0")}</span>
          <h3 className="font-display text-lg font-bold leading-snug">{s.title}</h3>
          <p className={cn("text-sm", TEXT_SOFT)}>{s.text}</p>
        </li>
      ))}
    </ol>
  );
}

/** The dark band with the price, what it covers, and the way in. */
export function PriceBand({ chip, title, line, children }: { chip: string; title: string; line: string; children: ReactNode }) {
  return (
    <section aria-labelledby="price-h" className={cn(CARD_DARK, "spotlight-card motion-card flex flex-col justify-between gap-6 p-7 sm:p-9 md:flex-row md:items-center")}>
      <div className="max-w-xl space-y-2">
        <span className={cn(LIME_CHIP, "font-extrabold")}>{chip}</span>
        <h2 id="price-h" className="font-display text-2xl font-bold sm:text-3xl">{title}</h2>
        <p className="text-sm text-white/75">{line}</p>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-3">{children}</div>
    </section>
  );
}

/** Second button on a dark band. */
export const BTN_ON_DARK = cn("chip-pop inline-flex items-center justify-center rounded-full bg-white/10 px-5 py-3 text-xs font-bold text-white hover:bg-white/20", FOCUS_RING);

/** A tile of the "you give, you get, time and cost" strip. */
export function FactTile({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className={TILE}>
      <div className="text-[11px] font-bold uppercase text-orangeCta">{name}</div>
      <div className="mt-1 text-xs font-semibold">{children}</div>
    </div>
  );
}

/** Questions that open one at a time; the first is open. */
export function Faq({ items }: { items: [string, string][] }) {
  const [open, setOpen] = useState(0);
  return (
    <div className="space-y-2.5">
      {items.map(([q, a], i) => {
        const on = open === i;
        return (
          <div key={q} className="card-surface overflow-hidden rounded-2xl">
            <h3 className="font-sans !tracking-normal">
              <button
                type="button"
                id={`faq-q-${i}`}
                aria-expanded={on}
                aria-controls={`faq-a-${i}`}
                onClick={() => setOpen(on ? -1 : i)}
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold transition hover:bg-black/[0.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary dark:hover:bg-white/[0.03]"
              >
                {q}
                <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform", on && "rotate-180")} aria-hidden />
              </button>
            </h3>
            <div id={`faq-a-${i}`} role="region" aria-labelledby={`faq-q-${i}`} hidden={!on} className={cn("accordion-spring border-t border-black/[0.06] px-5 pb-4 pt-3 text-sm dark:border-white/10", TEXT_SOFT)}>
              {a}
            </div>
          </div>
        );
      })}
    </div>
  );
}
