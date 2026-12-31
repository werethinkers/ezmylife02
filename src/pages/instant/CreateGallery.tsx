import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { PageSeo } from "@/components/seo/PageSeo";
import { CATEGORIES } from "@/instant/catalog";
import { GROUPS, groupOf } from "@/instant/catalog/groups";
import { useProducts } from "@/instant/useProducts";
import type { CategoryId } from "@/instant/types";
import { cn } from "@/lib/utils";
import { fmtCredits } from "@/lib/creditRate";
import { CARD_CATEGORIES, WEBSITE_CATEGORIES } from "@/components/brand/nav";
import { seoFor } from "@/lib/seo/pages";
import { ModernPage } from "@/components/modern/ModernPage";
import { Kinetic } from "@/components/modern/motion/Kinetic";
import { DesignCard, designBackdrop } from "@/components/modern/DesignCard";
import { toDesignLite, type DesignLite } from "@/components/modern/designLite";
import { EmptyState, SearchField, SectionHead, ShowMore } from "@/components/modern/ui";
import { BTN_BASE, BTN_PRIMARY, CARD, FOCUS_RING, HERO_PANEL, HERO_TITLE, PILL_ROW, STICKER, TEXT_FAINT, TEXT_SOFT, pillClass, subPillClass } from "@/components/modern/styles";
import { Container } from "@/components/Container";

const DesignPreview = lazy(() => import("@/components/modern/DesignPreview"));

type Sort = "recommended" | "price-asc" | "price-desc" | "name";
const PRICES = [
  { id: "all", name: "Any price", test: () => true },
  // In credits (the ids stay as they were, so old links still filter).
  { id: "u50", name: "Under 100 credits", test: (n: number) => n < 100 },
  { id: "50-199", name: "100 – 499 credits", test: (n: number) => n >= 100 && n < 500 },
  { id: "200", name: "500 credits and up", test: (n: number) => n >= 500 },
] as const;
const SORTS: { id: Sort; name: string }[] = [
  { id: "recommended", name: "Recommended" },
  { id: "price-asc", name: "Price: low to high" },
  { id: "price-desc", name: "Price: high to low" },
  { id: "name", name: "Name (A–Z)" },
];
/** Designs per batch of the grid. */
const BATCH = 18;
const GRID = "grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3";

const COPY = {
  websites: {
    sticker: "ready business websites",
    title: "Launch a fast, WhatsApp-ready website in 5 minutes.",
    line: "Pick a design for your kind of business, add your logo, services and WhatsApp number, and publish. No coding and no agency. You get one link to put on WhatsApp, Google and your shop board.",
    search: "Try “gym”, “salon”, “menu”, “visiting card”",
    path: "/websites",
  },
  cards: {
    sticker: "cards & digital invites",
    title: "Wedding, festival & birthday cards built for WhatsApp sharing.",
    line: "Add names, a photo, the date and your message, see it live, pay once, and send one link on WhatsApp. Invites can collect RSVPs too.",
    search: "Try “birthday”, “wedding”, “diwali”, “anniversary”",
    path: "/cards",
  },
  all: {
    sticker: "ready-made designs",
    title: "Websites, cards and invites, ready in minutes.",
    line: "Ready-made designs for your business and your celebrations. Add your details, see it live, pay once and share one link.",
    search: "Try “birthday”, “gym”, “menu”, “wedding”",
    path: "/create",
  },
} as const;

/** The four occasions in the cards hero; each one opens that filter. */
const OCCASIONS: { label: string; sub: string; cat: CategoryId; type: string | null; tone: string }[] = [
  { label: "Wedding", sub: "Invites, engagement & save the date", cat: "events", type: "wedding", tone: "bg-amber-500/20" },
  { label: "Festival", sub: "Diwali, Holi, Eid & more", cat: "festivals", type: null, tone: "bg-purple-500/20" },
  { label: "Family functions", sub: "Housewarming, puja & naming", cat: "events", type: "family", tone: "bg-orange-500/20" },
  { label: "Birthday", sub: "A surprise link with photos", cat: "celebrations", type: "birthday", tone: "bg-emerald-500/20" },
];

const isSite = (category: string) => (WEBSITE_CATEGORIES as readonly string[]).includes(category);

