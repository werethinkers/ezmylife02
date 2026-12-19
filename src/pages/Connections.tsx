import { ModernPage } from "@/components/modern/ModernPage";
import { BTN_PRIMARY, BTN_OUTLINE } from "@/components/modern/styles";
import { ConnectorMark } from "@/connectors/ui/ConnectorMark";
import { useConnectFlow } from "@/connectors/ui/useConnectFlow";
import { useConnectors } from "@/connectors/useConnectors";
import { GROUPS } from "@/connectors/catalog";
import { cn } from "@/lib/utils";

/**
 * /connections — where a person sees every app Ezyourlife can sign in to (Google suite, Social,
 * Files & notes, Business), and connects or disconnects each one. Linked from SendTo.tsx's footer.
 * See docs/connectors.md for the auth patterns (google / pkce / server / link).
 */
export default function Connections() {
  const { list, loading, refresh } = useConnectors();
  const { connect, disconnect, busy } = useConnectFlow(refresh);

  return (
    <ModernPage section={null} main>
      <div className="mx-auto max-w-3xl px-4 py-12 sm:py-16">
        <h1 className="text-2xl font-semibold text-foreground sm:text-3xl">Connected apps</h1>
        <p className="mt-2 max-w-xl text-sm text-muted-foreground">
          Sign in once here, and every Ezyourlife app, website and card can bring in your photos and
          files, or send what you make straight to these apps.
        </p>

        <div className="mt-10 space-y-10">
          {GROUPS.map((g) => {
            const items = list.filter((c) => c.group === g.id);
            if (!items.length) return null;
            return (
              <section key={g.id}>
                <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{g.label}</h2>
                <p className="mt-1 text-xs text-muted-foreground/80">{g.blurb}</p>
                <div className="mt-4 divide-y divide-border rounded-2xl border border-border bg-card/40">
                  {items.map((c) => (
                    <div key={c.id} className="flex items-center gap-3 px-4 py-3">
                      <ConnectorMark id={c.id} size={36} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium text-foreground">{c.name}</div>
                        <div className="truncate text-xs text-muted-foreground">
                          {c.state === "connected" ? (c.account ?? "Connected") : c.state === "soon" ? "Switching on soon" : c.blurb}
                        </div>
                      </div>
                      {c.state === "soon" ? (
                        <span className="shrink-0 rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">Soon</span>
                      ) : c.state === "connected" ? (
                        <button
                          type="button"
                          disabled={busy === c.id}
                          onClick={() => disconnect(c.id)}
                          className={cn(BTN_OUTLINE, "shrink-0 disabled:opacity-50")}
                        >
                          {busy === c.id ? "…" : "Disconnect"}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busy === c.id}
                          onClick={() => connect(c.id)}
                          className={cn(BTN_PRIMARY, "shrink-0 disabled:opacity-50")}
                        >
                          {busy === c.id ? "…" : "Connect"}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
          {loading && <p className="text-sm text-muted-foreground">Loading…</p>}
        </div>
      </div>
    </ModernPage>
  );
}
