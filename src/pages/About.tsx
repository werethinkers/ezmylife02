import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SEOHead } from "@/components/SEOHead";
import { useToast } from "@/hooks/use-toast";
import {
  ArrowRight,
  Search,
  MousePointerClick,
  Wand2,
  Target,
  Users,
  Mail,
  Clock,
  Send,
} from "lucide-react";
import { z } from "zod";
import founderAbhijay from "@/assets/founder-abhijay.jpg";
import founderArinjay from "@/assets/founder-arinjay.jpg";
import { useAppCountLabel } from "@/lib/appCount";
import { seoFor } from "@/lib/seo/pages";
import { ModernPage } from "@/components/modern/ModernPage";
import {
  BTN_OUTLINE, BTN_PRIMARY, CARD, CARD_DARK, CARD_MOTION, EYEBROW, FOCUS_RING, QUIET_CHIP, STICKER, TEXT_FAINT, TEXT_SOFT,
} from "@/components/modern/styles";
import { SectionHead } from "@/components/modern/ui";
import { Kinetic } from "@/components/modern/motion/Kinetic";
import { cn } from "@/lib/utils";
import { Container } from "@/components/Container";

const SUPPORT_EMAIL = "support@ezyourlife.com";

const contactSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
  email: z.string().trim().email("Invalid email address").max(255),
  message: z.string().trim().min(10, "Message must be at least 10 characters").max(1000),
});

const STATS = [
  { value: "LIVE_COUNT", label: "AI apps live today" },
  { value: "2,000+", label: "Launching within a year" },
  { value: "100%", label: "Browser-based, no installs" },
  { value: "24/7", label: "Available anytime, anywhere" },
];

const STEPS = [
  {
    icon: Search,
    title: "Discover",
    text: "Find the right AI app by task, industry or use case, all in one catalogue.",
  },
  {
    icon: MousePointerClick,
    title: "Use",
    text: "Open it in your browser and get the task done. Nothing to install.",
  },
  {
    icon: Wand2,
    title: "Request",
    text: "Can't find what you need? Ask for a custom AI app and we'll build it.",
  },
];

const FOUNDERS = [
  {
    name: "Abhijay Jain",
    role: "Founder & CEO",
    photo: founderAbhijay,
    alt: "Abhijay Jain, Founder and CEO of EZYOURLIFE",
    tags: ["Computer Science, VIT Vellore", "The Daly College, Indore", "SeaFund", "VP – Investments"],
    bio: "A Computer Science graduate from VIT Vellore and alumnus of The Daly College, Indore, Abhijay combines technology, startup exposure, and real-world business understanding. Before EZYOURLIFE, he worked with SeaFund, a deeptech venture capital firm, and later served as Vice President – Investments at a Delhi-based investment banking firm.",
  },
  {
    name: "Arinjay Jain",
    role: "Co-Founder, Marketing & Growth",
    photo: founderArinjay,
    alt: "Arinjay Jain, Co-Founder of EZYOURLIFE",
    tags: ["Founded ThingMonkey", "Tetr College of Business", "Marketing & Growth"],
    bio: "Abhijay's younger brother and co-founder, Arinjay brings a strong young-builder mindset to the company. He started his first venture, ThingMonkey, during his Class 11 summer break, gaining early hands-on experience in e-commerce, customer behaviour, and digital marketing. Recently completed his 12th and now enrolled at Tetr College of Business, he leads marketing and growth at EZYOURLIFE.",
  },
];

