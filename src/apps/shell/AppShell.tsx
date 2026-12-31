import { useEffect, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Cloud, HardDrive, Loader2, ShieldCheck } from "lucide-react";
import { useToolsCatalog } from "@/hooks/useToolsCatalog";
import { useStaticToolName } from "@/hooks/useStaticToolName";
import { AppIcon } from "@/components/store/AppIcon";
import { CreditCostBadge } from "@/components/tools/CreditCostBadge";
import { useToolPricing } from "@/hooks/useToolPricing";
import { useAuth } from "@/contexts/AuthContext";
import { badgeInitials } from "../flagship/intakeSteps";
import { GUIDE_DOCK_EVENT, GUIDE_DOCK_ID } from "@/components/guide/dock";
import { cn } from "@/lib/utils";
import { GiveGet } from "@/components/brand/GiveGet";
import { appGiveGetOf } from "@/data/appKind";
import { usePreview } from "../lib/preview";

/**
 * The common frame for every app built on the shared engines, so all of them look and behave
 * the same: icon, name, one-line purpose, price, how it works, the app itself, related apps.
 */
export function AppShell({
  toolId,
  intro,
  steps,
  related,
  syncState,
  children,
  wide,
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
  /** The LinkedIn Profile Makeover's page frame: a lime initials badge, the title and one line, and three
   *  short pills (the page's own bar above already holds the breadcrumb), in place of the shared icon, price badge, give/get strip and step pills. Opt-in: every other app keeps its header. */
  makeoverHero?: boolean;
}) {
  // Tell the guide its place in this header exists (and, on leaving, that it is gone).
  useEffect(() => {
    window.dispatchEvent(new Event(GUIDE_DOCK_EVENT));
    return () => {
      window.setTimeout(() => window.dispatchEvent(new Event(GUIDE_DOCK_EVENT)), 0);
    };
  }, []);
  const { data: catalog = [] } = useToolsCatalog();
  const preview = usePreview();
  const tool = catalog.find((t) => t.id === toolId);
  const { isFetched: catalogLoaded } = useToolsCatalog();
  const staticName = useStaticToolName(toolId, !preview && !tool && (catalogLoaded || catalog.length > 0));
  const name = preview?.name ?? tool?.name ?? staticName ?? "App";
  const category = preview?.category ?? tool?.category;
  const { creditCost } = useToolPricing(toolId);
  const { user } = useAuth();

  if (makeoverHero) {
    return (
      <div className={cn("mx-auto w-full px-4 py-5 md:py-8", wide ? "max-w-7xl" : "max-w-6xl")}>
        <header className="flex flex-wrap items-start gap-x-6 gap-y-4 pb-8 pt-2">
          <div data-app-title aria-hidden className="flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-[20px] bg-[#C6EA5F] font-display text-[26px] font-bold text-[#111111]">
            {badgeInitials(name)}
          </div>
          <div data-app-title className="min-w-0 flex-1 basis-80">
            <h1 className="font-display text-[34px] font-bold leading-[1.12] tracking-tight text-[#111111] dark:text-[#F4F4F7] sm:text-[44px]">{name}</h1>
            <p className="mt-3 max-w-[700px] text-[19px] leading-snug text-black/75 dark:text-[#D4D4DC] sm:text-[21px]">{intro}</p>
            <ul className="mt-5 flex flex-wrap gap-2.5 text-[16px]">
              {!preview && (
                <li className="rounded-full bg-[#FF8A5B] px-4 py-1.5 font-bold text-[#111111]">
                  {creditCost} credits per report
                </li>
              )}
              <li className="rounded-full bg-[#DCFCE7] px-4 py-1.5 font-semibold text-[#14532D] dark:bg-[#11382F] dark:text-[#2DD4A7]">Credits only when it works</li>
              {/* An offer for new accounts: someone already signed in has had it. */}
              {!user && <li className="rounded-full bg-black/[0.06] px-4 py-1.5 font-medium text-[#3F3F46] dark:bg-[#1F1F25] dark:text-[#D4D4DC]">100 free credits for new accounts</li>}
            </ul>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {syncState && <SyncChip state={syncState} />}
            {/* Tik's place on app pages (components/guide/Guide.tsx), so the guide never floats over the result. */}
            <span id={GUIDE_DOCK_ID} className="inline-flex" />
          </div>
        </header>
        <div>{children}</div>
        {related && related.length > 0 && <RelatedApps ids={related} monograms />}
      </div>
    );
  }

  return (
    <div className={cn("mx-auto w-full px-4 py-5 md:py-8", wide ? "max-w-7xl" : "max-w-6xl")}>
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div data-app-title className="flex min-w-0 items-start gap-3 sm:gap-4">
          <AppIcon toolId={toolId} category={category} name={name} size="sm" />
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-extrabold leading-tight tracking-tight sm:text-3xl">{name}</h1>
            <p className="mt-1.5 max-w-2xl text-[16px] text-muted-foreground">{intro}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          {preview ? (
            <span className="rounded-full border-2 border-ink bg-sun px-2.5 py-0.5 text-xs font-bold text-ink">Preview · price is set when the team approves</span>
          ) : (
            <CreditCostBadge toolId={toolId} />
          )}
          {priceNote && <span className="text-xs text-muted-foreground">{priceNote}</span>}
          {syncState && <SyncChip state={syncState} />}
          {/* Tik's place on app pages (components/guide/Guide.tsx), so the guide never floats over the result. */}
          <span id={GUIDE_DOCK_ID} className="inline-flex" />
        </div>
      </header>

      {category && <GiveGet className="mt-4 max-w-2xl" {...appGiveGetOf(toolId, category)} time={null} />}

      {steps && steps.length > 0 && (
        <ol className="mt-4 flex min-w-0 max-w-full snap-x gap-2 overflow-x-auto pb-1 text-[13px] font-semibold text-foreground no-scrollbar" aria-label="How to use it">
          {steps.map((s, i) => (
            <li key={s} className="flex shrink-0 snap-start items-center gap-2 rounded-full border-2 border-ink bg-card px-3 py-1.5 text-card-foreground">
              <span className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-ink bg-sun text-[11px] font-bold text-ink">{i + 1}</span>
              {s}
            </li>
          ))}
          <li className="flex shrink-0 items-center gap-1.5 rounded-full px-2 py-1.5">
            <ShieldCheck className="h-4 w-4 text-teal" /> Credits only when it works
          </li>
        </ol>
      )}

      <div className="mt-5">{children}</div>

      {related && related.length > 0 && <RelatedApps ids={related} />}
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

export function RelatedApps({ ids, title = "Works well with", monograms }: { ids: string[]; title?: string; monograms?: boolean }) {
  const { data: catalog = [] } = useToolsCatalog();
  const apps = ids.map((id) => catalog.find((t) => t.id === id && t.is_live)).filter(Boolean) as typeof catalog;
  if (!apps.length) return null;
  return (
    <section className="mt-12 border-t-2 border-ink pt-6">
      <h2 className="font-display text-lg font-bold">{title}</h2>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {apps.map((t) => (
          <Link
            key={t.id}
            to={`/tool/${t.id}`}
            className="block-card block-lift group flex items-center gap-3 p-3"
          >
            <AppIcon toolId={t.id} category={t.category} name={t.name} size="sm" className="h-10 w-10" initialsOnly={monograms} />
            <div className="min-w-0">
              {/* Two lines, never cut with "…" in the middle of a name ("Job Hunt Command C…"). */}
              <p className="line-clamp-2 text-[15px] font-bold leading-tight">{t.name}</p>
              <p className="line-clamp-1 text-xs text-muted-foreground">{t.description}</p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
