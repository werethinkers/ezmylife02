import { createContext, useContext, type ReactNode } from "react";
import { ModernPage } from "./ModernPage";

/**
 * Pages that were built in the old block look (admin screens, account pages, legal pages) are drawn
 * inside the modern look without touching each file: this puts the modern header and footer around
 * them, hides the page's own old Navbar and SEOFooter (they check `useInLegacyShell`), and the
 * `.ez-legacy` rules in src/index.css re-colour the block-look utility classes (ink outlines,
 * yellow/pink fills, hard shadows) to the purple-and-black palette.
 */
const Ctx = createContext(false);
export const useInLegacyShell = () => useContext(Ctx);

export function LegacyShell({ children }: { children: ReactNode }) {
  return (
    <Ctx.Provider value={true}>
      <ModernPage className="ez-legacy">{children}</ModernPage>
    </Ctx.Provider>
  );
}
