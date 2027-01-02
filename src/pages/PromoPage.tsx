import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowRight, ArrowUpRight, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useToolPricing } from "@/hooks/useToolPricing";
import { useToolsCatalog, type CatalogTool } from "@/hooks/useToolsCatalog";
import { APPS } from "@/apps/registry";
import { formatSummary } from "@/apps/output/choice";
import { storeImagesFor } from "@/data/storeImages";
import { heroShotsFor, type ShotLayout } from "@/data/heroShots";
import { CREDIT_PACKS } from "@/data/creditPacks";
import { inCategory, KIND_TEXT } from "@/data/goals";
import { OUTPUT_FORMAT } from "@/data/outputFormat";
import { appGiveGetOf, appIntroOf, appKindOf, appStepsOf } from "@/data/appKind";
import { STUDIO_IDS, studioTabOf } from "@/data/studios";
import { appPreviewUrl } from "@/data/previewManifest";
import { resolveToolMedia } from "@/lib/toolMedia";
import { promoSlug } from "@/lib/promoPath";
import { CATALOG, getProduct } from "@/instant/catalog";
import ProductPromo from "@/pages/instant/ProductPromo";
import LoginPromptDialog from "@/components/auth/LoginPromptDialog";
import { SEOHead } from "@/components/SEOHead";
import { Container } from "@/components/Container";
import { CroppedShot } from "@/components/store/HeroShowcaseCarousel";
import { ToolCard, ToolMedia } from "@/components/modern/ToolCard";
import { ModernPage } from "@/components/modern/ModernPage";
import { LandingBackButton } from "@/components/modern/LandingBackButton";
import { Kinetic } from "@/components/modern/motion/Kinetic";
import { BTN_ON_DARK, FeatureCards, LandingHero, LandingTitle, PriceBand, StepCards } from "@/components/modern/landing";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { BTN_PRIMARY, CARD, CARD_MOTION, FOCUS_RING, LIME_CHIP, QUIET_CHIP, TEXT_FAINT, TEXT_SOFT } from "@/components/modern/styles";
import { cn } from "@/lib/utils";

/*
 * Promo (landing) page for one item, at /promo/:slug — a tool/business app, a studio, a website
 * design or a card/invite design:
 *  - A tool/studio slug: if an admin has published a curated page in `tool_promo_pages`, its copy
 *    is used; otherwise the page is built from the public `tools_catalog` entry. Every live app
 *    and studio gets a page the moment it goes live, with no separate action needed.
 *  - A website/card slug: there is no curated-page table for designs, so this renders the same
 *    page as /make/:id (ProductPromo) — the one real landing page for that design — at the
 *    /promo/:slug address, with its canonical tag pointing to /make/:id.
 *
 * The parts it shares with /make/:id are in src/components/modern/landing.tsx.
 *
 * Ratings, review counts, "loved by" lines and testimonials stored on promo rows were
 * AI-generated, not collected from customers, so they are deliberately never rendered.
 */

interface GalleryImage {
  url: string;
  caption?: string;
  kind?: string;
}

interface PromoRow {
  tool_id: string;
  slug: string;
  hero_eyebrow: string | null;
  hero_title: string | null;
  hero_title_accent: string | null;
  hero_subtitle: string | null;
  hero_image_url: string | null;
  hero_chips: Array<{ label: string }> | null;
  cta_label: string | null;
  features: Array<{ title: string; body: string }> | null;
  how_it_works: Array<{ title: string; body: string }> | null;
  final_cta_title: string | null;
  final_cta_subtitle: string | null;
  trust_logos: Array<{ name: string; url?: string }> | null;
  seo_title: string | null;
  seo_description: string | null;
  og_image_url: string | null;
  gallery_images: GalleryImage[] | null;
}

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Engines whose screen is a form beside a live preview (src/apps/shell/Workspace.tsx). */
const SPLIT_ENGINES = new Set(["doc", "vision", "analyse", "plan", "pack", "studio", "coach", "interview", "image", "calc", "convert"]);

/**
 * The part of a catalogue picture (1200 x 675) worth filling a phone with: the photo, or the page of the document.
 * Measured on the 426 live apps that have one; the pictures
 * come from a few fixed layouts (scripts/store-thumbnails). "whole" is for the wide ones: tables, charts, file converters.
 */
