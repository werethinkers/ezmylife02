import { useToolPricing } from "@/hooks/useToolPricing";
import { useWallet } from "@/hooks/useWallet";
import { useAuth } from "@/contexts/AuthContext";
import { Zap, AlertTriangle } from "lucide-react";
import { creditsShort, rupeesFor } from "@/components/modern/styles";
import { cn } from "@/lib/utils";

interface Props {
  toolId: string;
  className?: string;
  /** Compact pill (default) or descriptive sentence */
  variant?: "pill" | "sentence";
  /** Just "25 cr", for a narrow place. */
  short?: boolean;
}

const PILL = "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold";

export const CreditCostBadge = ({ toolId, className = "", variant = "pill", short }: Props) => {
  const { creditCost, isLoading } = useToolPricing(toolId);
  const { total } = useWallet();
  const { user } = useAuth();
  if (isLoading) return null;
  if (creditCost === 0) {
    return (
      <span className={cn(PILL, "bg-limePill text-black", className)}>
        Free
      </span>
    );
  }
  // Only a warning for someone who has a balance to compare with.
  const insufficient = !!user && total < creditCost;

  if (variant === "sentence") {
    return (
      <p className={`text-xs text-muted-foreground ${className}`}>
        <Zap className="inline h-3 w-3 mr-1 text-ink" />
        This will use <span className="font-medium text-foreground">{creditCost} credit{creditCost === 1 ? "" : "s"}</span>
        {insufficient && (
          <span className="ml-2 inline-flex items-center gap-1 font-semibold text-destructive">
            <AlertTriangle className="h-3 w-3" /> not enough — you have {total}
          </span>
        )}
      </p>
    );
  }
  return (
    <span
      className={cn(PILL, insufficient ? "bg-orangeCta/15 text-orange-800 dark:text-orange-300" : "bg-black/[0.07] dark:bg-white/10", className)}
      title={insufficient ? `You have ${total} credits; this needs ${creditCost}` : undefined}
    >
      {short ? creditsShort(creditCost) : `${creditCost} credit${creditCost === 1 ? "" : "s"} · ₹${rupeesFor(creditCost).toLocaleString("en-IN")}`}
    </span>
  );
};

export default CreditCostBadge;
