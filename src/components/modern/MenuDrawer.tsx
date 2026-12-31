import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronDown, ChevronRight, Search } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Logo } from "@/components/brand/Logo";
import { EARN_LINKS, NAV_SECTIONS, type SectionId } from "@/components/brand/nav";
import { cn } from "@/lib/utils";
import { useCommandSearch } from "./CommandSearch";
import { OverlayClose, OverlayTitle, SidePanel } from "./Overlay";
import { BTN_INK, FOCUS_RING } from "./styles";

const ITEM = cn("flex w-full items-center justify-between rounded-2xl px-3.5 py-2.5 text-left text-sm font-semibold transition hover:bg-black/[0.05] dark:hover:bg-white/10", FOCUS_RING);
const ON = "bg-black/[0.05] dark:bg-white/10";

/** The menu on phones and tablets: every section, "Earn with us" as a group that opens, and search. */
export function MenuDrawer({ open, onOpenChange, current }: { open: boolean; onOpenChange: (open: boolean) => void; current: SectionId | null }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const { openSearch } = useCommandSearch();
  const [earnOpen, setEarnOpen] = useState(current === "earn");
  const close = () => onOpenChange(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- closes on navigation only
  useEffect(close, [pathname]);

  const links = [
    ...NAV_SECTIONS.filter((s) => s.id !== "earn").map((s) => ({ to: s.to, label: s.label, on: current === s.id })),
    { to: "/explore", label: "Find by business", on: pathname === "/explore" },
    ...(user ? [] : [{ to: "/auth", label: "Sign in", on: false }]),
  ];

  return (
    <SidePanel open={open} onOpenChange={onOpenChange} className="w-80 max-w-[85vw] px-5">
      <div>
        <div className="flex items-center justify-between border-b border-black/[0.08] pb-4 dark:border-white/10">
          <OverlayTitle>
            <Logo className="h-9" />
          </OverlayTitle>
          <OverlayClose label="Close menu" />
        </div>
        <nav aria-label="Main">
          <ul className="mt-4 space-y-1">
            {links.map((l) => (
              <li key={l.to}>
                <Link to={l.to} onClick={close} aria-current={l.on ? "page" : undefined} className={cn(ITEM, l.on && ON)}>
                  {l.label} <ChevronRight className="h-4 w-4 opacity-40" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-4 border-t border-black/[0.08] pt-4 dark:border-white/10">
            <button type="button" aria-expanded={earnOpen} onClick={() => setEarnOpen((o) => !o)} className={cn(ITEM, "bg-black/[0.04] dark:bg-white/[0.06]")}>
              Earn with us
              <ChevronDown className={cn("h-4 w-4 transition-transform", earnOpen && "rotate-180")} aria-hidden />
            </button>
            {earnOpen && (
              <ul className="accordion-spring mt-1.5 space-y-1 pl-3">
                {EARN_LINKS.map((l) => (
                  <li key={l.to}>
                    <Link
                      to={l.to}
                      onClick={close}
                      aria-current={pathname === l.to ? "page" : undefined}
                      className={cn("block rounded-xl px-3 py-2 text-sm text-black/75 transition hover:bg-black/[0.04] dark:text-white/75 dark:hover:bg-white/10", FOCUS_RING, pathname === l.to && ON)}
                    >
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </nav>
      </div>
      <div className="mt-6 border-t border-black/[0.08] pt-4 dark:border-white/10">
        <button
          type="button"
          onClick={() => {
            close();
            openSearch();
          }}
          className={cn(BTN_INK, "w-full")}
        >
          <Search className="h-4 w-4" aria-hidden /> Search everything
        </button>
      </div>
    </SidePanel>
  );
}
