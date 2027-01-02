import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Copy, Mail } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { PageSeo } from "@/components/seo/PageSeo";
import { ToolCard } from "@/components/modern/ToolCard";
import { ModernPage } from "@/components/modern/ModernPage";
import { LandingBackButton } from "@/components/modern/LandingBackButton";
import { CtaBand, SectionHead } from "@/components/modern/ui";
import { Kinetic } from "@/components/modern/motion/Kinetic";
import { BTN_OUTLINE, BTN_PRIMARY, BTN_QUIET, CARD, CARD_DARK, CARD_MOTION, EYEBROW, FOCUS_RING, HERO_PANEL, STICKER, TEXT_SOFT } from "@/components/modern/styles";
import { useToolsCatalog } from "@/hooks/useToolsCatalog";
import { useAppCountLabel } from "@/lib/appCount";
import { seoFor } from "@/lib/seo/pages";
import { placedIn } from "@/data/placements";
import { SUPPORT_EMAIL } from "@/data/social";
import { cn } from "@/lib/utils";
import { Container } from "@/components/Container";

/** What a builder says to Claude to start (docs/developer-apps.md). */
const PROMPT = "Put my app on EZYOURLIFE.";

const connectorUrl = `${import.meta.env.VITE_SUPABASE_URL ?? ""}/functions/v1/mcp`;

const STEPS = [
  { h: "Connect", d: "Add the EZYOURLIFE connector in Claude and sign in with your EZYOURLIFE account." },
  { h: "Send", d: "Give Claude your project. It turns it into one file and sends it to us." },
  { h: "Check", d: "Our server checks the size, phone fit and listing, and you get a free live preview." },
  { h: "We review", d: "Our team tries your app, sets the credits per use and your share, and approves it." },
  { h: "It goes live", d: "Your app gets its own page in the store, next to every other app." },
];

const FITS = [
  "A web app in one file, up to 10 MB",
  "Works on a phone screen",
  "No keys or passwords inside the file",
  "No AI calls, own login or own payments: we handle credits",
  "A clear listing: what it does, what people give and what they get",
];

// Below md: a single-row snap-scroll strip so cards peek in from the right; at md+ this is the same grid the page used before.
const STEPS_CAROUSEL = "flex overflow-x-auto snap-x snap-mandatory items-stretch gap-3.5 pb-3 -mx-4 px-4 scroll-px-4 no-scrollbar md:grid md:gap-4 md:pb-0 md:mx-0 md:px-0 sm:grid-cols-2 lg:grid-cols-5";
// A width (not just a min-width) so the card's text wraps instead of stretching the card to fit it unwrapped.
const STEP_CARD = "w-[82vw] max-w-[320px] shrink-0 snap-start whitespace-normal break-words md:w-auto md:max-w-none md:min-w-0 h-auto self-stretch";

const FAQ = [
  { q: "What do I earn?", a: "A share of the credits people spend on your app. We agree the share with you when we approve it." },
  { q: "Who sets the price?", a: "Our team sets the credits per use when it approves your app. Nothing goes live without that approval." },
  { q: "Can I change my app later?", a: "Yes. A change goes in as a new version that we approve, and the live version keeps running until then." },
  { q: "Is it safe for the people who use it?", a: "Every listed app runs in a closed box on our site, so it cannot read anyone's account, payments or saved data." },
  { q: "I don't use Claude. Can I still list an app?", a: "Yes. Sign in, open your developer page and upload the file there." },
];

