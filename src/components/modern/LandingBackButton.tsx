import { ArrowLeft } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { NAV_SECTIONS } from "@/components/brand/nav";
import { cn } from "@/lib/utils";
import { hubIn, samePage } from "./hubs";
import { FOCUS_RING } from "./styles";

/**
 * The Back button over the hero of every landing page. It always goes up, to the section the page belongs to, and never
 * through the browser's history: an app's own Back button leads to its landing page, so going "back" from there would
 * open the app again. Someone who came from a searched or filtered list returns to that list (./hubs.ts).
 */
export function LandingBackButton({
  hub = "/",
  className,
}: {
  /** The section the page belongs to: "/ai-apps", "/studios", "/websites" or "/cards". */
  hub?: string;
  className?: string;
}) {
  const navigate = useNavigate();
  const to = hubIn(useLocation().state) ?? hub;
  const section = NAV_SECTIONS.find((s) => samePage(s.to, to))?.label;
  const text = section ? `Back to ${section}` : "Back";

  return (
    <button
      type="button"
      onClick={() => navigate(to)}
      // Holds the words on the button, so people who use their voice can say what they see.
      aria-label={`Go ${text.charAt(0).toLowerCase()}${text.slice(1)}`}
      className={cn(
        "flex min-h-[44px] w-fit items-center gap-1.5 whitespace-nowrap rounded-full border border-black/15 bg-white px-3.5 font-sans text-sm font-semibold text-[#111111] transition-colors",
        "hover:border-black/30 hover:bg-[#F3F1EC] sm:min-h-[36px] dark:border-white/15 dark:bg-surfaceDark dark:text-white dark:hover:border-white/30 dark:hover:bg-[#2A2A27]",
        FOCUS_RING,
        className,
      )}
    >
      <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden /> {text}
    </button>
  );
}
