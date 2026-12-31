import { ArrowDown, ShieldCheck } from "lucide-react";
import { AppIcon } from "@/components/store/AppIcon";
import { HeroShowcaseCarousel } from "@/components/store/HeroShowcaseCarousel";
import { MetricsStrip } from "@/components/modern/MetricsStrip";
import { BTN_PRIMARY } from "@/components/modern/styles";
import { useModernTheme } from "@/components/modern/theme";
import { useAuth } from "@/contexts/AuthContext";
import { useToolPricing } from "@/hooks/useToolPricing";
import { OUTPUT_FORMAT } from "@/data/outputFormat";
import { appKindOf } from "@/data/appKind";
import type { HeroShot } from "@/data/heroShots";
import { formatSummary } from "@/apps/output/choice";
import { USAGE_GATED } from "@/apps/prices";
import { cn } from "@/lib/utils";

/**
 * The hero of an app's own page (/tool/<id>): what it is on the left, the tall preview on the right, the app itself
 * below. It belongs to the page, not to the app, so full screen shows only the app and the paid-session lock
 * (UsageGate) still covers just the app. While it shows, the app's own title block (`data-app-title`) is hidden
 * by the rule in index.css, so the name is not said twice.
 */
export function ToolHero({
  toolId,
  name,
  intro,
  category,
  typeLabel,
  shots,
  heading,
  onStart,
}: {
  toolId: string;
  name: string;
  intro: string;
  category: string;
  typeLabel: string;
  shots: HeroShot[];
  /** Whether the name is the page's <h1> (false when the app below draws its own). */
  heading: boolean;
  onStart: () => void;
}) {
  const { dark } = useModernTheme();
  const { user } = useAuth();
  const { creditCost } = useToolPricing(toolId);
  const Title = heading ? "h1" : "p";
  return (
    <div className={cn("ez-modern", dark && "dark")}>
      <section aria-label={`What ${name} does`} className="bg-[#FAF7F2] text-foreground dark:bg-[#0D0D0F]">
        <div className="mx-auto grid w-full max-w-7xl gap-10 px-4 pb-10 pt-6 sm:px-6 lg:grid-cols-12 lg:items-center lg:gap-12 lg:px-8 lg:pb-12">
          <div className="min-w-0 space-y-5 lg:col-span-7">
            <div className="flex items-center gap-4">
              <AppIcon toolId={toolId} category={category} name={name} size="lg" className="border-zinc-200 shadow-soft-sm dark:border-zinc-800" />
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="inline-flex items-center whitespace-nowrap rounded-full bg-ember px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-950">{typeLabel}</span>
                <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">{category}</span>
              </div>
            </div>
            <Title className="font-display text-[2rem] font-extrabold leading-[1.08] text-balance sm:text-5xl xl:text-[3.4rem]">{name}</Title>
            {intro && <p className="max-w-xl text-lg leading-relaxed text-zinc-600 dark:text-zinc-400">{intro}</p>}
            <MetricsStrip
              className="max-w-lg"
              cells={[
                { value: creditCost > 0 ? `${creditCost} credit${creditCost === 1 ? "" : "s"}` : "Free", label: creditCost > 0 ? "Pay per use" : "No cost" },
                { value: formatSummary(toolId) ?? OUTPUT_FORMAT[appKindOf(toolId, category)], label: "Format" },
                user ? { value: "In browser", label: "Nothing to install" } : { value: "100 Free", label: "Starter credits", accent: true },
              ]}
            />
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3 pt-1">
              <button type="button" onClick={onStart} className={cn(BTN_PRIMARY, "h-12 px-6 text-base")}>
                Start now <ArrowDown className="h-5 w-5" aria-hidden />
              </button>
              {/* Apps charged as you start using them (UsageGate) say so themselves, just below. */}
              {creditCost > 0 && !USAGE_GATED.has(toolId) && (
                <span className="flex items-center gap-1.5 text-sm text-zinc-600 dark:text-zinc-400">
                  <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden /> Credits only when it works
                </span>
              )}
            </div>
          </div>
          <div className="min-w-0 lg:col-span-5">
            <HeroShowcaseCarousel key={toolId} shots={shots} name={name} />
          </div>
        </div>
      </section>
    </div>
  );
}
