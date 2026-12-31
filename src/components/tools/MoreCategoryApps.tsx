import { useId, useState } from "react";
import { CONTAINER_CLASS } from "@/components/Container";
import { Link } from "react-router-dom";
import { APPS } from "@/apps/registry";
import { useToolsCatalog } from "@/hooks/useToolsCatalog";
import { categoryInfo } from "@/data/goals";
import { cn } from "@/lib/utils";
import { FOCUS, SURFACE } from "@/apps/flagship/intakeStyles";

const MAX = 12;

/** "More Jobs & Careers apps": a closed accordion of the category's other live apps as pill links, then a link to all apps. */
export function MoreCategoryApps({ toolId, category }: { toolId: string; category: string }) {
  const { data: catalog = [] } = useToolsCatalog();
  const id = useId();
  const [open, setOpen] = useState(false);
  const related = new Set((APPS[toolId] as { related?: string[] } | undefined)?.related ?? []);
  const apps = catalog.filter((t) => t.category === category && t.is_live && t.id !== toolId && !related.has(t.id)).slice(0, MAX);
  if (!apps.length) return null;
  return (
    <section className={cn(CONTAINER_CLASS, "pb-12")}>
      <div className={cn(SURFACE, "overflow-hidden")}>
        <h3 className="m-0">
          <button
            type="button"
            id={`${id}-h`}
            aria-expanded={open}
            aria-controls={`${id}-p`}
            onClick={() => setOpen((o) => !o)}
            className={cn("flex min-h-[84px] w-full items-center gap-4 px-6 py-4 text-left transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.04]", FOCUS)}
          >
            <span className="min-w-0 flex-1">
              <span className="block font-display text-[21px] font-semibold text-[#111111] dark:text-[#F4F4F7]">More {category} apps</span>
              <span className="block text-[16px] text-black/70 dark:text-[#C9C9D2]">
                {apps.length} more apps for {categoryInfo(category).line.replace(/\.$/, "").toLowerCase()}
              </span>
            </span>
            <span aria-hidden className={cn("flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full text-[22px] font-semibold leading-none", open ? "bg-[#F472D0] text-[#111111]" : "bg-black/[0.06] text-[#111111] dark:bg-[#26262D] dark:text-[#F4F4F7]")}>
              {open ? "−" : "+"}
            </span>
          </button>
        </h3>
        <ul id={`${id}-p`} role="region" aria-labelledby={`${id}-h`} hidden={!open} className="li-panel m-0 flex list-none flex-wrap gap-3 px-6 pb-7 pt-1">
          {apps.map((t) => (
            <li key={t.id}>
              <Link
                to={`/tool/${t.id}`}
                className={cn("inline-flex min-h-12 items-center rounded-full border border-black/15 bg-black/[0.03] px-5 text-[17px] font-medium text-[#111111] hover:border-[#F472D0] dark:border-[#3A3A42] dark:bg-[#18181C] dark:text-[#F4F4F7]", FOCUS)}
              >
                {t.name}
              </Link>
            </li>
          ))}
        </ul>
      </div>
      <p className="mt-8 text-center">
        <Link to="/ai-apps" className={cn("inline-flex min-h-12 items-center text-[18px] font-bold text-[#B21F85] hover:underline dark:text-[#F472D0]", FOCUS)}>
          See all apps on EZYOURLIFE →
        </Link>
      </p>
    </section>
  );
}
