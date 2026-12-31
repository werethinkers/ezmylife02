import { Suspense, lazy, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, ArrowUpRight, Sparkles, X, Zap } from "lucide-react";
import { SEOHead } from "@/components/SEOHead";
import RequestToolSection from "@/components/RequestToolSection";
import { useAuth } from "@/contexts/AuthContext";
import { useToolsCatalog, type CatalogTool } from "@/hooks/useToolsCatalog";
import { usePricingMap } from "@/hooks/usePricingMap";
import { useAppCountLabel } from "@/lib/appCount";
import { seoFor } from "@/lib/seo/pages";
import { cn } from "@/lib/utils";
import { STUDIO_IDS } from "@/data/studios";
import { POPULAR_STUDIO_IDS } from "@/data/studioPicks";
import { categoriesOf } from "@/data/goals";
import { placedIn } from "@/data/placements";
import { PERSONAS } from "@/data/personas";
import { CREDIT_PACKS } from "@/data/creditPacks";
import { APP_PREVIEW_IDS } from "@/data/previewManifest";
import { ModernPage } from "@/components/modern/ModernPage";
import { ToolCard } from "@/components/modern/ToolCard";
import { DesignCard, designBackdrop } from "@/components/modern/DesignCard";
import { CountUp } from "@/components/modern/motion/CountUp";
import { Kinetic } from "@/components/modern/motion/Kinetic";
import type { DesignSummary } from "@/components/modern/home/DesignFeed";
import type { DesignLite } from "@/components/modern/designLite";
import { CardSkeleton, CtaBand, EmptyState, SectionHead } from "@/components/modern/ui";
import {
  BTN_BASE,
  BTN_OUTLINE,
  BTN_PRIMARY,
  CARD,
  CARD_DARK,
  CARD_MOTION,
  FOCUS_RING,
  LIME_CHIP,
  QUIET_CHIP,
  TEXT_FAINT,
  TEXT_SOFT,
  creditsLabel,
  creditsShort,
  pillClass,
} from "@/components/modern/styles";
import { Container } from "@/components/Container";

// The website and card designs are a large catalogue: load them after the first screen is up.
const DesignFeed = lazy(() => import("@/components/modern/home/DesignFeed"));

type TopKind = "website" | "card" | "studio" | "app";
interface TopItem {
  kind: TopKind;
  key: string;
  rank: number;
  tool?: CatalogTool;
  design?: DesignLite;
  /** A design slot while the designs load. */
  pending?: boolean;
}
// The mix of the top picks: a website and a card first, then studios spread among quick apps. Eight fill two rows of four.
const TOP_PATTERN: TopKind[] = ["website", "card", "studio", "app", "app", "studio", "app", "app"];
const TOP_FILTERS: { id: TopKind | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "website", label: "Websites" },
  { id: "card", label: "Cards & invites" },
  { id: "studio", label: "Studios" },
  { id: "app", label: "Business apps" },
];

/** Picks in TOP_PATTERN order. A kind that runs out is filled with the next app; designs still loading keep their slot. */
function buildTopPicks(designs: DesignSummary | null, studios: CatalogTool[], apps: CatalogTool[]): TopItem[] {
  const sites = designs ? [...designs.topWebsites] : null;
  const cards = designs ? [...designs.topCards] : null;
  const studioQ = [...studios];
  const appQ = [...apps];
  const out: TopItem[] = [];
  for (const kind of TOP_PATTERN) {
    const rank = out.length + 1;
    if (kind === "website" || kind === "card") {
      const q = kind === "website" ? sites : cards;
      if (q === null) {
        out.push({ kind, key: `pending-${kind}`, rank, pending: true });
        continue;
      }
      const d = q.shift();
      if (d) {
        out.push({ kind, key: `design-${d.id}`, rank, design: d });
        continue;
      }
    } else {
      const t = (kind === "studio" ? studioQ : appQ).shift();
      if (t) {
        out.push({ kind, key: t.id, rank, tool: t });
        continue;
      }
    }
    const fill = appQ.shift();
    if (fill) out.push({ kind: "app", key: fill.id, rank, tool: fill });
  }
  return out;
}

/** Ids in order, once each. */
const uniqueTools = (lists: CatalogTool[][]) => {
  const seen = new Set<string>();
  return lists.flat().filter((t) => !seen.has(t.id) && !!seen.add(t.id));
};

