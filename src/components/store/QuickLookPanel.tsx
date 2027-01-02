import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Heart } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToolsCatalog } from "@/hooks/useToolsCatalog";
import { useToolMedia } from "@/hooks/useToolMedia";
import { useFavorites, useToggleFavorite } from "@/hooks/useFavorites";
import { usePricingMap } from "@/hooks/usePricingMap";
import LoginPromptDialog from "@/components/auth/LoginPromptDialog";
import { appInfo } from "@/data/goals";
import { appIntroOf, appKindOf } from "@/data/appKind";
import { OUTPUT_FORMAT } from "@/data/outputFormat";
import { formatSummary } from "@/apps/output/choice";
import { storeImagesFor } from "@/data/storeImages";
import { ShareButton } from "@/components/modern/ShareButton";
import { CLOSE_BTN, OverlayClose, OverlayTitle, SidePanel } from "@/components/modern/Overlay";
import { BTN_BASE, LIME_CHIP, TEXT_SOFT, creditsLabel, rupeesFor, toolChip, toolGradient } from "@/components/modern/styles";
import { promoPath } from "@/lib/promoPath";
import { useFromHub } from "@/components/modern/hubs";
import { cn } from "@/lib/utils";


/** The quick preview drawer: one app's pictures, what it does, what it costs, and the way in. */
export default function QuickLookPanel({ toolId, onClose }: { toolId: string | null; onClose: () => void }) {
  return (
    <SidePanel open={!!toolId} onOpenChange={(v) => !v && onClose()} className="max-w-md px-5 sm:px-6">
      {toolId && <QuickLookBody key={toolId} toolId={toolId} onClose={onClose} />}
    </SidePanel>
  );
}

function Fact({ name, value }: { name: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="shrink-0 opacity-65">{name}</dt>
      <dd className="text-right font-semibold">{value}</dd>
    </div>
  );
}

