import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { ShimmerLink } from "@/components/ui/fx/shimmer-button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useAuth } from "@/contexts/AuthContext";
import { authService } from "@/lib/supabase";
import { User, LogOut, Compass, ChevronDown } from "lucide-react";
import { isIosApp } from "@/lib/nativeApp";
import WalletBadge from "@/components/wallet/WalletBadge";
import { Logo } from "@/components/brand/Logo";
import { ACCOUNT_LINKS, EARN_LINKS, NAV_SECTIONS, sectionOf, type SectionId } from "@/components/brand/nav";
import { cn } from "@/lib/utils";

const SPRING = { type: "spring", stiffness: 420, damping: 34, mass: 0.8 } as const;

/**
 * Site header: a floating pill that stays at the top while you scroll, names every section in plain
 * words and highlights the one you are in with a pill that slides to whatever you point at. Pages
 * that belong to a section the URL can't tell (a website or card design page) pass `section`.
 *
 * Built from 21st.dev: "Floating Glassmorphic Navbar with Morphing Pill Indicator"
 * (https://21st.dev/@themeocean/components/floating-glassmorphic-navbar-with-morphing-pill-indicator)
 * and "Navbar 1" (https://21st.dev/@preetsuthar17/components/navbar-1), in our ink and cream.
 */
