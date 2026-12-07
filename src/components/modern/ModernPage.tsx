import type { ReactNode } from "react";
import type { SectionId } from "@/components/brand/nav";
import { cn } from "@/lib/utils";
import { DotPattern } from "@/components/ui/fx/dot-pattern";
import { Navbar } from "@/components/Navbar";
import SEOFooter from "@/components/SEOFooter";

/**
 * Page wrapper for the new catalogue pages: brand Navbar, content, and SEOFooter.
 * Uses the EZ brand theme (cream bg, ink borders, Unbounded/Hind fonts, block shadows).
 * `chrome={false}` drops the header and footer for focused pages like sign in/up.
 */
export function ModernPage({
  section,
  children,
  className,
  chrome = true,
}: {
  section?: SectionId | null;
  children: ReactNode;
  className?: string;
  chrome?: boolean;
}) {
  return (
    <div className={cn("relative min-h-screen bg-background text-foreground antialiased", className)}>
      {/* 21st.dev Dot Pattern (Magic UI), fading out under the top of every page */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[560px] overflow-hidden">
        <DotPattern width={22} height={22} cr={1.1} className="fill-ink/15 [mask-image:radial-gradient(1000px_480px_at_50%_0%,white,transparent)]" />
      </div>
      {chrome && <Navbar section={section} />}
      <div className="relative">{children}</div>
      {chrome && <SEOFooter />}
    </div>
  );
}
