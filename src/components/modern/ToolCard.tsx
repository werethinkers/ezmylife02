import { useMemo, useState } from "react";
import type { CatalogTool } from "@/hooks/useToolsCatalog";
import { usePricingMap } from "@/hooks/usePricingMap";
import { resolveToolMedia } from "@/lib/toolMedia";
import { giveGetFor } from "@/data/goals";
import { useQuickLook } from "@/components/store/QuickLook";
import { cn } from "@/lib/utils";
import { ShowcaseCard } from "./ShowcaseCard";
import { creditsLabel, toolGradient } from "./styles";

/**
 * What fills an app card. With a picture: the whole 16:9 picture sits at the top of the card, never
 * cropped, so its headline and both phones stay readable; the card's own dark fade carries the name
 * below it. Without one (or if it fails to load): the app's name set large on the dark card, with a
 * line on what it does, in the same layout the pictures use.
 */
export function ToolMedia({ tool, className }: { tool: CatalogTool; className?: string }) {
  const media = useMemo(() => resolveToolMedia(tool.id, tool.category, tool), [tool]);
  const info = giveGetFor(tool.category, { toolTypes: tool.tool_types });
  const [failed, setFailed] = useState(false);
  const picture = media.previewImageUrl && !failed;
  return (
    <div className={cn("relative h-full w-full overflow-hidden bg-secondary", className)}>
      {picture ? (
        <img
          src={media.previewImageUrl!}
          alt={`${tool.name}: what the app looks like`}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className={cn("absolute inset-0 h-full w-full", media.previewFit === "contain" ? "bg-white object-contain p-2" : "object-cover object-center")}
        />
      ) : (
        <div className="absolute inset-0 overflow-hidden px-4 pt-5">
          <div aria-hidden className="ez-grid absolute inset-0 opacity-60" />
          <div aria-hidden className="absolute -right-10 top-1/3 h-40 w-40 rounded-full bg-[radial-gradient(circle,hsl(var(--ember)/0.18),transparent_65%)]" />
          <p className="relative line-clamp-2 font-display text-[22px] font-bold leading-[1.05] tracking-[-0.03em] text-foreground">{tool.name}</p>
          <p className="relative mt-2 line-clamp-2 max-w-[85%] text-[11px] leading-snug text-muted-foreground">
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
      title={tool.name}
      price={creditsLabel(costOf(tool.id))}
      chip={chip ?? tool.category}
      rank={rank}
      gradient={toolGradient(tool)}
      action="Try it"
      onOpen={() => openQuickLook(tool.id)}
      label={`${tool.name}, quick look`}
      size={size}
      fit="video"
      className={className}
    />
  );
}
