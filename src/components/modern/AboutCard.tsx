import { useState } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { CARD, TILE } from "./styles";

/** "About this app / website / studio / card" — expandable pitch, give/get lists and a tag-chip row. */
export function AboutCard({
  title,
  description,
  giveItems,
  getItems,
  tags,
}: {
  title: string;
  description?: string;
  giveItems: string[];
  getItems: string[];
  tags: string[];
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <section className={cn("p-5 md:p-7", CARD)}>
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-display text-xl font-bold">{title}</h2>
        {description && (
          <button type="button" onClick={() => setExpanded((e) => !e)} className="shrink-0 text-sm font-bold text-orangeCta md:hidden">
            {expanded ? "Show less" : "Read more →"}
          </button>
        )}
      </div>

      {description && (
        <p className={cn("mt-2 max-w-3xl text-[15px] leading-relaxed text-black/70 dark:text-white/70", expanded ? "" : "line-clamp-3 md:line-clamp-none")}>
          {description}
        </p>
      )}

      <div className="mt-5 grid gap-3 md:grid-cols-2">
        <div className={TILE}>
          <p className="text-xs font-bold uppercase tracking-wider text-black/60 dark:text-white/60">What you give</p>
          <ul className="mt-2 space-y-1.5 text-[14px] text-black/75 dark:text-white/80">
            {giveItems.map((g) => (
              <li key={g} className="flex items-start gap-2">
                <span aria-hidden className="mt-0.5 font-bold text-orangeCta">•</span>
                <span>{g}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className={TILE}>
          <p className="text-xs font-bold uppercase tracking-wider text-orangeCta">What you get</p>
          <ul className="mt-2 space-y-1.5 text-[14px] text-black/75 dark:text-white/80">
            {getItems.map((g) => (
              <li key={g} className="flex items-start gap-2">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-limePill" aria-hidden />
                <span>{g}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {tags.length > 0 && (
        <div className="mt-5 flex flex-nowrap gap-2 overflow-x-auto no-scrollbar pt-1">
          {tags.map((t) => (
            <span key={t} className="shrink-0 whitespace-nowrap rounded-full bg-black/[0.06] px-3 py-1 text-xs font-medium dark:bg-white/10">
              {t}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