const About = () => {
  const countLabel = useAppCountLabel();
  const { toast } = useToast();
  const [formData, setFormData] = useState({ name: "", email: "", message: "" });

  useEffect(() => {
    if (window.location.hash === "#contact") {
      setTimeout(() => document.getElementById("contact")?.scrollIntoView({ behavior: "smooth" }), 100);
    }
  }, []);

  // No backend inbox exists for this form, so hand the message to the visitor's
  // email app instead of pretending it was sent.
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = contactSchema.safeParse(formData);
    if (!parsed.success) {
      toast({ title: "Please check the form", description: parsed.error.errors[0].message, variant: "destructive" });
      return;
    }
    const { name, email, message } = parsed.data;
    const subject = `Website enquiry from ${name}`;
    const body = `${message}\n\n—\n${name}\n${email}`;
    window.location.href = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    toast({ title: "Opening your email app", description: `Your message is ready to send to ${SUPPORT_EMAIL}.` });
  };

  return (
    <>
      <ModernPage main section="about" className="overflow-x-clip">
        <SEOHead
          {...seoFor("/about", countLabel)}
          keywords="what is ezyourlife, about ezyourlife, ezyourlife ai platform, ai app store mission, ezyourlife story, ezyourlife founders"
          jsonLd={[
            {
              "@context": "https://schema.org",
              "@type": "AboutPage",
              name: "About EZYOURLIFE",
              description:
                `Learn about EZYOURLIFE, an app store for small businesses in India with ${countLabel} AI apps, plus websites and cards.`,
              url: "https://ezyourlife.com/about",
              mainEntity: {
                "@type": "Organization",
                name: "EZYOURLIFE",
                url: "https://ezyourlife.com",
                logo: { "@type": "ImageObject", url: "https://ezyourlife.com/favicon.png" },
                founder: [
                  { "@type": "Person", name: "Abhijay Jain", jobTitle: "Founder & CEO" },
                  { "@type": "Person", name: "Arinjay Jain", jobTitle: "Co-Founder, Marketing & Growth" },
                ],
              },
            },
            {
              "@context": "https://schema.org",
              "@type": "BreadcrumbList",
              itemListElement: [
                { "@type": "ListItem", position: 1, name: "Home", item: "https://ezyourlife.com" },
                { "@type": "ListItem", position: 2, name: "About", item: "https://ezyourlife.com/about" },
              ],
            },
          ]}
        />

        <Container className="space-y-10 pb-4 pt-8">
          {/* ───────── Hero ───────── */}
          <section className="hero-stagger mx-auto max-w-3xl space-y-4 text-center">
            <span className={STICKER}>About EZYOURLIFE</span>
            <Kinetic as="h1" className="font-display text-3xl font-extrabold leading-tight sm:text-5xl">
              AI shouldn't feel complicated. <span className="grad-text">It should feel useful.</span>
            </Kinetic>
            <p className={cn("mx-auto max-w-2xl text-sm sm:text-base", TEXT_SOFT)}>
              EZYOURLIFE is an app store for small businesses in India: practical, task-specific AI apps in one place,
              ready to use in your browser.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-1">
              <Link to="/ai-apps" className={BTN_PRIMARY}>
                Explore AI apps
              </Link>
              <a href="#contact" className={cn(BTN_OUTLINE, "py-3")}>
                Talk to us
              </a>
            </div>
          </section>

          <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {STATS.map((s) => ({ ...s, value: s.value === "LIVE_COUNT" ? countLabel : s.value })).map((s) => (
              <div key={s.label} className="card-surface kpi-tile-motion flex flex-col-reverse justify-end gap-1 rounded-2xl p-5 text-center">
                <dt className={cn("text-xs", TEXT_SOFT)}>{s.label}</dt>
                <dd className="font-display text-2xl font-bold sm:text-3xl">{s.value}</dd>
              </div>
            ))}
          </dl>

          {/* ───────── Story and philosophy ───────── */}
          <section className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className={cn("space-y-2.5 p-7", CARD, CARD_MOTION)}>
              <span className={EYEBROW}>Our story</span>
              <h2 className="font-display text-xl font-bold">From scattered tools to one marketplace.</h2>
              <div className={cn("space-y-3 text-sm leading-relaxed", TEXT_SOFT)}>
                <p>
                  At <span className="font-semibold text-foreground">EZYOURLIFE</span>, we are building an AI-powered app
                  marketplace designed to make digital work faster, simpler, and more accessible for everyone.
                </p>
                <p>
                  The idea comes from a simple belief: AI should not feel complicated. It should feel useful. Today,
                  people use multiple apps for writing, research, productivity, business tasks, automation, and
                  everyday workflows. But most of these apps are scattered, expensive, or difficult to discover.
                </p>
                <p>
                  EZYOURLIFE brings practical AI apps into one unified platform where you can discover, use, and even
                  request custom AI apps based on your needs.
                </p>
              </div>
            </div>
            <div className={cn("space-y-2.5 p-7", CARD_DARK, CARD_MOTION)}>
              <span className="text-xs font-bold uppercase tracking-wider text-limePill">Our vision</span>
              <h2 className="font-display text-xl font-bold">Built different, on purpose.</h2>
              <div className="space-y-3 text-sm leading-relaxed text-white/75">
                <p>
                  To democratize AI for students, professionals, businesses, creators, and anyone who wants to save time
                  and work smarter.
                </p>
                <p>
                  We believe the future of AI is not one super app doing everything. It's an ecosystem of focused,
                  task-specific AI apps that unlock productivity in everyday life.
                </p>
              </div>
            </div>
          </section>

          <section aria-labelledby="steps-h">
            <SectionHead id="steps-h" title="How it works" />
            <ol className="grid gap-5 sm:grid-cols-3">
              {STEPS.map((step, i) => (
                <li key={step.title} className={cn("space-y-2 p-6", CARD, CARD_MOTION)}>
                  <span className="flex items-center justify-between">
                    <span className={EYEBROW}>Step {i + 1}</span>
                    <step.icon className="h-4 w-4 text-black/45 dark:text-white/45" aria-hidden />
                  </span>
                  <h3 className="font-display text-lg font-bold">{step.title}</h3>
                  <p className={cn("text-sm", TEXT_SOFT)}>{step.text}</p>
                </li>
              ))}
            </ol>
          </section>

          {/* ───────── What makes us different ───────── */}
          <section aria-labelledby="why-h">
            <SectionHead id="why-h" eyebrow="Why EZYOURLIFE" title="Focused apps, made fast" />
            <div className="grid gap-5 md:grid-cols-3">
              <div className={cn("space-y-2 p-6", CARD, CARD_MOTION)}>
                <Clock className="h-5 w-5 text-orangeCta" aria-hidden />
                <h3 className="font-display text-lg font-bold">Live in 24–48 hours</h3>
                <p className={cn("text-sm", TEXT_SOFT)}>
                  If an AI app isn't on the platform yet, our team can build and deploy it within 24 to 48 hours.
                </p>
              </div>
              <div className={cn("space-y-2 p-6", CARD, CARD_MOTION)}>
                <Target className="h-5 w-5 text-orangeCta" aria-hidden />
                <h3 className="font-display text-lg font-bold">One app, one job</h3>
                <p className={cn("text-sm", TEXT_SOFT)}>
                  Each app is built to finish a specific task. No prompt-writing, just structured output you can use.
                </p>
              </div>
              <div className={cn("space-y-2 p-6", CARD, CARD_MOTION)}>
                <Users className="h-5 w-5 text-orangeCta" aria-hidden />
                <h3 className="font-display text-lg font-bold">Open to creators</h3>
                <p className={cn("text-sm", TEXT_SOFT)}>
                  We're opening the ecosystem so developers and creators can launch their own AI apps on EZYOURLIFE
                  through a revenue-sharing model.
                </p>
              </div>
            </div>
          </section>

          {/* ───────── Founders ───────── */}
          <section aria-labelledby="founders-h">
            <SectionHead id="founders-h" eyebrow="The team" title="Meet the founders" line="Two brothers building the future of AI, one app at a time." />
            <div className="grid gap-5 md:grid-cols-2">
              {FOUNDERS.map((f) => (
                <article key={f.name} className={cn("overflow-hidden p-6", CARD, CARD_MOTION)}>
                  <div className="flex items-center gap-4">
                    <img src={f.photo} alt={f.alt} loading="lazy" className="h-24 w-24 shrink-0 rounded-2xl object-cover object-top sm:h-28 sm:w-28" />
                    <div className="min-w-0">
                      <span className={EYEBROW}>{f.role}</span>
                      <h3 className="mt-1 font-display text-xl font-bold">{f.name}</h3>
                    </div>
                  </div>
                  <ul className="mt-4 flex flex-wrap gap-2" aria-label={`${f.name} highlights`}>
                    {f.tags.map((t) => (
                      <li key={t} className={QUIET_CHIP}>{t}</li>
                    ))}
                  </ul>
                  <p className={cn("mt-3 text-sm leading-relaxed", TEXT_SOFT)}>{f.bio}</p>
                </article>
              ))}
            </div>
          </section>

          {/* ───────── Contact ───────── */}
          <section id="contact" className="grid scroll-mt-28 gap-5 lg:grid-cols-5">
            <div className={cn("spotlight-card flex flex-col gap-3 p-7 lg:col-span-2", CARD_DARK)}>
              <h2 className="font-display text-2xl font-bold">Let's build something useful.</h2>
              <p className="text-sm text-white/70">Questions, feedback, or an AI app you wish existed? Tell us.</p>
              <div className="mt-auto space-y-3 pt-4">
                <a href={`mailto:${SUPPORT_EMAIL}`} className={cn("flex items-center gap-3 rounded-xl bg-white/[0.07] p-3.5 transition hover:bg-white/[0.12]", FOCUS_RING)}>
                  <Mail className="h-5 w-5 shrink-0 text-limePill" aria-hidden />
                  <span className="min-w-0">
                    <span className="block text-xs text-white/65">Email us</span>
                    <span className="block truncate text-sm font-semibold">{SUPPORT_EMAIL}</span>
                  </span>
                </a>
                <div className="flex items-center gap-3 rounded-xl bg-white/[0.07] p-3.5">
                  <Clock className="h-5 w-5 shrink-0 text-limePill" aria-hidden />
                  <span>
                    <span className="block text-xs text-white/65">Quick response</span>
                    <span className="block text-sm font-semibold">We typically reply within 24 hours</span>
                  </span>
                </div>
              </div>
            </div>
            <div className={cn("p-7 lg:col-span-3", CARD)}>
              <h3 className="font-display text-lg font-bold">Send us a message</h3>
              <p className={cn("mt-1 text-sm", TEXT_SOFT)}>This opens your email app with your message ready to send.</p>
                <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
                  <div className="grid gap-5 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="name">Name</Label>
                      <Input
                        id="name"
                        type="text"
                        autoComplete="name"
                        placeholder="Your name"
                        value={formData.name}
                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                        required
                        maxLength={100}
                        className="h-11 rounded-xl"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="email">Email</Label>
                      <Input
                        id="email"
                        type="email"
                        autoComplete="email"
                        placeholder="you@example.com"
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        required
                        maxLength={255}
                        className="h-11 rounded-xl"
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="message">Message</Label>
                    <Textarea
                      id="message"
                      placeholder="Tell us how we can help..."
                      value={formData.message}
                      onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                      required
                      className="min-h-[160px] rounded-xl"
                      maxLength={1000}
                    />
                    <p className={cn("text-right text-xs", TEXT_FAINT)}>{formData.message.length}/1000</p>
                  </div>
                  <button type="submit" className={cn(BTN_PRIMARY, "w-full")}>
                    <Send className="h-4 w-4" aria-hidden />
                    Send Message
                  </button>
                </form>
            </div>
          </section>

          <div className="text-center">
            <Link to="/ai-apps" className={BTN_OUTLINE}>
              Browse {countLabel} apps <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        </Container>
      </ModernPage>
    </>
  );
};

export default About;
