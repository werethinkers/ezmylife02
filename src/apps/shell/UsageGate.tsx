import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Loader2, Lock } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useToolPricing } from "@/hooks/useToolPricing";
import { runWithCredits } from "@/lib/credits";
import { emitCreditPrompt } from "@/lib/creditPrompt";

/*
 * Charges browser-only apps (resize, crop, calculators, planners…) their price — minimum
 * 1 credit — once per use. A "use" starts the first time you add a file or type something,
 * and lasts 30 minutes in that app, so working on several images in one sitting costs one
 * charge. Without enough credits the app is locked behind a top-up prompt.
 */

const USE_WINDOW_MS = 30 * 60 * 1000;
// Per signed-in person, so someone else signing in on the same tab doesn't inherit the paid window.
const key = (id: string, uid: string | undefined) => `ez.use.${uid ?? "anon"}.${id}`;
const stillPaid = (id: string, uid: string | undefined) => {
  if (!uid) return false;
  try {
    return Date.now() - Number(sessionStorage.getItem(key(id, uid)) || 0) < USE_WINDOW_MS;
  } catch {
    return false;
  }
};

/** Whether a file matches an <input accept="…"> list (".pdf", "image/*", "application/pdf"). Empty accepts anything. */
const fileMatches = (f: File, accept: string) => {
  const rules = accept.split(",").map((r) => r.trim().toLowerCase()).filter(Boolean);
  if (!rules.length) return true;
  const name = f.name.toLowerCase(), type = (f.type || "").toLowerCase();
  return rules.some((r) => (r.startsWith(".") ? name.endsWith(r) : r.endsWith("/*") ? type.startsWith(r.slice(0, -1)) : type === r));
};

/**
 * Whether an event inside the app is real use, worth starting a paid session for. Files the app
 * will reject (a .docx dropped on JPG to PDF) and clearing a box are not: "failed runs are free".
 */
function isRealUse(e: React.SyntheticEvent<HTMLDivElement>): boolean {
  const t = e.target as HTMLElement;
  if (e.type === "drop") {
    const files = Array.from((e.nativeEvent as DragEvent).dataTransfer?.files ?? []);
    if (!files.length) return false;
    const accept = e.currentTarget.querySelector<HTMLInputElement>("input[type=file]")?.accept ?? "";
    return files.some((f) => fileMatches(f, accept));
  }
  if (t instanceof HTMLInputElement && t.type === "file") {
    const files = Array.from(t.files ?? []);
    return files.some((f) => fileMatches(f, t.accept));
  }
  if ((t instanceof HTMLInputElement && !["checkbox", "radio", "range", "color"].includes(t.type)) || t instanceof HTMLTextAreaElement) {
    return t.value.trim() !== "";
  }
  return true;
}

export function UsageGate({ toolId, children }: { toolId: string; children: ReactNode }) {
  const { user } = useAuth();
  const { creditCost } = useToolPricing(toolId);
  const [state, setState] = useState<"idle" | "charging" | "paid" | "blocked">(() => (stillPaid(toolId, user?.id) ? "paid" : "idle"));
  const [reason, setReason] = useState<"login" | "credits" | "error">("credits");
  const busy = useRef(false);

  useEffect(() => setState(stillPaid(toolId, user?.id) ? "paid" : "idle"), [toolId, user?.id]);

  const charge = useCallback(async () => {
    if (busy.current) return;
    if (stillPaid(toolId, user?.id)) return setState("paid");
    if (!user) {
      setReason("login");
      setState("blocked");
      emitCreditPrompt({ kind: "login" });
      return;
    }
    busy.current = true;
    setState("charging");
    try {
      const { charged } = await runWithCredits(toolId, async () => undefined, {
        onInsufficient: (required, balance) => emitCreditPrompt({ kind: "buy", required, balance }),
      });
      try {
        sessionStorage.setItem(key(toolId, user?.id), String(Date.now()));
      } catch {
        /* ignore */
      }
      emitCreditPrompt({ kind: "charged" });
      if (charged > 0) toast.success(`${charged} credit${charged === 1 ? "" : "s"} used — use this app freely for the next 30 minutes`);
      setState("paid");
    } catch (e) {
      setReason(e instanceof Error && e.message === "insufficient_credits" ? "credits" : "error");
      setState("blocked");
    } finally {
      busy.current = false;
    }
  }, [toolId, user]);

  const onWork = (e: React.SyntheticEvent<HTMLDivElement>) => {
    if (state === "idle" && isRealUse(e)) void charge();
  };

  return (
    <div className="relative" onChangeCapture={onWork} onInputCapture={onWork} onDropCapture={onWork}>
      {children}
      {(state === "blocked" || state === "charging") && (
        <div className="absolute inset-0 z-30 flex items-start justify-center bg-background/80 p-6 pt-24 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border-2 border-ink bg-card p-5 text-center shadow-xl">
            {state === "charging" ? (
              <p className="flex items-center justify-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" /> Starting your session…</p>
            ) : (
              <>
                <Lock className="mx-auto h-6 w-6 text-primary" />
                <p className="mt-2 font-semibold">
                  {reason === "login" ? "Sign in to use this app" : reason === "credits" ? `This app uses ${creditCost} credit${creditCost === 1 ? "" : "s"} per use` : "Couldn't start the app"}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {reason === "login" ? "It's free to sign up and you get 100 free credits." : reason === "credits" ? "Top up to continue — one charge covers 30 minutes of use." : "Please try again."}
                </p>
                <div className="mt-4 flex justify-center gap-2">
                  {reason === "login" ? (
                    <Button onClick={() => emitCreditPrompt({ kind: "login" })}>Sign in</Button>
                  ) : (
                    <Button onClick={() => void charge()}>Try again</Button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
