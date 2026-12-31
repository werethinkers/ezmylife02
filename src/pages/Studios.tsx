import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { HardHat, Package, ScanEye } from "lucide-react";
import { PageSeo } from "@/components/seo/PageSeo";
import { useToolsCatalog, type CatalogTool } from "@/hooks/useToolsCatalog";
import { useAppCountLabel } from "@/lib/appCount";
import { seoFor } from "@/lib/seo/pages";
import { STUDIO_TABS } from "@/data/studios";
import { POPULAR_STUDIO_IDS } from "@/data/studioPicks";
import { cn } from "@/lib/utils";
import { ModernPage } from "@/components/modern/ModernPage";
import { storeImagesFor } from "@/data/storeImages";
import { ToolCard } from "@/components/modern/ToolCard";
import { Kinetic } from "@/components/modern/motion/Kinetic";
import { STAGE_DOTS, ShowcaseCard } from "@/components/modern/ShowcaseCard";
import type { DoodleSet } from "@/components/modern/CardDoodles";
import { SitesContact } from "@/components/modern/SitesContact";
import { CardSkeleton, CtaBand, EmptyState, SearchField, SectionHead, ShowMore } from "@/components/modern/ui";
import { BTN_BASE, BTN_PRIMARY, CARD_DARK, FOCUS_RING, HERO_PANEL, HERO_TITLE, PILL_ROW, STICKER, TEXT_SOFT, pillClass } from "@/components/modern/styles";
import { Container } from "@/components/Container";

/** Studios per batch of the grid. */
const BATCH = 18;
const GRID = "grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3";

/** Three studios that hand their work to one another: the hero's launch pipeline. */
const PIPELINE = [
  { id: "brand-identity-studio", gives: "Logos + palette", tone: "text-limePill" },
  { id: "packaging-design-studio", gives: "Pre-filled handoff", tone: "text-pinkCta" },
  { id: "productvision-360", gives: "Multi-angle shots", tone: "text-white/80" },
];
const HERO_IDS = ["pitch-deck-builder", "brand-identity-studio"];

interface SiteStudio {
  id?: string;
  name: string;
  get: string;
  /** Where it opens; one without it is still to come. */
  to?: string;
  Icon: typeof ScanEye;
  gradient: string;
  doodles: DoodleSet;
  chips: string[];
}
/** The Sites group: apps for roads, solar plants and construction. Not in the catalogue yet, so it is listed here. */
const SITES: SiteStudio[] = [
  { id: "site-watch", name: "Site Watch", get: "Problems spotted, tasks sent and proof of work", to: "/studios/site-watch", Icon: ScanEye, gradient: "from-emerald-700 to-green-800", doodles: "data", chips: ["Problems spotted", "Tasks sent", "Proof of work"] },
  { name: "Site Attendance", get: "Who was on site, when, with proof", Icon: HardHat, gradient: "from-blue-600 to-indigo-700", doodles: "team", chips: [] },
  { name: "Material Tracker", get: "Stock counts from photos", Icon: Package, gradient: "from-amber-600 to-orange-700", doodles: "stock", chips: [] },
];

function SiteMedia({ id, Icon, get, gradient }: { id?: string; Icon: typeof ScanEye; get: string; gradient: string }) {
  const shots = (id && storeImagesFor(id)?.screenshots.slice(0, 3)) || [];
  if (shots.length) {
    return (
      <div className="flex h-full w-full transition-transform duration-300 motion-safe:group-hover:scale-[1.03]">
        {shots.map((src) => (
          <img key={src} src={src} alt="" loading="lazy" className="h-full min-w-0 flex-1 object-cover object-top" />
        ))}
      </div>
    );
  }
  return (
    <div className={cn("flex h-full w-full items-center gap-3 bg-gradient-to-br p-5 text-white", gradient)}>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/20">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <p className="line-clamp-2 max-w-[16rem] text-sm font-semibold leading-snug text-white">You get: {get.toLowerCase()}</p>
    </div>
  );
}

function SitesSection() {
  return (
    <section id="sites" aria-labelledby="sites-h" className="scroll-mt-28 space-y-6 pt-4">
      <SectionHead
        id="sites-h"
        className="mb-0"
        eyebrow="New"
        title="Sites"
        line="Roads, solar plants and construction sites, watched and followed up."
        action={<span className="shrink-0 text-xs font-semibold opacity-65">1 studio, 2 coming soon</span>}
      />
      <div className={GRID}>
        {SITES.map((s) => (
          <ShowcaseCard
            key={s.name}
            media={<SiteMedia id={s.id} Icon={s.Icon} get={s.get} gradient={s.gradient} />}
            title={s.name}
            line={`You get: ${s.get.toLowerCase()}.`}
            facts={{ icon: s.Icon, label: "Studio · Sites", badge: s.to ? "✦ Multi-Step Output" : "✦ Coming soon", chips: s.chips, doodles: s.doodles }}
            price={s.to ? "Live" : "Coming soon"}
            colors={STAGE_DOTS}
            open={s.to ? { label: "Open Studio", to: s.to, name: `Open ${s.name}` } : undefined}
            note="Coming soon"
            label={s.name}
          />
        ))}
      </div>
      <SitesContact />
    </section>
  );
}

