import { useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { ChevronDown, LogOut, Menu, Moon, Search, Sparkles, Sun } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useAuth } from "@/contexts/AuthContext";
import { authService } from "@/lib/supabase";
import { useWallet } from "@/hooks/useWallet";
import { isIosApp } from "@/lib/nativeApp";
import { ACCOUNT_LINKS, EARN_LINKS, NAV_SECTIONS, sectionOf, type SectionId } from "@/components/brand/nav";
import { CONTAINER_CLASS } from "@/components/Container";
import { Logo } from "@/components/brand/Logo";
import { cn } from "@/lib/utils";
import { useModernTheme } from "./theme";
import { FOCUS_RING } from "./styles";
import { useCommandSearch } from "./CommandSearch";
import { MenuDrawer } from "./MenuDrawer";

/** Site logo shared by the header, the footer and the sign-in page. */
export function ModernLogo({ className }: { className?: string }) {
  return <Logo className={className} />;
}

const ROUND_BTN = cn(
  "flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-black/[0.09] bg-white transition hover:bg-black/[0.04] dark:border-white/10 dark:bg-surfaceDark dark:hover:bg-white/10",
  FOCUS_RING,
);
const MENU = "dropdown-pop rounded-2xl border border-black/10 bg-white p-1.5 shadow-2xl dark:border-white/15 dark:bg-surfaceDark";
const MENU_ITEM = "cursor-pointer rounded-xl px-3 py-2 text-xs font-semibold focus:bg-black/[0.05] focus:text-foreground dark:focus:bg-white/10";

/**
 * The floating glass header: logo, every section (src/components/brand/nav.ts), search (⌘K), credits, the light/dark
 * switch and the account menu. Below 1280px the sections move into a drawer.
 * `stickyFrom="lg"`: on smaller screens it scrolls away (app pages, where the app's own bar stays instead).
 * `themed={false}`: for pages that have no dark version. The header then stays light and hides the switch.
 */
