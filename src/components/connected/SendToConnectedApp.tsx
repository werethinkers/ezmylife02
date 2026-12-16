import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Check, Loader2, Plug, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import {
  callAppTool, ConnectedAppError, listConnections, planAppStep, resultText, useAppNames,
  type Connection, type ToolPlan,
} from "@/lib/connectedApps";
import { HScroll } from "@/furniture/ui";
import { cn } from "@/lib/utils";

const argLine = (v: unknown) => {
  const s = typeof v === "string" ? v : JSON.stringify(v);
  return s.length > 140 ? `${s.slice(0, 140)}…` : s;
};

/**
 * "Send to my apps": takes a result (or any workflow data) to one of the person's connected apps.
 * The person says what to do in words, Ezyourlife works out the one step, shows it, and runs it
 * only when they say yes. Used by app results and workflow steps alike.
 */
export function SendToConnectedApp({
  content,
  sourceName,
  defaultRequest,
  defaultApp,
  trigger,
}: {
  /** The data the step works with: a result's text, or a workflow's fields. */
  content: string | Record<string, unknown>;
  /** Where the data came from, e.g. the app's name. */
  sourceName: string;
  /** What the step should do, e.g. "Add this invoice as a row in my Sales sheet". */
  defaultRequest?: string;
  /** Connected app to pick first (its slug). */
  defaultApp?: string;
  trigger?: ReactNode;
}) {
  const { user } = useAuth();
  const names = useAppNames();
  const [open, setOpen] = useState(false);
  const [conns, setConns] = useState<Connection[] | null>(null);
  const [slug, setSlug] = useState<string | null>(null);
  const [request, setRequest] = useState(defaultRequest ?? `Save this ${sourceName} result`);
  const [plan, setPlan] = useState<ToolPlan | null>(null);
  const [busy, setBusy] = useState<"plan" | "run" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !user) return;
    setConns(null);
    listConnections()
      .then((c) => {
        const ready = c.filter((x) => x.status === "connected");
        setConns(ready);
        setSlug((s) => s ?? (ready.find((x) => x.slug === defaultApp) ?? ready[0])?.slug ?? null);
      })
      .catch((e) => setError(e.message));
  }, [open, user, defaultApp]);

  const reset = () => {
    setPlan(null);
    setDone(null);
    setError(null);
  };

  const work = async () => {
    if (!slug) return;
    reset();
    setBusy("plan");
    try {
      const r = await planAppStep(slug, request, { source: sourceName, data: content });
      if (!r.plan) setError(r.reason ?? "That app can't do this.");
      else setPlan(r.plan);
    } catch (e) {
      setError(e instanceof ConnectedAppError && e.code === "reconnect" ? `${e.message} Open Connected apps to do it.` : (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const run = async () => {
    if (!slug || !plan) return;
    setBusy("run");
    setError(null);
    try {
      const res = await callAppTool(slug, plan.tool, plan.arguments);
      if (res.isError) setError(resultText(res) || "The app said no.");
      else setDone(resultText(res) || "Done.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const appName = slug ? names.get(slug) ?? slug : "";

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) reset(); }}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button size="sm" variant="ghost" className="min-h-[44px] min-w-[44px] gap-1.5" title="Send to one of your connected apps">
            <Plug className="h-3.5 w-3.5" />
            <span>Send to my apps</span>
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Send to one of your apps</DialogTitle>
          <DialogDescription>Say what you'd like done. You'll see the exact step before anything happens.</DialogDescription>
        </DialogHeader>

        {!user ? (
          <p className="text-sm">
            <Link to="/auth" className="font-semibold underline">Sign in</Link> to use your connected apps.
          </p>
        ) : conns === null && !error ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading your apps…</p>
        ) : conns && conns.length === 0 ? (
          <p className="text-sm">
            You haven't connected any apps yet. <Link to="/connected-apps" className="font-semibold underline">Connect one</Link>, like Notion, Canva or Shopify.
          </p>
        ) : (
          <div className="space-y-4">
            <HScroll>
              {(conns ?? []).map((c) => (
                <button
                  key={c.slug}
                  type="button"
                  onClick={() => { setSlug(c.slug); reset(); }}
                  aria-pressed={slug === c.slug}
                  className={cn(
                    "shrink-0 whitespace-nowrap rounded-full border-2 px-3.5 py-1.5 text-sm font-semibold transition",
                    slug === c.slug ? "border-ink bg-sun" : "border-ink/20 bg-card hover:border-ink/50",
                  )}
                >
                  {names.get(c.slug) ?? c.slug}
                </button>
              ))}
            </HScroll>

            <div>
              <label htmlFor="send-request" className="mb-1.5 block text-sm font-semibold">What should {appName || "it"} do?</label>
              <Textarea id="send-request" value={request} onChange={(e) => { setRequest(e.target.value); reset(); }} rows={2} />
            </div>

            {!plan && !done && (
              <Button onClick={work} disabled={!slug || !request.trim() || busy !== null} className="w-full gap-2">
                {busy === "plan" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
                Show me the step
              </Button>
            )}

            {plan && !done && (
              <div className="space-y-3 rounded-xl border-2 border-ink/15 bg-sand/40 p-3">
                <p className="text-sm font-semibold">{plan.summary || `Run “${plan.tool}” in ${appName}.`}</p>
                <div className="no-scrollbar overflow-x-auto">
                  <ul className="space-y-1 text-xs">
                    <li className="whitespace-nowrap"><span className="text-muted-foreground">Action:</span> {plan.tool}</li>
                    {Object.entries(plan.arguments).map(([k, v]) => (
                      <li key={k} className="whitespace-nowrap"><span className="text-muted-foreground">{k}:</span> {argLine(v)}</li>
                    ))}
                  </ul>
                </div>
                {plan.missing.length > 0 && (
                  <p className="flex items-start gap-1.5 text-xs text-amber-700">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    Not filled in: {plan.missing.join(", ")}. Add it to your request and try again.
                  </p>
                )}
                {plan.destructive && (
                  <p className="flex items-start gap-1.5 text-xs font-semibold text-red-700">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> This changes or removes something in {appName} and may not be undoable.
                  </p>
                )}
                <div className="flex gap-2">
                  <Button onClick={run} disabled={busy !== null} variant={plan.destructive ? "destructive" : "default"} className="flex-1 gap-2">
                    {busy === "run" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                    {plan.readOnly ? `Look it up in ${appName}` : `Yes, do it in ${appName}`}
                  </Button>
                  <Button variant="outline" onClick={reset} disabled={busy !== null}>Change</Button>
                </div>
              </div>
            )}

            {done && (
              <div className="space-y-2 rounded-xl border-2 border-emerald-600/40 bg-emerald-50 p-3 dark:bg-emerald-950/30">
                <p className="flex items-center gap-1.5 text-sm font-semibold"><Check className="h-4 w-4" /> Done in {appName}</p>
                <pre className="max-h-48 overflow-auto whitespace-pre-wrap text-xs">{done.slice(0, 4000)}</pre>
              </div>
            )}
          </div>
        )}

        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      </DialogContent>
    </Dialog>
  );
}