function QuickLookBody({ toolId, onClose }: { toolId: string; onClose: () => void }) {
  const { data: catalog = [] } = useToolsCatalog();
  const tool = catalog.find((t) => t.id === toolId);
  const media = useToolMedia(toolId, tool?.category);
  const { costOf } = usePricingMap();
  const cost = Math.max(1, costOf(toolId)); // every app costs at least 1 credit; avoids a "0" flash while prices load
  const { favorites } = useFavorites();
  const { toggle, loginOpen, setLoginOpen } = useToggleFavorite();
  const isFav = favorites.has(toolId);
  const fromHub = useFromHub();
  const [idx, setIdx] = useState(0);
  const [broken, setBroken] = useState<ReadonlySet<string>>(new Set());

  const { data: shots = [] } = useQuery({
    queryKey: ["tool-media", toolId],
    queryFn: async () => {
      const { data } = await supabase
        .from("tool_media")
        .select("url, kind, alt, poster_url, sort_order")
        .eq("tool_id", toolId)
        .order("sort_order", { ascending: true });
      return (data ?? []).filter((m) => m.kind === "image" && m.url);
    },
    staleTime: 10 * 60 * 1000,
  });

  // The wide preview first (it fills the frame), then the tall store screenshots.
  const slides = useMemo(() => {
    const urls = [media.previewImageUrl, ...(storeImagesFor(toolId)?.screenshots ?? []), ...shots.map((s) => s.url)].filter(Boolean) as string[];
    return Array.from(new Set(urls))
      .filter((u) => !broken.has(u))
      .slice(0, 6);
  }, [toolId, media.previewImageUrl, shots, broken]);
  useEffect(() => {
    if (idx >= slides.length) setIdx(0);
  }, [idx, slides.length]);

  if (!tool) {
    return (
      <div className="flex items-center justify-between">
        <OverlayTitle className="text-sm font-semibold">{catalog.length ? "This app is not in the store any more." : "Loading…"}</OverlayTitle>
        <OverlayClose />
      </div>
    );
  }

  const info = appInfo(tool.category, toolId);
  const intro = appIntroOf(toolId) ?? tool.description ?? `You give ${info.give}, you get ${info.get}.`;
  const step = (by: number) => setIdx((i) => (i + by + slides.length) % slides.length);
  const arrow = "absolute top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-black shadow-soft transition hover:bg-white";

  return (
    <>
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <span className={cn(LIME_CHIP, "min-w-0 truncate")}>{toolChip(tool)}</span>
          <div className="flex shrink-0 items-center gap-2">
            <button type="button" onClick={() => toggle(toolId, isFav)} aria-pressed={isFav} aria-label={isFav ? "Remove from saved" : "Save for later"} className={CLOSE_BTN}>
              <Heart className={cn("h-4 w-4", isFav && "fill-rose-500 text-rose-500")} aria-hidden />
            </button>
            <ShareButton path={promoPath(tool)} className="h-8 w-8" />
            <OverlayClose />
          </div>
        </div>

        <div className={cn("relative aspect-[16/10] overflow-hidden rounded-2xl border border-black/10 bg-gradient-to-br dark:border-white/10", toolGradient(tool))}>
          {slides[idx] && (
            <img
              key={slides[idx]}
              src={slides[idx]}
              alt={`${tool.name}, picture ${idx + 1} of ${slides.length}`}
              onError={() => setBroken((b) => new Set(b).add(slides[idx]))}
              className={cn("absolute inset-0 h-full w-full", slides[idx] === media.previewImageUrl ? "object-cover" : "object-contain")}
            />
          )}
          {slides.length > 1 && (
            <>
              <button type="button" aria-label="Previous picture" onClick={() => step(-1)} className={cn(arrow, "left-2")}>
                <ChevronLeft className="h-4 w-4" aria-hidden />
              </button>
              <button type="button" aria-label="Next picture" onClick={() => step(1)} className={cn(arrow, "right-2")}>
                <ChevronRight className="h-4 w-4" aria-hidden />
              </button>
              <div className="absolute inset-x-0 bottom-2 flex justify-center gap-1" aria-hidden>
                {slides.map((s, i) => (
                  <span key={s} className={cn("h-1.5 rounded-full shadow-soft transition-all", i === idx ? "w-5 bg-limePill" : "w-1.5 bg-white/80")} />
                ))}
              </div>
            </>
          )}
        </div>

        <div>
          <OverlayTitle className="font-display text-xl font-bold">{tool.name}</OverlayTitle>
          <p className={cn("mt-1.5 text-sm", TEXT_SOFT)}>{intro}</p>
        </div>

        <dl className="space-y-2 rounded-2xl bg-cream p-4 text-xs dark:bg-black/30">
          <Fact name="Credit cost" value={`${creditsLabel(cost)} (about ₹${rupeesFor(cost)}) per result`} />
          <Fact name="Category" value={tool.category} />
          <Fact name="You give" value={info.give} />
          <Fact name="You get" value={info.get} />
          <Fact name="Exports" value={formatSummary(toolId) ?? OUTPUT_FORMAT[appKindOf(toolId, tool.category)]} />
        </dl>
      </div>

      <div className="mt-6 flex items-center gap-3 border-t border-black/[0.08] pt-5 dark:border-white/10">
        <Link to={promoPath(tool)} state={fromHub} onClick={onClose} className={cn(BTN_BASE, "flex-1 border border-black/15 py-2.5 text-xs font-bold hover:border-black/40 dark:border-white/20 dark:hover:border-white/50")}>
          Full listing
        </Link>
        <Link to={`/tool/${toolId}`} onClick={onClose} className={cn(BTN_BASE, "flex-1 bg-[#111111] py-2.5 text-xs font-bold text-white hover:opacity-90 dark:bg-limePill dark:text-black")}>
          Open tool ↗
        </Link>
      </div>

      <LoginPromptDialog open={loginOpen} onOpenChange={setLoginOpen} returnTo={typeof window !== "undefined" ? window.location.pathname : "/"} />
    </>
  );
}