export default function ListYourApp() {
  const countLabel = useAppCountLabel();
  const { data: catalog = [] } = useToolsCatalog();
  const [copied, setCopied] = useState(false);
  const [promptCopied, setPromptCopied] = useState(false);
  // Builders' apps (ids starting "dev-") and apps marked "builders" show here by themselves.
  const listed = useMemo(() => placedIn(catalog, "builders", 14), [catalog]);

  const mailHref = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("I want to list my app")}&body=${encodeURIComponent("LIST\n\nMy name:\nMy app or a link to it:\nAbout it:\n")}`;

  const copy = () => {
    void navigator.clipboard?.writeText(connectorUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const copyPrompt = () => {
    void navigator.clipboard?.writeText(PROMPT);
    setPromptCopied(true);
    setTimeout(() => setPromptCopied(false), 2000);
  };

  return (
    <ModernPage main section="earn" className="overflow-x-clip">
      <PageSeo {...seoFor("/list-your-app", countLabel)} />

      <Container className="pt-6"><LandingBackButton /></Container>
      <Container className="space-y-10 pb-4 pt-3">
        {/* Hero */}
        <section className={cn(CARD, HERO_PANEL, "spotlight-card motion-card gap-7 p-7 sm:p-10")}>
          <div className="min-w-0 space-y-4 lg:col-span-7">
            <span className={STICKER}>For builders &amp; indie devs</span>
            <Kinetic as="h1" className="font-display text-3xl font-extrabold leading-tight sm:text-5xl">
              Built an app? <span className="grad-text">List it with us.</span>
            </Kinetic>
            <p className={cn("max-w-xl text-sm sm:text-base", TEXT_SOFT)}>
              Put your web app in the EZYOURLIFE store, next to {countLabel} business apps. People pay in credits when they use it, and you earn a share.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <a href="#start" className={BTN_PRIMARY}>
                List your app
              </a>
              <a href="#message" className={cn(BTN_OUTLINE, "py-3")}>
                Not sure it fits? Ask us
              </a>
            </div>
          </div>

          <div className={cn(CARD_DARK, "min-w-0 space-y-3 !rounded-2xl p-5 lg:col-span-5")}>
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-sans text-xs font-bold tracking-normal text-limePill">Say this to Claude</h2>
              <button type="button" onClick={copyPrompt} aria-label="Copy what to say to Claude" className={cn("inline-flex min-h-8 items-center rounded-full bg-white/15 px-3 text-[11px] font-bold transition hover:bg-limePill hover:text-black", FOCUS_RING)}>
                <span aria-live="polite">{promptCopied ? "Copied" : "Copy"}</span>
              </button>
            </div>
            <p className="rounded-xl border border-white/10 bg-black/50 p-3.5 font-mono text-xs leading-relaxed text-white/85">
              “{PROMPT}”<span className="term-cursor" aria-hidden />
            </p>
            <p className="text-xs leading-relaxed text-white/70">
              Claude adapts the code to our rules, sends it, fills in the store listing and runs our checks. You try it, then send it for review.
            </p>
          </div>
        </section>

        <section id="how" className="scroll-mt-28">
          <SectionHead title="How it works" />
          <ol className={STEPS_CAROUSEL}>
            {STEPS.map((s, i) => (
              <li key={s.h} className={cn("flex flex-col gap-2 p-5", CARD, CARD_MOTION, STEP_CARD)}>
                <span className={EYEBROW}>Step {i + 1}</span>
                <h3 className="font-display text-base font-bold">{s.h}</h3>
                <p className={cn("text-sm", TEXT_SOFT)}>{s.d}</p>
              </li>
            ))}
          </ol>
        </section>

        <section>
          <SectionHead title="What fits today" line="Good fits: calculators, planners, trackers, small business tools and study tools." />
          <div className="grid items-start gap-5 lg:grid-cols-2">
            <ul className={cn("space-y-3 p-6 text-sm", CARD)}>
              {FITS.map((f) => (
                <li key={f} className="flex items-start gap-3">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-limePill text-black">
                    <Check className="h-3 w-3" aria-hidden />
                  </span>
                  {f}
                </li>
              ))}
            </ul>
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

        <section id="start" className="scroll-mt-28">
          <SectionHead title="Start here" />
          <div className="grid gap-5 lg:grid-cols-2">
            <div className={cn("flex min-w-0 flex-col gap-3 p-6", CARD, "spotlight-card")}>
              <span className={EYEBROW}>In Claude</span>
              <h3 className="font-display text-lg font-bold">Send it from Claude</h3>
              <p className={cn("text-sm", TEXT_SOFT)}>Add this address as a connector in Claude's settings, sign in, then say “Put my app on EZYOURLIFE”.</p>
              <div className="mt-auto flex flex-col gap-2 rounded-2xl bg-cream p-2 dark:bg-black/25 sm:flex-row sm:items-center">
                <code className="min-w-0 flex-1 break-all px-2 py-1 text-xs">{connectorUrl}</code>
                <button type="button" onClick={copy} aria-label="Copy connector address" className={cn(BTN_QUIET, "shrink-0")}>
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? "Copied" : "Copy"}
                </button>
              </div>
            </div>
            <div className={cn("flex min-w-0 flex-col gap-3 p-6", CARD, "spotlight-card")}>
              <span className={EYEBROW}>On the website</span>
              <h3 className="font-display text-lg font-bold">Upload it yourself</h3>
              <p className={cn("text-sm", TEXT_SOFT)}>Sign in, open your developer page, start an app and upload your file there.</p>
              <Link to="/developer" className={cn(BTN_PRIMARY, "mt-auto self-start")}>
                Open my developer page
              </Link>
            </div>
          </div>
        </section>

        {listed.length > 0 && (
          <section>
            <SectionHead title="Apps from builders" line="Already in the store" />
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {listed.map((t) => (
                <ToolCard key={t.id} tool={t} />
              ))}
            </div>
          </section>
        )}

        <section id="message" className="scroll-mt-28">
          <CtaBand title="Not sure your app fits? Ask us." line={`Send the word LIST with a link to your app or a few lines about it. We tell you what to change, if anything. ${SUPPORT_EMAIL}`}>
            <a href={mailHref} className={BTN_PRIMARY}>
              <Mail className="h-4 w-4" aria-hidden /> Write to us
            </a>
          </CtaBand>
        </section>
      </Container>
    </ModernPage>
  );
}