export function ModernHeader({ section, themed = true, stickyFrom }: { section?: SectionId | null; themed?: boolean; stickyFrom?: "lg" }) {
  const { user } = useAuth();
  const { total, isLoading } = useWallet();
  const theme = useModernTheme();
  const dark = themed && theme.dark;
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { openSearch } = useCommandSearch();
  const [open, setOpen] = useState(false);
  const current = section ?? sectionOf(pathname);
  const ios = isIosApp();
  const menuSurface = cn("ez-modern", dark && "dark", MENU);

  const signOut = async () => {
    await authService.signOut();
    navigate("/");
  };

  const navLink = (on: boolean) =>
    cn(
      "nav-link inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-2",
      FOCUS_RING,
      on ? "bg-[#111111] font-semibold text-white dark:bg-limePill dark:text-black" : "text-black/70 hover:bg-black/[0.05] dark:text-white/75 dark:hover:bg-white/10",
    );

  return (
    <header className={cn(CONTAINER_CLASS, "z-40 mt-2.5", stickyFrom === "lg" ? "lg:sticky" : "sticky")} style={{ top: "max(0.625rem, env(safe-area-inset-top))" }}>
      <div className="flex items-center justify-between gap-2 rounded-full border border-black/[0.1] bg-white/80 px-2 py-2 text-foreground shadow-soft backdrop-blur-xl min-[400px]:px-3.5 sm:gap-3 sm:px-5 dark:border-white/15 dark:bg-[#141416]/80">
        <Link to="/" aria-label="EZYOURLIFE home" className={cn("shrink-0 rounded-2xl", FOCUS_RING)}>
          {/* The narrowest phones: a smaller logo, so the buttons beside it stay inside the bar. */}
          <ModernLogo className="max-[359px]:h-7" />
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-0.5 text-xs font-semibold xl:flex">
          {NAV_SECTIONS.map((s) => {
            const on = current === s.id;
            if (s.id === "earn") {
              return (
                <DropdownMenu key={s.id}>
                  <DropdownMenuTrigger className={navLink(on)} aria-current={on ? "page" : undefined}>
                    {s.label}
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" sideOffset={8} className={cn(menuSurface, "w-44")}>
                    {EARN_LINKS.map((l) => (
                      <DropdownMenuItem key={l.to} asChild className={MENU_ITEM}>
                        <Link to={l.to}>{l.label}</Link>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              );
            }
            return (
              <NavLink key={s.id} to={s.to} end={s.id === "home"} aria-current={on ? "page" : undefined} className={navLink(on)}>
                {s.label}
              </NavLink>
            );
          })}
        </nav>

        <div className="flex items-center gap-1 min-[400px]:gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={openSearch}
            aria-label="Search apps, studios and designs"
            aria-keyshortcuts="Meta+K Control+K"
            className={cn(
              "hidden items-center gap-2 whitespace-nowrap rounded-full border border-black/[0.09] bg-white px-3 py-1.5 text-xs text-black/65 transition hover:border-black/25 sm:inline-flex dark:border-white/10 dark:bg-surfaceDark dark:text-white/70 dark:hover:border-white/25",
              FOCUS_RING,
            )}
          >
            <Search className="h-3.5 w-3.5" aria-hidden />
            <span className="xl:hidden 2xl:inline">Search apps…</span>
            <kbd className="rounded bg-black/[0.05] px-1.5 py-0.5 font-sans text-[10px] dark:bg-white/10">⌘K</kbd>
          </button>

          {user ? (
            <Link
              to="/credits"
              aria-label={`Your credits: ${total}`}
              className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-limePill px-3 py-1.5 text-xs font-semibold text-black transition hover:brightness-95", FOCUS_RING)}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden />
              <span className="tabular-nums">{isLoading ? "—" : total.toLocaleString("en-IN")} cr</span>
            </Link>
          ) : (
            <>
              <Link to="/auth" className={cn("hidden whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs font-semibold transition hover:bg-black/[0.05] sm:inline-flex dark:hover:bg-white/10", FOCUS_RING)}>
                Sign in
              </Link>
              <Link
                to="/auth?mode=signup"
                className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-limePill px-3 py-1.5 text-xs font-semibold text-black transition hover:brightness-95", FOCUS_RING)}
              >
                <Sparkles className="hidden h-3.5 w-3.5 min-[400px]:block" aria-hidden />
                {/* One child, so the gap beside the icon does not also open between the words. */}
                <span>
                  Sign up<span className="hidden min-[360px]:inline"> free</span>
                </span>
              </Link>
            </>
          )}

          {themed && (
            <button type="button" onClick={theme.toggle} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"} className={ROUND_BTN}>
              {dark ? <Sun className="h-4 w-4" aria-hidden /> : <Moon className="h-4 w-4" aria-hidden />}
            </button>
          )}

          {user && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" aria-label="Your account" className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#111111] text-sm font-bold text-white dark:bg-white dark:text-black", FOCUS_RING)}>
                  {(user.email || "U").charAt(0).toUpperCase()}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" sideOffset={8} className={cn(menuSurface, "w-60")}>
                <div className="px-3 py-2">
                  <p className="truncate text-sm font-bold">{user.email}</p>
                  <p className="text-xs text-muted-foreground">Your account</p>
                </div>
                <DropdownMenuSeparator className="bg-black/[0.08] dark:bg-white/10" />
                {ACCOUNT_LINKS.filter((l) => !(l.webOnly && ios)).map((l) => (
                  <DropdownMenuItem key={l.to} asChild className={MENU_ITEM}>
                    <Link to={l.to}>
                      <l.Icon className="mr-2 h-4 w-4" aria-hidden /> {ios && l.iosLabel ? l.iosLabel : l.label}
                    </Link>
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator className="bg-black/[0.08] dark:bg-white/10" />
                <DropdownMenuItem onClick={signOut} className={cn(MENU_ITEM, "text-destructive focus:text-destructive")}>
                  <LogOut className="mr-2 h-4 w-4" aria-hidden /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          <button type="button" onClick={() => setOpen(true)} aria-label="Open menu" aria-expanded={open} className={cn(ROUND_BTN, "xl:hidden")}>
            <Menu className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>

      <MenuDrawer open={open} onOpenChange={setOpen} current={current} />
    </header>
  );
}
