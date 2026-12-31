import { Suspense, createContext, lazy, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";

/*
 * Quick preview: "Quick preview" on any app card opens a drawer from the right with its picture, what it does, its
 * price and two buttons: the full listing (/promo/…) and the app itself. It closes by itself when the page changes.
 * The drawer's code loads on first use so it doesn't slow down the first page view.
 */

const QuickLookPanel = lazy(() => import("./QuickLookPanel"));

interface QuickLookCtx {
  openQuickLook: (toolId: string) => void;
}

const Ctx = createContext<QuickLookCtx>({ openQuickLook: () => {} });

export const useQuickLook = () => useContext(Ctx);

export function QuickLookProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const [toolId, setToolId] = useState<string | null>(null);
  const [used, setUsed] = useState(false);
  const openQuickLook = useCallback((id: string) => {
    setUsed(true);
    setToolId(id);
  }, []);
  useEffect(() => setToolId(null), [pathname]);
  const value = useMemo(() => ({ openQuickLook }), [openQuickLook]);
  return (
    <Ctx.Provider value={value}>
      {children}
      {used && (
        <Suspense fallback={null}>
          <QuickLookPanel toolId={toolId} onClose={() => setToolId(null)} />
        </Suspense>
      )}
    </Ctx.Provider>
  );
}
