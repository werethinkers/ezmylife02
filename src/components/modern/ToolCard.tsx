import { useMemo, useState, type SyntheticEvent } from "react";
import type { CatalogTool } from "@/hooks/useToolsCatalog";
import { usePricingMap } from "@/hooks/usePricingMap";
import { resolveToolMedia } from "@/lib/toolMedia";
import { giveGetFor } from "@/data/goals";
import { useQuickLook } from "@/components/store/QuickLook";
import { cn } from "@/lib/utils";
import { ShowcaseCard } from "./ShowcaseCard";
import { creditsLabel, toolChip, toolGradient, toolInk } from "./styles";

const initials = (name: string) =>
  name
    .replace(/[^A-Za-z0-9 ]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase() || "AI";

type LoadState = "loading" | "ok" | "failed";
/** A missing storage object can come back as a blocked, empty image rather than an error: treat 0×0 as failed too. */
const onImgLoad = (set: (s: LoadState) => void) => (e: SyntheticEvent<HTMLImageElement>) =>
  set(e.currentTarget.naturalWidth > 0 ? "ok" : "failed");

/**
 * What fills an app card: the app's original preview, over a panel in its goal's gradient with its
 * icon and what it does. The panel shows until the preview has loaded, and stays if it never does.
 * `inCard`: drawn inside a showcase card's 16:9 frame (the chip row and caption sit outside it, so no room is kept).
 */
export function ToolMedia({ tool, inCard, className }: { tool: CatalogTool; inCard?: boolean; className?: string }) {
  const media = useMemo(() => resolveToolMedia(tool.id, tool.category, tool), [tool]);
  const info = giveGetFor(tool.category, { toolTypes: tool.tool_types });
  const [preview, setPreview] = useState<LoadState>("loading");
  const [icon, setIcon] = useState<LoadState>("loading");
  const ink = toolInk(tool);
  return (
    <div className={cn("relative h-full w-full overflow-hidden", className)}>
      <div className={cn("flex h-full w-full flex-col bg-gradient-to-br p-3", !inCard && "pt-12", toolGradient(tool), ink === "dark" ? "text-zinc-950" : "text-white")}>
        <span
          className={cn(
            "relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl font-display text-sm font-bold",
            ink === "dark" ? "bg-zinc-950/10" : "bg-white/20",
          )}
        >
          {initials(tool.name)}
          {media.iconUrl && icon !== "failed" && (
            <img
              src={media.iconUrl}
              alt=""
              loading="lazy"
              onLoad={onImgLoad(setIcon)}
              onError={() => setIcon("failed")}
              className={cn("absolute inset-0 h-full w-full bg-white object-cover", icon === "ok" ? "opacity-100" : "opacity-0")}
            />
          )}
        </span>
        <p className={cn("mt-2.5 line-clamp-3 text-[11px] font-semibold leading-snug", ink === "dark" ? "text-zinc-950/85" : "text-white/90")}>
          {tool.description?.trim() || `You give ${info.give} → you get ${info.get}`}
        </p>
      </div>
      {media.previewImageUrl && preview !== "failed" && (
        <div className={cn("absolute inset-0 bg-zinc-900 transition-opacity", preview === "ok" ? "opacity-100" : "opacity-0")}>
          {/* Previews are 16:9 artwork with text near the edges: shown whole, never cropped. In a card's 16:9 frame they
              fill it exactly; the blurred copy only shows round an odd-shaped picture. */}
          <img src={media.previewImageUrl} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-xl" />
          <img
            src={media.previewImageUrl}
            alt={`${tool.name}: what the app looks like`}
            loading="lazy"
            onLoad={onImgLoad(setPreview)}
            onError={() => setPreview("failed")}
            className={cn("absolute inset-0 h-full w-full object-contain", !inCard && "p-1")}
          />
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
      media={<ToolMedia tool={tool} inCard />}
      title={tool.name}
      price={creditsLabel(costOf(tool.id))}
      chip={chip ?? toolChip(tool)}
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
