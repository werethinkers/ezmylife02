import { useEffect, useMemo, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import * as NavMenu from "@radix-ui/react-navigation-menu";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, ChevronDown, Compass, LayoutGrid, LogOut, Menu, Moon, Sparkles, Sun, X } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useAuth } from "@/contexts/AuthContext";
import { authService } from "@/lib/supabase";
import { useWallet } from "@/hooks/useWallet";
import { useToolsCatalog } from "@/hooks/useToolsCatalog";
import { useAppCountLabel } from "@/lib/appCount";
import { isIosApp } from "@/lib/nativeApp";
import { STUDIO_IDS } from "@/data/studios";
import { GOALS } from "@/data/goals";
import { ACCOUNT_LINKS, EARN_LINKS, NAV_SECTIONS, sectionOf, type SectionId } from "@/components/brand/nav";
import { Logo } from "@/components/brand/Logo";
import { cn } from "@/lib/utils";
import { useModernTheme } from "./theme";
import { BTN_PRIMARY, CONTAINER, FOCUS_RING, roundedLabel } from "./styles";

/** Site logo shared across modern headers, footers, and auth pages. */
export function ModernLogo({ className }: { className?: string }) {
  return <Logo className={className} mark={false} />;
}

/** Sun/moon switch between the light (default) and dark look; the icon turns as it swaps. */
function ThemeButton({ dark, toggle }: { dark: boolean; toggle: () => void }) {
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Light mode" : "Dark mode"}
      className={cn(
        "relative hidden h-9 w-9 items-center justify-center overflow-hidden rounded-full border border-border text-muted-foreground transition hover:bg-secondary hover:text-foreground sm:flex",
        FOCUS_RING,
      )}
    >
      <AnimatePresence initial={false} mode="wait">
        <motion.span
          key={dark ? "sun" : "moon"}
          initial={{ y: 14, opacity: 0, rotate: -40 }}
          animate={{ y: 0, opacity: 1, rotate: 0 }}
          exit={{ y: -14, opacity: 0, rotate: 40 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="flex"
        >
          {dark ? <Sun className="h-4 w-4" aria-hidden /> : <Moon className="h-4 w-4" aria-hidden />}
        </motion.span>
      </AnimatePresence>
    </button>
  );
}

/** One dot colour per goal in the Apps menu (matches the goal gradients in styles.ts). */
const GOAL_DOT: Record<string, string> = {
  customers: "bg-[#D946EF]",
  business: "bg-[#8B5CF6]",
  content: "bg-[#C084FC]",
  helpers: "bg-[#6366F1]",
  learn: "bg-[#A78BFA]",
};

/**
 * Header of the modern pages: a thin announcement line, then a sticky bar that turns to frosted
 * glass once the page scrolls. Desktop has an Apps menu (one panel with every goal, studios and
 * "find by business") and an Earn menu; phones get a full-screen menu. Every link comes from
 * src/components/brand/nav.ts and src/data/goals.ts.
 */
export function ModernHeader({ section }: { section?: SectionId | null }) {
  const { user } = useAuth();
  const { total, isLoading } = useWallet();
  const { dark, toggle } = useModernTheme();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const current = section ?? sectionOf(pathname);
  const countLabel = useAppCountLabel();
  const { data: catalog = [] } = useToolsCatalog();
  const studios = useMemo(() => catalog.filter((t) => t.is_live && STUDIO_IDS.has(t.id)).length, [catalog]);
  const ios = isIosApp();
  const menuSurface = cn("ez-modern rounded-2xl border border-border bg-popover p-2 shadow-soft-xl", dark && "dark");

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Close the phone menu when the page changes, and keep the page behind it still while it is open.
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Hides the phone tab bar and the help button while the menu covers the page (src/index.css).
    document.body.dataset.ezMenu = "open";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      delete document.body.dataset.ezMenu;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const signOut = async () => {
    await authService.signOut();
    navigate("/");
  };

  const navItem = (on: boolean) =>
    cn(
      "relative inline-flex h-9 items-center gap-1 whitespace-nowrap rounded-full px-3 text-[13.5px] font-medium transition-colors",
      FOCUS_RING,
      on ? "text-foreground" : "text-muted-foreground hover:text-foreground data-[state=open]:text-foreground",
    );
  const activeDot = <span aria-hidden className="absolute -bottom-0.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-ember" />;
  const label = (s: (typeof NAV_SECTIONS)[number]) => (
    <>
      <span className="xl:hidden">{s.short}</span>
      <span className="hidden xl:inline">{s.label}</span>
    </>
  );
  const panel =
    "absolute left-0 top-0 data-[motion^=from-]:animate-in data-[motion^=to-]:animate-out data-[motion^=from-]:fade-in data-[motion^=to-]:fade-out data-[motion=from-end]:slide-in-from-right-8 data-[motion=from-start]:slide-in-from-left-8 data-[motion=to-end]:slide-out-to-right-8 data-[motion=to-start]:slide-out-to-left-8";

  const sections = NAV_SECTIONS.filter((s) => s.id !== "home");

  return (
    <>
      <div className="relative z-50 border-b border-border/60 bg-background px-4 py-2 text-center text-[12.5px] text-muted-foreground">
        <span className="mr-2 inline-flex items-center rounded-full bg-ember/10 px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[hsl(var(--ember-ink))]">
          New
        </span>
        <span className="hidden sm:inline">
          {countLabel} business apps{studios > 0 ? ` · ${roundedLabel(studios)} studios` : ""} · websites and cards in minutes.{" "}
        </span>
        <Link to={user ? "/credits" : "/auth?mode=signup"} className={cn("font-semibold text-foreground underline-offset-4 hover:underline", FOCUS_RING)}>
          {user ? "Add credits" : "Start with 100 free credits"} →
        </Link>
      </div>

      <header
        className={cn(
          "sticky top-0 z-40 transition-[background-color,border-color,backdrop-filter] duration-300",
          scrolled || open ? "border-b border-border/70 bg-background/75 backdrop-blur-xl backdrop-saturate-150" : "border-b border-transparent bg-transparent",
        )}
      >
        <div className={cn(CONTAINER, "flex h-16 items-center justify-between gap-4")}>
          <Link to="/" aria-label="ezyourlife home" className={cn("shrink-0 rounded-xl", FOCUS_RING)}>
            <ModernLogo className="[&>span>span:last-child]:hidden sm:[&>span>span:last-child]:block" />
          </Link>

          <NavMenu.Root delayDuration={80} className="relative hidden lg:block" aria-label="Main">
            <NavMenu.List className="flex items-center gap-0.5">
              <NavMenu.Item>
                <NavMenu.Trigger className={navItem(current === "apps")} aria-current={current === "apps" ? "page" : undefined}>
                  <span className="xl:hidden">Apps</span>
                  <span className="hidden xl:inline">Business apps</span>
                  <ChevronDown className="h-3.5 w-3.5 transition-transform duration-200 [[data-state=open]>&]:rotate-180" aria-hidden />
                  {current === "apps" && activeDot}
                </NavMenu.Trigger>
                <NavMenu.Content className={cn(panel, "w-[680px] p-2")}>
                  <div className="grid grid-cols-[1.35fr_1fr] gap-2">
                    <ul className="grid gap-0.5">
                      {GOALS.filter((g) => g.id !== "more").map((g) => (
                        <li key={g.id}>
                          <NavMenu.Link asChild>
                            <Link to={`/ai-apps?goal=${g.id}`} className={cn("group/item flex items-start gap-3 rounded-xl p-3 transition hover:bg-secondary", FOCUS_RING)}>
                              <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", GOAL_DOT[g.id])} aria-hidden />
                              <span className="min-w-0">
                                <span className="block text-sm font-semibold text-foreground">{g.name}</span>
                                <span className="block text-[12.5px] leading-snug text-muted-foreground">{g.line}</span>
                              </span>
                            </Link>
                          </NavMenu.Link>
                        </li>
                      ))}
                    </ul>
                    <div className="flex flex-col gap-2">
                      <NavMenu.Link asChild>
                        <Link
                          to="/studios"
                          className={cn(
                            "ez-on-dark relative flex flex-1 flex-col justify-end overflow-hidden rounded-xl border border-white/10 bg-[#111111] p-4 text-white",
                            FOCUS_RING,
                          )}
                        >
                          <span aria-hidden className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-[radial-gradient(circle,hsl(var(--ember)/0.55),transparent_65%)]" />
                          <Sparkles className="relative mb-auto h-5 w-5 text-amber-300" aria-hidden />
                          <span className="relative mt-8 block font-display text-base font-semibold">Studios{studios > 0 ? ` · ${roundedLabel(studios)}` : ""}</span>
                          <span className="relative block text-[12.5px] leading-snug text-white/60">Big jobs finished step by step: a business plan, catalogue photos, a family book.</span>
                        </Link>
                      </NavMenu.Link>
                      <NavMenu.Link asChild>
                        <Link to="/explore" className={cn("flex items-center gap-3 rounded-xl border border-border p-3 transition hover:bg-secondary", FOCUS_RING)}>
                          <Compass className="h-4 w-4 text-muted-foreground" aria-hidden />
                          <span className="text-sm font-semibold">Find by business</span>
                        </Link>
                      </NavMenu.Link>
                      <NavMenu.Link asChild>
                        <Link to="/ai-apps" className={cn("flex items-center justify-between gap-3 rounded-xl bg-secondary p-3 text-sm font-semibold transition hover:bg-accent", FOCUS_RING)}>
                          <span className="flex items-center gap-3">
                            <LayoutGrid className="h-4 w-4 text-muted-foreground" aria-hidden />
                            All {countLabel} apps
                          </span>
                          <ArrowRight className="h-4 w-4" aria-hidden />
                        </Link>
                      </NavMenu.Link>
                    </div>
                  </div>
                </NavMenu.Content>
              </NavMenu.Item>

              {sections
                .filter((s) => s.id !== "apps")
                .map((s) => {
                  const on = current === s.id;
                  if (s.id === "earn") {
                    return (
                      <NavMenu.Item key={s.id}>
                        <NavMenu.Trigger className={navItem(on)} aria-current={on ? "page" : undefined}>
                          {label(s)}
                          <ChevronDown className="h-3.5 w-3.5 transition-transform duration-200 [[data-state=open]>&]:rotate-180" aria-hidden />
                          {on && activeDot}
                        </NavMenu.Trigger>
                        <NavMenu.Content className={cn(panel, "w-[360px] p-2")}>
                          <ul className="grid gap-0.5">
                            {EARN_LINKS.map((l) => (
                              <li key={l.to}>
                                <NavMenu.Link asChild>
                                  <Link to={l.to} className={cn("flex items-start gap-3 rounded-xl p-3 transition hover:bg-secondary", FOCUS_RING)}>
                                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-foreground">
                                      <l.Icon className="h-4 w-4" aria-hidden />
                                    </span>
                                    <span className="min-w-0">
                                      <span className="block text-sm font-semibold">{l.label}</span>
                                      <span className="block text-[12.5px] leading-snug text-muted-foreground">{l.line}</span>
                                    </span>
                                  </Link>
                                </NavMenu.Link>
                              </li>
                            ))}
                          </ul>
                        </NavMenu.Content>
                      </NavMenu.Item>
                    );
                  }
                  return (
                    <NavMenu.Item key={s.id}>
                      <NavMenu.Link asChild active={on}>
                        <NavLink to={s.to} aria-current={on ? "page" : undefined} className={navItem(on)}>
                          {label(s)}
                          {on && activeDot}
                        </NavLink>
                      </NavMenu.Link>
                    </NavMenu.Item>
                  );
                })}
            </NavMenu.List>

            <div className="absolute left-0 top-full flex w-[680px] justify-start">
              <NavMenu.Viewport
                className={cn(
                  "ez-modern relative mt-3 h-[var(--radix-navigation-menu-viewport-height)] w-[var(--radix-navigation-menu-viewport-width)] origin-top overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-soft-xl transition-[width,height] duration-300 data-[state=closed]:animate-out data-[state=open]:animate-in data-[state=closed]:fade-out data-[state=open]:fade-in data-[state=closed]:zoom-out-[0.97] data-[state=open]:zoom-in-[0.97]",
                  dark && "dark",
                )}
              />
            </div>
          </NavMenu.Root>

          <div className="flex items-center gap-2">
            <ThemeButton dark={dark} toggle={toggle} />
            {user ? (
              <>
                <Link
                  to="/credits"
                  aria-label={`Your credits: ${total}`}
                  className={cn(
                    "hidden h-9 items-center gap-2 rounded-full border border-border bg-card/60 px-3.5 text-xs font-semibold sm:inline-flex",
                    FOCUS_RING,
                  )}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgb(16_185_129/0.8)]" aria-hidden />
                  <span className="tabular-nums">{isLoading ? "—" : total.toLocaleString("en-IN")}</span>
                  <span className="text-muted-foreground">credits</span>
                </Link>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      aria-label="Your account"
                      className={cn("flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-[#A78BFA] to-[#7C3AED] text-sm font-bold text-white", FOCUS_RING)}
                    >
                      {(user.email || "U").charAt(0).toUpperCase()}
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className={cn(menuSurface, "w-64")}>
                    <div className="px-2 py-2">
                      <p className="truncate text-sm font-semibold">{user.email}</p>
                      <p className="text-xs text-muted-foreground">Your account</p>
                    </div>
                    <DropdownMenuSeparator />
                    {ACCOUNT_LINKS.filter((l) => !(l.webOnly && ios)).map((l) => (
                      <DropdownMenuItem key={l.to} asChild className="cursor-pointer rounded-lg">
                        <Link to={l.to}>
                          <l.Icon className="mr-2 h-4 w-4" /> {ios && l.iosLabel ? l.iosLabel : l.label}
                        </Link>
                      </DropdownMenuItem>
                    ))}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={signOut} className="cursor-pointer rounded-lg text-destructive focus:text-destructive">
                      <LogOut className="mr-2 h-4 w-4" /> Sign out
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            ) : (
              <>
                <Link to="/auth" className={cn("hidden h-9 items-center rounded-full px-3.5 text-[13.5px] font-medium text-muted-foreground transition hover:text-foreground sm:inline-flex", FOCUS_RING)}>
                  Sign in
                </Link>
                <Link to="/auth?mode=signup" className={cn(BTN_PRIMARY, "h-9 px-4 py-0 text-[13px]")}>
                  Start free
                </Link>
              </>
            )}

            <button
              type="button"
              onClick={() => setOpen((o) => !o)}
              aria-label={open ? "Close menu" : "Open menu"}
              aria-expanded={open}
              aria-controls="modern-site-menu"
              className={cn("flex h-9 w-9 items-center justify-center rounded-full border border-border lg:hidden", FOCUS_RING)}
            >
              {open ? <X className="h-4 w-4" aria-hidden /> : <Menu className="h-4 w-4" aria-hidden />}
            </button>
          </div>
        </div>

        <AnimatePresence>
          {open && (
            <motion.nav
              id="modern-site-menu"
              aria-label="Main"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="absolute inset-x-0 top-full z-40 h-[calc(100dvh-4rem)] overflow-y-auto border-t border-border bg-background px-4 pb-32 pt-4 lg:hidden"
            >
              <ul className="mx-auto grid max-w-xl gap-1">
                {NAV_SECTIONS.map((s, i) => {
                  const on = current === s.id;
                  return (
                    <motion.li key={s.id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.03 * i }}>
                      <Link
                        to={s.to}
                        aria-current={on ? "page" : undefined}
                        className={cn(
                          "flex items-center justify-between rounded-2xl px-4 py-3.5 font-display text-xl font-semibold tracking-[-0.02em] transition",
                          FOCUS_RING,
                          on ? "bg-secondary text-foreground" : "text-foreground/85 hover:bg-secondary",
                        )}
                      >
                        <span className="flex items-center gap-3">
                          {on && <span className="h-1.5 w-1.5 rounded-full bg-ember" aria-hidden />}
                          {s.label}
                        </span>
                        <ArrowRight className="h-4 w-4 text-muted-foreground" aria-hidden />
                      </Link>
                      {s.id === "earn" && (
                        <div className="mb-2 ml-4 grid gap-1 border-l border-border pl-4">
                          {EARN_LINKS.map((l) => (
                            <Link key={l.to} to={l.to} className={cn("flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-muted-foreground transition hover:text-foreground", FOCUS_RING)}>
                              <l.Icon className="h-4 w-4" aria-hidden />
                              {l.label}
                            </Link>
                          ))}
                        </div>
                      )}
                    </motion.li>
                  );
                })}
                <li>
                  <Link to="/explore" className={cn("flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium text-muted-foreground transition hover:bg-secondary hover:text-foreground", FOCUS_RING)}>
                    <Compass className="h-4 w-4" aria-hidden />
                    Find apps by business
                  </Link>
                </li>
              </ul>
              <div className="mx-auto mt-6 grid max-w-xl gap-2 border-t border-border pt-6">
                <button
                  type="button"
                  onClick={toggle}
                  className={cn("flex h-12 items-center justify-between rounded-2xl bg-secondary px-4 text-sm font-semibold", FOCUS_RING)}
                >
                  <span className="flex items-center gap-3">
                    {dark ? <Sun className="h-4 w-4" aria-hidden /> : <Moon className="h-4 w-4" aria-hidden />}
                    {dark ? "Light mode" : "Dark mode"}
                  </span>
                  <span className={cn("relative h-6 w-10 rounded-full transition", dark ? "bg-ember" : "bg-border")} aria-hidden>
                    <span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all", dark ? "left-[18px]" : "left-0.5")} />
                  </span>
                </button>
                {!user && (
                  <>
                    <Link to="/auth?mode=signup" className={cn(BTN_PRIMARY, "h-12 text-base")}>
                      Start free — 100 credits
                    </Link>
                    <Link to="/auth" className={cn("flex h-12 items-center justify-center rounded-full border border-border text-base font-semibold", FOCUS_RING)}>
                      Sign in
                    </Link>
                  </>
                )}
              </div>
            </motion.nav>
          )}
        </AnimatePresence>
      </header>
    </>
  );
}
