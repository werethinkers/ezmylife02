import { useMemo } from "react";
import type { CatalogTool } from "@/hooks/useToolsCatalog";
import { useQuickLook } from "@/components/store/QuickLook";
import { appPreviewUrl } from "@/data/previewManifest";
import { cn } from "@/lib/utils";
import { FOCUS_RING } from "../styles";

/**
 * Two slow strips of real app pictures moving in opposite directions under the hero, like a film
 * reel of what the store makes. Every tile is a real app with its own original preview, and opens
 * Quick Look. The strip pauses under the pointer; with reduced motion it stands still and scrolls.
 */
export function PreviewWall({ tools }: { tools: CatalogTool[] }) {
  const { openQuickLook } = useQuickLook();
  const rows = useMemo(() => {
    const withPics = tools.filter((t) => appPreviewUrl(t.id)).slice(0, 28);
    const half = Math.ceil(withPics.length / 2);
    return [withPics.slice(0, half), withPics.slice(half)].filter((r) => r.length >= 4);
  }, [tools]);

  if (!rows.length) {
    return (
      <div aria-hidden className="space-y-4">
        {[0, 1].map((r) => (
          <div key={r} className="flex gap-4 overflow-hidden">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="aspect-video w-[300px] shrink-0 animate-pulse rounded-2xl border border-border bg-secondary sm:w-[360px]" />
            ))}
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {rows.map((row, r) => (
        <div key={r} className="ez-fade-x overflow-hidden motion-reduce:overflow-x-auto">
          <ul className="ez-marquee gap-4 motion-reduce:animate-none" data-reverse={r % 2 === 1} style={{ ["--ez-marquee-speed" as string]: `${row.length * 7}s` }}>
            {/* The list is drawn twice so the loop has no seam; the copy is hidden from screen readers. */}
            {[0, 1].map((copy) =>
              row.map((t) => (
                <li key={`${copy}-${t.id}`} aria-hidden={copy === 1 || undefined} className="shrink-0">
                  <button
                    type="button"
                    tabIndex={copy === 1 ? -1 : 0}
                    onClick={() => openQuickLook(t.id)}
                    className={cn(
                      "group relative block aspect-video w-[280px] overflow-hidden rounded-2xl border border-border bg-secondary text-left shadow-soft transition duration-300 hover:-translate-y-1 hover:shadow-soft-lg sm:w-[380px]",
                      FOCUS_RING,
                    )}
                  >
                    <img
                      src={appPreviewUrl(t.id)!}
                      alt={copy === 1 ? "" : `${t.name}: what the app looks like`}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover transition duration-700 ease-out group-hover:scale-[1.05]"
                    />
                    <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-3 pt-10 opacity-0 transition duration-300 group-hover:opacity-100 group-focus-visible:opacity-100">
                      <span className="truncate font-display text-sm font-semibold text-white">{t.name}</span>
                      <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-950">Try it</span>
                    </span>
                  </button>
                </li>
              )),
            )}
          </ul>
        </div>
      ))}
    </div>
  );
}