/** Gallery of ready-made designs: /websites, /cards, or both at /create. */
export default function CreateGallery({ kind }: { kind?: "websites" | "cards" }) {
  const { list: all } = useProducts();
  const allowed = kind === "websites" ? WEBSITE_CATEGORIES : kind === "cards" ? CARD_CATEGORIES : null;
  const list = allowed ? all.filter((l) => (allowed as readonly string[]).includes(l.product.category)) : all;
  const CATS = allowed ? CATEGORIES.filter((c) => (allowed as readonly string[]).includes(c.id)) : CATEGORIES;
  const copy = COPY[kind ?? "all"];
  const lite = useMemo(() => new Map(all.map((l) => [l.product.id, toDesignLite(l)])), [all]);
  const liteOf = (id: string) => lite.get(id) as DesignLite;

  const [params, setParams] = useSearchParams();
  const catParam = (params.get("cat") as CategoryId | null) ?? "all";
  const cat = catParam === "all" || CATS.some((c) => c.id === catParam) ? catParam : "all";
  const group = params.get("type") ?? "all";
  const price = params.get("price") ?? "all";
  const sort = (params.get("sort") as Sort | null) ?? "recommended";
  const popular = params.get("popular") === "1";
  const [q, setQ] = useState("");
  const set = (patch: Record<string, string | null>) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        Object.entries(patch).forEach(([k, v]) => (v == null || v === "all" || v === "" || (k === "sort" && v === "recommended") ? n.delete(k) : n.set(k, v)));
        return n;
      },
      { replace: true },
    );

  const priceTest = (PRICES.find((x) => x.id === price) ?? PRICES[0]).test;
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    const out = list.filter(
      ({ product: p, credits: n, featured }) =>
        (cat === "all" || p.category === cat) &&
        (group === "all" || groupOf(p.id) === group) &&
        priceTest(n) &&
        (!popular || featured || p.popular) &&
        (!s || `${p.name} ${p.tagline} ${p.category} ${p.seasonal ?? ""}`.toLowerCase().includes(s)),
    );
    if (sort === "price-asc") out.sort((a, b) => a.credits - b.credits || a.sort - b.sort);
    else if (sort === "price-desc") out.sort((a, b) => b.credits - a.credits || a.sort - b.sort);
    else if (sort === "name") out.sort((a, b) => a.product.name.localeCompare(b.product.name));
    return out;
  }, [list, cat, group, priceTest, popular, sort, q]);
  const filtered = cat !== "all" || group !== "all" || price !== "all" || popular || sort !== "recommended" || !!q.trim();
  const clear = () => {
    setQ("");
    setParams(new URLSearchParams(), { replace: true });
  };
  const prices = list.map((l) => l.credits).filter((n) => n > 0);
  const from = prices.length ? Math.min(...prices) : null;
  const siteCount = all.filter((l) => isSite(l.product.category)).length;

  // Groups of the chosen category, plus "More" for designs in none of them, so nothing is left out.
  const groupsOfCat = useMemo(() => {
    if (cat === "all") return [];
    const inCat = list.filter((l) => l.product.category === cat);
    return [...GROUPS[cat], { id: "other", name: "More", ids: [] as string[] }]
      .map((g) => ({ ...g, count: inCat.filter((l) => groupOf(l.product.id) === g.id).length }))
      .filter((g) => g.count > 0);
  }, [cat, list]);

  // Everything: our picks first, then the store's order.
  const ordered = filtered ? shown : [...shown.filter((l) => l.featured), ...shown.filter((l) => !l.featured)];
  const [limit, setLimit] = useState(BATCH);
  useEffect(() => setLimit(BATCH), [kind, cat, group, price, sort, popular, q]);
  const [preview, setPreview] = useState<DesignLite | null>(null);
  const top = list.length ? liteOf((kind === "cards" ? list.find((l) => groupOf(l.product.id) === "wedding" && l.product.category === "events") : null)?.product.id ?? ordered[0]?.product.id ?? list[0].product.id) : null;
  const jump = (patch: Record<string, string | null>) => {
    set(patch);
    document.getElementById("designs")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const tabs = [
    { to: "/create", label: "All", count: all.length, on: !kind },
    { to: "/websites", label: "Websites", count: siteCount, on: kind === "websites" },
    { to: "/cards", label: "Cards & invites", count: all.length - siteCount, on: kind === "cards" },
  ];

  const heroCopy = (
    <div className="min-w-0 space-y-4 lg:col-span-7">
      <span className={cn(STICKER, kind === "cards" && "bg-[#111111] text-white dark:bg-limePill dark:text-black")}>
        {list.length} {copy.sticker}
      </span>
      <Kinetic as="h1" key={copy.path} className={HERO_TITLE}>
        {copy.title}
      </Kinetic>
      <p className={cn("max-w-xl text-sm sm:text-base", TEXT_SOFT)}>
        {copy.line}
        {from ? ` From ${fmtCredits(from)}, paid once.` : ""}
      </p>
      <div className="flex flex-wrap items-center gap-3 pt-1">
        {top && (
          <button type="button" onClick={() => setPreview(top)} className={cn(kind === "cards" ? BTN_PRIMARY : cn(BTN_BASE, "magnetic-btn bg-[#111111] font-bold text-white dark:bg-limePill dark:text-black"), "px-5 py-2.5 text-xs")}>
            {kind === "cards" ? "Preview a wedding invite" : "Preview the top design"}
          </button>
        )}
        <Link
          to={kind === "cards" ? "/websites?cat=profiles&type=cards" : "/cards"}
          className={cn(BTN_BASE, "chip-pop border border-black/15 px-5 py-2.5 text-xs font-semibold dark:border-white/15", kind === "cards" && "bg-white dark:bg-surfaceDark")}
        >
          {kind === "cards" ? "Digital visiting card" : "Looking for cards & invites? →"}
        </Link>
      </div>
    </div>
  );

  return (
    <ModernPage section={kind ?? null}>
      <PageSeo {...seoFor(copy.path, "")} />

      <main className="min-h-[75vh] pb-4 pt-8">
        <Container className="space-y-9">
          {kind === "cards" ? (
            <section
              className={cn(
                HERO_PANEL,
                "border border-black/[0.08] bg-gradient-to-br from-pinkCta/20 via-amber-100/50 to-white dark:border-white/10 dark:from-pinkCta/15 dark:via-surfaceDark dark:to-surfaceDark",
              )}
            >
              {heroCopy}
              <div className="grid min-w-0 grid-cols-2 gap-3 lg:col-span-5">
                {OCCASIONS.map((o) => (
                  <button
                    key={o.label}
                    type="button"
                    onClick={() => jump({ cat: o.cat, type: o.type })}
                    className={cn("occasion-card rounded-2xl border border-black/[0.07] bg-white/85 p-4 text-left hover:border-black/25 dark:border-white/10 dark:bg-surfaceDark dark:hover:border-white/30", FOCUS_RING)}
                  >
                    <span className={cn("inline-block rounded-md px-2 py-0.5 text-[11px] font-bold", o.tone)}>{o.label}</span>
                    <span className={cn("mt-1.5 block text-xs", TEXT_SOFT)}>{o.sub}</span>
                  </button>
                ))}
              </div>
            </section>
          ) : (
            <section className={cn(CARD, HERO_PANEL)}>
              {heroCopy}
              <div className="min-w-0 lg:col-span-5">
                <div className="browser-float overflow-hidden rounded-2xl border border-black/15 bg-[#141416] text-white shadow-xl dark:border-white/15">
                  <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-white/5 px-3.5 py-2.5">
                    <span className="flex items-center gap-1.5" aria-hidden>
                      <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                      <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                      <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                    </span>
                    <span className="min-w-0 truncate rounded-full bg-white/5 px-2.5 py-0.5 font-mono text-[10px] text-white/70">ezyourlife.com/p/your-shop</span>
                    <span className="inline-flex shrink-0 items-center gap-1.5 text-[10px] font-bold text-limePill">
                      <span className="live-dot-pulse" aria-hidden /> LIVE
                    </span>
                  </div>
                  <div className="space-y-3 bg-gradient-to-br from-[#2C1E18] via-[#1C1614] to-[#0E0E10] p-5">
                    {top && (
                      <>
                        <span className="inline-block rounded-full bg-orangeCta px-2 py-0.5 text-[10px] font-bold uppercase text-white">{top.name}</span>
                        <div className="relative aspect-video overflow-hidden rounded-xl" style={{ background: designBackdrop(top) }}>
                          {top.image && <img src={top.image} alt={`${top.name}: what the design looks like`} className="h-full w-full object-cover" />}
                        </div>
                      </>
                    )}
                    <div className="grid grid-cols-3 gap-2 text-[10px]">
                      <div className="rounded-xl bg-white/10 p-2">
                        <div className="font-bold text-limePill">1. Pick</div>A design
                      </div>
                      <div className="rounded-xl bg-white/10 p-2">
                        <div className="font-bold text-pinkCta">2. Edit</div>Your details
                      </div>
                      <div className="rounded-xl bg-white/10 p-2">
                        <div className="font-bold text-white">3. Go live</div>About 5 min
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          )}

          <div id="designs" className="scroll-mt-24 space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <nav aria-label="Designs" className="no-scrollbar flex max-w-full shrink-0 self-start overflow-x-auto rounded-full bg-black/[0.06] p-1 text-xs font-semibold dark:bg-white/10">
                {tabs.map((t) => (
                  <Link
                    key={t.to}
                    to={t.to}
                    aria-current={t.on ? "page" : undefined}
                    className={cn("shrink-0 whitespace-nowrap rounded-full px-3.5 py-2 transition", FOCUS_RING, t.on ? "bg-white shadow-soft dark:bg-limePill dark:text-black" : "opacity-70 hover:opacity-100")}
                  >
                    {t.label} <span className="tabular-nums opacity-65">{t.count}</span>
                  </Link>
                ))}
              </nav>
              <SearchField value={q} onChange={setQ} placeholder={copy.search} label="Search designs" className="bg-white sm:max-w-sm dark:bg-surfaceDark" />
            </div>
            <div className={PILL_ROW} role="group" aria-label="Kind of design">
              <button type="button" aria-pressed={cat === "all"} onClick={() => set({ cat: null, type: null })} className={pillClass(cat === "all")}>
                All <span className="tabular-nums opacity-65">{list.length}</span>
              </button>
              {CATS.map((c) => (
                <button key={c.id} type="button" aria-pressed={cat === c.id} onClick={() => set({ cat: c.id, type: null })} className={pillClass(cat === c.id)}>
                  {c.name} <span className="tabular-nums opacity-65">{list.filter((l) => l.product.category === c.id).length}</span>
                </button>
              ))}
            </div>
            {groupsOfCat.length > 1 && (
              <div className={PILL_ROW} role="group" aria-label="Type">
                <button type="button" aria-pressed={group === "all"} onClick={() => set({ type: null })} className={subPillClass(group === "all")}>
                  All
                </button>
                {groupsOfCat.map((g) => (
                  <button key={g.id} type="button" aria-pressed={group === g.id} onClick={() => set({ type: group === g.id ? null : g.id })} className={subPillClass(group === g.id)}>
                    {g.name} <span className="tabular-nums opacity-65">{g.count}</span>
                  </button>
                ))}
              </div>
            )}
            {filtered && (
              <div className={cn("flex items-center justify-between gap-3 text-xs", TEXT_FAINT)} aria-live="polite">
                <span>
                  Showing <strong className="text-foreground">{shown.length}</strong> matching designs
                  {price !== "all" && ` · ${PRICES.find((x) => x.id === price)?.name ?? ""}`}
                  {sort !== "recommended" && ` · ${SORTS.find((x) => x.id === sort)?.name ?? ""}`}
                </span>
                <button type="button" onClick={clear} className={cn("rounded font-semibold text-orangeCta hover:underline", FOCUS_RING)}>
                  Reset filters
                </button>
              </div>
            )}
          </div>

          {ordered.length > 0 ? (
            <section aria-label="Designs">
              {!filtered && <SectionHead eyebrow="Our picks first" title={kind === "cards" ? "All cards & invites" : kind === "websites" ? "All website designs" : "All designs"} />}
              <div className={GRID} key={`${cat}-${group}-${price}-${popular ? 1 : 0}`}>
                {ordered.slice(0, limit).map((l) => (
                  <DesignCard key={l.product.id} d={liteOf(l.product.id)} />
                ))}
              </div>
              <ShowMore shown={Math.min(limit, ordered.length)} total={ordered.length} what="designs" onMore={() => setLimit((n) => n + BATCH)} />
            </section>
          ) : (
            <EmptyState message={q.trim() ? `Nothing matches “${q}” with these filters.` : "Nothing matches these filters."} action="Clear filters" onAction={clear} />
          )}
        </Container>
      </main>
      {preview && (
        <Suspense fallback={null}>
          <DesignPreview d={preview} onClose={() => setPreview(null)} />
        </Suspense>
      )}
    </ModernPage>
  );
}
