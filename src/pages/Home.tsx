import { Suspense, lazy, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, ArrowUpRight, Check, Search, Sparkles, X } from "lucide-react";
import { SEOHead } from "@/components/SEOHead";
import RequestToolSection from "@/components/RequestToolSection";
import { useQuickLook } from "@/components/store/QuickLook";
import { EARN_LINKS } from "@/components/brand/nav";
import { FLOW_STEPS, type Flow } from "@/components/brand/FlowSteps";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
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
import { APP_PREVIEW_IDS } from "@/data/previewManifest";
import { ModernPage } from "@/components/modern/ModernPage";
import { ToolCard, ToolMedia } from "@/components/modern/ToolCard";
import { DesignCard, DesignMedia } from "@/components/modern/DesignCard";
import type { DesignSummary } from "@/components/modern/home/DesignFeed";
import type { DesignLite } from "@/components/modern/designLite";
import { PreviewWall } from "@/components/modern/home/PreviewWall";
import { FloatingTiles } from "@/components/modern/home/FloatingTiles";
import { Reveal } from "@/components/modern/home/Reveal";
import { ProblemRouter } from "@/components/modern/home/ProblemRouter";
import { trackSpot } from "@/components/modern/home/spot";
import { CardSkeleton, CtaBand, EmptyState, SectionHead } from "@/components/modern/ui";
import { BTN_OUTLINE, BTN_PRIMARY, CONTAINER, EYEBROW, FOCUS_RING, creditsLabel, pillClass, roundedLabel } from "@/components/modern/styles";

// The website and card designs are a large catalogue: load them after the first screen is up.
const DesignFeed = lazy(() => import("@/components/modern/home/DesignFeed"));

const POPULAR_SEARCHES = ["invoice", "passport photo", "salary", "remove background", "caption", "contract"];
/** What the search box suggests, one after another, while it is empty. */
const HINTS = ["a GST invoice for a customer", "a passport photo at the right size", "a salary slip for my staff", "a caption for today's post", "a rent agreement", "a clean product photo"];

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
// The mix of the top ten: a website and a card first, then studios spread among quick apps.
const TOP_PATTERN: TopKind[] = ["website", "card", "studio", "app", "app", "studio", "app", "app", "app", "studio"];
const TOP_FILTERS: { id: TopKind | "all"; label: string }[] = [
  { id: "all", label: "All 10" },
  { id: "website", label: "Websites" },
  { id: "card", label: "Cards & invites" },
  { id: "studio", label: "Studios" },
  { id: "app", label: "Business apps" },
];
const KIND_CHIP: Record<TopKind, string> = { website: "Website", card: "Card & invite", studio: "Studio", app: "Business app" };

