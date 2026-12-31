import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, SlidersHorizontal, Sparkles } from "lucide-react";
import { SEOHead } from "@/components/SEOHead";
import RequestToolSection from "@/components/RequestToolSection";
import { useToolsCatalog, type CatalogTool } from "@/hooks/useToolsCatalog";
import { useRecentTools } from "@/hooks/useRecentTools";
import { useAuth } from "@/contexts/AuthContext";
import { useAppCountLabel } from "@/lib/appCount";
import { GOALS_WITH_MORE, KIND_TEXT, byCategoryOrder, categoriesOf, categoryInfo, goalById, type GoalId } from "@/data/goals";
import { STUDIO_IDS } from "@/data/studios";
import { usePricingMap } from "@/hooks/usePricingMap";
import { hasTag, tagCounts } from "@/lib/catalogTags";
import { cn } from "@/lib/utils";
import { seoFor } from "@/lib/seo/pages";
import { placedIn } from "@/data/placements";
import { picturesFirst } from "@/data/previewManifest";
import { useProducts } from "@/instant/useProducts";
import { CATEGORIES as DESIGN_CATEGORIES } from "@/instant/catalog";
import { ModernPage } from "@/components/modern/ModernPage";
import { ToolCard } from "@/components/modern/ToolCard";
import { DesignCard } from "@/components/modern/DesignCard";
import { toDesignLite } from "@/components/modern/designLite";
import { Kinetic } from "@/components/modern/motion/Kinetic";
import { CardSkeleton, EmptyState, SearchField, SectionHead, ShowMore } from "@/components/modern/ui";
import { BTN_PRIMARY, CARD, CARD_DARK, FOCUS_RING, HERO_PANEL, HERO_TITLE, PILL_ROW, STICKER, TEXT_SOFT, TILE, pillClass, subPillClass } from "@/components/modern/styles";
import { Container } from "@/components/Container";

/** Cards per batch of the directory: eight rows of three. */
const BATCH = 24;
const RECENT_SHOWN = 6;
/** Filter-by-type chips shown before "Show more". */
const TAGS_SHOWN = 8;
/** A type needs at least this many apps to be worth a chip. */
const TAG_MIN_APPS = 3;

const GRID = "grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3";
/** The bill maker, the one app the hero opens directly. */
const HERO_APP_ID = "tool-1";
/** GOALS already ends with "More apps" and GOALS_WITH_MORE adds it again; keep the first so it shows once. */
const GOAL_LIST = GOALS_WITH_MORE.filter((g, i, all) => all.findIndex((x) => x.id === g.id) === i);
/** How many "Your recent apps" cards to hold room for while they load: as many as last time (one row if not known yet),
 *  so what is under them doesn't jump down when they arrive. */
const RECENT_HINT = "ez.recent.count";
function useRecentSlots(signedIn: boolean, loading: boolean, ready: boolean, count: number) {
  useEffect(() => {
    if (!signedIn || loading || !ready) return;
    try {
      localStorage.setItem(RECENT_HINT, String(count));
    } catch {
      /* storage blocked: guess next time */
    }
  }, [signedIn, loading, ready, count]);
  if (!signedIn || !(loading || !ready)) return 0;
  try {
    const last = localStorage.getItem(RECENT_HINT);
    return Math.min(last == null ? 3 : Number(last) || 0, RECENT_SHOWN);
  } catch {
    return 3;
  }
}

const linkish = cn("rounded font-semibold text-orangeCta hover:underline", FOCUS_RING);

/**
 * All business apps, filtered by what people want to get done. Filters live in the URL so every
 * view can be linked: ?goal=customers, ?category=Image%20Tools, ?type=document%20tools, ?q=invoice,
 * ?request=1. An app that sits in more than one category (set in admin) is listed under each.
 */
