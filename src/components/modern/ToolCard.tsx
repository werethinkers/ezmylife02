import { useMemo, useState, type SyntheticEvent } from "react";
import type { CatalogTool } from "@/hooks/useToolsCatalog";
import { usePricingMap } from "@/hooks/usePricingMap";
import { resolveToolMedia } from "@/lib/toolMedia";
import { giveGetFor } from "@/data/goals";
import { useQuickLook } from "@/components/store/QuickLook";
import { cn } from "@/lib/utils";
import { ShowcaseCard } from "./ShowcaseCard";
import { CARD_PHOTO, creditsLabel, toolChip, toolGradient, toolInk } from "./styles";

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
 * `inCard`: the background of a showcase card. The preview covers the card, and the panel keeps to the strip between
 * the card's chip row and its caption.
 */
export function ToolMedia({ tool, inCard, className }: { tool: CatalogTool; inCard?: boolean; className?: string }) {
  const media = useMemo(() => resolveToolMedia(tool.id, tool.category, tool), [tool]);
  const info = giveGetFor(tool.category, { toolTypes: tool.tool_types });
  const [preview, setPreview] = useState<LoadState>("loading");
  const [icon, setIcon] = useState<LoadState>("loading");
  const ink = toolInk(tool);
  return (
    <div className={cn("relative h-full w-full overflow-hidden", className)}>
      <div className={cn("flex h-full w-full bg-gradient-to-br p-3 pt-12", inCard ? "items-start gap-2.5" : "flex-col", toolGradient(tool), ink === "dark" ? "text-zinc-950" : "text-white")}>
        <span
          className={cn(
            "relative flex shrink-0 items-center justify-center overflow-hidden font-display font-bold",
            inCard ? "h-8 w-8 rounded-lg text-xs" : "h-10 w-10 rounded-xl text-sm",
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
        <p className={cn("text-[11px] font-semibold leading-snug", inCard ? "line-clamp-2" : "mt-2.5 line-clamp-3", ink === "dark" ? "text-zinc-950/85" : "text-white/90")}>
          {tool.description?.trim() || `You give ${info.give} → you get ${info.get}`}
        </p>
      </div>
      {media.previewImageUrl && preview !== "failed" && (
        <div className={cn("absolute inset-0 bg-zinc-900 transition-opacity", preview === "ok" ? "opacity-100" : "opacity-0")}>
          {/* Outside a card the preview is shown whole; the blurred copy only shows round an odd-shaped picture. */}
          {!inCard && <img src={media.previewImageUrl} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-xl" />}
          <img
            src={media.previewImageUrl}
            alt={`${tool.name}: what the app looks like`}
            loading="lazy"
            onLoad={onImgLoad(setPreview)}
            onError={() => setPreview("failed")}
            className={inCard ? CARD_PHOTO : "absolute inset-0 h-full w-full object-contain p-1"}
          />
        </div>
      )}
    </div>
  );
}

/** An app or studio in the modern catalogue. Tapping it opens Quick Look (screenshots, price, Open). */
export function ToolCard({ tool, rank, chip, className }: { tool: CatalogTool; rank?: number; chip?: string; className?: string }) {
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
      className={className}
    />
  );
}
