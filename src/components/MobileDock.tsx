import { NavLink, useLocation } from "react-router-dom";
import { Gift, User } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useWallet } from "@/hooks/useWallet";
import { NAV_SECTIONS, sectionOf } from "@/components/brand/nav";
import { isModernPath, useModernTheme } from "@/components/modern/theme";
import { cn } from "@/lib/utils";

// Pages where the tab bar helps people move around. Inside an app (/tool/…) and in the website
// and card pages (/make/:id, /create/:id) the screen belongs to the task and has its own buy bar,
// so the tab bar steps aside.
const DOCK_PATHS = [
  /^\/$/, /^\/ai-apps/, /^\/studios/, /^\/explore/, /^\/credits$/, /^\/about/, /^\/promo\//, /^\/ai-for\//, /^\/ai-tool-for\//,
  /^\/profile$/, /^\/create$/, /^\/websites/, /^\/cards/, /^\/my-pages$/, /^\/refund-policy$/, /^\/creators$/, /^\/list-your-app$/,
];

const TABS = ["home", "apps", "websites", "cards"] as const;

/** The tab bar on the modern pages: a floating frosted bar, the current tab lit in ember. */
function ModernDock({ current, signedIn, total, dark }: { current: ReturnType<typeof sectionOf>; signedIn: boolean; total: number; dark: boolean }) {
  const cell =
    "relative flex min-h-[56px] flex-1 flex-col items-center justify-center gap-1 rounded-2xl px-1 py-1.5 text-[10.5px] font-medium leading-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-500";
  const tone = (on: boolean) => (on ? "text-zinc-950 dark:text-white" : "text-zinc-500 dark:text-zinc-400");
  const icon = (on: boolean) => cn("flex h-6 w-6 items-center justify-center", on && "text-orange-600 dark:text-orange-400");
  const dot = <span aria-hidden className="absolute top-1 h-1 w-1 rounded-full bg-orange-500" />;
  return (
    <div className={dark ? "ez-modern dark !min-h-0 !bg-transparent" : "ez-modern !min-h-0 !bg-transparent"}>
      {/* Spacer so page content never hides behind the bar. */}
      <div className="h-[84px] md:hidden" aria-hidden />
      <nav
        aria-label="Quick navigation"
        className="fixed inset-x-3 z-50 flex gap-0.5 rounded-[22px] border border-zinc-200/80 bg-white/80 p-1 shadow-[0_10px_40px_-10px_rgb(0_0_0/0.35)] backdrop-blur-xl backdrop-saturate-150 md:hidden dark:border-white/10 dark:bg-zinc-900/75"
        style={{ bottom: "calc(env(safe-area-inset-bottom) + 10px)" }}
      >
        {TABS.map((id) => {
          const s = NAV_SECTIONS.find((x) => x.id === id)!;
          const on = current === id;
          return (
            <NavLink key={id} to={s.to} end={id === "home"} aria-current={on ? "page" : undefined} className={cn(cell, tone(on))}>
              {on && dot}
              <span className={icon(on)}>
                <s.Icon className="h-[18px] w-[18px]" aria-hidden />
              </span>
              {s.short}
            </NavLink>
          );
        })}
        {signedIn ? (
          <NavLink to="/profile" className={({ isActive }) => cn(cell, tone(isActive))}>
            {({ isActive }) => (
              <>
                {isActive && dot}
                <span className={icon(isActive)}>
                  <User className="h-[18px] w-[18px]" aria-hidden />
                </span>
                <span className="whitespace-nowrap tabular-nums">{total > 999 ? "999+" : total} credits</span>
              </>
            )}
          </NavLink>
        ) : (
          <NavLink to="/auth?mode=signup" className={cn(cell, "bg-zinc-950 text-white dark:bg-white dark:text-zinc-950")}>
            <span className="flex h-6 w-6 items-center justify-center">
              <Gift className="h-[18px] w-[18px]" aria-hidden />
            </span>
            Start free
          </NavLink>
        )}
      </nav>
    </div>
  );
}

/** Phone-only tab bar: Home · Apps · Websites · Cards · You (or Sign up). */
export function MobileDock() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const { total } = useWallet();
  const { dark } = useModernTheme();
  if (!DOCK_PATHS.some((r) => r.test(pathname))) return null;
  const current = sectionOf(pathname);
  if (isModernPath(pathname)) return <ModernDock current={current} signedIn={!!user} total={total} dark={dark} />;

  const cell =
    "relative flex min-h-[60px] flex-1 flex-col items-center justify-center gap-1 px-1 py-1.5 text-[11px] font-bold leading-none text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";

  return (
    <>
      {/* Spacer so page content never hides behind the bar. */}
      <div className="h-[68px] md:hidden" aria-hidden />
      <nav
        aria-label="Quick navigation"
        className="fixed inset-x-0 bottom-0 z-50 flex border-t-2 border-ink bg-card md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        {TABS.map((id) => {
          const s = NAV_SECTIONS.find((x) => x.id === id)!;
          const on = current === id;
          return (
            <NavLink key={id} to={s.to} end={id === "home"} aria-current={on ? "page" : undefined} className={cn(cell, on && "bg-sun")}>
              <span className="flex h-7 w-7 items-center justify-center rounded-lg border-2 border-ink" style={{ background: s.color }}>
                <s.Icon className="h-4 w-4" aria-hidden />
              </span>
              {s.short}
            </NavLink>
          );
        })}
        {user ? (
          <NavLink to="/profile" className={({ isActive }) => cn(cell, isActive && "bg-sun")}>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg border-2 border-ink bg-sky">
              <User className="h-4 w-4" aria-hidden />
            </span>
            <span className="whitespace-nowrap tabular-nums">{total > 999 ? "999+" : total} credits</span>
          </NavLink>
        ) : (
          <NavLink to="/auth?mode=signup" className={cn(cell, "bg-pink")}>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg border-2 border-ink bg-card">
              <Gift className="h-4 w-4" aria-hidden />
            </span>
            Sign up free
          </NavLink>
        )}
      </nav>
    </>
  );
}