const CARD_FOCUS = {
  photo: { x: 230, y: 180, w: 400 },
  studioPhoto: { x: 565, y: 45, w: 440 },
  studio: { x: 420, y: 45, w: 730, page: true },
  doc: { x: 486, y: 178, w: 643, page: true },
  whole: { x: 0, y: 0, w: 1200, page: true },
} as const;

/** Shape of the screen of the hero's phone (LandingHero). */
const PHONE_RATIO = 246 / 400;

/** "PDF · Text · DOCX · WhatsApp" as a tick in the hero: "Export to PDF, DOCX & WhatsApp". */
function exportLine(formats: string): string {
  if (formats === OUTPUT_FORMAT.quick) return "Instant answer on screen";
  if (formats === OUTPUT_FORMAT.photo) return "Download in HD";
  if (formats === OUTPUT_FORMAT.file) return "Download the converted file";
  if (formats === OUTPUT_FORMAT.sheet) return "Export to a spreadsheet";
  const files = formats.split(" · ").filter((f) => f !== "Text");
  return `Export to ${files.length > 1 ? `${files.slice(0, -1).join(", ")} & ${files[files.length - 1]}` : files[0]}`;
}

/** One screen of the hero's phone: a picture of the app, and what it shows. */
interface Screen {
  src: string;
  /** Store pictures are posters with a device on them; the layout says how to frame it. Plain screenshots have none. */
  layout?: ShotLayout;
  /** The app's catalogue picture (16:9), and which part of it to show. */
  card?: keyof typeof CARD_FOCUS;
  /** A word or two for the pill at the top of the phone. */
  label: string;
  title: string;
  sub: string;
}

