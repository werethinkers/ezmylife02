import { Suspense, lazy, useState } from "react";
import { customizePath, designPath } from "@/lib/promoPath";
import { cn } from "@/lib/utils";
import type { DesignLite } from "./designLite";
import { designFacts } from "./cardFacts";
import { ShowcaseCard } from "./ShowcaseCard";
import { CARD_PHOTO, KIND_GRADIENT, creditsShort, stageGradient } from "./styles";

const DesignPreview = lazy(() => import("./DesignPreview"));

/**
 * What fills a design card: the phone picture of the real design, or, without one, the top of the
 * page drawn from the design's own colours, fonts and sample title.
 * `inCard`: the background of a showcase card, so the picture covers the card.
 */
export function DesignMedia({ d, inCard, className }: { d: DesignLite; inCard?: boolean; className?: string }) {
  const [failed, setFailed] = useState(false);
  const t = d.theme;
  return (
    <div className={cn("relative h-full w-full", className)}>
      {t ? (
        <div className="flex h-full w-full flex-col text-left" style={{ background: t.bg, color: t.tx, fontFamily: t.body }}>
          <div className="flex items-center gap-1.5 px-3 pb-2 pt-3" style={{ borderBottom: `1px solid ${t.line}` }}>
            <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] text-[8px] font-bold" style={{ background: t.tx, color: t.bg }}>
              {d.sampleTitle[0]}
            </span>
            <span className="truncate text-[9px] font-bold">{d.sampleTitle}</span>
          </div>
          <div className="flex flex-col gap-1.5 px-3 pt-3">
            <span className="line-clamp-2 text-lg font-extrabold leading-[1.05]" style={{ fontFamily: t.display }}>
              {d.sampleTitle}
            </span>
            {d.tagline && (
              <span className="line-clamp-2 text-[9px] leading-snug" style={{ color: t.mu }}>
                {d.tagline}
              </span>
            )}
            <span className="mt-1 self-start rounded-md px-2 py-1 text-[9px] font-bold" style={{ background: t.ac, color: t.on }}>
              {d.site ? "WhatsApp us" : "Open the card"}
            </span>
          </div>
        </div>
      ) : (
        <div className={cn("h-full w-full bg-gradient-to-br", d.site ? KIND_GRADIENT.website : KIND_GRADIENT.card)} />
      )}
      {d.image && !failed && (
        <img
          src={d.image}
          alt={`${d.name}: what the design looks like`}
          loading="lazy"
          onError={() => setFailed(true)}
          className={inCard ? CARD_PHOTO : "absolute inset-0 h-full w-full object-contain"}
        />
      )}
    </div>
  );
}

/** A panel in the design's colours; the picture of the design sits on it. */
export const designBackdrop = (d: DesignLite) =>
  d.colors ? stageGradient(d.colors[0], d.colors[2]) : d.site ? "linear-gradient(145deg, #8B5CF6, #4F46E5)" : "linear-gradient(145deg, #F43F5E, #C026D3)";

/** A ready-made website or card design. The card leads to its landing page, "Quick preview" opens the live sample in the side drawer, the button starts making it. */
export function DesignCard({ d, className }: { d: DesignLite; className?: string }) {
  const [preview, setPreview] = useState(false);
  const facts = designFacts(d);
  return (
    <>
      <ShowcaseCard
        media={<DesignMedia d={d} inCard />}
        title={d.name}
        facts={facts}
        price={d.credits > 0 ? `${creditsShort(d.credits)} · ${facts.days}` : "Free"}
        free={d.credits <= 0}
        live={facts.live}
        colors={d.colors}
        line={d.tagline}
        page={designPath(d)}
        preview={{ label: "Quick preview", onClick: () => setPreview(true), name: `Quick preview of ${d.name}` }}
        open={{ label: facts.cta, to: customizePath(d), name: `${facts.cta}: ${d.name}` }}
        label={d.name}
        className={className}
      />
      {preview && (
        <Suspense fallback={null}>
          <DesignPreview d={d} onClose={() => setPreview(false)} />
        </Suspense>
      )}
    </>
  );
}
