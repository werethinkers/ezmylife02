import { useState } from "react";
import { storeImagesFor } from "@/data/storeImages";
import { cn } from "@/lib/utils";

/** The item's own store screenshots (public/store-images), as a swipeable strip. Renders nothing if it has none. */
export function StoreScreenshots({ id, name, className }: { id: string; name: string; className?: string }) {
  const shots = storeImagesFor(id)?.screenshots ?? [];
  const [gone, setGone] = useState<Set<string>>(new Set());
  const list = shots.filter((s) => !gone.has(s));
  if (!list.length) return null;
  return (
    <div className={cn("-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 no-scrollbar", className)}>
      {list.map((src, i) => (
        <img
          key={src}
          src={src}
          alt={`${name}: screenshot ${i + 1}`}
          loading="lazy"
          decoding="async"
          onError={() => setGone((g) => new Set(g).add(src))}
          className="aspect-[9/16] h-72 w-auto shrink-0 snap-start rounded-2xl border border-zinc-200 object-cover shadow-soft-sm dark:border-zinc-800 md:h-96"
        />
      ))}
    </div>
  );
}