const Studios = () => {
  const countLabel = useAppCountLabel();
  const { data: catalog = [] } = useToolsCatalog();
  const [params, setParams] = useSearchParams();
  const { hash } = useLocation();
  const byId = useMemo(() => new Map(catalog.filter((t) => t.is_live).map((t) => [t.id, t])), [catalog]);
  const groups = useMemo(
    () => STUDIO_TABS.map((t) => ({ tab: t, tools: t.ids.map((id) => byId.get(id)).filter((x): x is CatalogTool => !!x) })).filter((g) => g.tools.length > 0),
    [byId],
  );
  const popular = useMemo(() => POPULAR_STUDIO_IDS.map((id) => byId.get(id)).filter((x): x is CatalogTool => !!x), [byId]);
  // The live Sites studios count too, so the group pills always add up to the "All" pill.
  const liveSites = SITES.filter((s) => s.to);
  const total = groups.reduce((n, g) => n + g.tools.length, 0) + liveSites.length;

  const q = params.get("q") ?? "";
  const query = q.trim().toLowerCase();
  const results = useMemo(
    () =>
      query
        ? groups.flatMap((g) => g.tools).filter((t) => `${t.name} ${t.description} ${t.category} ${(t.tool_types ?? []).join(" ")}`.toLowerCase().includes(query))
        : [],
    [groups, query],
  );
  const siteResults = query ? SITES.filter((s) => `${s.name} ${s.get} sites`.toLowerCase().includes(query)) : [];
  const setQuery = (v: string) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        if (v) n.set("q", v);
        else n.delete("q");
        return n;
      },
      { replace: true },
    );

  // ?tab=<group id> or ?tab=sites shows one group; no tab shows everything.
  const tabParam = params.get("tab");
  const tab = tabParam === "sites" || groups.some((g) => g.tab.id === tabParam) ? tabParam : null;
  const pick = (id: string | null) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        if (id) n.set("tab", id);
        else n.delete("tab");
        return n;
      },
      { replace: true },
    );

  // Links such as /studios#sites open that group.
  useEffect(() => {
    const id = hash.slice(1);
    if (!id) return;
    if (groups.some((g) => g.tab.id === id)) pick(id);
    const frame = requestAnimationFrame(() => document.getElementById(id === "sites" ? "sites" : "all")?.scrollIntoView({ block: "start" }));
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the address or the loaded groups change
  }, [hash, groups.length]);

  const [limit, setLimit] = useState(BATCH);
  useEffect(() => setLimit(BATCH), [tab, query]);
  const activeTab = groups.find((g) => g.tab.id === tab);
  // Everything: the favourites first, then group by group, each studio once.
  const list = useMemo(() => {
    if (query) return results;
    if (activeTab) return activeTab.tools;
    return [...new Set([...popular, ...groups.flatMap((g) => g.tools)])];
  }, [query, results, activeTab, popular, groups]);
  const heroStudios = HERO_IDS.map((id) => byId.get(id)).filter((x): x is CatalogTool => !!x);
  const pipeline = PIPELINE.map((p) => ({ ...p, tool: byId.get(p.id) })).filter((p) => !!p.tool);

  return (
    <ModernPage section="studios">
      <PageSeo
        {...seoFor("/studios", countLabel)}
        keywords="business plan maker, ai resume builder, catalogue photos, pitch deck maker, ezyourlife studios"
        jsonLd={{ "@context": "https://schema.org", "@type": "CollectionPage", name: "Studios", url: "https://ezyourlife.com/studios" }}
      />

      <main className="min-h-[75vh] pb-4 pt-8">
        <Container className="space-y-9">
          <section className={cn(CARD_DARK, HERO_PANEL, "gap-7 p-7 sm:p-10")}>
            <div className="min-w-0 space-y-4 lg:col-span-7">
              <span className={STICKER}>{groups.length > 0 ? `${total} ` : ""}flagship studios</span>
              <Kinetic as="h1" className={HERO_TITLE}>
                Full creative &amp; strategy studios—without hiring an agency.
              </Kinetic>
              <p className="max-w-xl text-sm text-white/75 sm:text-base">
                Big jobs, finished for you. Answer a few plain questions, watch each part being built, and take away a finished plan, report, resume or set of pictures. Then hand it to the next studio.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                {heroStudios[0] && (
                  <Link to={`/tool/${heroStudios[0].id}`} className={cn(BTN_PRIMARY, "px-5 py-2.5")}>
                    Launch {heroStudios[0].name}
                  </Link>
                )}
                {heroStudios[1] && (
                  <Link to={`/tool/${heroStudios[1].id}`} className={cn(BTN_BASE, "magnetic-btn bg-white/10 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/20")}>
                    Try {heroStudios[1].name}
                  </Link>
                )}
              </div>
            </div>
            <div className="min-w-0 space-y-3 rounded-2xl border border-white/10 bg-white/[0.06] p-5 lg:col-span-5">
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-limePill">
                <span className="live-dot-pulse" aria-hidden /> Connected launch pipeline
              </div>
              <ol className="space-y-2.5 text-xs">
                {(pipeline.length ? pipeline : PIPELINE.map((p) => ({ ...p, tool: undefined }))).map((p, i) => (
                  <li key={p.id}>
                    <Link to={`/tool/${p.id}`} className={cn("pipeline-step flex items-center justify-between gap-3 rounded-xl p-2.5", `pipeline-step-${i + 1}`, FOCUS_RING)}>
                      <span className="min-w-0 truncate font-semibold">
                        {i + 1}. {p.tool?.name ?? "…"}
                      </span>
                      <span className={cn("shrink-0 font-bold", p.tone)}>{p.gives}</span>
                    </Link>
                  </li>
                ))}
              </ol>
            </div>
          </section>

          <div id="all" className="scroll-mt-24 space-y-9">
            <div className="space-y-3">
              <div className={PILL_ROW} role="group" aria-label="Studio groups">
                <button type="button" aria-pressed={!tab} onClick={() => pick(null)} className={pillClass(!tab)}>
                  All <span className="tabular-nums opacity-65">{total}</span>
                </button>
                {groups.map((g) => (
                  <button key={g.tab.id} type="button" aria-pressed={tab === g.tab.id} onClick={() => pick(g.tab.id)} className={pillClass(tab === g.tab.id)}>
                    {g.tab.label} <span className="tabular-nums opacity-65">{g.tools.length}</span>
                  </button>
                ))}
                <button type="button" aria-pressed={tab === "sites"} onClick={() => pick("sites")} className={pillClass(tab === "sites")}>
                  Sites <span className="opacity-65">{liveSites.length}</span>
                </button>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className={cn("text-sm", TEXT_SOFT)} aria-live="polite">
                  {query ? `${results.length + siteResults.length} studios match “${q.trim()}”.` : activeTab ? activeTab.tab.line : "100 free credits to start. Pay only when you get a result."}
                </p>
                <SearchField value={q} onChange={setQuery} placeholder="Search: business plan, resume…" label="Search studios" className="bg-white sm:max-w-xs dark:bg-surfaceDark" />
              </div>
            </div>

            {tab !== "sites" || query ? (
              groups.length === 0 ? (
                <div className={GRID}>
                  {[0, 1, 2].map((i) => (
                    <CardSkeleton key={i} />
                  ))}
                </div>
              ) : list.length > 0 ? (
                <div>
                  <div className={GRID} key={tab ?? "all"}>
                    {list.slice(0, limit).map((t) => (
                      <ToolCard key={t.id} tool={t} />
                    ))}
                  </div>
                  <ShowMore shown={Math.min(limit, list.length)} total={list.length} what="studios" onMore={() => setLimit((n) => n + BATCH)} />
                </div>
              ) : (
                siteResults.length === 0 && <EmptyState message="No studios match that search." action="Clear search" onAction={() => setQuery("")} />
              )
            ) : null}

            {(query ? siteResults.length > 0 : !tab || tab === "sites") && <SitesSection />}
          </div>
        </Container>

        <section className="mt-16">
          <Container>
            <CtaBand chip="Not sure?" title="Not sure which one you need?" line="Tell us your type of business and we show the apps and studios people like you use most.">
              <Link to="/explore" className={BTN_PRIMARY}>
                Find by business type
              </Link>
              <Link to="/ai-apps" className={cn(BTN_BASE, "border border-white/25 px-5 py-3 text-sm font-bold text-white hover:bg-white/10")}>
                Browse all apps
              </Link>
            </CtaBand>
          </Container>
        </section>
      </main>
    </ModernPage>
  );
};

export default Studios;
