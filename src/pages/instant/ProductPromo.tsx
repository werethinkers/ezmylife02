import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowUpRight, Laptop, Smartphone } from "lucide-react";
import { creditsForInr, fmtCredits } from "@/lib/creditRate";
import { PageSeo } from "@/components/seo/PageSeo";
import { Container } from "@/components/Container";
import { styleLabel } from "@/instant/DesignPreview";
import { getProduct } from "@/instant/catalog";
import { GROUPS, groupOf } from "@/instant/catalog/groups";
import { isSiteProduct, sampleReveal, sampleSlides, themeBackdrop, themeSwatch, type SampleSlide } from "@/instant/landing";
import { promoFor, promoSeo } from "@/instant/promo";
import { ProductRenderer } from "@/instant/renderers";
import { seasonGap } from "@/instant/season";
import { loadThemeFonts, textSafe } from "@/instant/themes";
import type { Product, Theme } from "@/instant/types";
import { useProducts } from "@/instant/useProducts";
import { pageUrlFor, plainName } from "@/instant/util";
import { BuilderInner } from "./Builder";
import { toDesignLite } from "@/components/modern/designLite";
import { DesignCard } from "@/components/modern/DesignCard";
import { ModernPage } from "@/components/modern/ModernPage";
import { Kinetic } from "@/components/modern/motion/Kinetic";
import { BTN_ON_DARK, FactTile, Faq, FeatureCards, LandingHero, LandingTitle, PriceBand, StepCards } from "@/components/modern/landing";
import { BTN_PRIMARY, FOCUS_RING, TEXT_FAINT, pillClass } from "@/components/modern/styles";
import { cn } from "@/lib/utils";

/**
 * A promotional landing page for one product: what it is, a live sample, price, FAQ, and a way in.
 * Normally reached at `/make/:productId`. `/promo/:slug` (src/pages/PromoPage.tsx) renders this same
 * page for a website or card slug, passing `productIdOverride`/`pathOverride` so the address bar and
 * SEO tags read `/promo/...` while the canonical tag still points here, its one real address.
 */