export const Navbar = ({ section }: { section?: SectionId | null }) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [earnOpen, setEarnOpen] = useState(false);
  const current = section ?? sectionOf(pathname);
  const [hovered, setHovered] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const reduceMotion = useReducedMotion() ?? false;
  const highlighted = hovered ?? current;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => setOpen(false), [pathname]);

  const handleSignOut = async () => {
    await authService.signOut();
    navigate("/");
  };

  return (
    <header className="sticky top-0 z-50 px-2 pt-2 sm:px-3 sm:pt-3">
      <motion.div
        initial={reduceMotion ? false : { y: -24, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 260, damping: 26, delay: 0.05 }}
        className={cn(
          "relative mx-auto flex h-14 max-w-7xl items-center gap-3 rounded-full border-2 border-ink px-2 pl-3 backdrop-blur-xl backdrop-saturate-150 transition-[background-color,box-shadow] duration-300 sm:h-16 sm:gap-4 sm:pl-4",
          scrolled ? "bg-card/90 shadow-block" : "bg-card/75 shadow-block-sm",
        )}
      >
        <span aria-hidden className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-pink to-transparent" />
        <Link to="/" className="shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="EZYOURLIFE home">
          <motion.span className="block" whileHover={reduceMotion ? undefined : { rotate: -4, scale: 1.03 }} transition={{ duration: 0.3 }}>
            <Logo compact />
          </motion.span>
        </Link>

        <nav aria-label="Main" className="ml-1 hidden items-center gap-0.5 lg:flex" onPointerLeave={() => setHovered(null)}>
          {NAV_SECTIONS.map((s) => {
            const on = current === s.id;
            const lit = highlighted === s.id;
            const pill = cn(
              "relative isolate inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1.5 text-[14px] xl:px-3 xl:text-[15px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              lit ? (on ? "text-cream" : "text-ink") : "text-ink/75",
            );
            const glide = lit && (
              <motion.span
                layoutId="nav-pill"
                aria-hidden
                transition={reduceMotion ? { duration: 0 } : SPRING}
                className={cn("absolute inset-0 -z-10 rounded-full border-2 border-ink", on ? "bg-ink" : "bg-sun")}
              />
            );
            const hover = { onPointerEnter: (e: React.PointerEvent) => e.pointerType === "mouse" && setHovered(s.id), onFocus: () => setHovered(s.id), onBlur: () => setHovered(null) };
            // Short names until there is room for the full ones (8 sections fit a 1024 px screen this way).
            const name = (
              <>
                <span className="xl:hidden">{s.short}</span>
                <span className="hidden xl:inline">{s.label}</span>
              </>
            );
            if (s.id === "earn") {
              return (
                <DropdownMenu key={s.id}>
                  <DropdownMenuTrigger className={pill} aria-current={on ? "page" : undefined} {...hover}>
                    {glide}
                    {name}
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-80 rounded-2xl border-2 border-ink p-2 shadow-block">
                    {EARN_LINKS.map((l) => (
                      <DropdownMenuItem key={l.to} asChild className="cursor-pointer rounded-xl p-3 focus:bg-sand">
                        <Link to={l.to} className="flex items-start gap-3">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-2 border-ink text-ink" style={{ background: l.color }}>
                            <l.Icon className="h-4 w-4" aria-hidden />
                          </span>
                          <span className="min-w-0">
                            <span className="block text-[15px] font-bold">{l.label}</span>
                            <span className="block text-[13px] leading-snug text-muted-foreground">{l.line}</span>
                          </span>
                        </Link>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              );
            }
            return (
              <NavLink key={s.id} to={s.to} aria-current={on ? "page" : undefined} className={pill} {...hover}>
                {glide}
                {name}
              </NavLink>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          {user && <WalletBadge />}
          {user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="rounded-full border-2 border-ink shadow-[2px_2px_0_0_hsl(var(--ink))] transition-transform hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label="Your account"
                >
                  <Avatar className="h-9 w-9">
                    <AvatarFallback>{(user.email || "U").charAt(0).toUpperCase()}</AvatarFallback>
                  </Avatar>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <div className="px-2 py-2">
                  <p className="truncate text-sm font-bold">{user.email}</p>
                  <p className="text-xs text-muted-foreground">Your account</p>
                </div>
                <DropdownMenuSeparator />
                {ACCOUNT_LINKS.filter((l) => !(l.webOnly && isIosApp())).map((l) => (
                  <DropdownMenuItem key={l.to} asChild>
                    <Link to={l.to} className="cursor-pointer"><l.Icon className="mr-2 h-4 w-4" /> {isIosApp() && l.iosLabel ? l.iosLabel : l.label}</Link>
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleSignOut} className="cursor-pointer text-destructive focus:text-destructive">
                  <LogOut className="mr-2 h-4 w-4" /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <>
              <Link to="/auth" className="hidden rounded-full px-3 py-2 text-sm font-semibold text-ink transition-colors hover:bg-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:inline-flex">
                Sign in
              </Link>
              <ShimmerLink to="/auth?mode=signup" className="h-10 px-4 py-0 text-sm">
                Sign up free
              </ShimmerLink>
            </>
          )}

          <button
            type="button"
            className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-card text-ink transition-colors hover:bg-sun focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="site-menu"
            onClick={() => setOpen((o) => !o)}
          >
            <span aria-hidden className="relative block h-3.5 w-5">
              <span className={cn("absolute left-0 block h-0.5 w-5 rounded-full bg-current transition-all duration-300 motion-reduce:transition-none", open ? "top-1.5 rotate-45" : "top-0")} />
              <span className={cn("absolute left-0 top-1.5 block h-0.5 w-5 rounded-full bg-current transition-all duration-200 motion-reduce:transition-none", open ? "scale-x-0 opacity-0" : "opacity-100")} />
              <span className={cn("absolute left-0 block h-0.5 w-5 rounded-full bg-current transition-all duration-300 motion-reduce:transition-none", open ? "top-1.5 -rotate-45" : "top-3")} />
            </span>
          </button>
        </div>
      </motion.div>

      <AnimatePresence>
      {open && (
        <motion.nav
          id="site-menu"
          aria-label="Main"
          initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.97 }}
          transition={reduceMotion ? { duration: 0.1 } : SPRING}
          style={{ transformOrigin: "top center" }}
          className="mx-auto mt-2 max-h-[calc(100vh-6rem)] max-w-7xl overflow-y-auto rounded-3xl border-2 border-ink bg-card/95 shadow-block backdrop-blur-xl lg:hidden"
        >
          <ul className="mx-auto grid max-w-7xl grid-cols-2 gap-2 px-4 py-4 sm:grid-cols-3">
            {NAV_SECTIONS.map((s) => {
              const on = current === s.id;
              if (s.id === "earn") {
                return (
                  <li key={s.id} className="col-span-2 sm:col-span-3">
                    <Collapsible open={earnOpen} onOpenChange={setEarnOpen} className="rounded-xl border-2 border-ink bg-sun shadow-[3px_3px_0_0_hsl(var(--ink))]">
                      <CollapsibleTrigger className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[15px] font-semibold">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 border-ink text-ink" style={{ background: s.color }}>
                          <s.Icon className="h-4 w-4" aria-hidden />
                        </span>
                        <span className="flex-1">{s.label}</span>
                        <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform", earnOpen && "rotate-180")} aria-hidden />
                      </CollapsibleTrigger>
                      <CollapsibleContent className="space-y-2 overflow-hidden border-t-2 border-ink px-2 pb-2 pt-2 data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down">
                        {EARN_LINKS.map((l) => (
                          <Link
                            key={l.to}
                            to={l.to}
                            onClick={() => setOpen(false)}
                            aria-current={pathname === l.to ? "page" : undefined}
                            className={cn(
                              "ml-8 flex items-center gap-2.5 rounded-lg border-2 border-ink px-3 py-2.5 text-[15px] font-semibold",
                              pathname === l.to ? "bg-ink text-cream" : "bg-card",
                            )}
                          >
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 border-ink text-ink" style={{ background: l.color }}>
                              <l.Icon className="h-4 w-4" aria-hidden />
                            </span>
                            {l.label}
                          </Link>
                        ))}
                      </CollapsibleContent>
                    </Collapsible>
                  </li>
                );
              }
              return (
                <li key={s.id}>
                  <Link
                    to={s.to}
                    onClick={() => setOpen(false)}
                    aria-current={on ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-2.5 rounded-xl border-2 border-ink px-3 py-2.5 text-[15px] font-semibold shadow-[3px_3px_0_0_hsl(var(--ink))]",
                      on ? "bg-ink text-cream" : "bg-card",
                    )}
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 border-ink text-ink" style={{ background: s.color }}>
                      <s.Icon className="h-4 w-4" aria-hidden />
                    </span>
                    {s.label}
                  </Link>
                </li>
              );
            })}
            <li>
              <Link
                to="/explore"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 rounded-xl border-2 border-ink bg-card px-3 py-2.5 text-[15px] font-semibold shadow-[3px_3px_0_0_hsl(var(--ink))]"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 border-ink bg-lime text-ink">
                  <Compass className="h-4 w-4" aria-hidden />
                </span>
                Find by business
              </Link>
            </li>
            {!user && (
              <li className="sm:hidden">
                <Link
                  to="/auth"
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl border-2 border-ink bg-card px-3 py-2.5 text-[15px] font-semibold shadow-[3px_3px_0_0_hsl(var(--ink))]"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 border-ink bg-card text-ink">
                    <User className="h-4 w-4" aria-hidden />
                  </span>
                  Sign in
                </Link>
              </li>
            )}
          </ul>
        </motion.nav>
      )}
      </AnimatePresence>
    </header>
  );
};
