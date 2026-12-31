import type { ReactNode } from "react";
import { CONTAINER_CLASS } from "@/components/Container";
import { Link } from "react-router-dom";
import { ArrowUpRight, Cloud, HardDrive, Loader2 } from "lucide-react";
import { useToolsCatalog } from "@/hooks/useToolsCatalog";
import { nameFromId, useStaticToolName } from "@/hooks/useStaticToolName";
import { AppIcon } from "@/components/store/AppIcon";
import { CreditCostBadge } from "@/components/tools/CreditCostBadge";
import { useToolPricing } from "@/hooks/useToolPricing";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";
import { usePreview } from "../lib/preview";
import { FOCUS_RING } from "@/components/modern/styles";
import { MICRO, PANEL, WorkspaceIntro } from "./Workspace";

/**
 * The common frame for every app built on the shared engines, so all of them look and behave
 * the same: what it does in one line, the app itself, the apps it leads on to. Its name, price and
 * progress are in the page's own bar; its steps are in "About" below it.
 */
export function AppShell({
  toolId,
  intro,
  related,
  syncState,
  children,
  priceNote,
  makeoverHero,
}: {
  toolId: string;
  intro: string;
  steps?: string[];
  related?: string[];
  syncState?: "local" | "syncing" | "synced" | "error";
  children: ReactNode;
  wide?: boolean;
  priceNote?: string;
  /** The LinkedIn Profile Makeover's extras: the new-account offer, and initials on the related apps. */
  makeoverHero?: boolean;
}) {
  const { data: catalog = [] } = useToolsCatalog();
  const preview = usePreview();
  const tool = catalog.find((t) => t.id === toolId);
  const { isFetched: catalogLoaded } = useToolsCatalog();
  const staticName = useStaticToolName(toolId, !preview && !tool && (catalogLoaded || catalog.length > 0));
  const name = preview?.name ?? tool?.name ?? staticName ?? nameFromId(toolId);
  const category = preview?.category ?? tool?.category;
  const { user } = useAuth();
  const { creditCost, isLoading: priceLoading } = useToolPricing(toolId);

  return (
    <div className={cn(CONTAINER_CLASS, "pb-5 pt-4")}>
      {/* The page's own bar (components/tools/ToolBar.tsx) names the app and its price; this block shows only where there is no such bar. */}
      <header data-app-title className="mb-4 flex min-w-0 items-center gap-3">
        <AppIcon toolId={toolId} category={category} name={name} size="sm" />
        <h1 className="font-display text-xl font-bold leading-tight sm:text-2xl">{name}</h1>
        {!preview && <CreditCostBadge toolId={toolId} />}
      </header>

      <WorkspaceIntro intro={intro} free={!preview && !priceLoading && creditCost === 0}>
        {preview && <span className="rounded-full bg-sun px-2.5 py-0.5 font-bold text-ink">Preview · price is set when the team approves</span>}
        {priceNote && <span>{priceNote}</span>}
        {/* An offer for new accounts: someone already signed in has had it. */}
        {makeoverHero && !user && <span>100 free credits for new accounts</span>}
        {syncState && <SyncChip state={syncState} />}
      </WorkspaceIntro>

      <div className="mt-4">{children}</div>

      {related && related.length > 0 && <RelatedApps ids={related} monograms={makeoverHero} />}
    </div>
  );
}

function SyncChip({ state }: { state: "local" | "syncing" | "synced" | "error" }) {
  const map = {
    local: { Icon: HardDrive, text: "Saved on this device", cls: "text-muted-foreground" },
    syncing: { Icon: Loader2, text: "Saving…", cls: "text-muted-foreground" },
    synced: { Icon: Cloud, text: "Saved to your account", cls: "text-emerald-600 dark:text-emerald-400" },
    error: { Icon: HardDrive, text: "Saved on this device (sync failed)", cls: "text-amber-700 dark:text-amber-400" },
  } as const;
  const { Icon, text, cls } = map[state];
  return (
    <span className={cn("inline-flex items-center gap-1 text-[11px]", cls)}>
      <Icon className={cn("h-3.5 w-3.5", state === "syncing" && "animate-spin")} /> {text}
    </span>
  );
}

/** "Pairs well with": the apps this one leads on to. */
export function RelatedApps({ ids, title = "Pairs well with", monograms }: { ids: string[]; title?: string; monograms?: boolean }) {
  const { data: catalog = [] } = useToolsCatalog();
  const apps = ids.map((id) => catalog.find((t) => t.id === id && t.is_live)).filter(Boolean) as typeof catalog;
  if (!apps.length) return null;
  return (
    <section className="mt-10">
      <h2 className={MICRO}>{title}</h2>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {apps.map((t) => (
          <Link key={t.id} to={`/tool/${t.id}`} className={cn(PANEL, "spotlight-card motion-card group flex items-center gap-3 p-3.5", FOCUS_RING)}>
            <AppIcon toolId={t.id} category={t.category} name={t.name} size="sm" className="h-10 w-10" initialsOnly={monograms} />
            <div className="min-w-0 flex-1">
              {/* Two lines, never cut with "…" in the middle of a name ("Job Hunt Command C…"). */}
              <p className="line-clamp-2 text-sm font-semibold leading-tight">{t.name}</p>
              <p className="mt-0.5 line-clamp-1 text-xs text-black/60 dark:text-white/60">{t.description}</p>
            </div>
            <ArrowUpRight className="card-arrow h-4 w-4 shrink-0" aria-hidden />
          </Link>
        ))}
      </div>
    </section>
  );
}
