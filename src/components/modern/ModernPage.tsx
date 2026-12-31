import type { ReactNode } from "react";
import type { SectionId } from "@/components/brand/nav";
import { cn } from "@/lib/utils";
import { ModernHeader } from "./ModernHeader";
import { ModernFooter } from "./ModernFooter";
import { useModernTheme, usePageTint } from "./theme";
import { Aurora } from "./motion/Aurora";

/**
 * A page of the site: the floating header, the content and the footer over the dotted page with its aurora
 * (tokens in src/index.css, surfaces in src/editorial.css), light or dark as the visitor chose. While it is on screen it also tints
 * the browser bar and the page behind the scroll edge to match, and puts them back when it leaves.
 * A new modern page also needs its path in MODERN_PATHS (./theme.ts) so the phone tab bar matches.
 * `chrome={false}` drops the header and footer (a focused page like sign in/up draws its own).
 */
export function ModernPage({
  section,
  children,
  className,
  chrome = true,
  main = false,
}: {
  section?: SectionId | null;
  children: ReactNode;
  className?: string;
  chrome?: boolean;
  /** Wrap the page body in <main id="main-content"> (the skip link's target). Leave off when the page draws its own <main>. */
  main?: boolean;
}) {
  const { dark } = useModernTheme();

  usePageTint(dark);

  return (
    <div className={cn("ez-modern ez-page min-h-screen antialiased", dark && "dark", className)}>
      <Aurora />
      {chrome && <ModernHeader section={section} />}
      {main ? <main id="main-content">{children}</main> : children}
      {chrome && <ModernFooter />}
    </div>
  );
}
