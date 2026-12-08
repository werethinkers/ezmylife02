import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from "framer-motion";
import {
  ArrowRight,
  CaretDown,
  CheckCircle,
  CurrencyInr,
  FileText,
  Gift,
  Lightning,
  MagicWand,
  Moon,
  PaperPlaneTilt,
  ShieldCheck,
  Storefront,
  Sun,
  WhatsappLogo,
} from "@phosphor-icons/react";
import { ModernPage } from "@/components/modern/ModernPage";
import { useModernTheme } from "@/components/modern/theme";
import { SEOHead } from "@/components/SEOHead";
import { useAuth } from "@/contexts/AuthContext";
import { useToolsCatalog } from "@/hooks/useToolsCatalog";
import { useAppCountLabel } from "@/lib/appCount";
import { APP_PREVIEW_IDS, appPreviewUrl, designPreviewUrl } from "@/data/previewManifest";
import { STUDIO_IDS } from "@/data/studios";
import { BONUS_SALE, CREDIT_PACKS, PLANS, bonusCredits, saleActive } from "@/data/creditPacks";
import { useQuickLook } from "@/components/store/QuickLook";
import { cn } from "@/lib/utils";

/*
 * /join: the one-offer landing page for ads and links (ezyourlife's "join.elevenlabs.io").
 * One audience (small business owners in India), one action (start free with 100 credits).
 * Built to the landing-page-design skill: Geist only, Tailwind type scale, spacing scale, flat
 * backgrounds, a text gradient on the hero heading only, Phosphor icons, one easing curve, and a
 * word-by-word tagline reveal. Every number on it comes from the store's own data. Not indexed:
 * the home page is the page for search.
 */

const EASE = [0.22, 1, 0.36, 1] as const;
const RING = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember focus-visible:ring-offset-2 focus-visible:ring-offset-background";
const BTN = cn(
  "inline-flex items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 text-base font-semibold text-primary-foreground transition duration-300 ez-ease hover:-translate-y-0.5 hover:opacity-90 active:translate-y-px active:scale-[0.98]",
  RING,
);
const BTN_GHOST = cn(
  "inline-flex items-center justify-center gap-2 rounded-full border border-border bg-card px-6 py-3 text-base font-semibold text-foreground transition duration-300 ez-ease hover:-translate-y-0.5 hover:bg-secondary active:translate-y-px active:scale-[0.98]",
  RING,
);
const WRAP = "mx-auto w-full max-w-6xl px-4 sm:px-6";
const EYEBROW = "text-xs font-semibold uppercase tracking-widest text-muted-foreground";

/** Rises 32px and fades in once, the first time it scrolls into view. */
function Rise({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 32 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "0px 0px -80px 0px" }}
      transition={{ duration: 0.7, delay, ease: EASE }}
    >
      {children}
    </motion.div>
  );
}

/* ── Tagline reveal: each word goes from muted to full colour as the section scrolls past ── */
function RevealWord({ children, progress, range }: { children: string; progress: MotionValue<number>; range: [number, number] }) {
  const opacity = useTransform(progress, range, [0.28, 1]);
  return (
    <motion.span aria-hidden style={{ opacity }} className="transition-opacity duration-300 ez-ease">
      {children}
    </motion.span>
  );
}

function TaglineReveal({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.85", "end 0.45"] });
  const words = text.split(" ");
  return (
    <p ref={ref} aria-label={text} className="mx-auto max-w-[680px] text-balance text-center text-4xl font-semibold tracking-tight sm:text-5xl">
      {reduce
        ? text
        : words.map((w, i) => {
            const start = (i / words.length) * 0.85;
            return (
              <Fragment key={i}>
                <RevealWord progress={scrollYProgress} range={[start, Math.min(1, start + 0.15)]}>
                  {w}
                </RevealWord>
                {i < words.length - 1 ? " " : null}
              </Fragment>
            );
          })}
    </p>
  );
}

/* ── Floating nav ── */
function Nav({ cta }: { cta: { to: string; label: string } }) {
  const { dark, toggle } = useModernTheme();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 12);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-50 flex justify-center px-3">
      <nav
        aria-label="Page"
        className={cn(
          "pointer-events-auto flex items-center gap-2 rounded-full border px-2 py-2 transition duration-500 ez-ease",
          scrolled ? "border-border bg-background/80 shadow-soft backdrop-blur-xl" : "border-transparent bg-background/40 backdrop-blur-md",
        )}
      >
        <Link to="/" className={cn("rounded-full px-3 py-1 text-sm font-semibold tracking-tight", RING)} aria-label="ezyourlife home">
          EZYOURLIFE
        </Link>
        <div className="hidden items-center sm:flex">
          {[
            ["How it works", "#how"],
            ["Pricing", "#pricing"],
            ["Questions", "#faq"],
          ].map(([l, h]) => (
            <a key={h} href={h} className={cn("rounded-full px-3 py-2 text-sm font-medium text-muted-foreground transition duration-300 hover:text-foreground", RING)}>
              {l}
            </a>
          ))}
        </div>
        <button
          type="button"
          onClick={toggle}
          aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
          className={cn("flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition duration-300 hover:bg-secondary hover:text-foreground", RING)}
        >
          {dark ? <Sun size={16} weight="bold" /> : <Moon size={16} weight="bold" />}
        </button>
        <Link to={cta.to} className={cn("inline-flex items-center gap-1 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition duration-300 hover:opacity-90", RING)}>
          {cta.label}
        </Link>
      </nav>
    </div>
  );
}