export default function ProductPromo({ productIdOverride, pathOverride }: { productIdOverride?: string; pathOverride?: string } = {}) {
  const { productId: paramId = "" } = useParams();
  const productId = productIdOverride ?? paramId;
  const product = getProduct(productId);
  const { list, rows, loading: productsLoading } = useProducts();
  const [designId, setDesignId] = useState<string | null>(null);
  const [device, setDevice] = useState<"phone" | "laptop">("phone");
  const [slideAt, setSlideAt] = useState(0);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  // Reached at /make/:id with ?page= (continuing a draft or editing a published page), ?design=
  // (a deep link that already picked a design — the kit, Diwali hero, a shop QR, …) or ?publish=1
  // (bounced back from sign-in mid-publish): skip the design picker and open straight on step 2.
  const computeStep = () => (!productIdOverride && (searchParams.has("page") || searchParams.has("design") || searchParams.get("publish") === "1") ? 2 : 1);
  const [step, setStep] = useState<1 | 2>(computeStep);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- only re-decide the step when the product itself changes, not on every search-param tweak the wizard makes to itself
  useEffect(() => setStep(computeStep()), [productId]);
  // Another design from "Other designs" starts from its own first look.
  useEffect(() => {
    setDesignId(null);
    setSlideAt(0);
  }, [productId]);
  if (!product) return <Navigate to="/websites" replace />;

  const row = rows.get(product.id);
  // Inactive products have no row at all for visitors (the table's read rule hides them), so once the
  // list has loaded, a missing row means the product is switched off, not that it is free.
  // An owner editing a page they already made (?page=) can still open it: switching a product off stops
  // new pages, not changes to existing ones.
  const switchedOff = (row && !row.is_active) || (!productsLoading && rows.size > 0 && !row);
  if (switchedOff && !searchParams.has("page")) return <Navigate to="/create" replace />;
  // Back from the builder: the address becomes the landing page's own, so a reload or the browser's Back does not open the
  // builder again. ?page= stays: it says which saved page is being edited.
  const backToLanding = () => {
    setStep(1);
    const next = new URLSearchParams(searchParams);
    next.delete("design");
    next.delete("publish");
    setSearchParams(next, { replace: true });
    window.scrollTo(0, 0);
  };
  // Step 2 — the 7-step form editor + live preview (formerly its own page at /create/:id). Reused
  // as-is: same form state, credit pricing and publish/Supabase calls, just nested in this wizard.
  if (step === 2) return <BuilderInner product={product} onBack={backToLanding} />;
  const price = row?.price_credits ?? creditsForInr(row?.price_inr ?? product.price); // credits
  const days = row?.hosting_days ?? 365;
  const promo = promoFor(product);
  const theme = product.themes.find((t) => t.id === designId) ?? product.themes[0];
  const g = groupOf(product.id);
  const related = list.filter((l) => l.product.id !== product.id && l.product.category === product.category)
    .sort((a, b) => seasonGap(a.product.id) - seasonGap(b.product.id) || Number(groupOf(b.product.id) === g) - Number(groupOf(a.product.id) === g)).slice(0, 4);
  const groupName = GROUPS[product.category].find((x) => x.id === g)?.name;
  const create = `/make/${product.id}?design=${theme.id}`;
  const priceText = price ? fmtCredits(price) : "Free";
  const isSite = isSiteProduct(product);
  const home = isSite ? "/websites" : "/cards";
  // The normal case: stay on /make/:id and switch to step 2 in place, carrying the chosen design.
  // Reached via /promo/:slug (productIdOverride) instead: that address is a separate SEO landing
  // page for this design, so its CTA really does navigate, to the canonical /make/:id.
  const goToBuild = () => {
    if (productIdOverride) { navigate(create); return; }
    const next = new URLSearchParams(searchParams);
    next.set("design", theme.id);
    setSearchParams(next, { replace: true });
    setStep(2);
  };
  const hosting = days >= 365 ? `${Math.round(days / 365)} year${days >= 730 ? "s" : ""}` : `${days} days`;
  const canonicalPath = `/make/${product.id}`;
  const seoPath = pathOverride ?? canonicalPath;
  const cta = isSite ? "Build my website" : "Start making";
  const paid = price ? "paid once" : "no payment";
  const designs = product.themes.length;
  const checklist = [`${designs} design${designs === 1 ? "" : "s"} to pick from`, "Opens on any phone, tablet or laptop", "Ready in about 5 minutes", "Free edits, same link"];
  const slides = sampleSlides(product);
  const slide = slides[slideAt] ?? slides[0];

  const jsonLd = [
    {
      "@context": "https://schema.org", "@type": "Product", name: `${product.name} | EZYOURLIFE`, description: promo.pitch,
      brand: { "@type": "Brand", name: "EZYOURLIFE" }, url: `https://ezyourlife.com${canonicalPath}`,
    },
    { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: promo.faqs.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
  ];

  const showSample = () => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById("live-sample")?.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
  };
  const mainButton = (
    <button type="button" onClick={goToBuild} className={BTN_PRIMARY}>
      {cta} <ArrowUpRight className="h-4 w-4" aria-hidden />
    </button>
  );
  const sizeButton = (d: "phone" | "laptop", label: string, Icon: typeof Laptop) => (
    <button
      type="button"
      onClick={() => setDevice(d)}
      aria-pressed={device === d}
      className={cn(
        "chip-pop inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold",
        FOCUS_RING,
        device === d ? "bg-[#111111] text-white dark:bg-limePill dark:text-black" : "text-black/65 dark:text-white/65",
      )}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden /> {label}
    </button>
  );

  return (
    <ModernPage section={isSite ? "websites" : "cards"}>
      <PageSeo {...promoSeo(product)} path={seoPath} canonicalPath={pathOverride ? canonicalPath : undefined} jsonLd={jsonLd}
        keywords={`${product.name.toLowerCase()}, online ${product.name.toLowerCase()}, ${product.category}, whatsapp, ezyourlife`} />

      <Container as="main" id="main-content" className="space-y-10 pb-28 pt-6 md:pb-12">
        <LandingHero
          backTo={home}
          type={isSite ? "Website" : "Card & invite"}
          tag={`${promo.eyebrow}${product.seasonal ? ` · ${product.seasonal}` : ""}`}
          sharePath={seoPath}
          name={product.name}
          text={`${product.tagline}${promo.pitch !== product.tagline ? ` ${promo.pitch}` : ""}`}
          checks={checklist}
          cta={cta}
          onCta={goToBuild}
          priceNote={`${priceText} ${paid} · live for ${hosting}`}
          slides={slides.map((s) => s.kicker)}
          at={slideAt}
          onSlide={setSlideAt}
          phone={{
            label: theme.name,
            picture: slide.cover && <img src={slide.cover} alt="" className="h-full w-full object-cover" />,
            children: <SlideWords theme={theme} slide={slide} />,
            button: slide.button,
            onButton: showSample,
            screenStyle: { background: themeBackdrop(theme), color: slide.cover ? "#FFFFFF" : theme.c.tx, fontFamily: theme.f.b },
            buttonStyle: { background: theme.c.ac, color: theme.c.on },
          }}
        />

        {/* ───────── Live sample ───────── */}
        <section id="live-sample" className="panel-surface scroll-mt-24 space-y-6 rounded-3xl p-4 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-orangeCta">Pick a design · {theme.name}</span>
              <Kinetic as="h2" className="mt-0.5 font-display text-xl font-bold sm:text-2xl">Interactive live sample — tap around</Kinetic>
            </div>
            {/* A phone has no room to show the laptop size, so the switch is for wider screens. */}
            <div role="group" aria-label="Preview size" className="hidden rounded-full border border-black/10 bg-cream p-1 dark:border-white/10 dark:bg-black/40 md:inline-flex">
              {sizeButton("phone", "Phone", Smartphone)}
              {sizeButton("laptop", "Laptop", Laptop)}
            </div>
          </div>

          <div role="group" aria-label="Designs" className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:px-1">
            {product.themes.map((t) => (
              <button key={t.id} type="button" onClick={() => setDesignId(t.id)} aria-pressed={t.id === theme.id} className={cn(pillClass(t.id === theme.id), "px-3.5 py-1.5 font-bold")}>
                {t.name}
              </button>
            ))}
          </div>

          <LiveSample key={product.id} product={product} theme={theme} device={device} isSite={isSite} tag={groupName ?? product.category} />

          <div className="grid grid-cols-1 gap-3 pt-2 md:grid-cols-3">
            <FactTile name="You give">{isSite ? "Your business name, phone, services and photos" : "Names, a photo and your message"}</FactTile>
            <FactTile name="You get">{isSite ? `Your own website link and QR code, live for ${hosting}` : `A card link to send on WhatsApp, live for ${hosting}`}</FactTile>
            <FactTile name="Time & cost">About 5 minutes · {priceText} {paid}</FactTile>
          </div>
        </section>

        <section className="space-y-4">
          <LandingTitle>What you get</LandingTitle>
          <FeatureCards items={promo.features} />
        </section>

        {designs > 1 && (
          <section className="space-y-4">
            <LandingTitle>{designs} designs to choose from</LandingTitle>
            <DesignGrid
              themes={product.themes}
              value={theme.id}
              onPick={(id) => {
                setDesignId(id);
                showSample();
              }}
            />
          </section>
        )}

        <section className="space-y-4">
          <LandingTitle>How it works</LandingTitle>
          <StepCards items={promo.steps.map(([title, text]) => ({ title, text }))} />
        </section>

        <PriceBand
          chip={price ? "ONE-TIME PAYMENT" : "FREE"}
          title={`${priceText}, ${paid}`}
          line={`Your ${plainName(product.name)} ${promo.audience}, live on its own link for ${hosting} with free edits.${price ? " Pay with credits, UPI, cards or netbanking." : ""} You see the full result before you pay.`}
        >
          {mainButton}
          <Link to="/credits" className={BTN_ON_DARK}>See credit packs</Link>
        </PriceBand>

        <section className="space-y-4">
          <LandingTitle>Questions</LandingTitle>
          <Faq key={product.id} items={promo.faqs} />
        </section>

        {related.length > 0 && (
          <section className="space-y-4">
            <LandingTitle aside={<Link to={home} className={cn("rounded text-xs font-bold text-orangeCta hover:underline", FOCUS_RING)}>See all {isSite ? "websites" : "cards & invites"} →</Link>}>Other designs</LandingTitle>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {related.map((r) => <DesignCard key={r.product.id} d={toDesignLite(r)} />)}
            </div>
          </section>
        )}
      </Container>

      {/* Reached at /make/:id, there's no bottom tab bar, so this sits flush at the screen edge.
          Reached at /promo/:slug, the modern tab bar is already there (DOCK_PATHS in MobileDock.tsx
          includes /promo/), so this sits as a pill above it instead, the same way PromoPage.tsx's
          app/studio sticky bar does. */}
      <div
        className={cn(
          "z-40 flex items-center gap-3 border-black/10 bg-white/90 backdrop-blur-[14px] dark:border-white/10 dark:bg-surfaceDark/95 md:hidden",
          pathOverride
            ? "sticky bottom-[76px] mx-4 mb-4 rounded-2xl border p-2.5 pl-4 shadow-soft"
            : "fixed inset-x-0 bottom-0 border-t px-4 pb-[calc(12px+env(safe-area-inset-bottom,0px))] pt-3",
        )}
      >
        <div className="min-w-0">
          <p className="truncate text-xs text-black/60 dark:text-white/60">{product.name}</p>
          <p className="font-bold">{priceText} <span className="text-xs font-semibold text-black/60 dark:text-white/60">once</span></p>
        </div>
        <button type="button" onClick={goToBuild} className={cn(BTN_PRIMARY, "ml-auto h-12 px-6")}>
          {isSite ? "Build it" : "Make it"}
        </button>
      </div>
    </ModernPage>
  );
}

