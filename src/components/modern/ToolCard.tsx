import { useMemo, useState } from "react";
import type { CatalogTool } from "@/hooks/useToolsCatalog";
import { usePricingMap } from "@/hooks/usePricingMap";
import { resolveToolMedia } from "@/lib/toolMedia";
import { giveGetFor } from "@/data/goals";
import { storeImagesFor } from "@/data/storeImages";
import { appPreviewUrl } from "@/data/previewManifest";
import { useQuickLook } from "@/components/store/QuickLook";
import { cn } from "@/lib/utils";
import { ShowcaseCard } from "./ShowcaseCard";
import { creditsLabel, toolGradient } from "./styles";

/**
 * What fills an app card. With a 16:9 thumbnail (public/app-previews/<id>.webp): that one picture,
 * showing the app's own screen or result large and readable. Without one: the item's store screenshots
 * side by side, or another preview picture. Without any (or if it fails to load): the app's name set
 * large on the dark card, with a line on what it does.
 */
export function ToolMedia({ tool, className }: { tool: CatalogTool; className?: string }) {
  const media = useMemo(() => resolveToolMedia(tool.id, tool.category, tool), [tool]);
  const info = giveGetFor(tool.category, { toolTypes: tool.tool_types, id: tool.id });
  const [failed, setFailed] = useState(false);
  const picture = media.previewImageUrl && !failed;
  const thumb = appPreviewUrl(tool.id);
  const shots = thumb ? [] : (storeImagesFor(tool.id)?.screenshots.slice(0, 3) ?? []);
  return (
    <div className={cn("relative h-full w-full overflow-hidden bg-[#0b0912]", className)}>
      {picture && shots.length > 0 ? (
        // The item's own store screenshots, side by side.
        <div className="absolute inset-0 flex gap-1.5 p-1.5">
          {shots.map((s, i) => (
            <img
              key={s}
              src={s}
              alt={i === 0 ? `${tool.name}: what the app looks like` : ""}
              loading="lazy"
              decoding="async"
              onError={() => setFailed(true)}
              className="h-full min-w-0 flex-1 rounded-lg object-cover object-top"
            />
          ))}
        </div>
      ) : picture ? (
        <img
          src={media.previewImageUrl!}
          alt={`${tool.name}: what the app looks like`}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className={cn("absolute inset-0 h-full w-full", media.previewFit === "contain" ? "bg-white object-contain p-2" : "object-cover object-left-top")}
        />
      ) : (
        <div className="absolute inset-0 overflow-hidden px-4 pt-5">
          <div aria-hidden className="ez-grid absolute inset-0 opacity-60" />
          <div aria-hidden className="absolute -right-10 top-1/3 h-40 w-40 rounded-full bg-violet-600/25 blur-3xl" />
          <p className="relative line-clamp-2 font-display text-[22px] font-bold leading-[1.05] tracking-[-0.02em] text-white">{tool.name}</p>
          <p className="relative mt-2 line-clamp-2 max-w-[85%] text-[11px] leading-snug text-white/55">
            {tool.description?.trim() || `You give ${info.give}, you get ${info.get}`}
          </p>
        </div>
      )}
    </div>
  );
}

/** An app or studio in the modern catalogue. Tapping it opens Quick Look (screenshots, price, Open). */
export function ToolCard({ tool, rank, chip, size, className }: { tool: CatalogTool; rank?: number; chip?: string; size?: "md" | "lg"; className?: string }) {
  const { openQuickLook } = useQuickLook();
  const { costOf } = usePricingMap();
  return (
    <ShowcaseCard
      media={<ToolMedia tool={tool} />}
      icon={storeImagesFor(tool.id)?.icon ?? tool.icon_url ?? null}
      title={tool.name}
      price={creditsLabel(costOf(tool.id))}
      chip={chip ?? tool.category}
      rank={rank}
      gradient={toolGradient(tool)}
      action="Try it"
      onOpen={() => openQuickLook(tool.id)}
      label={`${tool.name}, quick look`}
      size={size}
      className={className}
    />
  );
}