export default function PromoPage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const [searchParams] = useSearchParams();
  const { data: catalog = [], isLoading: catalogLoading } = useToolsCatalog();

  const [row, setRow] = useState<PromoRow | null>(null);
  const [rowLoaded, setRowLoaded] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  // Which screen the hero's phone shows.
  const [screenAt, setScreenAt] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [broken, setBroken] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => setScreenAt(0), [slug]);

  // Curated page, if an admin has published one (RLS only returns published rows to visitors).
  useEffect(() => {
    let cancelled = false;
    setRowLoaded(false);
    (async () => {
      const { data } = await supabase.from("tool_promo_pages").select("*").eq("slug", slug).maybeSingle();
      if (cancelled) return;
      setRow((data as unknown as PromoRow) ?? null);
      setRowLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const tool: CatalogTool | undefined = useMemo(() => {
    if (row) return catalog.find((t) => t.id === row.tool_id);
    return catalog.find((t) => t.is_live && (promoSlug(t.name) === slug || t.id === slug));
  }, [row, catalog, slug]);

  // Not a tool and not a curated row: a website or card slug, if the store has one by this id or name.
  const product = useMemo(() => {
    if (tool || row) return undefined;
    return getProduct(slug) ?? CATALOG.find((p) => promoSlug(p.name) === slug);
  }, [tool, row, slug]);

  const toolId = row?.tool_id ?? tool?.id;
  const pageSlug = row?.slug ?? slug;
  const isStudio = !!toolId && STUDIO_IDS.has(toolId);
  const { creditCost } = useToolPricing(toolId);
  const creditLabel = `${creditCost} credit${creditCost === 1 ? "" : "s"}`;

  // Auto-launch after login if ?launch=1 is present.
  useEffect(() => {
    if (!authLoading && user && toolId && searchParams.get("launch") === "1") {
      navigate(`/tool/${toolId}`, { replace: true });
    }
  }, [authLoading, user, toolId, searchParams, navigate]);

  const handleUseIt = async () => {
    if (!toolId) return;
    if (!user) {
      try {
        localStorage.setItem("auth_redirect_to", `/promo/${pageSlug}?launch=1`);
      } catch {
        /* storage unavailable */
      }
      setLoginOpen(true);
      return;
    }
    // Opening an app is free; credits are only used when the app produces a result.
    navigate(`/tool/${toolId}`);
  };

  if (!rowLoaded || (catalogLoading && !row)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream dark:bg-creamDark">
        <Loader2 className="h-8 w-8 animate-spin text-orangeCta" aria-label="Loading" />
      </div>
    );
  }

  if (!row && !tool) {
    // A website or card: the one real landing page for it already exists at /make/:id — show that,
    // at this address, rather than a second copy of it.
    if (product) return <ProductPromo productIdOverride={product.id} pathOverride={`/promo/${slug}`} />;

    return (
      <ModernPage>
        <SEOHead title="Not found — EZYOURLIFE" description="This page could not be found." path={`/promo/${slug}`} noindex />
        <Container className="pt-6"><LandingBackButton hub="/ai-apps" /></Container>
        <Container className="flex flex-col items-center py-24 text-center">
          <h1 className="font-display text-3xl font-bold">We couldn't find that</h1>
          <p className="mt-3 max-w-md text-black/65 dark:text-white/65">It may have been renamed. Browse the store to find it.</p>
          <Link to="/ai-apps" className={cn(BTN_PRIMARY, "mt-6")}>
            Browse AI apps
          </Link>
        </Container>
      </ModernPage>
    );
  }

  const name = tool?.name ?? row?.hero_title ?? "AI App";
  const category = tool?.category ?? "";
  const media = resolveToolMedia(toolId ?? "", category, tool ?? null);
  const kind = appKindOf(toolId, category);
  const info = appGiveGetOf(toolId, category);
  const formats = formatSummary(toolId ?? "") ?? OUTPUT_FORMAT[kind];
  const typeLabel = isStudio ? "Studio" : "Business app";
  const subtitle = row?.hero_subtitle ?? tool?.description ?? "";
  const intro = row?.hero_subtitle ?? appIntroOf(toolId) ?? tool?.description ?? "";
  // The headline written in Admin, over what the app takes and gives back.
  const headline = row?.hero_title && row.hero_title !== name ? row.hero_title : null;
  const chips = (row?.hero_chips ?? []).map((c) => c?.label).filter(Boolean) as string[];
  const ctaLabel = row?.cta_label ?? (isStudio ? "Launch Studio" : `Try ${name} Now`);
  const features = (row?.features ?? []).filter((f) => f?.title);
  // Most saved closing lines claim "thousands" of users nobody counted; those are left out like the other made-up praise.
  const closing = row?.final_cta_subtitle && !/thousand|million|trust|loved by/i.test(row.final_cta_subtitle) ? row.final_cta_subtitle : null;
  const trustLogos = (row?.trust_logos ?? []).filter((l) => l?.name);
  const group = isStudio && toolId ? studioTabOf(toolId)?.tab : undefined;
  // The words set in Admin, unless they are the stock "AI powered" saved on every page; else its category.
  const tag = (row?.hero_eyebrow && !/^ai powered$/i.test(row.hero_eyebrow) ? row.hero_eyebrow : null) ?? group?.label ?? (category || undefined);
  const engine = (toolId && APPS[toolId]?.engine) || "";
  const minPack = CREDIT_PACKS[0];

  // ── The phone's slides: the catalogue picture, then the store pictures of the app at work. The first store picture is
  // a screenshot of this very page, so the catalogue picture takes its place. An app without store pictures shows
  // the pictures saved with its page.
  const pictures = storeImagesFor(toolId ?? "")?.screenshots ?? [];
  const captionFor = (src: string, layout: ShotLayout): Pick<Screen, "label" | "title" | "sub"> => {
    if (layout === "laptop") return { label: "Any device", title: "On phone and laptop", sub: "Opens in your browser. Nothing to install" };
    return [
      { label: "Overview", title: "See what it does", sub: "The app, its price and its steps" },
      { label: "Your details", title: "Give your details", sub: capital(info.give) },
      { label: "Your result", title: "Get your result", sub: capital(info.get) },
      isStudio
        ? { label: "Step by step", title: "Step by step", sub: "Each part is built in turn" }
        : { label: "Start to finish", title: "Quick from start to finish", sub: "Open it, fill it in, get your result" },
    ][Math.min(pictures.indexOf(src), 3)];
  };
  const card = appPreviewUrl(toolId ?? "");
  const cardFocus = isStudio ? (kind === "photo" ? "studioPhoto" : "studio") : kind === "photo" ? "photo" : engine === "doc" ? "doc" : "whole";
  const cover: Screen[] = card ? [{ src: card, card: cardFocus, label: "Overview", title: name, sub: `You get ${info.get}` }] : [];
  const gallery: Screen[] = [
    ...cover,
    ...(row?.gallery_images ?? []).filter((g) => g?.url).map((g) => ({ src: g.url, label: "Sample", title: g.caption || "Sample screen", sub: name })),
    ...(media.previewImageUrl && !card ? [{ src: media.previewImageUrl, label: "Overview", title: name, sub: `You get ${info.get}` }] : []),
    ...(row?.hero_image_url ? [{ src: row.hero_image_url, label: "In action", title: "In action", sub: name }] : []),
  ].filter((g, i, all) => all.findIndex((x) => x.src === g.src) === i);
  const shots = heroShotsFor(toolId, "app").map((s): Screen => ({ ...s, ...captionFor(s.src, s.layout) }));
  const screens = (shots.length ? [...cover, ...shots.filter((s) => !card || s.src !== pictures[0])] : gallery).filter((s) => !broken.has(s.src)).slice(0, 5);
  const count = screens.length;
  const at = count ? screenAt % count : 0;
  const screen: Screen | undefined = screens[at];
  const markBroken = (src: string) => setBroken((b) => new Set(b).add(src));

  const engineSteps = appStepsOf(toolId);
  const howSteps =
    row?.how_it_works && row.how_it_works.length >= 3
      ? row.how_it_works.slice(0, 3).map((s) => ({ title: s.title, text: s.body }))
      : engineSteps && engineSteps.length >= 3
        ? engineSteps.slice(0, 3).map((t, i) => ({ title: t, text: [`Give ${info.give}.`, "The app does the work in seconds.", `Get ${info.get}.`][i] }))
        : [
            { title: "Open the app", text: `${name} opens in your browser. Nothing to install.` },
            { title: `Give ${info.give}`, text: "Type it in or upload a file." },
            { title: `Get ${info.get}`, text: "Check it, then copy, download or send it on WhatsApp." },
          ];
  const whatYouGet = features.length
    ? features.slice(0, 8).map((f) => ({ title: f.title, text: f.body }))
    : [
        { title: "The finished thing", text: `You get ${info.get}.` },
        { title: KIND_TEXT[kind].title, text: KIND_TEXT[kind].line },
        { title: "Ready to use", text: `Take it as ${formats.replace(/ · /g, ", ")}.` },
        { title: "No subscription", text: creditCost > 0 ? `${creditLabel} for each result. Nothing is charged if a run fails.` : "It costs nothing to use." },
      ];

  // The apps this one is linked to, then others from the same studio group or category.
  const linked = (toolId && APPS[toolId]?.related) || [];
  const near = (t: CatalogTool) => (isStudio && group ? group.ids.includes(t.id) : inCategory(t, category));
  const related = [...linked.map((id) => catalog.find((t) => t.id === id)), ...catalog.filter(near), ...(isStudio ? catalog.filter((t) => STUDIO_IDS.has(t.id)) : [])]
    .filter((t, i, all): t is CatalogTool => !!t && t.is_live && t.id !== toolId && all.indexOf(t) === i)
    .slice(0, 6);

  const mainButton = (label: string, className?: string) => (
    <button type="button" onClick={handleUseIt} className={cn(BTN_PRIMARY, "min-h-11 whitespace-normal", className)}>
      {label} <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden />
    </button>
  );
  const list = "space-y-2 text-sm text-black/75 dark:text-white/75";

  return (
    <ModernPage section={isStudio ? "studios" : "apps"}>
      <SEOHead
        title={row?.seo_title ?? `${name} — ${typeLabel} on EZYOURLIFE`}
        description={row?.seo_description ?? subtitle.slice(0, 160)}
        image={row?.og_image_url ?? row?.hero_image_url ?? media.previewImageUrl ?? undefined}
        path={`/promo/${pageSlug}`}
        canonicalPath={toolId ? `/tool/${toolId}` : undefined}
      />

      <Container as="main" id="main-content" className="space-y-10 pb-12 pt-6">
        <LandingHero
          backTo={isStudio ? "/studios" : "/ai-apps"}
          type={typeLabel}
          tag={tag}
          sharePath={`/promo/${pageSlug}`}
          name={name}
          text={intro}
          checks={[
            SPLIT_ENGINES.has(engine) ? "Live split-view preview" : "Opens in your browser, no install",
            exportLine(formats),
            "Ready in under 2 minutes",
            "100 free starter credits",
          ]}
          cta={ctaLabel}
          onCta={handleUseIt}
          priceNote={creditCost > 0 ? `${creditLabel} per result · if it fails, you're not charged` : "Free to use"}
          slides={screens.map((s) => s.title)}
          at={at}
          onSlide={setScreenAt}
          phone={{
            label: screen?.label ?? "Preview",
            picture: screen ? <ScreenPicture screen={screen} alt="" onError={() => markBroken(screen.src)} /> : tool && <ToolMedia tool={tool} inCard />,
            onPicture: screen && (() => setZoomed(true)),
            pictureLabel: `Enlarge ${name}, slide ${at + 1}`,
            low: true,
            children: (
              <>
                <div className="line-clamp-1 text-[10px] font-bold uppercase tracking-widest">{typeLabel}</div>
                <div className="line-clamp-3 break-words font-display text-lg font-extrabold leading-tight">{screen?.title ?? name}</div>
                <p className="line-clamp-3 text-xs leading-relaxed opacity-90">{screen?.sub ?? `You get ${info.get}`}</p>
              </>
            ),
            button: isStudio ? "Launch Studio" : "Try it now",
            onButton: handleUseIt,
          }}
        />

        {/* Only when real logos are added in Admin */}
        {trustLogos.length > 0 && (
          <section>
            <p className={cn("mb-4 text-center text-xs font-bold uppercase tracking-wider", TEXT_FAINT)}>Used by</p>
            <div className="flex flex-wrap items-center justify-center gap-x-10 gap-y-4">
              {trustLogos.map((l) => <TrustLogo key={l.name} name={l.name} url={l.url} />)}
            </div>
          </section>
        )}

        {/* ───────── About: what you give, what you get ───────── */}
        <section className="space-y-4">
          <LandingTitle>{isStudio ? "About this studio" : "About this app"}</LandingTitle>
          {headline && (
            <p className="font-display text-base font-bold leading-snug sm:text-lg">
              {headline} {row?.hero_title_accent && <span className="grad-text">{row.hero_title_accent}</span>}
            </p>
          )}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className={cn(CARD, CARD_MOTION, "space-y-3 p-6")}>
              <h3 className={cn(QUIET_CHIP, "font-sans !tracking-normal")}>WHAT YOU GIVE</h3>
              <ul className={list}>
                <li>• {capital(info.give)}</li>
                <li>• {isStudio ? "A few short sections. The studio asks only for what it needs" : "Type it in or upload a file, whichever the app asks for"}</li>
                <li>• Short on time? Most apps can fill in an example for you to try</li>
              </ul>
            </div>
            <div className={cn(CARD, CARD_MOTION, "space-y-3 p-6")}>
              <h3 className={cn(LIME_CHIP, "font-sans !tracking-normal")}>WHAT YOU GET</h3>
              <ul className={list}>
                <li>• {capital(info.get)}</li>
                {isStudio && features.length > 0 ? features.slice(0, 4).map((f) => <li key={f.title}>• {f.title}</li>) : <li>• A result you can check before you save or send it</li>}
                <li>• Export format: {formats.replace(/ · /g, ", ")}</li>
              </ul>
            </div>
          </div>
          {chips.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {chips.slice(0, 6).map((c) => <li key={c} className={QUIET_CHIP}>{c}</li>)}
            </ul>
          )}
        </section>

        {!isStudio && (
          <section className="space-y-4">
            <LandingTitle>What you get</LandingTitle>
            <FeatureCards items={whatYouGet} />
          </section>
        )}

        <section id="how-it-works" className="scroll-mt-28 space-y-4">
          <LandingTitle>How it works</LandingTitle>
          <StepCards items={howSteps} />
        </section>

        <PriceBand
          chip="PRICE"
          title={creditCost > 0 ? `${creditLabel} per result` : "Free to use"}
          line={`${creditCost > 0 ? "If it fails, you are not charged. " : ""}Credit packs start at ₹${minPack.inr} for ${minPack.credits} credits. New accounts get 100 free credits.`}
        >
          {mainButton("Try it now")}
          <Link to="/credits" className={BTN_ON_DARK}>See credit packs</Link>
        </PriceBand>

        {related.length > 0 && (
          <section className="space-y-4">
            <LandingTitle
              aside={
                <Link to={isStudio ? "/studios" : `/ai-apps?category=${encodeURIComponent(category)}`} className={cn("rounded text-xs font-bold text-orangeCta hover:underline", FOCUS_RING)}>
                  See all →
                </Link>
              }
            >
              Use it with
            </LandingTitle>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((t) => <ToolCard key={t.id} tool={t} />)}
            </div>
          </section>
        )}

        {/* ───────── Closing ───────── */}
        <section className={cn(CARD, "spotlight-card motion-card space-y-3 p-8 text-center")}>
          <Kinetic as="h2" className="text-balance font-display text-2xl font-bold sm:text-3xl">{row?.final_cta_title ?? `Ready to try ${name}?`}</Kinetic>
          <p className={cn("mx-auto max-w-lg text-sm", TEXT_SOFT)}>{closing ?? "Start with 100 free credits when you sign up."}</p>
          <div className="pt-2">{mainButton(ctaLabel)}</div>
          <p className={cn("text-xs", TEXT_FAINT)}>Runs in your browser. Payments are handled by Razorpay. Need help? support@ezyourlife.com</p>
        </section>
      </Container>

      {/* Phone: keep the main action in reach, offset above the modern tab bar */}
      <div className="sticky bottom-[76px] z-30 mx-4 mb-4 flex items-center justify-between gap-3 rounded-2xl border border-black/10 bg-white/90 p-2.5 pl-4 shadow-soft backdrop-blur-[14px] dark:border-white/10 dark:bg-surfaceDark/95 md:hidden">
        <span className="min-w-0 truncate font-bold">{name}</span>
        <button type="button" onClick={handleUseIt} className={cn(BTN_PRIMARY, "h-10 shrink-0 px-4 py-0")}>
          {isStudio ? "Launch" : "Try it"} <ArrowRight className="h-4 w-4" aria-hidden />
        </button>
      </div>

      <Dialog open={zoomed && !!screen} onOpenChange={setZoomed}>
        <DialogContent className="max-w-md p-2" aria-describedby={undefined}>
          <DialogTitle className="sr-only">{name} preview</DialogTitle>
          {screen && <img src={screen.src} alt={`${name}: ${screen.title}`} className="max-h-[82vh] w-full rounded-2xl object-contain" />}
        </DialogContent>
      </Dialog>
      <LoginPromptDialog open={loginOpen} onOpenChange={setLoginOpen} returnTo={`/promo/${pageSlug}?launch=1`} />
    </ModernPage>
  );
}

