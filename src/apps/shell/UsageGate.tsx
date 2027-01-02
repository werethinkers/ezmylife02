import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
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
/** Apps whose AI actions are charged on top of the 30-minute use, so their price lines must say so (B7-19, Jan 1 2027). */
const AI_CHARGED_TOO = new Set(["rich-editor"]);
const credits = (n: number) => `${n} credit${n === 1 ? "" : "s"}`;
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

/**
 * Lets an app inside the gate say its current input only produces an error (FD Calculator with
 * -1 years). While that is so, typing does not start a paid use: "failed runs are free". The use
 * starts on the first edit that gives a real answer.
 */
const InvalidInputContext = createContext<((invalid: boolean) => void) | null>(null);

/**
 * Lets an app start its paid use itself, once it has a result worth paying for, instead of on the first file it is
 * given (batch 6, F118: PDF to Text started the paid session for a scanned PDF that gave no text at all).
 */
interface DeferredCharge {
  defer: (on: boolean) => void;
  /** Starts the paid use now (or finds it already paid); true when the app may show its result. */
  charge: () => Promise<boolean>;
}
const DeferredChargeContext = createContext<DeferredCharge | null>(null);

/** For an app that charges only on a real result: returns charge(), or null outside a gate (nothing to pay). */
export function useDeferredCharge(on: boolean): (() => Promise<boolean>) | null {
  const ctx = useContext(DeferredChargeContext);
  useLayoutEffect(() => {
    if (!on) return;
    ctx?.defer(true);
    return () => ctx?.defer(false);
  }, [ctx, on]);
  return on && ctx ? ctx.charge : null;
}

/** Call from an app with whether its current input is rejected (shows only an error). */
export function useReportInvalidInput(invalid: boolean) {
  const report = useContext(InvalidInputContext);
  useLayoutEffect(() => {
    report?.(invalid);
    return () => report?.(false);
  }, [report, invalid]);
}

export function UsageGate({ toolId, children }: { toolId: string; children: ReactNode }) {
  const { user } = useAuth();
  const { creditCost } = useToolPricing(toolId);
  const [state, setState] = useState<"idle" | "charging" | "paid" | "blocked">(() => (stillPaid(toolId, user?.id) ? "paid" : "idle"));
  const [reason, setReason] = useState<"login" | "credits" | "error">("credits");
  const busy = useRef(false);
  const invalid = useRef(false);
  const deferred = useRef(false);
  const reportInvalid = useCallback((v: boolean) => {
    invalid.current = v;
  }, []);

  useEffect(() => setState(stillPaid(toolId, user?.id) ? "paid" : "idle"), [toolId, user?.id]);

  const charge = useCallback(async (): Promise<boolean> => {
    if (busy.current) return false;
    if (stillPaid(toolId, user?.id)) {
      setState("paid");
      return true;
    }
    if (!user) {
      setReason("login");
      setState("blocked");
      emitCreditPrompt({ kind: "login" });
      return false;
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
      if (charged > 0) toast.success(`${credits(charged)} used — ${AI_CHARGED_TOO.has(toolId) ? `write freely for the next 30 minutes. Each AI action costs ${credits(creditCost)}` : "use this app freely for the next 30 minutes"}`);
      setState("paid");
      return true;
    } catch (e) {
      setReason(e instanceof Error && e.message === "insufficient_credits" ? "credits" : "error");
      setState("blocked");
      return false;
    } finally {
      busy.current = false;
    }
  }, [toolId, user, creditCost]);

  const onWork = (e: React.SyntheticEvent<HTMLDivElement>) => {
    if (state !== "idle" || deferred.current || !isRealUse(e)) return;
    // The app has not seen this edit yet (capture runs first). Wait for it to render, then charge
    // only if the new input gives an answer rather than an error.
    setTimeout(() => {
      if (!invalid.current) void charge();
    }, 0);
  };

  const chargeRef = useRef(charge);
  chargeRef.current = charge;
  const deferCtx = useMemo<DeferredCharge>(() => ({ defer: (on) => void (deferred.current = on), charge: () => chargeRef.current() }), []);

  return (
    <DeferredChargeContext.Provider value={deferCtx}>
    <InvalidInputContext.Provider value={reportInvalid}>
    <div className="relative" onChangeCapture={onWork} onInputCapture={onWork} onDropCapture={onWork}>
      {/* The price, before anything is added (retest B004, B037): the first sign of cost used to be the toast after it. */}
      {creditCost > 0 && state !== "paid" && (
        <p className="mx-auto mt-4 w-fit rounded-full border border-ink/20 bg-sand/70 px-3 py-1 text-center text-xs font-semibold text-ink/80">
          {AI_CHARGED_TOO.has(toolId)
            ? `${credits(creditCost)} to start, for 30 minutes of writing · each AI action costs ${credits(creditCost)} more`
            : `${credits(creditCost)} per use · charged when you start, then free for 30 minutes`}
        </p>
      )}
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
    </InvalidInputContext.Provider>
    </DeferredChargeContext.Provider>
  );
}
