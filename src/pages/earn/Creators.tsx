import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BadgeIndianRupee, Check, Globe, IdCard, Instagram, Link2, Mail } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Slider } from "@/components/ui/slider";
import { PageSeo } from "@/components/seo/PageSeo";
import { ToolCard } from "@/components/modern/ToolCard";
import { ModernPage } from "@/components/modern/ModernPage";
import { LandingBackButton } from "@/components/modern/LandingBackButton";
import { CtaBand, SectionHead } from "@/components/modern/ui";
import { Kinetic } from "@/components/modern/motion/Kinetic";
import { BTN_BASE, BTN_PRIMARY, CARD, CARD_DARK, CARD_MOTION, EYEBROW, FOCUS_RING, HERO_PANEL, STICKER, TEXT_FAINT, TEXT_SOFT } from "@/components/modern/styles";
import { useToolsCatalog } from "@/hooks/useToolsCatalog";
import { useAppCountLabel } from "@/lib/appCount";
import { seoFor } from "@/lib/seo/pages";
import { placedIn } from "@/data/placements";
import { KIT, TRADES } from "@/data/kit";
import { INSTAGRAM_HANDLE, SUPPORT_EMAIL, instagramDm } from "@/data/social";
import { cn } from "@/lib/utils";
import { Container } from "@/components/Container";

const GETS = [
  { Icon: Globe, h: "A free website", d: "Live in your name, with your services and your Instagram." },
  { Icon: IdCard, h: "A free visiting card", d: "A digital card to share on WhatsApp and in your bio." },
  { Icon: Link2, h: "Your own offer page", d: "“For your followers”, with the end date and the number of offers you choose." },
  { Icon: BadgeIndianRupee, h: "Commission on every sale", d: "Every sale from your link earns you commission, shown sale by sale." },
];

const STEPS = [
  { h: "Create your account", d: "Sign up free with your email. Your link, dashboard and offer page open straight away." },
  { h: "We approve you", d: "We look at your profile, agree your commission with you and switch your link on." },
  { h: "Share your link", d: "Post it in a story, your bio or WhatsApp, marked as an ad as Instagram's rules ask." },
  { h: "Get paid", d: "Commission is approved after the buyer's 7-day refund window and paid by bank transfer." },
];

const FAQ = [
  { q: "How much commission do I get?", a: "We agree it with you before you start, and your dashboard shows it on every sale." },
  { q: "What if a buyer asks for a refund?", a: "Buyers have 7 days to ask. A refunded sale earns no commission, and you see every refund request on your dashboard." },
  { q: "Does it cost me anything?", a: "No. Your website and visiting card are free, and sharing your link costs nothing." },
  { q: "Who does it suit?", a: "Creators whose followers run or are starting a business: makeup artists and academies, social media managers, food and city pages, photographers, and business owners who post. If most of your followers are students, tell us and we will be honest about whether it fits." },
];

const GHOST = cn(BTN_BASE, "bg-white/10 px-5 py-3 text-sm font-bold text-white hover:bg-white/20");

const DASH = ["Clicks", "Buyers", "Refund requests", "Your commission"];

// Below md: a single-row snap-scroll strip so cards peek in from the right; at md+ this is the same grid the page used before.
const APPS_CAROUSEL = "flex overflow-x-auto snap-x snap-mandatory gap-3.5 pb-3 -mx-4 px-4 scroll-px-4 no-scrollbar md:grid md:overflow-visible md:gap-5 md:pb-0 md:mx-0 md:px-0 md:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-5";
const APPS_CARD = "w-[82%] shrink-0 snap-start sm:w-[65%] md:w-auto md:min-w-0";
// Shared by "How it works" and "What you get": both are icon + title + paragraph cards in a 4-up grid.
const TEXT_CARD_CAROUSEL = "flex overflow-x-auto snap-x snap-mandatory items-stretch gap-3.5 pb-3 -mx-4 px-4 scroll-px-4 no-scrollbar md:grid md:gap-4 md:pb-0 md:mx-0 md:px-0 md:grid-cols-2 lg:grid-cols-4";
// A width (not just a min-width) so the card's text wraps instead of stretching the card to fit it unwrapped.
const TEXT_CARD = "w-[82vw] max-w-[320px] shrink-0 snap-start whitespace-normal break-words md:w-auto md:max-w-none md:min-w-0 h-auto self-stretch";