/** One screen in the hero's phone, filling it. */
function ScreenPicture({ screen, alt, onError }: { screen: Screen; alt: string; onError: () => void }) {
  if (screen.card) {
    const part = CARD_FOCUS[screen.card];
    const picture = (
      <img
        src={screen.src}
        alt={alt}
        onError={onError}
        className="absolute max-w-none"
        style={{ width: `${(1200 / part.w) * 100}%`, left: `${(-part.x / part.w) * 100}%`, top: 0, transform: `translateY(${(-part.y / 675) * 100}%)` }}
      />
    );
    // A page or a wide picture starts under the phone's pills, so its title is not covered; a photo fills the screen from the top.
    return "page" in part ? <span className="absolute inset-x-0 bottom-0 top-[52px] overflow-hidden rounded-t-xl">{picture}</span> : picture;
  }
  if (screen.layout) {
    return (
      <>
        <CroppedShot src={screen.src} layout={screen.layout} ratio={PHONE_RATIO} screenOnly alt={alt} onError={onError} />
        {/* The phone's pills sit on the top of the app's own page; this keeps its header from showing through them. */}
        <span aria-hidden className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#17130F] from-45% to-transparent" />
      </>
    );
  }
  return <img src={screen.src} alt={alt} loading="lazy" onError={onError} className="absolute inset-0 h-full w-full object-cover object-top" />;
}

// A trust-logo image that falls back to the company's name if its URL 404s.
function TrustLogo({ name, url }: { name: string; url?: string }) {
  const [broken, setBroken] = useState(false);
  if (!url || broken) {
    return <span className={cn("font-semibold", TEXT_FAINT)}>{name}</span>;
  }
  return <img src={url} alt={name} className="h-7 object-contain" loading="lazy" onError={() => setBroken(true)} />;
}
