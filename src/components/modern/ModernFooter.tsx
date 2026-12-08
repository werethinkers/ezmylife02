import { Link } from "react-router-dom";
import { useAppCountLabel } from "@/lib/appCount";
import { GOALS } from "@/data/goals";
import { FOOTER_COMPANY_LINKS, FOOTER_EARN_LINKS, FOOTER_MAKE_LINKS, FOOTER_SPECIAL_LINKS } from "@/components/brand/nav";
import { LogoMark } from "@/components/brand/Logo";
import { cn } from "@/lib/utils";
import { ModernLogo } from "./ModernHeader";
import { CONTAINER, FOCUS_RING } from "./styles";

/**
 * Footer of the modern pages: the brand and its promise, five link columns (the same links as the
 * site footer, from src/components/brand/nav.ts), and the name set very large along the bottom.
 */
export function ModernFooter() {
  const countLabel = useAppCountLabel();
  const head = "text-[11px] font-semibold uppercase tracking-[0.16em] text-foreground";
  const link = cn("inline-block rounded py-1 text-[13.5px] text-muted-foreground transition hover:text-foreground", FOCUS_RING);
  const columns = [
    { title: "Business apps", links: [...GOALS.filter((g) => g.id !== "more").map((g) => ({ to: `/ai-apps?goal=${g.id}`, label: g.name })), { to: "/ai-apps", label: `All ${countLabel} apps` }] },
    { title: "Websites and cards", links: FOOTER_MAKE_LINKS },
    { title: "Special apps", links: FOOTER_SPECIAL_LINKS },
    { title: "Earn with us", links: FOOTER_EARN_LINKS },
    { title: "Company", links: FOOTER_COMPANY_LINKS },
  ];
  return (
    <footer className="relative mt-10 overflow-hidden border-t border-border">
      <div className={cn(CONTAINER, "pt-16")}>
        <div className="grid gap-12 lg:grid-cols-[1.1fr_3fr]">
          <div className="max-w-xs space-y-5">
            <ModernLogo />
            <p className="text-[14px] leading-relaxed text-muted-foreground">
              Business apps, websites and cards for small businesses in India. Pay only when an app gives you a result.
            </p>
            <Link
              to="/auth?mode=signup"
              className={cn("inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-[13px] font-semibold transition hover:bg-secondary", FOCUS_RING)}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-ember" aria-hidden />
              100 free credits to start
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3 lg:grid-cols-5">
            {columns.map((c) => (
              <nav key={c.title} aria-label={c.title} className="space-y-3">
                <h3 className={head}>{c.title}</h3>
                <ul>
                  {c.links.map((l) => (
                    <li key={l.to}>
                      <Link to={l.to} className={link}>
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
        </div>

        <div className="mt-16 flex flex-col items-start justify-between gap-3 border-t border-border py-6 text-xs text-muted-foreground sm:flex-row sm:items-center">
          <p>&copy; {new Date().getFullYear()} ezyourlife · Think it → done</p>
          <p>Made in India for the people who run it.</p>
        </div>
      </div>

      {/* The name, very large, sinking into the page edge. Decorative: the logo above carries the name. */}
      <div aria-hidden className="pointer-events-none relative -mb-[3.5vw] flex select-none items-end justify-center gap-[2vw] px-4">
        <LogoMark className="h-[11vw] w-[11vw] max-h-[150px] max-w-[150px] opacity-90" />
        <span className="bg-gradient-to-b from-foreground/[0.14] to-transparent bg-clip-text font-['Space_Grotesk',sans-serif] text-[17vw] font-semibold leading-[0.8] tracking-[-0.07em] text-transparent xl:text-[230px]">
          ezyourlife
        </span>
      </div>
    </footer>
  );
}