// Earnings calculator: a rough guide, not a promise. Commission is fixed at 10% and the kit is the
// one offer on /kit; the creator moves how many followers they have and what share of them buy.
const COMMISSION_PCT = 10;
const STANDARD_CONVERSION_PCT = 5;
const FOLLOWERS_MIN = 1_000;
const FOLLOWERS_MAX = 20_000_000;
const POS_MAX = 129;
const followersAt = (pos: number) => {
  if (pos >= POS_MAX) return FOLLOWERS_MAX;
  const raw = FOLLOWERS_MIN * Math.pow(10, pos / 30);
  const step = raw >= 10_000_000 ? 500_000 : raw >= 1_000_000 ? 50_000 : raw >= 100_000 ? 5_000 : raw >= 10_000 ? 500 : raw >= 2_000 ? 100 : 50;
  return Math.min(FOLLOWERS_MAX, Math.round(raw / step) * step);
};
const inr = (n: number) => "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });
const inWords = (n: number) => {
  const trim = (x: number) => String(Math.round(x * 10) / 10);
  if (n >= 10_000_000) return `${trim(n / 10_000_000)} crore`;
  if (n >= 100_000) return `${trim(n / 100_000)} lakh`;
  return "";
};

function EarningsEstimate() {
  const [pos, setPos] = useState(30); // 10,000 followers
  const [conversion, setConversion] = useState(STANDARD_CONVERSION_PCT);
  const followers = followersAt(pos);
  const buyers = Math.floor((followers * conversion) / 100);
  const earn = Math.round((buyers * KIT.inr * COMMISSION_PCT) / 100);
  const words = inWords(followers);

  return (
    <div className={cn("space-y-5 p-6", CARD)}>
      <div>
        <h2 className="font-display text-base font-bold">What could I earn?</h2>
        <p className={cn("mt-1 text-xs", TEXT_FAINT)}>
          Slide to try it. This counts only the ₹{KIT.inr} kit, at {COMMISSION_PCT}% commission.
        </p>
      </div>

      <div className="space-y-2">
        <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
          <label htmlFor="est-followers" className="text-sm font-semibold">Your followers</label>
          <span className="font-display text-lg font-bold sm:text-right">
            {followers.toLocaleString("en-IN")}
            {words && <span className="ml-1.5 font-sans text-xs font-semibold text-black/60 dark:text-white/60">({words})</span>}
          </span>
        </div>
        <Slider id="est-followers" min={0} max={POS_MAX} step={1} value={[pos]} onValueChange={(v) => setPos(v[0])} aria-label="Your followers" />
        <div className={cn("flex justify-between text-xs", TEXT_FAINT)}><span>1,000</span><span>2 crore</span></div>
      </div>

      <div className="space-y-2">
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor="est-conversion" className="text-sm font-semibold">Conversion rate</label>
          <span className="font-display text-lg font-bold">{conversion}%</span>
        </div>
        <Slider id="est-conversion" min={1} max={10} step={0.5} value={[conversion]} onValueChange={(v) => setConversion(v[0])} aria-label="Conversion rate" />
        <div className={cn("flex justify-between text-xs", TEXT_FAINT)}><span>1%</span><span>10%</span></div>
        {conversion !== STANDARD_CONVERSION_PCT && (
          <p className="rounded-xl bg-limePill/30 px-3 py-2 text-xs dark:bg-limePill/15" role="status">
            {STANDARD_CONVERSION_PCT}% is the industry standard for a creator's link. Slide wherever you like and check the maths yourself.
          </p>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl bg-cream p-3 text-center dark:bg-black/25">
          <div className="text-xs opacity-70">People who buy</div>
          <div className="mt-1 font-display text-xl font-bold md:text-2xl">{buyers.toLocaleString("en-IN")}</div>
        </div>
        <div className="rounded-2xl bg-limePill p-3 text-center text-black">
          <div className="text-xs opacity-75">You could earn about</div>
          <div className="mt-1 font-display text-xl font-bold md:text-2xl">{inr(earn)}</div>
        </div>
      </div>
      <p className={cn("text-xs", TEXT_FAINT)}>
        An estimate only. Real sales depend on your posts, and a refunded sale earns nothing. Your own commission is the one we agree with you.
      </p>
    </div>
  );
}

export default function Creators() {
  const countLabel = useAppCountLabel();
  const { data: catalog = [] } = useToolsCatalog();
  // Apps marked "creators" in the catalogue show here by themselves (src/data/placements.ts).
  const kitApps = useMemo(() => placedIn(catalog, "creators", 14), [catalog]);

  const mailHref = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("I want to join as a creator")}&body=${encodeURIComponent("CREATOR\n\nMy name:\nMy Instagram or website:\nAbout me:\n")}`;

  return (
    <ModernPage main section="earn" className="overflow-x-clip">
      <PageSeo {...seoFor("/creators", countLabel)} />

      <Container className="pt-6"><LandingBackButton /></Container>
      <Container className="space-y-10 pb-4 pt-3">
        {/* Hero */}
        <section className={cn(CARD_DARK, HERO_PANEL, "spotlight-card tilt-card motion-card gap-7 p-7 sm:p-10")}>
          <div className="min-w-0 space-y-4 lg:col-span-7">
            <span className={STICKER}>Earn as a creator</span>
            <Kinetic as="h1" className="font-display text-3xl font-extrabold leading-tight sm:text-5xl">
              Share EZYOURLIFE. <span className="grad-text">Earn on every sale.</span>
            </Kinetic>
            <p className="max-w-xl text-sm text-white/75 sm:text-base">
              If your followers run shops, salons or small businesses, give them our ₹{KIT.inr} kit: a website, a visiting card and {KIT.credits.toLocaleString("en-IN")} credits.
              You get your own link, and commission on every sale it brings.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link to="/influencer" className={BTN_PRIMARY}>
                Join free
              </Link>
              <a href="#how" className={GHOST}>
                How it works
              </a>
            </div>
            <p className="text-sm text-white/70">
              Already joined?{" "}
              <Link to="/influencer" className={cn("rounded font-semibold text-white underline underline-offset-4", FOCUS_RING)}>
                Open your dashboard
              </Link>
            </p>
          </div>

          <div className="min-w-0 space-y-3 rounded-2xl border border-white/10 bg-white/[0.06] p-5 lg:col-span-5">
            <h2 className="flex items-center gap-2 font-sans text-[11px] font-bold uppercase tracking-wider text-limePill">
              <span className="live-dot-pulse" aria-hidden /> Your dashboard
            </h2>
            <dl className="grid grid-cols-2 gap-3 text-xs">
              {DASH.map((k, i) => (
                <div key={k} className="kpi-tile-motion rounded-xl bg-white/[0.07] p-3">
                  <dt className="text-white/65">{k}</dt>
                  <dd className={cn("mt-1 font-display text-lg font-bold", i % 2 ? "text-pinkCta" : "text-limePill")}>—</dd>
                </div>
              ))}
            </dl>
            <p className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.07] p-3 text-xs">
              <span>Your own link and a free website</span>
              <span className="shrink-0 rounded-full bg-limePill px-2 py-0.5 text-[10px] font-bold uppercase text-black">Included</span>
            </p>
            <p className="text-xs text-white/65">Your own numbers show here, live, with the commission on each sale.</p>
          </div>
        </section>

        <section>
          <SectionHead title="Everything you need to earn" />
          <ul className={TEXT_CARD_CAROUSEL}>
            {GETS.map((g, i) => (
              <li key={g.h} className={cn("flex flex-col gap-2 p-6", CARD, CARD_MOTION, TEXT_CARD)}>
                <span className="flex items-center justify-between">
                  <span className={EYEBROW}>0{i + 1}</span>
                  <g.Icon className="h-4 w-4 text-black/45 dark:text-white/45" aria-hidden />
                </span>
                <h3 className="font-display text-lg font-bold">{g.h}</h3>
                <p className={cn("text-sm", TEXT_SOFT)}>{g.d}</p>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <SectionHead title="What your followers get" line={`One payment of ₹${KIT.inr}, made for each kind of business.`} />
          <div className={cn(CARD_DARK, "spotlight-card grid gap-6 p-6 sm:p-8 md:grid-cols-2 md:items-center")}>
            <ul className="space-y-2.5 text-sm">
              {KIT.items.map((i) => (
                <li key={i.name} className="flex gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-limePill" aria-hidden />
                  <span>
                    {i.name} <span className="text-white/65">(worth {i.worth})</span>
                  </span>
                </li>
              ))}
              <li className="flex gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-limePill" aria-hidden />
                <span>{KIT.credits.toLocaleString("en-IN")} credits for every app in the store</span>
              </li>
            </ul>
            <div className="flex flex-col items-start gap-4">
              <div className="flex flex-wrap gap-2">
                {TRADES.map((t) => (
                  <span key={t.key} className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold">
                    {t.label}
                  </span>
                ))}
              </div>
              <Link to="/kit" className={BTN_PRIMARY}>
                See the kit <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
          </div>
        </section>

        {kitApps.length > 0 && (
          <section>
            <SectionHead title="Apps they use most" line="Included with their credits" />
            <div className={APPS_CAROUSEL}>
              {kitApps.map((t) => (
                <ToolCard key={t.id} tool={t} className={APPS_CARD} />
              ))}
            </div>
          </section>
        )}

        <section id="how" className="scroll-mt-28">
          <SectionHead title="How it works" />
          <ol className={TEXT_CARD_CAROUSEL}>
            {STEPS.map((s, i) => (
              <li key={s.h} className={cn("flex flex-col gap-2 p-6", CARD, CARD_MOTION, TEXT_CARD)}>
                <span className={EYEBROW}>Step {i + 1}</span>
                <h3 className="font-display text-lg font-bold">{s.h}</h3>
                <p className={cn("text-sm", TEXT_SOFT)}>{s.d}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="grid items-start gap-5 lg:grid-cols-2">
          <EarningsEstimate />
          <div>
            <h2 className="mb-3 font-display text-lg font-bold">Questions</h2>
            <Accordion type="single" collapsible className="space-y-3">
              {FAQ.map((f) => (
              <AccordionItem key={f.q} value={f.q} className={cn("rounded-2xl border-0 px-5", CARD, "!rounded-2xl")}>
                <AccordionTrigger className="text-left text-sm font-bold hover:no-underline">{f.q}</AccordionTrigger>
                <AccordionContent className={cn("text-sm", TEXT_SOFT)}>{f.a}</AccordionContent>
              </AccordionItem>
              ))}
            </Accordion>
          </div>
        </section>

        <section id="message" className="scroll-mt-28">
          <CtaBand title="Rather talk to us first?" line={`Send the word CREATOR with your name and your Instagram. We reply with a preview of your free website. ${SUPPORT_EMAIL}`}>
            {INSTAGRAM_HANDLE && (
              <a href={instagramDm(INSTAGRAM_HANDLE)} target="_blank" rel="noopener noreferrer" className={BTN_PRIMARY}>
                <Instagram className="h-4 w-4" aria-hidden /> DM @{INSTAGRAM_HANDLE}
              </a>
            )}
            <a href={mailHref} className={INSTAGRAM_HANDLE ? GHOST : BTN_PRIMARY}>
              <Mail className="h-4 w-4" aria-hidden /> Write to us
            </a>
          </CtaBand>
        </section>
      </Container>
    </ModernPage>
  );
}
