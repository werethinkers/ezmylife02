import { useState } from "react";
import { CONTAINER_CLASS } from "@/components/Container";
import { Link } from "react-router-dom";
import { ArrowUpRight, X } from "lucide-react";
import { useToolsCatalog } from "@/hooks/useToolsCatalog";
import { AppIcon } from "@/components/store/AppIcon";
import { ROLES, CONTEXT_AWARE } from "../workflows";
import { suggestNext, useJourney, useRecordVisit } from "../lib/journey";
import { cn } from "@/lib/utils";
import { FOCUS_RING } from "@/components/modern/styles";
import { MICRO, PANEL } from "./Workspace";

/**
 * Shown on every app: the follow-on apps this person is likely to need next. Apps that read the
 * shared client and numbers say so, because the details carry over without retyping.
 */
export function NextApps({
  toolId,
  variant = "default",
  pinned,
}: {
  toolId: string;
  /** "refined": inside an app's own column, so without the page's side padding. */
  variant?: "default" | "refined";
  /** Shows exactly these apps instead of the learned/journey suggestions — for a page whose
   * design calls out specific cross-sell apps by name. Opt-in; every other caller keeps the
   * dynamic, role-aware suggestions. */
  pinned?: string[];
}) {
  useRecordVisit(toolId);
  const { data: j, update } = useJourney();
  const { data: catalog = [] } = useToolsCatalog();
  const [hidden, setHidden] = useState(false);
  const live = (id: string) => catalog.some((t) => t.id === id && t.is_live);
  const next = pinned ? pinned.filter(live).map((id) => ({ id, learned: false, why: undefined as string | undefined })) : suggestNext(toolId, j, live);
  const rolesHere = ROLES.filter((r) => r.steps.some((s) => s.toolId === toolId));
  if (hidden || !next.length) return null;
  const carry = CONTEXT_AWARE.has(toolId);

  return (
    <section className={cn(variant === "default" ? cn(CONTAINER_CLASS, "py-8") : "mt-10")} aria-label="Apps you may need next">
      <div className="flex min-h-8 flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className={MICRO}>Pairs well with</h2>
        {carry && <span className="text-xs text-black/60 dark:text-white/60">Your details carry over</span>}
        {rolesHere.length > 1 && (
          <select
            value={j.role ?? ""}
            onChange={(e) => update({ role: e.target.value || undefined })}
            className="ml-auto h-8 max-w-[11rem] rounded-full border border-black/10 bg-white px-3 text-xs dark:border-white/15 dark:bg-surfaceDark"
            aria-label="Tailor suggestions to what you do"
          >
            <option value="">I am a…</option>
            {rolesHere.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        )}
        <button
          type="button"
          onClick={() => setHidden(true)}
          className={cn("flex h-8 w-8 items-center justify-center rounded-full text-black/60 hover:bg-black/5 dark:text-white/60 dark:hover:bg-white/10", FOCUS_RING, rolesHere.length > 1 ? "" : "ml-auto")}
          aria-label="Hide suggestions"
        >
          <X className="h-3.5 w-3.5" aria-hidden />
        </button>
      </div>
      <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {next.map((s) => {
          const t = catalog.find((x) => x.id === s.id);
          if (!t) return null;
          return (
            <Link key={s.id} to={`/tool/${s.id}`} className={cn(PANEL, "spotlight-card motion-card group flex items-center gap-3 p-3.5", FOCUS_RING)}>
              <AppIcon toolId={t.id} category={t.category} name={t.name} size="sm" className="h-10 w-10" />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-sm font-semibold leading-tight">{t.name}</span>
                <span className="mt-0.5 line-clamp-2 text-xs text-black/60 dark:text-white/60">
                  {s.learned ? "You often open this next" : s.why ?? t.description}
                  {CONTEXT_AWARE.has(s.id) && carry ? " · pre-filled" : ""}
                </span>
              </span>
              <ArrowUpRight className="card-arrow h-4 w-4 shrink-0" aria-hidden />
            </Link>
          );
        })}
      </div>
    </section>
  );
}