// Below md: one row that scrolls sideways and snaps, so the next card peeks in. From md a grid: two across, four on a wide screen.
const SHELF = "no-scrollbar -mx-4 flex snap-x snap-mandatory scroll-px-4 items-stretch gap-4 overflow-x-auto px-4 py-2 sm:-mx-6 sm:scroll-px-6 sm:px-6 md:mx-0 md:grid md:grid-cols-2 md:gap-5 md:overflow-visible md:px-0 xl:grid-cols-4";
const SHELF_CARD = "w-[min(300px,84vw)] shrink-0 snap-start sm:w-[310px] md:w-auto md:min-w-0";
const PILLS = "no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:px-0";
const SEE_ALL = cn("shrink-0 rounded text-sm font-semibold hover:underline", FOCUS_RING);
const PILLAR = cn(CARD, CARD_MOTION, "flex flex-col justify-between gap-5 p-6 sm:p-7");
const SMALL_INK = cn(BTN_BASE, "bg-[#111111] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 dark:bg-white dark:text-black");
const SMALL_QUIET = cn(BTN_BASE, "bg-black/[0.06] px-3.5 py-2 text-xs font-semibold hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/20");
/** Badge colours of the three studios in the dark pillar, in order. */
const STUDIO_BADGE = ["bg-limePill text-black", "bg-pinkCta text-black", "bg-white/15 text-white"];

function KpiTile({ label, value, note, tone, noteTone }: { label: string; value: ReactNode; note: string; tone?: string; noteTone?: string }) {
  return (
    <div className="kpi-tile-motion min-w-0 rounded-xl border border-black/[0.05] bg-white p-3 dark:border-white/5 dark:bg-surfaceDark">
      <div className={cn("text-[11px]", TEXT_FAINT)}>{label}</div>
      <div className={cn("mt-1 font-display text-base font-bold", tone)}>{value}</div>
      <div className={cn("text-[11px]", noteTone ?? TEXT_FAINT)}>{note}</div>
    </div>
  );
}