const Tools = () => {
  const countLabel = useAppCountLabel();
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const goalId = (params.get("goal") as GoalId | null) ?? null;
  const category = params.get("category");
  const typeKey = params.get("type");
  const [allTags, setAllTags] = useState(false);
  const [limit, setLimit] = useState(BATCH);
  const { costOf } = usePricingMap();
  const { data: catalog = [] } = useToolsCatalog();
  const { list: designs } = useProducts();
  const { user } = useAuth();
  const { recent, isLoading: recentLoading } = useRecentTools();
  const recentSlots = useRecentSlots(!!user, recentLoading, catalog.length > 0, recent.length);

  const set = (patch: Record<string, string | null>) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        Object.entries(patch).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k)));
        return n;
      },
      { replace: true },
    );

  useEffect(() => {
    if (params.get("request") === "1") document.getElementById("request-app")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [params]);

  const live = useMemo(() => catalog.filter((t) => t.is_live), [catalog]);
  // Apps after the "type" filter (if one is on); everything below groups these.
  const shown = useMemo(() => (typeKey ? live.filter((t) => hasTag(t, typeKey)) : live), [live, typeKey]);
  const byCategory = useMemo(() => {
    const m = new Map<string, CatalogTool[]>();
    shown.forEach((t) => categoriesOf(t).forEach((c) => m.set(c, [...(m.get(c) ?? []), t])));
    return m;
  }, [shown]);

  // Goals in display order, each with its categories (admin order first, then largest) and its number of apps.
  const goals = useMemo(
    () =>
      GOAL_LIST.map((g) => {
        const cats = [...byCategory.entries()]
          .filter(([c]) => categoryInfo(c).goal === g.id)
          .sort((a, b) => byCategoryOrder([a[0], a[1].length], [b[0], b[1].length]));
        return { goal: g, cats, count: new Set(cats.flatMap(([, tools]) => tools.map((t) => t.id))).size };
      }).filter((x) => x.cats.length > 0),
    [byCategory],
  );

  const activeGoal = category ? goalById(categoryInfo(category).goal) : goalById(goalId);
  const inScope = (t: CatalogTool) => {
    const cats = categoriesOf(t);
    if (category) return cats.includes(category);
    if (activeGoal) return cats.some((c) => categoryInfo(c).goal === activeGoal.id);
    return true;
  };

  // The search stays inside the goal or category that is on, so the highlighted pill and the results agree.
  const query = q.trim().toLowerCase();
  const results = useMemo(
    () =>
      query
        ? shown.filter((t) => inScope(t) && `${t.name} ${t.description} ${categoriesOf(t).join(" ")} ${(t.tool_types ?? []).join(" ")}`.toLowerCase().includes(query))
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [shown, query, category, activeGoal],
  );
  // Websites, cards and invites are found by the same search when no app filter is on, so nothing in the store is hidden from it.
  const scoped = !!(activeGoal || category || typeKey);
  const designResults = useMemo(
    () =>
      query && !scoped
        ? designs
            .filter((l) => `${l.product.name} ${l.product.tagline ?? ""} ${l.product.category} ${DESIGN_CATEGORIES.find((c) => c.id === l.product.category)?.name ?? ""}`.toLowerCase().includes(query))
            .map(toDesignLite)
        : [],
    [designs, query, scoped],
  );
  const catInfo = category ? categoryInfo(category) : null;
  // The directory: the team's picks first, then goal by goal, each app once.
  const directory = useMemo(() => {
    if (category) return byCategory.get(category) ?? [];
    const list = (activeGoal ? goals.filter((g) => g.goal.id === activeGoal.id) : goals).flatMap((g) => g.cats.flatMap(([, tools]) => tools));
    return [...new Map([...(activeGoal ? [] : placedIn(shown, "home-start")), ...list].map((t) => [t.id, t])).values()];
  }, [category, activeGoal, goals, byCategory, shown]);
  useEffect(() => setLimit(BATCH), [q, goalId, category, typeKey]);
  // Every app costs credits, so the easy start is the apps that cost just one.
  const oneCredit = useMemo(() => {
    const list = live.filter((t) => !STUDIO_IDS.has(t.id) && costOf(t.id) === 1);
    return [...new Set([...placedIn(list, "home-start"), ...picturesFirst(list)])].slice(0, 6);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, costOf]);
  const costs = live.filter((t) => !STUDIO_IDS.has(t.id)).map((t) => costOf(t.id));
  const costRange = costs.length ? `${Math.min(...costs)}–${Math.max(...costs)} cr` : "1 cr up";
  const heroApp = live.find((t) => t.id === HERO_APP_ID);
  const filtering = scoped || !!query;
  const place = category ?? activeGoal?.name ?? "All tools";
  const typeLabel = typeKey ? tagCounts(live).find((x) => x.key === typeKey)?.label ?? typeKey : null;
  const reset = () => set({ goal: null, category: null, type: null, q: null });
  const list = query ? results : directory;

  // The "type" chips: tags of the apps in the current goal or category, so every chip leads somewhere.
  // A tag named like a category already in the row above is left out, so one name never shows twice.
  const tagOptions = useMemo(() => {
    const catNames = new Set((activeGoal ? goals.find((g) => g.goal.id === activeGoal.id)?.cats ?? [] : []).map(([c]) => c.toLowerCase()));
    return tagCounts(live.filter(inScope)).filter((x) => (x.count >= TAG_MIN_APPS || x.key === typeKey) && !catNames.has(x.label.toLowerCase()));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, category, activeGoal, typeKey, goals]);
  const tagsVisible = allTags ? tagOptions : tagOptions.slice(0, TAGS_SHOWN);

  return (
    <ModernPage section="apps">
      <SEOHead
        {...seoFor("/ai-apps", countLabel)}
        keywords="ai apps for business, gst invoice app, passport photo maker, ai tools india, ezyourlife ai apps"
      />

      <main className="min-h-[75vh] pb-16 pt-8">
        <Container className="space-y-9">
          <section className={cn(CARD, HERO_PANEL)}>
            <div className="min-w-0 space-y-4 lg:col-span-7">
              <span className={cn(STICKER, "normal-case")}>
                <Sparkles className="h-3.5 w-3.5" aria-hidden /> {(category ? activeGoal?.name : null) ?? `${countLabel} AI apps & studios`}
              </span>
              <Kinetic as="h1" key={place} className={HERO_TITLE}>
                {category ?? activeGoal?.name ?? "Single-purpose tools that finish one job cleanly."}
              </Kinetic>
              <p className={cn("max-w-xl text-sm sm:text-base", TEXT_SOFT)}>
                {category
                  ? catInfo?.line
                  : activeGoal
                    ? activeGoal.line
                    : "No bloated dashboards. Pick a tool, fill in a few details, see the result beside your form, then copy, download or send it on WhatsApp."}
              </p>
              <div className="flex max-w-xl flex-col items-stretch gap-2.5 pt-1 sm:flex-row sm:items-center">
                <SearchField
                  value={q}
                  onChange={(v) => set({ q: v || null })}
                  placeholder={category || activeGoal ? `Search in ${place}` : "Search: GST, passport photo, resume…"}
                  label="Search apps"
                />
                {heroApp && !filtering && (
                  <Link to={`/tool/${heroApp.id}`} className={cn(BTN_PRIMARY, "px-5 py-2.5 text-xs")}>
                    Try {heroApp.name} →
                  </Link>
                )}
              </div>
            </div>

            <div className="grid min-w-0 grid-cols-2 gap-3 lg:col-span-5">
              {catInfo ? (
                <>
                  <div className={TILE}>
                    <div className="font-display text-sm font-bold">You give</div>
                    <div className={cn("mt-1 text-xs", TEXT_SOFT)}>{catInfo.give}</div>
                  </div>
                  <div className={TILE}>
                    <div className="font-display text-sm font-bold text-orangeCta">You get</div>
                    <div className={cn("mt-1 text-xs", TEXT_SOFT)}>{catInfo.get}</div>
                  </div>
                </>
              ) : (
                <>
                  <div className={TILE}>
                    <div className="font-display text-2xl font-bold">100 free</div>
                    <div className={cn("mt-1 text-xs", TEXT_SOFT)}>Credits for new accounts, enough to try many tools</div>
                  </div>
                  <div className={TILE}>
                    <div className="font-display text-2xl font-bold text-orangeCta">{costRange}</div>
                    <div className={cn("mt-1 text-xs", TEXT_SOFT)}>Transparent credit badge on every single card</div>
                  </div>
                </>
              )}
              <div className={cn(CARD_DARK, "col-span-2 flex items-center justify-between gap-3 rounded-2xl p-4")}>
                <div>
                  <div className="text-[11px] font-bold text-limePill">{catInfo ? KIND_TEXT[catInfo.kind].title.toUpperCase() : "CLEAN FILTERING"}</div>
                  <div className="mt-0.5 text-xs text-white/80">{catInfo ? KIND_TEXT[catInfo.kind].line : "Pick a type below to see only those tools, with an exact count on every type."}</div>
                </div>
                <SlidersHorizontal className="h-5 w-5 shrink-0 text-limePill" aria-hidden />
              </div>
            </div>
          </section>

          {/* Filters: goal, then the categories inside it, then the kind of tool */}
          <div className="space-y-2">
            <div className={PILL_ROW} role="group" aria-label="Show apps for">
              <button type="button" className={pillClass(!activeGoal)} aria-pressed={!activeGoal} onClick={() => set({ goal: null, category: null })}>
                All <span className="tabular-nums opacity-65">{shown.length}</span>
              </button>
              {goals.map(({ goal, count }) => (
                <button
                  key={goal.id}
                  type="button"
                  aria-pressed={activeGoal?.id === goal.id}
                  onClick={() => set({ goal: goal.id, category: null })}
                  className={pillClass(activeGoal?.id === goal.id)}
                >
                  {goal.name} <span className="tabular-nums opacity-65">{count}</span>
                </button>
              ))}
            </div>
            {activeGoal && (
              <div className={PILL_ROW} role="group" aria-label="Type of app">
                {(goals.find((g) => g.goal.id === activeGoal.id)?.cats ?? []).map(([c, tools]) => (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={category === c}
                    onClick={() => set({ goal: activeGoal.id, category: category === c ? null : c })}
                    className={subPillClass(category === c)}
                  >
                    {c} <span className="tabular-nums opacity-65">{tools.length}</span>
                  </button>
                ))}
              </div>
            )}
            {(activeGoal || typeKey) && tagOptions.length > 1 && (
              <div className={PILL_ROW} role="group" aria-label="Filter by type">
                <span className={cn("shrink-0 whitespace-nowrap text-xs font-semibold", TEXT_SOFT)}>Type:</span>
                {tagsVisible.map((tg) => (
                  <button key={tg.key} type="button" aria-pressed={typeKey === tg.key} onClick={() => set({ type: typeKey === tg.key ? null : tg.key })} className={subPillClass(typeKey === tg.key)}>
                    {tg.label} <span className="tabular-nums opacity-65">{tg.count}</span>
                  </button>
                ))}
                {tagOptions.length > TAGS_SHOWN && (
                  <button type="button" onClick={() => setAllTags((v) => !v)} className={cn("shrink-0 whitespace-nowrap px-1 text-xs", linkish)}>
                    {allTags ? "Show fewer" : `Show ${tagOptions.length - TAGS_SHOWN} more`}
                  </button>
                )}
              </div>
            )}
          </div>

          {filtering ? (
            <div className={cn("flex flex-wrap items-center justify-between gap-2 text-xs", TEXT_SOFT)} aria-live="polite">
              <span>
                Showing <strong className="text-foreground">{list.length + (query ? designResults.length : 0)}</strong> matching in <strong className="text-foreground">{place}</strong>
                {typeLabel && (
                  <>
                    {" "}
                    · <strong className="text-foreground">{typeLabel}</strong>
                  </>
                )}
                {query && <> for “{q.trim()}”</>}
              </span>
              <button type="button" onClick={reset} className={linkish}>
                Reset filters
              </button>
            </div>
          ) : (
            <>
              {(recentSlots > 0 || (user && recent.length > 0)) && (
                <section aria-hidden={recentSlots > 0 || undefined}>
                  <SectionHead eyebrow="Pick up where you left off" title="Your recent apps" />
                  <div className={GRID}>
                    {recentSlots > 0
                      ? Array.from({ length: recentSlots }, (_, i) => <CardSkeleton key={i} />)
                      : recent.slice(0, RECENT_SHOWN).map((t) => <ToolCard key={t.id} tool={t} />)}
                  </div>
                </section>
              )}
              {oneCredit.length > 0 && (
                <section>
                  <SectionHead
                    eyebrow={<span className="text-emerald-700 dark:text-emerald-400">One-credit start</span>}
                    title="Popular 1-credit tools to try right now"
                    line="Less than ₹1 a run, and your 100 free credits cover them."
                  />
                  <div className={GRID}>
                    {oneCredit.map((t) => (
                      <ToolCard key={t.id} tool={t} />
                    ))}
                  </div>
                </section>
              )}
            </>
          )}

          <section>
            {!filtering && <SectionHead title="All Tools Directory" />}
            {catalog.length === 0 ? (
              <div className={GRID}>
                {Array.from({ length: 6 }, (_, i) => (
                  <CardSkeleton key={i} />
                ))}
              </div>
            ) : list.length > 0 ? (
              <>
                <div className={GRID} key={`${goalId}-${category}-${typeKey}`}>
                  {list.slice(0, limit).map((t) => (
                    <ToolCard key={t.id} tool={t} />
                  ))}
                </div>
                <ShowMore shown={Math.min(limit, list.length)} total={list.length} what="tools" onMore={() => setLimit((n) => n + BATCH)} />
              </>
            ) : (
              designResults.length === 0 && (
                <EmptyState
                  message={query ? `No ${scoped ? `apps in ${place}` : "apps, websites or cards"} match “${q.trim()}”.` : "No apps of this type here."}
                  action={query && scoped ? "Search all apps" : "Show all tools"}
                  onAction={() => (query && scoped ? set({ goal: null, category: null, type: null }) : reset())}
                />
              )
            )}
          </section>

          {query && designResults.length > 0 && (
            <section>
              <SectionHead title={`Websites, cards & invites (${designResults.length})`} />
              <div className={GRID}>
                {designResults.slice(0, limit).map((d) => (
                  <DesignCard key={d.id} d={d} />
                ))}
              </div>
              <ShowMore shown={Math.min(limit, designResults.length)} total={designResults.length} what="designs" onMore={() => setLimit((n) => n + BATCH)} />
            </section>
          )}
        </Container>
      </main>

      <div id="request-app" className="scroll-mt-20">
        <RequestToolSection />
      </div>
    </ModernPage>
  );
};

export default Tools;
