import { Link } from "react-router-dom";
import { getProduct } from "@/instant/catalog";
import { ProductRenderer } from "@/instant/renderers";
import { pageUrlFor } from "@/instant/util";
import type { DesignLite } from "./designLite";
import { DesignMedia, designBackdrop } from "./DesignCard";
import { designFacts } from "./cardFacts";
import { OverlayClose, OverlayTitle, SidePanel } from "./Overlay";
import { BTN_BASE, LIME_CHIP, TEXT_SOFT, creditsLabel } from "./styles";
import { customizePath, designPath } from "@/lib/promoPath";
import { useFromHub } from "./hubs";
import { cn } from "@/lib/utils";

/** The quick preview drawer of a design: the real page with its sample details, which can be scrolled, and the ways on. */
export default function DesignPreview({ d, onClose }: { d: DesignLite; onClose: () => void }) {
  const fromHub = useFromHub();
  const product = getProduct(d.id);
  const theme = product?.themes[0];
  const facts = designFacts(d);
  return (
    <SidePanel open onOpenChange={(o) => !o && onClose()} className="max-w-md px-5 sm:px-6">
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <span className={cn(LIME_CHIP, "min-w-0 truncate")}>{facts.label}</span>
          <OverlayClose />
        </div>
        <div className="relative rounded-2xl p-3" style={{ background: designBackdrop(d) }}>
          <span className="mb-3 inline-block rounded-full bg-white/90 px-3 py-1 text-xs font-bold text-black">LIVE TEMPLATE PREVIEW</span>
          {/* The transform keeps the design's own fixed bars inside this box. */}
          <div
            className="ip-frame relative overflow-hidden rounded-xl shadow-lg"
            style={{ height: "min(50dvh, 460px)", transform: "translateZ(0)", ["--ip-vh" as string]: "460px", background: theme?.c.bg }}
          >
            {product && theme ? (
              <div className="h-full overflow-y-auto overflow-x-hidden" tabIndex={0} aria-label={`${d.name}, sample page`}>
                <ProductRenderer product={product} theme={theme} content={product.sample} mode="preview" pageUrl={pageUrlFor()} />
              </div>
            ) : (
              <DesignMedia d={d} />
            )}
          </div>
        </div>
        <div>
          <OverlayTitle className="font-display text-xl font-bold">{d.name}</OverlayTitle>
          {d.tagline && <p className={cn("mt-1.5 text-sm", TEXT_SOFT)}>{d.tagline}</p>}
          <p className="mt-2 text-sm font-semibold">{d.credits ? `${creditsLabel(d.credits)} to publish, paid once` : "Free to publish"}</p>
        </div>
        <ul className="flex flex-wrap gap-2" aria-label="What is included">
          {facts.chips.map((chip) => (
            <li key={chip} className="rounded-full border border-black/[0.07] bg-cream px-3 py-1 text-xs font-semibold dark:border-white/10 dark:bg-white/10">
              ✓ {chip}
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-5 flex items-center gap-3 border-t border-black/[0.08] pt-4 dark:border-white/10">
        <Link to={designPath(d)} state={fromHub} onClick={onClose} className={cn(BTN_BASE, "flex-1 border border-black/15 px-4 py-2.5 text-xs font-bold hover:border-black/40 dark:border-white/20 dark:hover:border-white/50")}>
          View page
        </Link>
        <Link to={customizePath(d)} onClick={onClose} className={cn(BTN_BASE, "flex-1 bg-[#111111] px-4 py-2.5 text-xs font-bold text-white hover:opacity-90 dark:bg-limePill dark:text-black")}>
          {facts.cta} ↗
        </Link>
      </div>
    </SidePanel>
  );
}
