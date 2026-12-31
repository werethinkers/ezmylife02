import { Suspense, createContext, lazy, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";

/*
 * ⌘K / Ctrl+K search over apps, studios, designs and pages. The search box itself loads the first time it is opened,
 * so it adds nothing to the first page view.
 */

const CommandPanel = lazy(() => import("./CommandPanel"));

const Ctx = createContext<{ openSearch: () => void }>({ openSearch: () => {} });
export const useCommandSearch = () => useContext(Ctx);

// Pages with a life of their own: customers' published pages, guest forms, shared decks and the sign-in popup.
const NOT_HERE = /^\/(p|b|e|pitch|rv|meetnudge|oauth|card)(\/|$)/;

export function CommandSearchProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [used, setUsed] = useState(false);
  const openSearch = useCallback(() => {
    setUsed(true);
    setOpen(true);
  }, []);

  useEffect(() => {
    if (NOT_HERE.test(pathname)) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== "k") return;
      e.preventDefault();
      openSearch();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [pathname, openSearch]);

  useEffect(() => setOpen(false), [pathname]);

  const value = useMemo(() => ({ openSearch }), [openSearch]);
  return (
    <Ctx.Provider value={value}>
      {children}
      {used && (
        <Suspense fallback={null}>
          <CommandPanel open={open} onOpenChange={setOpen} />
        </Suspense>
      )}
    </Ctx.Provider>
  );
}
