// Single source of truth for tool icon + preview image resolution.
// Preview: the 16:9 card thumbnail in public/app-previews (see src/data/previewManifest.ts) → first store picture (public/store-images) → catalog DB asset → null.
// Icon: store icon → catalog DB asset → AI-generated icon map → null (component shows placeholder).
import { getToolIconUrl } from "@/data/toolIconMap";
import { appPreviewUrl } from "@/data/previewManifest";
import { storeImagesFor } from "@/data/storeImages";
import type { CatalogTool } from "@/hooks/useToolsCatalog";

export interface ToolMedia {
  iconUrl: string | null;
  previewImageUrl: string | null;
  iconFit: "cover" | "contain";
  previewFit: "cover" | "contain";
}

export function resolveToolMedia(
  toolId: string,
  category?: string | null,
  catalog?: Partial<CatalogTool> | null,
): ToolMedia {
  const aiIcon = getToolIconUrl(toolId, category ?? "") ?? null;
  const store = storeImagesFor(toolId);
  const storeShot = store?.screenshots[0] ?? null;
  return {
    // The 16:9 card thumbnail wins for previews; the item's store icon wins for icons.
    iconUrl: store?.icon ?? catalog?.icon_url ?? aiIcon,
    previewImageUrl: appPreviewUrl(toolId) ?? storeShot ?? catalog?.preview_image_url ?? null,
    iconFit: store?.icon ? "cover" : ((catalog?.icon_fit as "cover" | "contain") ?? "cover"),
    previewFit: appPreviewUrl(toolId) || storeShot ? "cover" : ((catalog?.preview_image_fit as "cover" | "contain") ?? "cover"),
  };
}