const Home = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data: catalog = [], isLoading: catalogLoading } = useToolsCatalog();
  const { costOf } = usePricingMap();
  const countLabel = useAppCountLabel();
  const [search, setSearch] = useState("");
  const [designs, setDesigns] = useState<DesignSummary | null>(null);
  const [topKind, setTopKind] = useState<TopKind | "all">("all");
  const [more, setMore] = useState<"new" | "cheap">("new");
  const [role, setRole] = useState("all");

  const live = useMemo(() => catalog.filter((t) => t.is_live), [catalog]);
  const byId = useMemo(() => new Map(live.map((t) => [t.id, t])), [live]);
  // First visit only: later visits start from the catalogue cached in this browser.
  const loadingApps = catalogLoading && live.length === 0;
  const studioCount = useMemo(() => live.filter((t) => STUDIO_IDS.has(t.id)).length, [live]);
  const hasStudios = studioCount > 0;
  const dailyCount = live.length - studioCount;

  const query = search.trim().toLowerCase();
  // Exact name first, then names that start with the search, then Studios, then everything else.
  // Sorting happens before the cut at 24 so newer apps are not dropped for being later in the catalogue.
  const results = useMemo(() => {
    if (!query) return [];
    const rank = (t: CatalogTool) => {
      const name = t.name.toLowerCase();
      if (name === query) return 0;
      if (name.startsWith(query)) return 1;
      return STUDIO_IDS.has(t.id) ? 2 : 3;
    };
    return live
      .filter((t) => `${t.name} ${t.description} ${categoriesOf(t).join(" ")} ${(t.tool_types ?? []).join(" ")}`.toLowerCase().includes(query))
      .map((t, i) => ({ t, i, r: rank(t) }))
      .sort((a, b) => a.r - b.r || a.i - b.i)
      .slice(0, 24)
      .map((x) => x.t);
  }, [live, query]);

  // Apps placed on the home page (src/data/placements.ts). A new app that lists a place shows there by itself.
  const editorsPicks = useMemo(() => placedIn(live, "home-start"), [live]);
  // Studios: the team's picks, the favourites, then any studio with an original preview.
  const studioPicks = useMemo(
    () =>
      uniqueTools([
        editorsPicks.filter((t) => STUDIO_IDS.has(t.id)),
        POPULAR_STUDIO_IDS.map((id) => byId.get(id)).filter((t): t is CatalogTool => !!t),
        live.filter((t) => STUDIO_IDS.has(t.id) && APP_PREVIEW_IDS.has(t.id)),
      ]),
    [editorsPicks, byId, live],
  );
  // Quick apps: the team's picks, then apps with an original preview.
  const appPicks = useMemo(
    () => uniqueTools([editorsPicks.filter((t) => !STUDIO_IDS.has(t.id)), live.filter((t) => !STUDIO_IDS.has(t.id) && APP_PREVIEW_IDS.has(t.id))]),
    [editorsPicks, live],
  );

  const topPicks = useMemo(() => buildTopPicks(designs, studioPicks, appPicks), [designs, studioPicks, appPicks]);
  const topShown = topPicks.filter((x) => topKind === "all" || x.kind === topKind);
  const inTop = useMemo(() => new Set(topPicks.map((x) => x.key)), [topPicks]);

  // Pinned new apps first, then the latest additions.
  const newest = useMemo(() => {
    const pinned = placedIn(live, "home-new");
    const rest = live.filter((t) => !pinned.includes(t)).sort((a, b) => b.created_at.localeCompare(a.created_at));
    return [...pinned, ...rest].filter((t) => !inTop.has(t.id)).slice(0, 8);
  }, [live, inTop]);
  const cheapest = live.filter((t) => !STUDIO_IDS.has(t.id) && !inTop.has(t.id) && costOf(t.id) === 1).slice(0, 8);
  const moreTabs = [
    { id: "new" as const, label: "New in the store", line: "The latest apps and studios we added.", items: newest },
    { id: "cheap" as const, label: "Cheapest to run", line: "1 credit each time — less than ₹1.", items: cheapest },
  ].filter((t) => t.items.length > 0);
  const moreTab = moreTabs.find((t) => t.id === more) ?? moreTabs[0];

  // "Built for how you work": the apps chosen for each kind of person, topped up from their categories.
  const roles = [{ id: "all", label: "All" }, ...PERSONAS.map((p) => ({ id: p.id, label: p.label }))];
  const roleTools = useMemo(() => {
    const persona = PERSONAS.find((p) => p.id === role);
    const pick = (ids: string[]) => ids.map((id) => byId.get(id)).filter((t): t is CatalogTool => !!t);
    if (!persona) return uniqueTools([0, 1].map((n) => pick(PERSONAS.map((p) => p.toolIds[n])))).slice(0, 6);
    return uniqueTools([pick(persona.toolIds), live.filter((t) => categoriesOf(t).some((c) => persona.categories.includes(c)))]).slice(0, 6);
  }, [role, byId, live]);

  // The largest app categories, as quick ways into the directory.
  const topCategories = useMemo(() => {
    const count = new Map<string, number>();
    live.filter((t) => !STUDIO_IDS.has(t.id)).forEach((t) => count.set(t.category, (count.get(t.category) ?? 0) + 1));
    return [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([c]) => c);
  }, [live]);

  const pack = CREDIT_PACKS[0];
  const packText = `₹${pack.inr} = ${pack.credits} cr`;
  const strip = useMemo(() => {
    const names = placedIn(live, "home-strip").map((t) => t.name);
    const apps = (names.length ? names : uniqueTools([studioPicks, appPicks]).map((t) => t.name)).slice(0, 8);
    return [
      ...apps,
      designs ? `${designs.websiteCount} website designs` : "Business websites",
      designs ? `${designs.cardCount} wedding & festive invites` : "Wedding & festive invites",
      "Earn with us · For creators",
      "List your app",
      `Pay as you go · ${packText}`,
    ];
  }, [live, studioPicks, appPicks, designs, packText]);
  const pillarDesigns = designs ? [designs.topWebsites[0], designs.topCards[0], designs.topWebsites[1]].filter(Boolean) : null;

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    if (query) navigate(`/ai-apps?q=${encodeURIComponent(search.trim())}`);
  };

  return (
    <ModernPage section="home">
      <SEOHead
        {...seoFor("/", countLabel)}
        keywords="ezyourlife, ai apps, ai app store, pay as you go ai, ai tools india, business website maker, gst invoice app"
      />
      <Suspense fallback={null}>
        <DesignFeed onChange={setDesigns} />
      </Suspense>

      <main>
        {/* On desktop the hero and the moving strip fill the first screen, so the cards start below the fold. Not while
            searching: the results come right after this block and have to stay in view. */}
        <div className={cn("flex flex-col justify-between", !query && "lg:min-h-[calc(100vh-84px)]")}>
          <Container className="flex flex-1 flex-col justify-center pb-8 pt-6 sm:pt-8">
            {/* ───────── Hero ───────── */}
            <section id="hero" className="hero-stagger relative mx-auto w-full max-w-5xl text-center">
              <div className="inline-flex flex-wrap items-center justify-center gap-2">
                <span className="sticker-tilt inline-flex items-center gap-1.5 rounded-full bg-limePill px-4 py-1.5 text-xs font-extrabold tracking-wide text-black shadow-sm">
                  <Zap className="h-3.5 w-3.5" aria-hidden /> {countLabel} AI APPS &amp; STUDIOS
                </span>
                <span className="float-pill-slow inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-white/80 px-3.5 py-1.5 text-xs font-bold backdrop-blur-md dark:border-white/15 dark:bg-white/10">
                  {designs ? `${designs.total.toLocaleString("en-IN")} ` : ""}WEBSITES &amp; INVITES · {packText.toUpperCase()}
                </span>
              </div>

              <Kinetic as="h1" className="mt-4 text-balance font-display text-3xl font-extrabold leading-[1.06] sm:text-6xl">
                Build anything your business needs— <span className="grad-text">in one wild workspace.</span>
              </Kinetic>

              <p className="mx-auto mt-3 max-w-2xl text-base leading-relaxed text-black/70 sm:text-lg dark:text-white/70">
                GST invoices, investor pitch decks, full brand kits, business websites, and festive invites. No subscription needed—pay only when an app gives you a result. Start with 100 free
                credits.
              </p>

              <form onSubmit={onSearch} role="search" className="glow-ring-flow mx-auto mt-6 max-w-2xl rounded-3xl bg-gradient-to-r from-pinkCta/70 via-limePill/80 to-orangeCta/70 p-1.5 shadow-xl sm:rounded-full">
                <div className="flex flex-col items-stretch gap-2 rounded-[22px] bg-white p-1.5 sm:flex-row sm:items-center sm:rounded-full dark:bg-[#141416]">
                  <div className="flex min-w-0 flex-1 items-center gap-2.5 px-3.5 py-2">
                    <Sparkles className="h-4 w-4 shrink-0 text-orangeCta" aria-hidden />
                    <input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Try: GST invoice, pitch deck, brand kit, passport photo…"
                      aria-label="Search apps"
                      className="w-full min-w-0 bg-transparent text-base outline-none placeholder:text-black/50 sm:text-sm dark:placeholder:text-white/50"
                    />
                    {search && (
                      <button type="button" onClick={() => setSearch("")} aria-label="Clear search" className={cn("shrink-0 rounded-full p-1 hover:bg-black/[0.06] dark:hover:bg-white/10", FOCUS_RING)}>
                        <X className="h-4 w-4" aria-hidden />
                      </button>
                    )}
                  </div>
                  <button type="submit" className={cn(BTN_BASE, "shrink-0 bg-[#111111] px-6 py-2.5 text-sm font-bold text-white hover:scale-[1.02] dark:bg-limePill dark:text-black")}>
                    Launch Search →
                  </button>
                </div>
              </form>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                <Link to="/ai-apps" className={BTN_PRIMARY}>
                  Explore All Apps <ArrowUpRight className="h-4 w-4" aria-hidden />
                </Link>
                <Link to="/creators" className={cn(BTN_OUTLINE, "magnetic-btn px-6 py-3 hover:-translate-y-0.5")}>
                  Earn with us
                </Link>
              </div>
            </section>
          </Container>

          {/* ───────── Moving strip: outside the page width, so it runs from edge to edge ───────── */}
          {!query && (
            <section aria-label="What is in the store" className="mt-auto overflow-hidden border-y border-black/[0.08] bg-white/60 py-3 backdrop-blur-md dark:border-white/10 dark:bg-white/[0.03]">
              <div className="marquee-track items-center font-display text-xs font-bold uppercase tracking-wide">
                {[0, 1].map((copy) => (
                  // At least as wide as the screen, so a very wide one never shows a gap.
                  <ul key={copy} aria-hidden={copy === 1} className="flex min-w-[100vw] shrink-0 items-center justify-around gap-6 pr-6">
                    {strip.map((t, i) => (
                      <li
                        key={t}
                        className={cn("inline-flex shrink-0 items-center gap-3", i % 3 === 0 ? "text-orangeCta" : i % 3 === 1 ? "text-black dark:text-limePill" : "text-pink-600 dark:text-pinkCta")}
                      >
                        <span aria-hidden>✦</span>
                        <span>{t}</span>
                      </li>
                    ))}
                  </ul>
                ))}
              </div>
            </section>
          )}
        </div>

        <Container className="space-y-8 pb-8 pt-10 sm:space-y-10 sm:pb-10 sm:pt-14">
          {query ? (
            /* ───────── Search results ───────── */
            <section id="results" aria-live="polite">
              <SectionHead
                eyebrow="Search"
                title={`Results for “${search.trim()}” (${results.length})`}
                action={
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => setSearch("")} className={SMALL_QUIET}>
                      Clear search
                    </button>
                    <Link to={`/ai-apps?q=${encodeURIComponent(search.trim())}`} className={SMALL_INK}>
                      Search websites and cards too
                    </Link>
                  </div>
                }
              />
              {results.length ? (
                <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {results.map((t) => (
                    <ToolCard key={t.id} tool={t} />
                  ))}
                </div>
              ) : (
                <EmptyState message="No apps match that search." action="Clear search" onAction={() => setSearch("")} />
              )}
            </section>
          ) : (
            <>
              {/* ───────── Four pillars ───────── */}
              <section id="pillars" aria-label="What you can do here" className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-6">
                <div id="earn" className={cn(PILLAR, "scroll-mt-24 gap-6 lg:col-span-7")}>
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="max-w-md">
                      <span className={cn(LIME_CHIP, "card-badge")}>EARN WITH US</span>
                      <h2 className="mt-3 font-display text-xl font-bold sm:text-2xl">Share tools as a creator or list your own AI app.</h2>
                      <p className={cn("mt-2 text-sm", TEXT_SOFT)}>Earn on every sale you bring, or put your web app in our store and earn a share when people use it.</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Link to="/creators" className={cn(SMALL_INK, "magnetic-btn")}>
                        For Creators <ArrowRight className="card-arrow h-3.5 w-3.5" aria-hidden />
                      </Link>
                      <Link to="/list-your-app" className={SMALL_QUIET}>
                        List App →
                      </Link>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3 rounded-2xl border border-black/[0.07] bg-cream p-4 sm:grid-cols-4 dark:border-white/10 dark:bg-black/35">
                    <KpiTile label="AI Apps & Studios" value={countLabel} note="Live in store" noteTone="font-semibold text-emerald-700 dark:text-emerald-400" />
                    <KpiTile label="Free Starter" value={<CountUp value={100} suffix=" cr" />} note="For new accounts" tone="text-orangeCta" />
                    <KpiTile label="Smallest Pack" value={<CountUp value={pack.inr} prefix="₹" />} note={`${pack.credits} credits`} />
                    <KpiTile label="Design Templates" value={designs ? <CountUp value={designs.total} /> : "…"} note="Sites & invites" tone="text-emerald-700 dark:text-emerald-400" />
                  </div>
                </div>

                <div className={cn(CARD_DARK, CARD_MOTION, "flex flex-col justify-between gap-5 p-6 sm:p-7 lg:col-span-5")}>
                  <div>
                    <span className="inline-block rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold text-limePill">{hasStudios ? `${studioCount} ` : ""}FLAGSHIP STUDIOS</span>
                    <h2 className="mt-3 font-display text-xl font-bold sm:text-2xl">Multi-step AI studios that ship complete deliverables.</h2>
                  </div>
                  <div className="space-y-2.5">
                    {loadingApps
                      ? [0, 1, 2].map((i) => <div key={i} aria-hidden className="h-[62px] animate-pulse rounded-2xl bg-white/[0.07]" />)
                      : studioPicks.slice(0, 3).map((t, i) => (
                          <Link
                            key={t.id}
                            to={`/tool/${t.id}`}
                            className={cn("flex w-full items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.07] p-3 text-left transition hover:bg-white/[0.12]", FOCUS_RING)}
                          >
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-semibold">{t.name}</span>
                              <span className="block truncate text-xs text-white/60">{t.description}</span>
                            </span>
                            <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold", STUDIO_BADGE[i])}>{creditsShort(costOf(t.id))}</span>
                          </Link>
                        ))}
                  </div>
                  <Link to="/studios" className={cn("inline-flex items-center gap-1 self-start rounded text-xs font-semibold text-limePill hover:underline", FOCUS_RING)}>
                    Browse all {hasStudios ? `${studioCount} ` : ""}Studios <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                  </Link>
                </div>

                <div className={cn(PILLAR, "lg:col-span-5")}>
                  <div>
                    <span className={QUIET_CHIP}>{dailyCount > 0 ? `${dailyCount} ` : ""}DAILY AI APPS</span>
                    <h2 className="mt-3 font-display text-xl font-bold">Fast single-purpose tools with transparent credits.</h2>
                    <p className={cn("mt-2 text-sm", TEXT_SOFT)}>Make a bill, write to customers, fix a photo, track staff and stock. The price is on every app before you run it.</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {topCategories.map((c) => (
                      <Link
                        key={c}
                        to={`/ai-apps?category=${encodeURIComponent(c)}`}
                        className={cn(
                          "chip-pop rounded-full border border-black/[0.08] bg-cream px-3.5 py-1.5 text-xs font-semibold hover:bg-limePill hover:text-black dark:border-white/10 dark:bg-white/10 dark:hover:bg-limePill dark:hover:text-black",
                          FOCUS_RING,
                        )}
                      >
                        {c}
                      </Link>
                    ))}
                  </div>
                  <Link to="/ai-apps" className={cn("inline-flex items-center gap-1 self-start rounded text-xs font-bold hover:underline", FOCUS_RING)}>
                    Explore AI Apps Directory <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                  </Link>
                </div>

                <div className={cn(PILLAR, "lg:col-span-7")}>
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <span className="inline-block rounded-full bg-pinkCta/25 px-2.5 py-1 text-[11px] font-bold text-black dark:text-pinkCta">{designs ? `${designs.total.toLocaleString("en-IN")} ` : ""}DESIGNS</span>
                      <h2 className="mt-3 font-display text-xl font-bold">Ready-to-launch Websites &amp; Festive Invites.</h2>
                    </div>
                    <div className="flex items-center gap-2">
                      <Link to="/websites" className={SMALL_INK}>
                        Websites →
                      </Link>
                      <Link to="/cards" className={SMALL_QUIET}>
                        Cards &amp; Invites →
                      </Link>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {pillarDesigns
                      ? pillarDesigns.map((d) => (
                          <Link
                            key={d.id}
                            to={`/make/${d.id}`}
                            className={cn("rounded-2xl border border-black/[0.07] bg-cream/70 p-3 text-left transition hover:border-black/25 dark:border-white/10 dark:bg-black/25 dark:hover:border-white/30", FOCUS_RING)}
                          >
                            <div className="relative mb-2.5 flex h-20 items-end overflow-hidden rounded-xl p-2 sm:h-14" style={{ background: designBackdrop(d) }}>
                              {d.image && <img src={d.image} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover object-top" />}
                              <span className="relative rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold text-black">{d.categoryName}</span>
                            </div>
                            <div className="truncate text-xs font-bold">{d.name}</div>
                            <div className={cn("text-[11px]", TEXT_FAINT)}>{d.credits ? creditsLabel(d.credits) : "Free"}</div>
                          </Link>
                        ))
                      : [0, 1, 2].map((i) => <div key={i} aria-hidden className="h-[118px] animate-pulse rounded-2xl bg-black/[0.05] dark:bg-white/[0.06]" />)}
                  </div>
                </div>
              </section>

              {/* ───────── Built for how you work ───────── */}
              {(loadingApps || roleTools.length > 0) && (
                <section id="roles">
                  <SectionHead
                    eyebrow="Guided Discovery"
                    title="Built for how you work"
                    action={
                      <div role="group" aria-label="I work as" className={PILLS}>
                        {roles.map((r) => (
                          <button key={r.id} type="button" aria-pressed={role === r.id} onClick={() => setRole(r.id)} className={cn(pillClass(role === r.id), "py-1.5")}>
                            {r.label}
                          </button>
                        ))}
                      </div>
                    }
                  />
                  <div key={role} className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                    {loadingApps ? [0, 1, 2, 3, 4, 5].map((i) => <CardSkeleton key={i} />) : roleTools.map((t) => <ToolCard key={t.id} tool={t} />)}
                  </div>
                </section>
              )}

              {/* ───────── Start here ───────── */}
              {(loadingApps || editorsPicks.length > 0) && (
                <section id="start-here" className="scroll-mt-24">
                  <SectionHead
                    className="mb-3 flex-row items-end"
                    eyebrow={<span className={cn(LIME_CHIP, "py-0.5")}>START HERE</span>}
                    title="Most useful to start with"
                    action={
                      <Link to="/ai-apps" className={SEE_ALL}>
                        See all →
                      </Link>
                    }
                  />
                  <div className={SHELF}>
                    {loadingApps
                      ? [0, 1, 2, 3].map((i) => <CardSkeleton key={i} className={SHELF_CARD} />)
                      : editorsPicks.slice(0, 8).map((t) => <ToolCard key={t.id} tool={t} className={SHELF_CARD} />)}
                  </div>
                </section>
              )}

              {/* ───────── Top picks ───────── */}
              <section id="top-10" className="scroll-mt-24">
                <SectionHead
                  className="mb-3"
                  title="Top picks across the store"
                  action={
                    <div role="group" aria-label="Show in the top picks" className={PILLS}>
                      {TOP_FILTERS.map((f) => (
                        <button key={f.id} type="button" aria-pressed={topKind === f.id} onClick={() => setTopKind(f.id)} className={cn(pillClass(topKind === f.id), "py-1.5")}>
                          {f.label}
                        </button>
                      ))}
                    </div>
                  }
                />
                {loadingApps ? (
                  <div className={SHELF}>
                    {[0, 1, 2, 3].map((i) => (
                      <CardSkeleton key={i} className={SHELF_CARD} />
                    ))}
                  </div>
                ) : topShown.length ? (
                  <div key={topKind} className={SHELF}>
                    {topShown.map((x) =>
                      x.pending ? (
                        <CardSkeleton key={x.key} className={SHELF_CARD} />
                      ) : x.design ? (
                        <DesignCard key={x.key} d={x.design} className={SHELF_CARD} />
                      ) : x.tool ? (
                        <ToolCard key={x.key} tool={x.tool} className={SHELF_CARD} />
                      ) : null,
                    )}
                  </div>
                ) : (
                  <EmptyState message="Nothing of this kind in the top picks right now." action="Show all" onAction={() => setTopKind("all")} />
                )}
              </section>

              {/* ───────── New and cheapest ───────── */}
              {moreTab && (
                <section id="new">
                  <SectionHead
                    className="mb-3"
                    eyebrow="Keep exploring"
                    title={moreTab.label}
                    line={moreTab.line}
                    action={
                      moreTabs.length > 1 && (
                        <div role="group" aria-label="Show" className={PILLS}>
                          {moreTabs.map((t) => (
                            <button key={t.id} type="button" aria-pressed={moreTab.id === t.id} onClick={() => setMore(t.id)} className={cn(pillClass(moreTab.id === t.id), "py-1.5")}>
                              {t.label}
                            </button>
                          ))}
                        </div>
                      )
                    }
                  />
                  <div key={moreTab.id} className={SHELF}>
                    {moreTab.items.map((t) => (
                      <ToolCard key={t.id} tool={t} className={SHELF_CARD} />
                    ))}
                  </div>
                </section>
              )}

              {/* ───────── Credits ───────── */}
              <section id="credits" className="scroll-mt-24">
                {user ? (
                  <CtaBand chip="Pay per result" title="One wallet for every app." line="Credits never tie you to a plan, and failed runs are free.">
                    <Link to="/credits" className={BTN_PRIMARY}>
                      Buy credits
                    </Link>
                  </CtaBand>
                ) : (
                  <CtaBand
                    chip="No card needed"
                    title="Your first 100 credits are on us."
                    line="50 when you sign up and 50 more after your first run. Pay only when an app gives you a result; failed runs are free."
                  >
                    <Link to="/auth?mode=signup" className={BTN_PRIMARY}>
                      Claim free credits
                    </Link>
                    <Link to="/credits" className={cn(BTN_BASE, "border border-white/25 px-5 py-3 text-sm font-bold text-white hover:bg-white/10")}>
                      See prices
                    </Link>
                  </CtaBand>
                )}
              </section>
            </>
          )}
        </Container>

        <div id="request-tool" className="scroll-mt-24">
          <RequestToolSection />
        </div>
      </main>
    </ModernPage>
  );
};

export default Home;