/** The words of one slide in the hero's phone, in the colours and type of the chosen design. */
function SlideWords({ theme, slide }: { theme: Theme; slide: SampleSlide }) {
  useEffect(() => loadThemeFonts(theme), [theme]);
  const { c, f } = theme;
  return (
    <>
      <div className="line-clamp-1 text-[10px] font-bold uppercase tracking-widest" style={{ color: slide.cover ? "#FFFFFF" : textSafe(c.ac, [c.bg]) }}>{slide.kicker}</div>
      <div className="line-clamp-3 break-words text-xl font-extrabold leading-tight" style={{ fontFamily: f.d }}>{slide.title}</div>
      {slide.text && <p className="line-clamp-4 text-xs leading-relaxed opacity-90">{slide.text}</p>}
      {slide.rows && (
        <dl className="space-y-1.5 pt-1 text-xs">
          {slide.rows.map(([a, b]) => (
            <div key={a} className="flex items-baseline justify-between gap-3 border-b pb-1.5" style={{ borderColor: c.line }}>
              <dt className="min-w-0 truncate">{a}</dt>
              <dd className="shrink-0 font-bold">{b}</dd>
            </div>
          ))}
        </dl>
      )}
      {slide.photos && (
        <div className="grid grid-cols-2 gap-1.5 pt-1">
          {slide.photos.map((src) => <img key={src} src={src} alt="" className="aspect-square w-full rounded-lg object-cover only:col-span-2" style={{ background: c.sf }} />)}
        </div>
      )}
    </>
  );
}

