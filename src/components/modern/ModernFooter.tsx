import { Link } from "react-router-dom";
import { useToolsCatalog } from "@/hooks/useToolsCatalog";
import { useAppCountLabel } from "@/lib/appCount";
import { CREDIT_PACKS } from "@/data/creditPacks";
import { GOALS } from "@/data/goals";
import { FOOTER_COMPANY_LINKS, FOOTER_MAKE_LINKS, FOOTER_SPECIAL_LINKS } from "@/components/brand/nav";
import { Logo } from "@/components/brand/Logo";
import { Container } from "@/components/Container";
import { cn } from "@/lib/utils";
import { FOCUS_RING } from "./styles";

/** Apps named in the footer; one that is not live is left out. */
const POPULAR_IDS = ["tool-1", "pitch-deck-builder", "brand-identity-studio", "productvision-360"];

/** Footer: what the store is, four columns of links, and a quiet last row with everything else. */
export function ModernFooter() {
  const countLabel = useAppCountLabel();
  const { data: catalog = [] } = useToolsCatalog();
  const popular = POPULAR_IDS.map((id) => catalog.find((t) => t.id === id && t.is_live)).filter((t) => !!t);
  const link = cn("rounded transition hover:text-black dark:hover:text-white", FOCUS_RING);
  const columns = [
    {
      title: "Platform",
      links: [
        { to: "/ai-apps", label: "AI apps" },
        { to: "/studios", label: "Studios" },
        { to: "/websites", label: "Websites" },
        { to: "/cards", label: "Cards & Invites" },
        { to: "/explore", label: "Find apps by business" },
      ],
    },
    { title: "Popular tools", links: [...popular.map((t) => ({ to: `/tool/${t.id}`, label: t.name })), ...FOOTER_SPECIAL_LINKS].slice(0, 7) },
    {
      title: "Credits",
      links: [
        { to: "/credits", label: `Prices (₹${CREDIT_PACKS[0].inr} = ${CREDIT_PACKS[0].credits} cr)` },
        { to: "/creators", label: "For creators" },
        { to: "/influencer", label: "Creator sign in" },
        { to: "/list-your-app", label: "List your app" },
        { to: "/about", label: "About us" },
      ],
    },
  ];
  const shown = new Set(columns.flatMap((c) => c.links.map((l) => l.to)));
  const more = [
    ...GOALS.filter((g) => g.id !== "more").map((g) => ({ to: `/ai-apps?goal=${g.id}`, label: g.name })),
    ...FOOTER_MAKE_LINKS,
    ...FOOTER_SPECIAL_LINKS,
    ...FOOTER_COMPANY_LINKS,
  ].filter((l) => !shown.has(l.to));

  return (
    <footer className="site-footer mt-10 border-t border-black/[0.08] bg-white/90 text-foreground sm:mt-12 dark:border-white/10 dark:bg-[#141416]/95">
      <Container className="grid grid-cols-2 gap-8 py-10 text-sm md:grid-cols-5">
        <div className="col-span-2">
          <Logo className="h-9" />
          <p className="mt-3 max-w-sm leading-relaxed text-black/65 dark:text-white/65">
            {countLabel} AI apps and studios, plus websites, cards and invites. Built for founders, shops, freelancers and students in India. Pay only for what you use.
          </p>
        </div>
        {columns.map((c) => (
          <div key={c.title} className={cn(c.title === "Popular tools" && "min-w-0")}>
            <h2 className="mb-3 font-sans text-sm font-semibold !tracking-normal">{c.title}</h2>
            <ul className="space-y-2 text-black/65 dark:text-white/65">
              {c.links.map((l) => (
                <li key={l.to}>
                  <Link to={l.to} className={link}>
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </Container>
      <Container className="pb-8">
        <div className="border-t border-black/[0.08] pt-5 text-xs text-black/60 dark:border-white/10 dark:text-white/60">
          <nav aria-label="More pages" className="flex flex-wrap gap-x-4 gap-y-2">
            {more.map((l) => (
              <Link key={l.to} to={l.to} className={link}>
                {l.label}
              </Link>
            ))}
          </nav>
          <p className="mt-4">&copy; 2026 EZYOURLIFE</p>
        </div>
      </Container>
    </footer>
  );
}