/* ── FAQ item ── */
function Faq({ q, a }: { q: string; a: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-2xl border border-border bg-card">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={cn("flex w-full items-center justify-between gap-4 rounded-2xl px-6 py-4 text-left text-base font-medium", RING)}
      >
        {q}
        <CaretDown size={18} weight="bold" className={cn("shrink-0 text-muted-foreground transition-transform duration-500 ez-ease", open && "rotate-180")} />
      </button>
      <motion.div initial={false} animate={{ height: open ? "auto" : 0, opacity: open ? 1 : 0 }} transition={{ duration: 0.5, ease: EASE }} className="overflow-hidden">
        <p className="text-pretty px-6 pb-6 text-sm text-muted-foreground">{a}</p>
      </motion.div>
    </div>
  );
}

export default function Join() {
  const { user } = useAuth();
  const { openQuickLook } = useQuickLook();
  const { data: catalog = [] } = useToolsCatalog();
  const count = useAppCountLabel();
  const reduce = useReducedMotion();
  const live = useMemo(() => catalog.filter((t) => t.is_live), [catalog]);
  const studios = live.filter((t) => STUDIO_IDS.has(t.id)).length;
  const withPics = useMemo(() => live.filter((t) => APP_PREVIEW_IDS.has(t.id)), [live]);
  const pick = (ids: string[]) => ids.map((id) => withPics.find((t) => t.id === id)).filter((t): t is NonNullable<typeof t> => !!t);
  const heroApps = [...new Set([...pick(["business-plan-studio", "sip-calculator", "tool-23"]), ...withPics])].slice(0, 3);
  const reel = withPics.filter((t) => !heroApps.includes(t)).slice(0, 14);
  const sale = saleActive();
  const cta = user ? { to: "/ai-apps", label: "Open the apps" } : { to: "/auth?mode=signup", label: "Start free" };
  const mainCta = user ? "Browse the apps" : "Start free with 100 credits";

  const faqs: [string, ReactNode][] = [
    ["What do I get for free?", "100 credits: 50 when you sign up and 50 more after your first run. No card needed. Most quick apps use 1 or 2 credits."],
    ["Do I need to know AI or write prompts?", "No. Every app asks for what it needs in plain fields, like a customer name or a photo, and gives you the finished result."],
    ["What happens if an app fails?", "You are not charged. Credits are used only when an app gives you a result."],
    ["Is there a monthly fee?", "No. You buy credits when you need them, starting at ₹10. There is nothing to cancel."],
    ["Can I make a website for my shop?", "Yes. Pick a design, add your details and pay once. Your site gets one link you can share on WhatsApp."],
    ["Does it work on my phone?", "Yes. Every app runs in your phone's browser, and results can be downloaded, printed or sent on WhatsApp."],
    ["Which languages are supported?", "Most writing apps let you choose the language of the result, including Hindi and English."],
    ["How do I pay?", "UPI, cards or netbanking in India, and cards in US dollars worldwide."],
  ];

  const benefits = [
    { Icon: MagicWand, title: "A form, not a prompt", line: "Each app is built for one job. Fill a few plain fields and get a finished bill, letter, post or plan." },
    { Icon: CurrencyInr, title: "Pay only for results", line: "Apps start at 1 credit. If a run fails, it costs nothing." },
    { Icon: Storefront, title: "Your shop online today", line: "Business websites, QR menus and visiting cards. Pay once and share one link." },
    { Icon: WhatsappLogo, title: "Made for your phone and WhatsApp", line: "Nothing to install. Make the bill, the invite or the post on your phone and send it on WhatsApp." },
  ];

  const steps = [
    { Icon: Lightning, title: "Pick an app", line: `Search ${count} apps by the job: GST bill, salary slip, Instagram post, passport photo.` },
    { Icon: FileText, title: "Fill a short form", line: "Add the details in plain words. Your business details fill in by themselves next time." },
    { Icon: PaperPlaneTilt, title: "Download or send", line: "Get a PDF, Word file or image, ready to print or share on WhatsApp." },
  ];

  const designShots = ["cafe-menu", "salon", "wedding", "gym-website", "diwali", "digital-visiting-card"].filter((id) => designPreviewUrl(id));

  return (
    <ModernPage chrome={false}>
      <SEOHead
        title="Start free: business apps, websites and cards"
        description={`Bills, posts, photos and websites for small businesses in India. ${count} ready apps, 100 free credits, no card needed.`}
        path="/join"
        noindex
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: faqs.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: typeof a === "string" ? a : q } })),
        }}
      />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground">
        Skip to content
      </a>
      <Nav cta={cta} />

      <main id="main">
        {/* ── Hero ── */}
        <section className="pb-16 pt-32 sm:pt-40">
          <div className={cn(WRAP, "text-center")}>
            <Rise>
              {sale ? (
                <Link to="/credits" className={cn("inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground transition duration-300 hover:text-foreground", RING)}>
                  <Gift size={14} weight="fill" className="text-ember" />
                  {BONUS_SALE.name}: +{BONUS_SALE.percent}% credits on every pack
                  <ArrowRight size={12} weight="bold" />
                </Link>
              ) : (
                <span className={EYEBROW}>For small businesses in India</span>
              )}
            </Rise>
            <Rise delay={0.06}>
              <h1 className="ez-join-h1 mx-auto mt-6 max-w-[680px] text-balance text-5xl font-semibold tracking-tighter sm:text-6xl">
                Bills, posts, websites.
                <br />
                Done in minutes.
              </h1>
            </Rise>
            <Rise delay={0.12}>
              <p className="mx-auto mt-6 max-w-[680px] text-pretty text-lg text-muted-foreground">
                {count} ready apps for the work around your business. Fill a short form, get the finished result, and pay only when it works.
              </p>
            </Rise>
            <Rise delay={0.18}>
              <div className="mt-8 flex flex-col items-center gap-3">
                <Link to={user ? "/ai-apps" : "/auth?mode=signup"} className={BTN}>
                  {mainCta}
                  <ArrowRight size={18} weight="bold" />
                </Link>
                <p className="text-xs text-muted-foreground">No card needed · Failed runs are free · Credit packs from ₹10</p>
              </div>
            </Rise>
          </div>

          {/* Hero visual: three real app previews, fanned, each opens Quick Look. */}
          <div className={cn(WRAP, "mt-16")}>
            <div className="relative mx-auto grid max-w-5xl grid-cols-1 gap-4 sm:h-96 sm:grid-cols-none sm:gap-0">
              {heroApps.length === 0
                ? [0, 1, 2].map((i) => <div key={i} aria-hidden className="aspect-video animate-pulse rounded-2xl bg-secondary sm:hidden" />)
                : heroApps.map((t, i) => {
                    const pos = ["sm:absolute sm:left-0 sm:top-12 sm:w-[46%] sm:-rotate-3", "sm:absolute sm:left-1/2 sm:top-0 sm:z-10 sm:w-[52%] sm:-translate-x-1/2", "sm:absolute sm:right-0 sm:top-12 sm:w-[46%] sm:rotate-3"][i];
                    return (
                      <div key={t.id} className={cn(i !== 1 && "hidden sm:block", pos)}>
                        <motion.button
                          type="button"
                          onClick={() => openQuickLook(t.id)}
                          aria-label={`${t.name}, quick look`}
                          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 48 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.8, delay: 0.25 + i * 0.1, ease: EASE }}
                          className={cn("group block w-full overflow-hidden rounded-2xl border border-border bg-card p-2 text-left shadow-soft-lg transition-shadow duration-500 ez-ease hover:shadow-soft-xl", RING)}
                        >
                          <img src={appPreviewUrl(t.id)!} alt={`${t.name}: what the app makes`} className="aspect-video w-full rounded-xl object-cover" />
                          <span className="flex items-center justify-between gap-2 px-2 pb-1 pt-3">
                            <span className="truncate text-sm font-medium">{t.name}</span>
                            <span className="shrink-0 text-xs text-muted-foreground">Quick look</span>
                          </span>
                        </motion.button>
                      </div>
                    );
                  })}
            </div>
          </div>

          {/* Proof: the store's own numbers. */}
          <Rise className={cn(WRAP, "mt-16")}>
            <dl className="mx-auto grid max-w-4xl grid-cols-2 gap-4 sm:grid-cols-4">
              {[
                [count, "Ready apps"],
                [studios ? `${Math.floor(studios / 10) * 10}+` : "…", "Studios for big jobs"],
                ["₹10", "Smallest credit pack"],
                ["100", "Free credits to start"],
              ].map(([v, l]) => (
                <div key={l} className="rounded-2xl border border-border bg-card p-6 text-center">
                  <dd className="text-3xl font-semibold tracking-tight">{v}</dd>
                  <dt className="mt-1 text-xs text-muted-foreground">{l}</dt>
                </div>
              ))}
            </dl>
          </Rise>
        </section>

        {/* ── Problem to solution ── */}
        <section className="py-24">
          <div className={WRAP}>
            <Rise className="mx-auto max-w-[680px] text-center">
              <p className={EYEBROW}>Why ezyourlife</p>
              <h2 className="mt-4 text-balance text-4xl font-semibold tracking-tight sm:text-5xl">The paperwork is not your business</h2>
            </Rise>
            <div className="mt-12 grid gap-4 md:grid-cols-2">
              <Rise>
                <div className="h-full rounded-3xl border border-border bg-secondary p-8">
                  <p className="text-sm font-semibold text-muted-foreground">Today</p>
                  <ul className="mt-6 space-y-4 text-base text-muted-foreground">
                    {["An evening lost to one GST bill", "Paying someone for every poster", "A website quote you never followed up", "Five apps, five logins, five bills"].map((x) => (
                      <li key={x} className="flex gap-3">
                        <span aria-hidden className="mt-2 h-2 w-2 shrink-0 rounded-full bg-muted-foreground/40" />
                        {x}
                      </li>
                    ))}
                  </ul>
                </div>
              </Rise>
              <Rise delay={0.08}>
                <div className="h-full rounded-3xl border border-border bg-card p-8 shadow-soft">
                  <p className="text-sm font-semibold text-ember">With ezyourlife</p>
                  <ul className="mt-6 space-y-4 text-base">
                    {["A GST bill from a short form, ready to print", "Posts and captions in your shop's voice", "Your website live today, paid once", "One wallet of credits for every app"].map((x) => (
                      <li key={x} className="flex gap-3">
                        <CheckCircle size={20} weight="fill" className="mt-0.5 shrink-0 text-ember" />
                        {x}
                      </li>
                    ))}
                  </ul>
                </div>
              </Rise>
            </div>
          </div>
        </section>

        {/* ── Tagline reveal ── */}
        <section className="py-24" aria-label="What we do">
          <div className={WRAP}>
            <TaglineReveal text="You run the shop. We make the bills, the posts and the website, so your evenings stay yours." />
          </div>
        </section>

        {/* ── Benefits (bento) ── */}
        <section className="py-24">
          <div className={WRAP}>
            <Rise className="max-w-[680px]">
              <p className={EYEBROW}>What you get</p>
              <h2 className="mt-4 text-balance text-4xl font-semibold tracking-tight sm:text-5xl">Finished work, not another tool to learn</h2>
            </Rise>
            <div className="mt-12 grid gap-4 md:grid-cols-3">
              {benefits.map((b, i) => (
                <Rise key={b.title} delay={0.06 * i} className={cn(i === 0 && "md:col-span-2", i === 3 && "md:col-span-2")}>
                  <div className="flex h-full flex-col justify-between gap-8 rounded-3xl border border-border bg-card p-8 transition duration-500 ez-ease hover:-translate-y-1 hover:shadow-soft-lg">
                    {i === 0 && withPics[3] ? (
                      <img src={appPreviewUrl(withPics[3].id)!} alt={`${withPics[3].name}: a form on the left, the finished result on the right`} className="aspect-[21/9] w-full rounded-2xl border border-border object-cover" loading="lazy" />
                    ) : i === 2 && designShots.length ? (
                      <div className="flex gap-2">
                        {designShots.slice(0, 3).map((id) => (
                          <img key={id} src={designPreviewUrl(id)!} alt="" className="aspect-[9/14] w-1/3 rounded-xl border border-border object-cover object-top" />
                        ))}
                      </div>
                    ) : (
                      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-secondary">
                        <b.Icon size={24} weight="duotone" className="text-ember" />
                      </span>
                    )}
                    <div>
                      <h3 className="text-xl font-semibold tracking-tight">{b.title}</h3>
                      <p className="mt-2 text-pretty text-base text-muted-foreground">{b.line}</p>
                    </div>
                  </div>
                </Rise>
              ))}
            </div>
          </div>
        </section>

        {/* ── How it works ── */}
        <section id="how" className="scroll-mt-24 py-24">
          <div className={WRAP}>
            <Rise className="mx-auto max-w-[680px] text-center">
              <p className={EYEBROW}>How it works</p>
              <h2 className="mt-4 text-balance text-4xl font-semibold tracking-tight sm:text-5xl">Three steps, about two minutes</h2>
            </Rise>
            <ol className="mt-12 grid gap-4 md:grid-cols-3">
              {steps.map((s, i) => (
                <Rise key={s.title} delay={0.08 * i}>
                  <li className="h-full rounded-3xl border border-border bg-card p-8">
                    <div className="flex items-center justify-between">
                      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
                        <s.Icon size={22} weight="bold" />
                      </span>
                      <span className="text-sm font-medium text-muted-foreground">Step {i + 1}</span>
                    </div>
                    <h3 className="mt-8 text-xl font-semibold tracking-tight">{s.title}</h3>
                    <p className="mt-2 text-pretty text-base text-muted-foreground">{s.line}</p>
                  </li>
                </Rise>
              ))}
            </ol>
          </div>
        </section>

        {/* ── Proof: what the apps really make ── */}
        <section className="py-24" aria-labelledby="made-title">
          <div className={WRAP}>
            <Rise className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-[680px]">
                <p className={EYEBROW}>Real apps, real results</p>
                <h2 id="made-title" className="mt-4 text-balance text-4xl font-semibold tracking-tight sm:text-5xl">See what you would get</h2>
              </div>
              <Link to="/ai-apps" className={cn(BTN_GHOST, "self-start px-4 py-2 text-sm")}>
                All {count} apps <ArrowRight size={14} weight="bold" />
              </Link>
            </Rise>
          </div>
          <div className="mt-12 overflow-hidden ez-fade-x">
            <ul className="ez-marquee gap-4 motion-reduce:animate-none" style={{ ["--ez-marquee-speed" as string]: `${Math.max(reel.length, 6) * 6}s` }}>
              {[0, 1].map((copy) =>
                reel.map((t) => (
                  <li key={`${copy}-${t.id}`} aria-hidden={copy === 1 || undefined} className="shrink-0">
                    <button
                      type="button"
                      tabIndex={copy === 1 ? -1 : 0}
                      onClick={() => openQuickLook(t.id)}
                      className={cn("block w-72 overflow-hidden rounded-2xl border border-border bg-card p-2 text-left transition duration-500 ez-ease hover:-translate-y-1 hover:shadow-soft sm:w-96", RING)}
                    >
                      <img src={appPreviewUrl(t.id)!} alt={copy === 1 ? "" : `${t.name}: what the app makes`} loading="lazy" className="aspect-video w-full rounded-xl object-cover" />
                      <span className="block truncate px-2 pb-1 pt-3 text-sm font-medium">{t.name}</span>
                    </button>
                  </li>
                )),
              )}
            </ul>
          </div>
        </section>

        {/* ── Pricing ── */}
        <section id="pricing" className="scroll-mt-24 py-24">
          <div className={WRAP}>
            <Rise className="mx-auto max-w-[680px] text-center">
              <p className={EYEBROW}>Pricing</p>
              <h2 className="mt-4 text-balance text-4xl font-semibold tracking-tight sm:text-5xl">Pay once. No monthly bill.</h2>
              <p className="mx-auto mt-4 max-w-[680px] text-pretty text-lg text-muted-foreground">Start with 100 free credits. When you need more, pick a pack. Credits never go on a failed run.</p>
            </Rise>
            {sale && (
              <Rise className="mx-auto mt-8 max-w-4xl">
                <div className="flex flex-col items-start gap-2 rounded-2xl border border-ember/30 bg-ember/10 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <p className="flex items-center gap-2 text-base font-semibold">
                    <Gift size={20} weight="fill" className="text-ember" /> +{BONUS_SALE.percent}% credits on every pack
                  </p>
                  <p className="text-sm text-muted-foreground">Same prices. Ends 31 December, 11:59 pm India time.</p>
                </div>
              </Rise>
            )}
            <div className="-mx-4 mt-8 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 no-scrollbar md:mx-auto md:grid md:max-w-4xl md:grid-cols-3 md:overflow-visible md:px-0">
              {PLANS.map((p) => {
                const pack = CREDIT_PACKS.find((c) => c.id === p.packId)!;
                const bonus = bonusCredits(pack);
                const hot = p.id === "creators";
                return (
                  <div
                    key={p.id}
                    className={cn(
                      "flex w-[84%] shrink-0 snap-center flex-col rounded-3xl border p-8 md:w-auto",
                      hot ? "ez-on-dark border-transparent bg-[#0E0E12] text-foreground" : "border-border bg-card",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xl font-semibold tracking-tight">{p.name}</h3>
                      {"badge" in p && <span className="rounded-full bg-secondary px-2 py-1 text-xs font-semibold">{p.badge}</span>}
                    </div>
                    <p className="mt-2 text-sm text-muted-foreground">{p.line}</p>
                    <p className="mt-8 text-5xl font-semibold tracking-tight">₹{pack.inr.toLocaleString("en-IN")}</p>
                    <p className="mt-2 text-sm text-muted-foreground">
                      <span className="font-semibold text-foreground">{(pack.credits + bonus).toLocaleString("en-IN")} credits</span>
                      {bonus > 0 && ` (${pack.credits.toLocaleString("en-IN")} + ${bonus.toLocaleString("en-IN")} bonus)`}
                    </p>
                    <Link to="/credits" className={cn(hot ? BTN : BTN_GHOST, "mt-8 w-full py-2")}>
                      Get {p.name}
                    </Link>
                  </div>
                );
              })}
            </div>
            <p className="mt-6 text-center text-sm text-muted-foreground">
              Small top ups from ₹10. Websites and cards are priced on each design, paid once.
            </p>
          </div>
        </section>

        {/* ── FAQ ── */}
        <section id="faq" className="scroll-mt-24 py-24">
          <div className={cn(WRAP, "max-w-3xl")}>
            <Rise className="text-center">
              <p className={EYEBROW}>Questions</p>
              <h2 className="mt-4 text-balance text-4xl font-semibold tracking-tight sm:text-5xl">Before you start</h2>
            </Rise>
            <Rise className="mt-12 space-y-3">
              {faqs.map(([q, a]) => (
                <Faq key={q} q={q} a={a} />
              ))}
            </Rise>
          </div>
        </section>

        {/* ── Final CTA with risk reversal ── */}
        <section className="pb-24 pt-8">
          <div className={WRAP}>
            <Rise>
              <div className="ez-on-dark rounded-3xl bg-[#0E0E12] px-6 py-16 text-center sm:px-16">
                <ShieldCheck size={32} weight="duotone" className="mx-auto text-[hsl(var(--ember-ink))]" />
                <h2 className="ez-join-h1 mx-auto mt-6 max-w-[680px] text-balance text-4xl font-semibold tracking-tight sm:text-5xl">
                  Your first 100 credits are on us
                </h2>
                <p className="mx-auto mt-4 max-w-[680px] text-pretty text-lg text-muted-foreground">No card, no monthly plan, and you never pay for a failed run.</p>
                <div className="mt-8 flex justify-center">
                  <Link to={user ? "/ai-apps" : "/auth?mode=signup"} className={BTN}>
                    {mainCta}
                    <ArrowRight size={18} weight="bold" />
                  </Link>
                </div>
              </div>
            </Rise>
          </div>
        </section>
      </main>

      <footer className="border-t border-border py-8">
        <div className={cn(WRAP, "flex flex-col items-center justify-between gap-4 text-sm text-muted-foreground sm:flex-row")}>
          <p>© {new Date().getFullYear()} EZYOURLIFE · Made in India</p>
          <div className="flex gap-6">
            <Link to="/" className="hover:text-foreground">Home</Link>
            <Link to="/privacy" className="hover:text-foreground">Privacy</Link>
            <Link to="/terms" className="hover:text-foreground">Terms</Link>
            <Link to="/refund-policy" className="hover:text-foreground">Refunds</Link>
          </div>
        </div>
      </footer>
    </ModernPage>
  );
}
