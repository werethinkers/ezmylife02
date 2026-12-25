import { useState, type CSSProperties } from "react";
import { storeImagesFor } from "@/data/storeImages";
import { cn } from "@/lib/utils";

/** The item's own store screenshots (public/store-images): a swipeable strip on phones, one row that fits the column
 *  from md up (no stray indent, nothing cut off at the right). Renders nothing if it has none. */
export function StoreScreenshots({ id, name, className }: { id: string; name: string; className?: string }) {
  const shots = storeImagesFor(id)?.screenshots ?? [];
  const [gone, setGone] = useState<Set<string>>(new Set());
  const list = shots.filter((s) => !gone.has(s));
  if (!list.length) return null;
  return (
    <div
      className={cn(
        "-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 no-scrollbar",
        "md:mx-0 md:grid md:snap-none md:grid-cols-[repeat(var(--shots),minmax(0,216px))] md:overflow-visible md:px-0 md:pb-0",
        className,
      )}
      style={{ "--shots": list.length } as CSSProperties}
    >
      {list.map((src, i) => (
        <img
          key={src}
          src={src}
          alt={`${name}: screenshot ${i + 1}`}
          loading="lazy"
          decoding="async"
          onError={() => setGone((g) => new Set(g).add(src))}
          className="aspect-[9/16] h-72 w-auto shrink-0 snap-start rounded-2xl border border-zinc-200 object-cover shadow-soft-sm dark:border-zinc-800 md:h-auto md:w-full"
        />
      ))}
    </div>
  );
}
