import { Link } from "react-router-dom";
import { useAppCountLabel } from "@/lib/appCount";
import { GOALS } from "@/data/goals";
import { Plus } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { DotPattern } from "@/components/ui/fx/dot-pattern";
import { cn } from "@/lib/utils";
import {
  FOOTER_COMPANY_LINKS as COMPANY_LINKS,
  FOOTER_EARN_LINKS as EARN_FOOTER_LINKS,
  FOOTER_MAKE_LINKS as MAKE_LINKS,
  FOOTER_SPECIAL_LINKS as SPECIAL_LINKS,
} from "@/components/brand/nav";

/**
 * Site footer on ink: link columns (they fold on phones; tap a heading to open it), the logo and one
 * line, and the name set large, fading into the background.
 * Built from 21st.dev "Footer with Big Wordmark" (https://21st.dev/@vilqor/components/wordmark-footer)
 * with a Dot Pattern (https://21st.dev/@dillionverma/components/dot-pattern), in our ink, sun and pink.
 */
const SEOFooter = () => {
  const countLabel = useAppCountLabel();
  const columns: { title: string; links: { label: string; to: string }[] }[] = [
    {
      title: "Business apps",
      links: [...GOALS.filter((g) => g.id !== "more").map((g) => ({ label: g.name, to: `/ai-apps?goal=${g.id}` })), { label: `All ${countLabel} apps`, to: "/ai-apps" }],
    },
    { title: "Websites and cards", links: MAKE_LINKS.map((l) => ({ label: l.label, to: l.to })) },
    { title: "Special apps", links: SPECIAL_LINKS.map((l) => ({ label: l.label, to: l.to })) },
    { title: "Earn with us", links: EARN_FOOTER_LINKS.map((l) => ({ label: l.label, to: l.to })) },
    { title: "Company", links: COMPANY_LINKS.map((l) => ({ label: l.label, to: l.to })) },
  ];
  const head = "font-display text-xs font-bold uppercase tracking-[0.14em] text-sun";
  const link = "block py-1 text-[15px] text-cream/80 transition-colors hover:text-pink";
  return (
    <footer className="relative mt-10 overflow-hidden border-t-2 border-ink bg-ink text-cream">
      <DotPattern width={20} height={20} className="fill-cream/10 [mask-image:linear-gradient(to_bottom,white,transparent_70%)]" />
      <div className="relative mx-auto max-w-7xl px-4 pb-6 pt-14">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <div className="inline-flex rounded-2xl bg-cream px-3 py-2">
              <Logo />
            </div>
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-cream/70">
              Business apps, websites and cards for small businesses in India. Pay only for what you use.
            </p>
            <p className="mt-5 inline-flex items-center gap-2 text-[13px] text-cream/70">
              <span className="relative flex h-2 w-2" aria-hidden>
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-lime opacity-70 motion-reduce:animate-none" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-lime" />
              </span>
              {countLabel} apps ready to use
            </p>
          </div>

          {/* Wide screens: every column open */}
          <nav aria-label="Footer" className="hidden grid-cols-3 gap-8 md:grid lg:col-span-8 lg:grid-cols-5">
            {columns.map((c) => (
              <div key={c.title}>
                <h3 className={head}>{c.title}</h3>
                <ul className="mt-3">
                  {c.links.map((l) => (
                    <li key={l.to + l.label}>
                      <Link to={l.to} className={link}>{l.label}</Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>

          {/* Phones: each column folds away */}
          <nav aria-label="Footer" className="-mx-2 grid gap-1 md:hidden">
            {columns.map((c) => (
              <details key={c.title} className="group rounded-2xl open:bg-cream/[0.06]">
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-3 [&::-webkit-details-marker]:hidden">
                  <span className={head}>{c.title}</span>
                  <Plus className="h-4 w-4 text-cream/70 transition-transform duration-300 group-open:rotate-45 motion-reduce:transition-none" aria-hidden />
                </summary>
                <ul className="px-3 pb-3">
                  {c.links.map((l) => (
                    <li key={l.to + l.label}>
                      <Link to={l.to} className={cn(link, "py-2.5")}>{l.label}</Link>
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </nav>
        </div>

        <div className="mt-12 flex flex-col gap-2 border-t border-cream/15 pt-5 text-[13px] text-cream/60 sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 EZYOURLIFE</p>
          <a href="mailto:support@ezyourlife.com" className="hover:text-cream">support@ezyourlife.com</a>
        </div>
      </div>
      <p
        aria-hidden
        className="pointer-events-none -mb-[0.18em] select-none whitespace-nowrap text-center font-display text-[clamp(36px,9.2vw,150px)] font-extrabold leading-[0.9] tracking-tight text-transparent [-webkit-background-clip:text] [background-clip:text] [background-image:linear-gradient(to_bottom,hsl(var(--sun)/0.45),transparent_85%)]"
      >
        EZYOURLIFE
      </p>
    </footer>
  );
};

export default SEOFooter;