/** Every look of the design. Their lettering is fetched only when this comes near the screen. */
function DesignGrid({ themes, value, onPick }: { themes: Theme[]; value: string; onPick: (id: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!box.current || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        themes.forEach(loadThemeFonts);
        io.disconnect();
      },
      { rootMargin: "200px" },
    );
    io.observe(box.current);
    return () => io.disconnect();
  }, [themes]);
  return (
    <div ref={box} className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
      {themes.map((t) => (
        <button
          key={t.id}
          type="button"
          aria-pressed={t.id === value}
          onClick={() => onPick(t.id)}
          className={cn(
            "kpi-tile-motion overflow-hidden rounded-2xl border bg-white text-left dark:bg-surfaceDark",
            FOCUS_RING,
            t.id === value ? "border-black ring-2 ring-limePill dark:border-limePill" : "border-black/10 dark:border-white/10",
          )}
        >
          <span aria-hidden className="block h-14 w-full px-3 pt-3.5 text-2xl font-bold leading-none" style={{ background: themeSwatch(t), color: t.c.tx, fontFamily: t.f.d }}>Aa</span>
          <span className="block p-2.5">
            <span className="block truncate text-xs font-bold">{t.name}</span>
            <span className={cn("block truncate text-[11px]", TEXT_FAINT)}>{styleLabel(t)}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

const SITE_CARDS = [
  { title: "Services & pricing", text: "What you offer and what it costs, on clear cards" },
  { title: "WhatsApp enquiries", text: "One tap opens a chat with you, message ready" },
  { title: "Location & QR code", text: "A Google Maps pin and a QR code to print" },
];

/**
 * The live sample. A website shows its three main parts over the real, working page. A card starts closed, as the person
 * who gets it would see it; a tap shows the sample message and starts the real card under it.
 */
function LiveSample({ product, theme, device, isSite, tag }: { product: Product; theme: Theme; device: "phone" | "laptop"; isSite: boolean; tag: string }) {
  const [opened, setOpened] = useState(false);
  const { c, f } = theme;
  const reveal = sampleReveal(product);
  const box = { background: c.sf, color: c.tx, borderColor: c.line };
  const height = device === "laptop" ? 620 : 580;
  return (
    <div className="flex justify-center">
      <div
        className="w-full overflow-hidden rounded-3xl border border-black/15 shadow-2xl transition-[max-width] duration-500 motion-reduce:transition-none dark:border-white/15"
        style={{ maxWidth: device === "phone" ? 384 : 1100, background: c.bg, color: c.tx, fontFamily: f.b }}
      >
        <div className="flex items-center justify-between gap-3 bg-[#141416] px-4 py-2.5 font-sans text-[11px] text-white">
          <div aria-hidden className="flex shrink-0 items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-300" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
          </div>
          <span className="min-w-0 truncate font-mono opacity-80">ezyourlife.com/p/your-page</span>
          <span className="shrink-0 font-bold text-limePill">{theme.name}</span>
        </div>

        <div className={cn("space-y-5 text-center", device === "laptop" ? "p-6 sm:p-10" : "p-6")} style={{ background: themeBackdrop(theme) }}>
          <span className="inline-block rounded-full bg-black/70 px-3 py-1 font-sans text-xs font-bold uppercase tracking-wider text-white">{tag} · {device} view</span>
          <div className={cn("text-balance font-extrabold leading-tight", device === "laptop" ? "text-2xl sm:text-4xl" : "text-2xl")} style={{ fontFamily: f.d }}>{product.name}</div>
          <p className="mx-auto max-w-lg text-sm opacity-90 sm:text-base">{product.tagline}</p>
          {isSite ? (
            <div className={cn("grid gap-3 pt-2 text-left text-xs", device === "laptop" ? "grid-cols-3" : "grid-cols-1")}>
              {SITE_CARDS.map((x) => (
                <div key={x.title} className="rounded-2xl border p-3.5" style={box}>
                  <div className="font-bold">{x.title}</div>
                  <div className="mt-1 opacity-85">{x.text}</div>
                </div>
              ))}
            </div>
          ) : (
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setOpened((o) => !o)}
                aria-expanded={opened}
                className={cn("magnetic-btn rounded-full px-6 py-3 text-xs font-extrabold shadow-lg", FOCUS_RING)}
                style={{ background: c.ac, color: c.on }}
              >
                {opened ? reveal.close : reveal.open}
              </button>
              {opened && (
                <div className="accordion-spring mx-auto mt-4 max-w-md space-y-3 rounded-2xl border p-4 text-left text-sm" style={box}>
                  {reveal.title && <div className="text-lg font-bold leading-snug" style={{ fontFamily: f.d }}>{reveal.title}</div>}
                  <p className="whitespace-pre-line leading-relaxed">{reveal.text}</p>
                  <ul className="flex flex-wrap gap-1.5 text-[11px] font-bold">
                    {reveal.facts.map((x) => <li key={x} className="rounded-full border px-2.5 py-1" style={{ borderColor: c.line }}>{x}</li>)}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>

        {(isSite || opened) && (
          <>
            <p className="bg-[#141416] px-4 py-2 text-center font-sans text-[11px] font-semibold text-white/80">The real {isSite ? "website" : "card"}, with sample details. Scroll and tap around</p>
            {/* The transform keeps the page's own fixed bars and sheets inside this box. */}
            <div className="ip-frame relative overflow-hidden" style={{ height, transform: "translateZ(0)", ["--ip-vh" as string]: `${height}px`, background: c.bg }}>
              <div className="h-full overflow-y-auto overflow-x-hidden" tabIndex={0} role="region" aria-label={`${product.name}, sample page`}>
                <ProductRenderer product={product} theme={theme} content={product.sample} mode="preview" pageUrl={pageUrlFor()} />
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