/** Ten picks in TOP_PATTERN order. A kind that runs out is filled with the next app; designs still loading keep their slot. */
function buildTopTen(designs: DesignSummary | null, studios: CatalogTool[], apps: CatalogTool[]): TopItem[] {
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

/** Cycles through HINTS, typing each one out, while the search box is empty and not focused. */
function useTypedHint(active: boolean) {
  const [text, setText] = useState(HINTS[0]);
  useEffect(() => {
    if (!active || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    let hint = 0;
    let i = HINTS[0].length;
    let deleting = true;
    let timer: number;
    const tick = () => {
      const word = HINTS[hint];
      if (deleting) {
        i -= 1;
        if (i <= 0) {
          deleting = false;
          hint = (hint + 1) % HINTS.length;
        }
      } else {
        i += 1;
      }
      const current = HINTS[hint];
      setText((deleting ? word : current).slice(0, Math.max(0, i)));
      let wait = deleting ? 28 : 55;
      if (!deleting && i >= current.length) {
        deleting = true;
        wait = 2200;
      }
      timer = window.setTimeout(tick, wait);
    };
    timer = window.setTimeout(tick, 2400);
    return () => window.clearTimeout(timer);
  }, [active]);
  return text;
}

/** A picture tile used in the feature blocks. */
function Tile({ children, className, label, onClick, to }: { children: ReactNode; className?: string; label: string; onClick?: () => void; to?: string }) {
  const cls = cn(
    "group relative block overflow-hidden rounded-2xl border border-white/10 bg-zinc-900 shadow-[0_30px_60px_-25px_rgb(0_0_0/0.7)] transition duration-500 ease-out",
    FOCUS_RING,
    className,
  );
  const inner = <span className="pointer-events-none absolute inset-0 transition-transform duration-700 ease-out group-hover:scale-[1.05]">{children}</span>;
  if (to)
    return (
      <Link to={to} aria-label={label} className={cls}>
        {inner}
      </Link>
    );
  return (
    <button type="button" aria-label={label} onClick={onClick} className={cls}>
      {inner}
    </button>
  );
}

interface Feature {
  id: string;
  eyebrow: string;
  title: ReactNode;
  line: string;
  flow: Flow;
  points: string[];
  to: string;
  go: string;
  visual: ReactNode;
}

const Home = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { openQuickLook } = useQuickLook();
  const { data: catalog = [], isLoading: catalogLoading } = useToolsCatalog();
  const { costOf } = usePricingMap();
  const countLabel = useAppCountLabel();
  const [search, setSearch] = useState("");
  const [focused, setFocused] = useState(false);
  const [designs, setDesigns] = useState<DesignSummary | null>(null);
  const [topKind, setTopKind] = useState<TopKind | "all">("all");
  const [more, setMore] = useState<"new" | "cheap">("new");
  const topScrollRef = useRef<HTMLDivElement>(null);
  const hint = useTypedHint(!search && !focused);
  const chooseTopKind = (id: TopKind | "all") => {
    setTopKind(id);
    topScrollRef.current?.scrollTo({ left: 0, behavior: "smooth" });
  };

  const live = useMemo(() => catalog.filter((t) => t.is_live), [catalog]);
  const byId = useMemo(() => new Map(live.map((t) => [t.id, t])), [live]);
  // First visit only: later visits start from the catalogue cached in this browser.
  const loadingApps = catalogLoading && live.length === 0;
  const studioCount = useMemo(() => live.filter((t) => STUDIO_IDS.has(t.id)).length, [live]);
  const hasStudios = studioCount > 0;
  const studioLabel = roundedLabel(studioCount);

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
  // The moving picture strips under the hero: studios and apps that have an original preview.
  const wallTools = useMemo(() => uniqueTools([studioPicks, appPicks, live.filter((t) => APP_PREVIEW_IDS.has(t.id))]), [studioPicks, appPicks, live]);

  const topTen = useMemo(() => buildTopTen(designs, studioPicks, appPicks), [designs, studioPicks, appPicks]);
  const topShown = topTen.filter((x) => topKind === "all" || x.kind === topKind);
  const inTop = useMemo(() => new Set(topTen.map((x) => x.key)), [topTen]);

  // Pinned new apps first, then the latest additions.
  const newest = useMemo(() => {
    const pinned = placedIn(live, "home-new");
    const rest = live.filter((t) => !pinned.includes(t)).sort((a, b) => b.created_at.localeCompare(a.created_at));
    return [...pinned, ...rest].filter((t) => !inTop.has(t.id)).slice(0, 8);
  }, [live, inTop]);
  const cheapest = live.filter((t) => !STUDIO_IDS.has(t.id) && !inTop.has(t.id) && costOf(t.id) === 1).slice(0, 8);
  const moreTabs = [
    { id: "new" as const, label: "New in the store", line: "The latest apps we added.", items: newest },
    { id: "cheap" as const, label: "Cheapest to run", line: "1 credit each time — less than ₹1.", items: cheapest },
  ].filter((t) => t.items.length > 0);
  const moreTab = moreTabs.find((t) => t.id === more) ?? moreTabs[0];

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    if (query) navigate(`/ai-apps?q=${encodeURIComponent(search.trim())}`);
  };

  // ── Feature blocks: each one shows real items from the store on its picture side. ──
  const fan = (items: DesignLite[] | null, kind: "website" | "card") => {
    const three = items ? [...items.filter((d) => d.image), ...items.filter((d) => !d.image)].slice(0, 3) : null;
    const pos = [
      "left-[6%] top-[10%] -rotate-[8deg] group-hover/fan:-rotate-[12deg] group-hover/fan:-translate-x-4",
      "left-1/2 top-0 z-10 -translate-x-1/2 group-hover/fan:-translate-y-2",
      "right-[6%] top-[10%] rotate-[8deg] group-hover/fan:rotate-[12deg] group-hover/fan:translate-x-4",
    ];
    return (
      <div className="group/fan relative mx-auto aspect-[5/4] w-full max-w-[520px]">
        {three
          ? three.map((d, i) => (
              <Tile key={d.id} to={`/make/${d.id}`} label={`${d.name}: see the design`} className={cn("absolute aspect-[9/16] w-[38%]", pos[i])}>
                <DesignMedia d={d} />
              </Tile>
            ))
          : pos.map((p, i) => <div key={i} aria-hidden className={cn("absolute aspect-[9/16] w-[38%] animate-pulse rounded-2xl border border-border bg-secondary", p)} />)}
        <span className="absolute bottom-2 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full border border-white/10 bg-zinc-950/80 px-3 py-1 text-[11px] font-medium text-white/80 backdrop-blur">
          {kind === "website" ? (designs ? `${roundedLabel(designs.websiteCount)} website designs` : "Website designs") : designs ? `${roundedLabel(designs.cardCount)} card designs` : "Card designs"}
        </span>
      </div>
    );
  };
  const bento = (tools: CatalogTool[]) => {
    // One tall tile and two short ones; apps with an original picture go first.
    const four = [...tools.filter((t) => APP_PREVIEW_IDS.has(t.id)), ...tools.filter((t) => !APP_PREVIEW_IDS.has(t.id))].slice(0, 3);
    return (
      <div className="grid aspect-[5/4] w-full grid-cols-2 grid-rows-2 gap-3">
        {four.length
          ? four.map((t, i) => (
              <Tile key={t.id} label={`${t.name}, quick look`} onClick={() => openQuickLook(t.id)} className={cn(i === 0 && "row-span-2")}>
                <ToolMedia tool={t} />
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-3 pt-8 text-left font-display text-[13px] font-semibold text-white">{t.name}</span>
              </Tile>
            ))
          : [0, 1, 2].map((i) => <div key={i} aria-hidden className={cn("animate-pulse rounded-2xl border border-border bg-secondary", i === 0 && "row-span-2")} />)}
      </div>
    );
  };

  const features: Feature[] = [
    {
      id: "websites",
      eyebrow: "Websites",
      title: (
        <>
          A website that is live today.
        </>
      ),
      line: "A business website, QR menu or digital visiting card. Pick a design, add your details, pay once and share one link on WhatsApp.",
      flow: "website",
      points: ["Business websites, menus and visiting cards", "Paid once, not every month", "One link to share on WhatsApp"],
      to: "/websites",
      go: "See website designs",
      visual: fan(designs?.topWebsites ?? null, "website"),
    },
    {
      id: "cards",
      eyebrow: "Cards & invites",
      title: (
        <>
          Cards that say it beautifully.
        </>
      ),
      line: "Wedding invites, festival wishes and birthday surprises. Pick a design, add your details and send it to everyone with one link.",
      flow: "card",
      points: ["Weddings, festivals, birthdays and events", "Your names and date, ready in minutes", "Paid once, then share it anywhere"],
      to: "/cards",
      go: "See card designs",
      visual: fan(designs?.topCards ?? null, "card"),
    },
    ...(loadingApps || hasStudios
      ? [
          {
            id: "studios",
            eyebrow: hasStudios ? `${studioLabel} studios` : "Studios",
            title: (
              <>
                Big jobs, finished for you.
              </>
            ),
            line: "A business plan, catalogue photos, a resume or a family book. A studio walks you through it step by step and hands you the finished work.",
            flow: "app" as Flow,
            points: ["Guided steps, nothing to set up", "Finished files you can print or share", "Pay for the result, not the time"],
            to: "/studios",
            go: "See all studios",
            visual: bento(studioPicks),
          },
        ]
      : []),
    {
      id: "apps",
      eyebrow: `${countLabel} business apps`,
      title: (
        <>
          No prompts. Just results.
        </>
      ),
      line: "Every app is made for one job: make a bill, write to customers, fix a photo, track staff and stock. Fill a short form and get a finished result.",
      flow: "app",
      points: ["Bills, letters, posts, photos and sheets", "Works in your phone's browser", "1 credit and up, only when you get a result"],
      to: "/ai-apps",
      go: "Browse all apps",
      visual: bento(appPicks),
    },
  ];

  const faqs: { q: string; a: ReactNode }[] = [
    {
      q: "What is ezyourlife?",
      a: (
        <>
          An app store for small businesses. {countLabel} ready apps make bills, letters, posts, photos and plans in your browser, and you can also make a business website,
          a QR menu, a visiting card or an invitation. Nothing to install.
        </>
      ),
    },
    {
      q: "How do I pay?",
      a: "In credits. Credit packs start at ₹10 and there is no monthly plan. An app uses its credits only when it gives you a result, and failed runs are never charged.",
    },
    { q: "Is there a free start?", a: "Yes. New accounts get 100 free credits: 50 when you sign up and 50 more after your first run. No card needed." },
    {
      q: "Do I need to know AI or write prompts?",
      a: "No. Each app asks for what it needs in plain fields, like a customer's name or a photo, and gives you a finished result you can download, print or send on WhatsApp.",
    },
    { q: "How do websites and cards work?", a: "Pick a design, add your details and pay once. Your website or card gets one link you can share anywhere." },
    {
      q: "Can I use it on my phone?",
      a: (
        <>
          Yes, every page works in your phone's browser. You can also{" "}
          <Link to="/mobile-shortcuts" className="font-medium text-foreground underline underline-offset-4">
            add ezyourlife to your home screen
          </Link>
          .
        </>
      ),
    },
    {
      q: "I built an app. Can I sell it here?",
      a: (
        <>
          Yes.{" "}
          <Link to="/list-your-app" className="font-medium text-foreground underline underline-offset-4">
            List your app
          </Link>{" "}
          in the store and earn a share when people use it.
        </>
      ),
    },
  ];

  const topCarousel =
    "flex overflow-x-auto snap-x snap-mandatory gap-3.5 pb-3 -mx-4 px-4 scroll-px-4 no-scrollbar md:grid md:gap-4 md:pb-0 md:mx-0 md:px-0 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5";
  const topCardClass = "min-w-[78%] shrink-0 snap-start sm:min-w-[60%] md:min-w-0 h-[250px] min-h-0 md:h-[280px]";
  const moreCarousel = "flex overflow-x-auto snap-x snap-mandatory gap-3.5 pb-3 scroll-px-4 -mx-4 px-4 no-scrollbar md:grid md:gap-4 md:pb-0 md:mx-0 md:px-0 md:grid-cols-2 lg:grid-cols-4";
  const moreCardClass = "min-w-[78%] shrink-0 snap-start sm:min-w-[60%] md:min-w-0 h-[240px] min-h-0 md:h-[260px]";

  const stats = [
    { value: countLabel, label: "Business apps" },
    ...(hasStudios ? [{ value: studioLabel, label: "Studios" }] : []),
    { value: designs ? roundedLabel(designs.total) : "…", label: "Website & card designs" },
    { value: "100", label: "Free credits to start" },
  ];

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
        {/* ───────── Hero ───────── */}
        {/* Full black hero: a huge headline with real app pictures floating around it (OpenArt style). */}
        <section id="hero" className="ez-grain relative isolate -mt-16 overflow-hidden pt-28 sm:pt-36">
          <div aria-hidden className="ez-aurora -z-10" />
          <FloatingTiles tools={wallTools} />
          <div className={cn(CONTAINER, "relative z-10 text-center")}>
            <Reveal>
              <Link
                to="/ai-apps"
                className={cn(
                  "group inline-flex items-center gap-2 rounded-full border border-border bg-card/50 py-1 pl-1 pr-3 text-[12.5px] text-muted-foreground backdrop-blur transition hover:border-zinc-400 hover:text-foreground dark:hover:border-zinc-600",
                  FOCUS_RING,
                )}
              >
                <span className="inline-flex items-center gap-1 rounded-full bg-foreground px-2 py-0.5 text-[11px] font-semibold text-background">
                  <Sparkles className="h-3 w-3" aria-hidden /> {countLabel} apps
                </span>
                Future&apos;s first AI app store
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
              </Link>
            </Reveal>

            <Reveal delay={0.06}>
              <h1 className="mx-auto mt-7 max-w-6xl font-display text-[54px] font-bold uppercase leading-[0.88] tracking-[-0.045em] [text-shadow:0_10px_60px_rgb(0_0_0/0.6)] sm:text-[96px] lg:text-[136px]">
                <span className="block bg-gradient-to-b from-white to-white/70 bg-clip-text text-transparent">Think it.</span>
                <span className="block bg-gradient-to-r from-[#C4B5FD] via-[#8B5CF6] to-[#D946EF] bg-clip-text pb-2 text-transparent">
                  <span aria-hidden className="mr-[0.12em] inline-block">→</span>Done.
                </span>
              </h1>
            </Reveal>

            <Reveal delay={0.12}>
              <p className="mx-auto mt-6 max-w-2xl text-[16px] leading-relaxed text-muted-foreground sm:text-lg">
                Run your whole business from one place. {countLabel} ready apps for <span className="text-foreground">bills, customers, staff and photos</span>, plus{" "}
                <span className="text-foreground">websites and cards</span> you make in minutes. Pay only when an app gives you a result.
              </p>
            </Reveal>

            <Reveal delay={0.18}>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                {user ? (
                  <>
                    <Link to="/ai-apps" className={cn(BTN_PRIMARY, "h-12 px-6 text-[15px]")}>
                      Browse {countLabel} apps <ArrowRight className="h-4 w-4" aria-hidden />
                    </Link>
                    <Link to="/credits" className={cn(BTN_OUTLINE, "h-12 px-6 text-[15px]")}>
                      Add credits
                    </Link>
                  </>
                ) : (
                  <>
                    <Link to="/auth?mode=signup" className={cn(BTN_PRIMARY, "h-12 px-6 text-[15px]")}>
                      Start free — 100 credits <ArrowRight className="h-4 w-4" aria-hidden />
                    </Link>
                    <Link to="/ai-apps" className={cn(BTN_OUTLINE, "h-12 px-6 text-[15px]")}>
                      Browse {countLabel} apps
                    </Link>
                  </>
                )}
              </div>
              <p className="mt-4 text-xs text-muted-foreground">No card needed · Failed runs are free · Packs from ₹10</p>
            </Reveal>
            <Reveal delay={0.24}>
              <form onSubmit={onSearch} role="search" className="mx-auto mt-10 max-w-2xl text-left">
                <div className="group/search relative rounded-[22px] bg-gradient-to-b from-white/[0.14] to-white/[0.03] p-px shadow-[0_20px_70px_-20px_hsl(var(--ember)/0.45)] transition focus-within:from-orange-400/70 focus-within:to-orange-500/20 dark:from-white/[0.14]">
                  <div className="flex items-center gap-2 rounded-[21px] border border-border bg-card/90 p-2 backdrop-blur-xl">
                    <Search className="ml-3 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
                    <div className="relative min-w-0 flex-1">
                      <input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        onFocus={() => setFocused(true)}
                        onBlur={() => setFocused(false)}
                        placeholder={focused ? "What do you need? GST bill, passport photo…" : ""}
                        aria-label="Search apps"
                        className="w-full bg-transparent px-2 py-3 text-base text-foreground placeholder:text-muted-foreground focus:outline-none"
                      />
                      {!search && !focused && (
                        <span aria-hidden className="pointer-events-none absolute inset-y-0 left-2 flex items-center overflow-hidden whitespace-nowrap text-base text-muted-foreground">
                          I need&nbsp;<span className="text-foreground/80">{hint}</span>
                          <span className="ml-0.5 inline-block h-5 w-px animate-pulse bg-ember" />
                        </span>
                      )}
                    </div>
                    {search && (
                      <button type="button" onClick={() => setSearch("")} aria-label="Clear search" className={cn("shrink-0 rounded-full p-2 text-muted-foreground hover:bg-secondary", FOCUS_RING)}>
                        <X className="h-4 w-4" aria-hidden />
                      </button>
                    )}
                    <button type="submit" className={cn(BTN_PRIMARY, "h-11 shrink-0 px-5")}>
                      Find <ArrowRight className="h-4 w-4" aria-hidden />
                    </button>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  {POPULAR_SEARCHES.map((q) => (
                    <Link
                      key={q}
                      to={`/ai-apps?q=${encodeURIComponent(q)}`}
                      className={cn(
                        "rounded-full border border-border bg-card/40 px-3 py-1.5 text-[12.5px] text-muted-foreground backdrop-blur transition hover:border-orange-500/50 hover:text-foreground",
                        FOCUS_RING,
                      )}
                    >
                      {q}
                    </Link>
                  ))}
                </div>
              </form>
            </Reveal>

          </div>

          {/* Search results take the place of the picture strips. */}
          <div className="relative mt-14 sm:mt-20" aria-live={query ? "polite" : undefined}>
            {query ? (
              <div className={cn(CONTAINER, "pb-6")}>
                <SectionHead
                  eyebrow="Search"
                  title={
                    <>
                      Results for “{search.trim()}” <span className="text-base font-normal text-muted-foreground">({results.length})</span>
                    </>
                  }
                  action={
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => setSearch("")} className={BTN_OUTLINE}>
                        Clear search
                      </button>
                      <Link to={`/ai-apps?q=${encodeURIComponent(search.trim())}`} className={BTN_PRIMARY}>
                        Search websites and cards too
                      </Link>
                    </div>
                  }
                />
                {results.length ? (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {results.map((t) => (
                      <ToolCard key={t.id} tool={t} chip={STUDIO_IDS.has(t.id) ? "Studio" : t.category} className="h-[250px]" />
                    ))}
                  </div>
                ) : (
                  <EmptyState message="No apps match that search." action="Clear search" onAction={() => setSearch("")} />
                )}
              </div>
            ) : (
              <PreviewWall tools={wallTools} />
            )}
          </div>

          <div className="h-6 sm:h-10" />
        </section>

        {/* What the store holds, in real numbers. */}
          <div className={cn(CONTAINER, "pt-10")}>
            <dl className="grid grid-cols-2 overflow-hidden rounded-3xl border border-border bg-card md:grid-cols-4">
              {stats.map((s, i) => (
                <div key={s.label} className={cn("px-6 py-7 text-center", i % 2 === 1 && "border-l border-border", i >= 2 && "border-t border-border md:border-t-0", i >= 1 && "md:border-l")}>
                  <dt className="sr-only">{s.label}</dt>
                  <dd className="font-display text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">{s.value}</dd>
                  <dd className="mt-1 text-xs text-muted-foreground">{s.label}</dd>
                </div>
              ))}
            </dl>
          </div>

        {/* ───────── Problem router ───────── */}
        <section id="problem" className="scroll-mt-24 pt-20 sm:pt-28">
          <div className={CONTAINER}>
            <Reveal>
              <SectionHead
                eyebrow="Tell us the problem"
                title="Type what's wrong. Watch it find the fix."
                line="Write it in English or Hinglish. Your words travel through EZYOURLIFE to the three apps that solve it."
              />
            </Reveal>
            <div className="mt-10">
              <ProblemRouter tools={live} loading={loadingApps} />
            </div>
          </div>
        </section>

        {/* ───────── Top 10 ───────── */}
        <section id="top-10" className="scroll-mt-24 py-20 sm:py-28">
          <div className={CONTAINER}>
            <Reveal>
              <SectionHead
                eyebrow="Picked by our team"
                title={
                  <>
                    Top 10 to start with
                  </>
                }
                line="Websites, cards and invites, studios and quick business apps: the ones we would open first."
                action={
                  <div role="group" aria-label="Show in the top 10" className="-mx-4 flex flex-nowrap gap-2 overflow-x-auto px-4 no-scrollbar md:mx-0 md:flex-wrap md:px-0">
                    {TOP_FILTERS.map((f) => (
                      <button key={f.id} type="button" aria-pressed={topKind === f.id} onClick={() => chooseTopKind(f.id)} className={pillClass(topKind === f.id)}>
                        {f.label}
                      </button>
                    ))}
                  </div>
                }
              />
            </Reveal>
            {loadingApps ? (
              <div ref={topScrollRef} className={topCarousel}>
                {TOP_PATTERN.map((k, i) => (
                  <CardSkeleton key={`${k}-${i}`} className={topCardClass} />
                ))}
              </div>
            ) : topKind === "all" && topShown.length >= 5 ? (
              // All 10 keep moving, right to left; the strip pauses under the pointer and stands still
              // (scrollable) for people who ask for less motion. The second copy is hidden from readers.
              <div className="ez-fade-x -mx-4 overflow-hidden py-2 motion-reduce:overflow-x-auto sm:mx-0">
                <ul className="ez-marquee gap-4 motion-reduce:animate-none" style={{ ["--ez-marquee-speed" as string]: "70s" }}>
                  {[0, 1].map((copy) =>
                    topShown.map((x) => (
                      <li key={`${copy}-${x.key}`} aria-hidden={copy === 1 || undefined} className="w-[260px] shrink-0 sm:w-[300px]" {...(copy === 1 ? { inert: "" } : {})}>
                        {x.pending ? (
                          <CardSkeleton className="h-[300px]" />
                        ) : x.design ? (
                          <DesignCard d={x.design} rank={x.rank} chip={KIND_CHIP[x.kind]} size="md" className="h-[300px]" />
                        ) : x.tool ? (
                          <ToolCard tool={x.tool} rank={x.rank} chip={KIND_CHIP[x.kind]} className="h-[300px]" />
                        ) : null}
                      </li>
                    )),
                  )}
                </ul>
              </div>
            ) : topShown.length ? (
              <div ref={topScrollRef} className={topCarousel}>
                {topShown.map((x) =>
                  x.pending ? (
                    <CardSkeleton key={x.key} className={topCardClass} />
                  ) : x.design ? (
                    <DesignCard key={x.key} d={x.design} rank={x.rank} chip={KIND_CHIP[x.kind]} size="md" className={topCardClass} />
                  ) : x.tool ? (
                    <ToolCard key={x.key} tool={x.tool} rank={x.rank} chip={KIND_CHIP[x.kind]} className={topCardClass} />
                  ) : null,
                )}
              </div>
            ) : (
              <EmptyState message="Nothing of this kind in the top 10 right now." action="Show all 10" onAction={() => chooseTopKind("all")} />
            )}
          </div>
        </section>

        {/* ───────── What you can do: alternating blocks ───────── */}
        <section id="pillars" aria-labelledby="pillars-title" className="relative border-t border-border py-20 sm:py-28">
          <div className={CONTAINER}>
            <Reveal className="mx-auto mb-16 max-w-2xl text-center sm:mb-24">
              <span className={EYEBROW}>Everything in one place</span>
              <h2 id="pillars-title" className="mt-4 font-display text-4xl font-semibold leading-[1.02] tracking-[-0.045em] sm:text-6xl">
                What do you want to get done today?
              </h2>
            </Reveal>
            <div className="space-y-24 sm:space-y-32">
              {features.map((f, i) => (
                <div key={f.id} id={f.id} className="grid items-center gap-10 lg:grid-cols-2 lg:gap-20">
                  <Reveal className={cn("min-w-0", i % 2 === 1 && "lg:order-2")}>{f.visual}</Reveal>
                  <Reveal delay={0.08} className="min-w-0">
                    <span className={EYEBROW}>{f.eyebrow}</span>
                    <h3 className="mt-4 font-display text-[34px] font-semibold leading-[1.04] tracking-[-0.04em] sm:text-5xl">{f.title}</h3>
                    <p className="mt-5 max-w-lg text-[16px] leading-relaxed text-muted-foreground">{f.line}</p>
                    <ul className="mt-6 space-y-2.5">
                      {f.points.map((p) => (
                        <li key={p} className="flex items-start gap-3 text-[15px]">
                          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ember/15 text-[hsl(var(--ember-ink))]">
                            <Check className="h-3 w-3" strokeWidth={3} aria-hidden />
                          </span>
                          {p}
                        </li>
                      ))}
                    </ul>
                    <ol aria-label="Steps" className="mt-7 flex flex-wrap items-center gap-x-2 gap-y-2 text-[12.5px] text-muted-foreground">
                      {FLOW_STEPS[f.flow].map((s, n) => (
                        <li key={s} className="flex items-center gap-2">
                          <span className="rounded-full border border-border px-2.5 py-1">
                            <span className="mr-1.5 font-semibold tabular-nums text-foreground">{n + 1}</span>
                            {s}
                          </span>
                          {n < 3 && <span aria-hidden className="h-px w-3 bg-border" />}
                        </li>
                      ))}
                    </ol>
                    <div className="mt-8 flex flex-wrap gap-3">
                      <Link to={f.to} className={cn(BTN_PRIMARY, "h-11 px-5")}>
                        {f.go} <ArrowRight className="h-4 w-4" aria-hidden />
                      </Link>
                      {!user && (
                        <Link to="/auth?mode=signup" className={cn(BTN_OUTLINE, "h-11 px-5")}>
                          Start free
                        </Link>
                      )}
                    </div>
                  </Reveal>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ───────── How you pay ───────── */}
        <section id="pricing" aria-labelledby="pricing-title" className="border-t border-border py-20 sm:py-28">
          <div className={CONTAINER}>
            <Reveal>
              <SectionHead
                id="pricing-title"
                eyebrow="How you pay"
                title={
                  <>
                    Pay for results, not for tries.
                  </>
                }
                line="One wallet of credits for every app. No plan to cancel, no bill for an answer you did not get."
                action={
                  <Link to="/credits" className={cn(BTN_OUTLINE, "self-start")}>
                    See prices <ArrowUpRight className="h-4 w-4" aria-hidden />
                  </Link>
                }
              />
            </Reveal>
            <div className="grid gap-4 md:grid-cols-3 md:grid-rows-2">
              <Reveal className="md:col-span-2 md:row-span-2">
                <div
                  onPointerMove={trackSpot}
                  className="ez-spot ez-on-dark relative flex h-full min-h-[320px] flex-col justify-between overflow-hidden rounded-[28px] border border-white/10 bg-[#0E0E12] p-8 text-white sm:p-10"
                >
                  <div aria-hidden className="absolute -right-20 -top-24 h-96 w-96 rounded-full bg-[radial-gradient(circle,hsl(var(--ember)/0.5),transparent_65%)]" />
                  <span className="relative text-[11px] font-semibold uppercase tracking-[0.18em] text-white/60">Start here</span>
                  <div className="relative">
                    <p className="font-display text-[88px] font-semibold leading-none tracking-[-0.06em] sm:text-[120px]">100</p>
                    <p className="mt-2 max-w-md text-lg text-white/75">
                      free credits. 50 when you sign up and 50 more after your first run. <span className="text-white">No card needed.</span>
                    </p>
                    <Link to={user ? "/ai-apps" : "/auth?mode=signup"} className={cn(BTN_PRIMARY, "mt-7 h-11 px-5")}>
                      {user ? "Use your credits" : "Claim free credits"} <ArrowRight className="h-4 w-4" aria-hidden />
                    </Link>
                  </div>
                </div>
              </Reveal>
              {[
                { big: "₹10", line: "Credit packs start at ₹10. No monthly plan." },
                { big: "₹0", line: "Failed runs are never charged. Credits go only when you get a result." },
              ].map((c, i) => (
                <Reveal key={c.big} delay={0.06 * (i + 1)}>
                  <div onPointerMove={trackSpot} className="ez-spot flex h-full flex-col justify-between rounded-[28px] border border-border bg-card p-7">
                    <p className="font-display text-5xl font-semibold tracking-[-0.05em]">{c.big}</p>
                    <p className="mt-6 text-[15px] leading-relaxed text-muted-foreground">{c.line}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* ───────── New and cheapest ───────── */}
        {moreTab && (
          <section className="border-t border-border py-20 sm:py-28">
            <div className={CONTAINER}>
              <Reveal>
                <SectionHead
                  eyebrow="Keep exploring"
                  title={moreTab.label}
                  line={moreTab.line}
                  action={
                    moreTabs.length > 1 && (
                      <div role="group" aria-label="Show" className="-mx-4 flex flex-nowrap gap-2 overflow-x-auto px-4 no-scrollbar md:mx-0 md:flex-wrap md:px-0">
                        {moreTabs.map((t) => (
                          <button key={t.id} type="button" aria-pressed={moreTab.id === t.id} onClick={() => setMore(t.id)} className={pillClass(moreTab.id === t.id)}>
                            {t.label}
                          </button>
                        ))}
                      </div>
                    )
                  }
                />
              </Reveal>
              <div className={moreCarousel}>
                {moreTab.items.map((t) => (
                  <ToolCard key={t.id} tool={t} chip={STUDIO_IDS.has(t.id) ? "Studio" : t.category} className={moreCardClass} />
                ))}
              </div>
              <Link to="/ai-apps" className={cn(BTN_OUTLINE, "mt-8")}>
                See all {countLabel} apps <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
          </section>
        )}

        {/* ───────── Earn ───────── */}
        <section id="earn" className="scroll-mt-24 border-t border-border py-20 sm:py-28">
          <div className={CONTAINER}>
            <Reveal>
              <SectionHead
                eyebrow="Earn with us"
                title={
                  <>
                    Earn with ezyourlife
                  </>
                }
                line="Two ways to earn from what you already have: your followers, or an app you built."
              />
            </Reveal>
            <div className="grid gap-4 md:grid-cols-2">
              {EARN_LINKS.map((l, i) => (
                <Reveal key={l.to} delay={0.06 * i}>
                  <Link
                    to={l.to}
                    onPointerMove={trackSpot}
                    className={cn(
                      "ez-spot group flex h-full min-h-[240px] flex-col justify-between gap-8 rounded-[28px] border p-8 transition hover:-translate-y-1",
                      i === 0 ? "border-border bg-card" : "ez-on-dark border-white/10 bg-[#0E0E12] text-white",
                      FOCUS_RING,
                    )}
                  >
                    <span className={cn("flex h-11 w-11 items-center justify-center rounded-2xl border", i === 0 ? "border-border bg-secondary" : "border-white/15 bg-white/5")}>
                      <l.Icon className="h-5 w-5" aria-hidden />
                    </span>
                    <div>
                      <h3 className="font-display text-2xl font-semibold tracking-[-0.03em]">{l.label}</h3>
                      <p className={cn("mt-2 max-w-md text-[15px]", i === 0 ? "text-muted-foreground" : "text-white/65")}>{l.line}</p>
                      <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold">
                        {i === 0 ? "Join free" : "List your app"}
                        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden />
                      </span>
                    </div>
                  </Link>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* ───────── Questions ───────── */}
        <section id="faq" aria-labelledby="faq-title" className="border-t border-border py-20 sm:py-28">
          <div className={cn(CONTAINER, "grid gap-10 lg:grid-cols-[1fr_1.6fr] lg:gap-20")}>
            <Reveal>
              <span className={EYEBROW}>Questions</span>
              <h2 id="faq-title" className="mt-4 font-display text-4xl font-semibold leading-[1.04] tracking-[-0.045em] sm:text-5xl">
                Good to know.
              </h2>
              <p className="mt-4 max-w-sm text-[15px] text-muted-foreground">
                Anything else?{" "}
                <Link to="/about#contact" className="font-medium text-foreground underline underline-offset-4">
                  Talk to us
                </Link>
                .
              </p>
            </Reveal>
            <Reveal delay={0.06}>
              <Accordion type="single" collapsible className="border-t border-border">
                {faqs.map((f, i) => (
                  <AccordionItem key={f.q} value={`q${i}`} className="border-b border-border">
                    <AccordionTrigger className="py-5 text-left font-display text-[17px] font-medium tracking-[-0.01em] hover:no-underline">{f.q}</AccordionTrigger>
                    <AccordionContent className="pb-5 text-[15px] leading-relaxed text-muted-foreground">{f.a}</AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </Reveal>
          </div>
        </section>

        {/* ───────── Close ───────── */}
        <section id="credits" className="scroll-mt-24 py-12 sm:py-16">
          <div className={CONTAINER}>
            <Reveal>
              {user ? (
                <CtaBand chip="Pay per result" title="One wallet for every app." line="Credits never tie you to a plan, and failed runs are free.">
                  <Link to="/credits" className={cn(BTN_PRIMARY, "h-12 px-6")}>
                    Buy credits
                  </Link>
                  <Link to="/ai-apps" className={cn(BTN_OUTLINE, "h-12 px-6 text-white")}>
                    Browse apps
                  </Link>
                </CtaBand>
              ) : (
                <CtaBand
                  chip="No card needed"
                  title={
                    <>
                      Think it. Done. Your first 100 credits are on us.
                    </>
                  }
                  line="50 when you sign up and 50 more after your first run. Pay only when an app gives you a result; failed runs are free."
                >
                  <Link to="/auth?mode=signup" className={cn(BTN_PRIMARY, "h-12 px-6")}>
                    Claim free credits <ArrowRight className="h-4 w-4" aria-hidden />
                  </Link>
                  <Link to="/credits" className={cn(BTN_OUTLINE, "h-12 px-6 text-white")}>
                    See prices
                  </Link>
                </CtaBand>
              )}
            </Reveal>
          </div>
        </section>

        <div id="request-tool" className="scroll-mt-24">
          <RequestToolSection />
        </div>
      </main>
    </ModernPage>
  );
};

export default Home;
