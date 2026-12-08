import { useEffect, useMemo, useRef } from "react";
import { useReducedMotion } from "framer-motion";
import type { CatalogTool } from "@/hooks/useToolsCatalog";
import { appPreviewUrl } from "@/data/previewManifest";
import { cn } from "@/lib/utils";

/*
 * Real app pictures floating around the hero headline, OpenArt style: a few big tiles at the edges,
 * one dim tile behind the words. They drift slowly and lean a little with the pointer (desktop).
 * Decorative only: the strips below the hero are the clickable versions. Phones skip them (the
 * strips sit right under the headline there).
 */
const SLOTS = [
  "left-[3%] top-[14%] w-[24%] rotate-[-4deg]",
  "left-[-2%] top-[46%] w-[20%] rotate-[3deg]",
  "left-[41%] top-[4%] w-[20%] opacity-20",
  "right-[-3%] top-[16%] w-[22%] rotate-[4deg]",
  "bottom-[6%] left-[8%] w-[18%] rotate-[-2deg]",
  "bottom-[4%] right-[7%] w-[19%] rotate-[-3deg]",
];

export function FloatingTiles({ tools }: { tools: CatalogTool[] }) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const pics = useMemo(() => tools.map((t) => appPreviewUrl(t.id)).filter((u): u is string => !!u).slice(0, SLOTS.length), [tools]);

  useEffect(() => {
    const el = ref.current;
    if (!el || reduce || !window.matchMedia("(pointer: fine)").matches) return;
    let raf = 0;
    const move = (e: PointerEvent) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const x = e.clientX / window.innerWidth - 0.5;
        const y = e.clientY / window.innerHeight - 0.5;
        el.style.setProperty("--px", `${x * 18}px`);
        el.style.setProperty("--py", `${y * 14}px`);
      });
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", move);
    };
  }, [reduce]);

  if (pics.length < 4) return null;
  return (
    <div ref={ref} aria-hidden className="pointer-events-none absolute inset-0 -z-10 hidden md:block [mask-image:linear-gradient(to_bottom,#000_70%,transparent)]">
      {pics.map((src, i) => (
        <div
          key={src}
          className={cn("absolute", SLOTS[i])}
          style={{ transform: `translate3d(calc(var(--px,0px) * ${(i % 3) + 1} * 0.5), calc(var(--py,0px) * ${(i % 2) + 1} * 0.6), 0)`, transition: "transform 0.6s cubic-bezier(0.16,1,0.3,1)" }}
        >
          <div
            className="aspect-[4/3] overflow-hidden rounded-[22px] border border-white/10 bg-zinc-900 shadow-[0_40px_80px_-30px_rgb(0_0_0/0.9),0_0_0_1px_rgb(139_92_246/0.08)] motion-safe:animate-[ez-float_9s_ease-in-out_infinite]"
            style={{ animationDelay: `${i * -1.4}s` }}
          >
            <img src={src} alt="" loading={i < 4 ? "eager" : "lazy"} decoding="async" className="h-full w-full object-cover" />
          </div>
        </div>
      ))}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_55%_45%_at_50%_45%,rgb(10_10_12/0.85),transparent_75%)]" />
    </div>
  );
}
