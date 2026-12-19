import type { SyntheticEvent } from "react";

export const TOOL_ICON_FALLBACK = "/icons/tool-fallback.svg";

/**
 * onError for a tool icon <img>: swaps a missing file (a stale icon_url) for the plain app icon.
 * It checks the current src, because React keeps listening after `onerror = null`, so a missing
 * fallback file would otherwise reload forever.
 */
export function onToolIconError(e: SyntheticEvent<HTMLImageElement>) {
  const img = e.currentTarget;
  if (img.getAttribute("src") === TOOL_ICON_FALLBACK) return;
  img.src = TOOL_ICON_FALLBACK;
}
