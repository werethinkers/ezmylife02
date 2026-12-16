import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Check, Loader2, Plug, ShieldCheck, Unplug } from "lucide-react";
import { toast } from "sonner";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { PageSeo } from "@/components/seo/PageSeo";
import { ModernPage } from "@/components/modern/ModernPage";
import { BTN_OUTLINE, BTN_PRIMARY, CARD, CONTAINER } from "@/components/modern/styles";
import { SendToConnectedApp } from "@/components/connected/SendToConnectedApp";
import { MerlinBar, HScroll } from "@/furniture/ui";
import { useAuth } from "@/contexts/AuthContext";
import { seoFor } from "@/lib/seo/pages";
import { useAppCountLabel } from "@/lib/appCount";
import {
  AUTH_LABEL, CONNECTABLE, connectApp, disconnectApp, listActivity, listConnections, listDirectory, saveAppToken,
  type ActivityEvent, type Connection, type DirectoryApp,
} from "@/lib/connectedApps";
import { cn } from "@/lib/utils";

const PAGE = 60;
const RETURN_ERRORS: Record<string, string> = {
  denied: "You said no on the app's sign-in page, so nothing was connected.",
  expired: "That sign-in took too long. Please try again.",
  failed: "The app didn't finish the sign-in. Please try again.",
};
const EVENT_LABEL: Record<string, string> = {
  consent: "Agreed to connect", connected: "Connected", disconnected: "Disconnected", tool_call: "Used",
  connect_failed: "Couldn't connect", reconnect_needed: "Needs signing in again",
};

/** One app on one line: name, how it signs in, and the action. The line scrolls sideways on small screens. */
function AppRow({ app, conn, onChanged }: { app: DirectoryApp; conn?: Connection; onChanged: () => void }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [agree, setAgree] = useState(false);
  const [token, setToken] = useState("");
  const [needsToken, setNeedsToken] = useState(app.auth_kind === "token");
  const [busy, setBusy] = useState(false);
  const canConnect = CONNECTABLE.includes(app.auth_kind);

  const start = async () => {
    setBusy(true);
    try {
      if (needsToken) {
        await saveAppToken(app.slug, token.trim());
        toast.success(`${app.name} is connected.`);
        setOpen(false);
        onChanged();
        return;
      }
      const r = await connectApp(app.slug);
      if (r.url) {
        window.location.assign(r.url);
        return;
      }
      if (r.needs === "token") setNeedsToken(true);
      else if (r.connected) {
        toast.success(`${app.name} is connected.`);
        setOpen(false);
        onChanged();
      }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const disconnect = async () => {
    setBusy(true);
    try {
      await disconnectApp(app.slug);
      toast.success(`${app.name} is disconnected and its keys are deleted.`);
      onChanged();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="border-b border-border/60 last:border-0">
      <div className="no-scrollbar flex items-center gap-3 overflow-x-auto whitespace-nowrap py-2.5">
        <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-xs font-bold">
          {app.name.replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase()}
        </span>
        <span className="min-w-0 shrink-0 font-semibold">{app.name}</span>
        <span className="shrink-0 text-xs text-muted-foreground">
          {conn ? (conn.status === "connected" ? "Connected" : "Sign in again") : AUTH_LABEL[app.auth_kind]}
        </span>
        <span className="ml-auto flex shrink-0 items-center gap-2 pl-2">
          {conn ? (
            <>
              {conn.status === "connected" ? (
                <SendToConnectedApp
                  content=""
                  sourceName="Connected apps"
                  defaultApp={app.slug}
                  defaultRequest=""
                  trigger={<button type="button" className={cn(BTN_OUTLINE, "px-3 py-1.5 text-xs")}>Use it</button>}
                />
              ) : (
                <button type="button" onClick={() => setOpen(true)} className={cn(BTN_PRIMARY, "px-3 py-1.5 text-xs")}>Sign in again</button>
              )}
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <button type="button" disabled={busy} className={cn(BTN_OUTLINE, "gap-1 px-3 py-1.5 text-xs")} aria-label={`Disconnect ${app.name}`}>
                    <Unplug className="h-3.5 w-3.5" /> Disconnect
                  </button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Disconnect {app.name}?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Ezyourlife deletes its keys for your {app.name} account and asks {app.name} to cancel them. Nothing in your {app.name} account is changed.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Keep it</AlertDialogCancel>
                    <AlertDialogAction onClick={() => void disconnect()}>Disconnect</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </>
          ) : canConnect ? (
            user ? (
              <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className={cn(BTN_PRIMARY, "gap-1 px-3 py-1.5 text-xs")}>
                <Plug className="h-3.5 w-3.5" /> Connect
              </button>
            ) : (
              <Link to="/auth" className={cn(BTN_OUTLINE, "px-3 py-1.5 text-xs")}>Sign in to connect</Link>
            )
          ) : null}
        </span>
      </div>

      {open && (
        <div className="mb-3 space-y-3 rounded-xl bg-secondary/60 p-3 text-sm">
          <p className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Ezyourlife will connect to your {app.name} account and use it only when you ask, for example from an app's result or a workflow.
              You'll see each change before it happens. Your keys are stored encrypted, and you can disconnect at any time.
            </span>
          </p>
          {needsToken && (
            <div>
              <label htmlFor={`key-${app.slug}`} className="mb-1 block text-xs font-semibold">API key or access token from your {app.name} account</label>
              <Input id={`key-${app.slug}`} type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} />
            </div>
          )}
          <label className="flex items-center gap-2">
            <Checkbox checked={agree} onCheckedChange={(v) => setAgree(v === true)} />
            <span>I agree to connect my {app.name} account to Ezyourlife</span>
          </label>
          <div className="flex gap-2">
            <button type="button" onClick={() => void start()} disabled={!agree || busy || (needsToken && token.trim().length < 8)} className={cn(BTN_PRIMARY, "gap-1.5 px-4 py-2 text-sm disabled:opacity-50")}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              {needsToken ? "Check and connect" : `Continue to ${app.name}`}
            </button>
            <button type="button" onClick={() => setOpen(false)} className={cn(BTN_OUTLINE, "px-4 py-2 text-sm")}>Cancel</button>
          </div>
        </div>
      )}
    </li>
  );
}

function AppList({ apps, conns, onChanged }: { apps: DirectoryApp[]; conns: Map<string, Connection>; onChanged: () => void }) {
  const [shown, setShown] = useState(PAGE);
  return (
    <>
      <ul>{apps.slice(0, shown).map((a) => <AppRow key={a.slug} app={a} conn={conns.get(a.slug)} onChanged={onChanged} />)}</ul>
      {apps.length > shown && (
        <button type="button" onClick={() => setShown((n) => n + PAGE)} className={cn(BTN_OUTLINE, "mt-3 px-4 py-2 text-sm")}>
          Show {Math.min(PAGE, apps.length - shown)} more of {apps.length - shown}
        </button>
      )}
    </>
  );
}

export default function ConnectedApps() {
  const { user } = useAuth();
  const countLabel = useAppCountLabel();
  const [params, setParams] = useSearchParams();
  const [apps, setApps] = useState<DirectoryApp[] | null>(null);
  const [conns, setConns] = useState<Connection[]>([]);
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string | null>(null);
  const [openPanel, setOpenPanel] = useState<string>("");

  const loadMine = () => {
    if (!user) return;
    listConnections().then(setConns).catch(() => setConns([]));
    listActivity().then(setEvents).catch(() => setEvents([]));
  };

  useEffect(() => {
    listDirectory().then(setApps).catch(() => setApps([]));
  }, []);
  useEffect(loadMine, [user]);

  // Back from an app's sign-in page.
  useEffect(() => {
    const connected = params.get("connected");
    const error = params.get("error");
    if (!connected && !error) return;
    if (connected) toast.success("Your app is connected.");
    else toast.error(RETURN_ERRORS[error!] ?? "That didn't work. Please try again.");
    setOpenPanel("mine");
    setParams({}, { replace: true });
  }, [params, setParams]);

  const names = useMemo(() => new Map((apps ?? []).map((a) => [a.slug, a])), [apps]);
  const connMap = useMemo(() => new Map(conns.map((c) => [c.slug, c])), [conns]);
  const listed = useMemo(() => (apps ?? []).filter((a) => CONNECTABLE.includes(a.auth_kind) || a.auth_kind === "oauth_needs_registration"), [apps]);
  const categories = useMemo(() => {
    const count = new Map<string, number>();
    for (const a of listed) for (const c of a.categories ?? []) count.set(c, (count.get(c) ?? 0) + 1);
    return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c);
  }, [listed]);

  const term = q.trim().toLowerCase();
  const matches = (a: DirectoryApp) => (!term || a.name.toLowerCase().includes(term) || a.slug.includes(term)) && (!cat || (a.categories ?? []).includes(cat));
  const filtered = listed.filter(matches);
  const popular = filtered.filter((a) => a.popular_rank != null);
  const ready = filtered.filter((a) => CONNECTABLE.includes(a.auth_kind));
  const soon = filtered.filter((a) => a.auth_kind === "oauth_needs_registration");
  const mine = conns.map((c) => names.get(c.slug)).filter((a): a is DirectoryApp => !!a && matches(a));
  const searching = !!term || !!cat;

  const panels: { id: string; title: string; hint: string; apps: DirectoryApp[] }[] = [
    ...(user ? [{ id: "mine", title: "Your connected apps", hint: mine.length ? `${mine.length} connected` : "None yet", apps: mine }] : []),
    { id: "popular", title: "Popular with businesses", hint: `${popular.length} apps`, apps: popular },
    { id: "all", title: "All apps you can connect now", hint: `${ready.length} apps`, apps: ready },
    { id: "soon", title: "Coming soon", hint: `${soon.length} apps that need Ezyourlife registered with their maker first`, apps: soon },
  ];

  return (
    <ModernPage className="overflow-x-hidden">
      <PageSeo {...seoFor("/connected-apps", countLabel)} />
      <section className={cn(CONTAINER, "pb-6 pt-8 md:pt-14")}>
        <h1 className="font-display text-[2rem] font-extrabold leading-[1.1] sm:text-5xl">Connect your apps</h1>
        <p className="mt-3 max-w-2xl text-muted-foreground">
          Link the apps you already use, like Notion, Canva, Razorpay or Shopify. Then send any Ezyourlife result or workflow step straight into them.
        </p>
        <MerlinBar value={q} onChange={setQ} placeholder="Find an app, like Notion or Razorpay" className="mt-6 max-w-2xl" />
        {categories.length > 0 && (
          <HScroll className="mt-4">
            <button type="button" onClick={() => setCat(null)} aria-pressed={!cat} className={cn("shrink-0 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-sm font-semibold", !cat ? "border-foreground bg-foreground text-background" : "border-border")}>
              All
            </button>
            {categories.map((c) => (
              <button key={c} type="button" onClick={() => setCat(cat === c ? null : c)} aria-pressed={cat === c} className={cn("shrink-0 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-sm font-semibold capitalize", cat === c ? "border-foreground bg-foreground text-background" : "border-border")}>
                {c.replace(/[-_]/g, " ")}
              </button>
            ))}
          </HScroll>
        )}
      </section>

      <section className={cn(CONTAINER, "pb-16")}>
        {apps === null ? (
          <p className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading apps…</p>
        ) : (
          <Accordion type="single" collapsible value={searching && !openPanel ? "all" : openPanel} onValueChange={setOpenPanel} className="space-y-3">
            {panels.map((p) => (
              <AccordionItem key={p.id} value={p.id} className={cn("rounded-2xl px-4", CARD)}>
                <AccordionTrigger className="text-left hover:no-underline">
                  <span>
                    <span className="block text-[16px] font-bold">{p.title}</span>
                    <span className="block text-sm font-normal text-muted-foreground">{p.hint}</span>
                  </span>
                </AccordionTrigger>
                <AccordionContent>
                  {p.apps.length ? (
                    <AppList apps={p.apps} conns={connMap} onChanged={loadMine} />
                  ) : (
                    <p className="pb-2 text-sm text-muted-foreground">{p.id === "mine" ? "Connect an app below and it shows up here." : "No apps match."}</p>
                  )}
                </AccordionContent>
              </AccordionItem>
            ))}
            {user && (
              <AccordionItem value="activity" className={cn("rounded-2xl px-4", CARD)}>
                <AccordionTrigger className="text-left hover:no-underline">
                  <span>
                    <span className="block text-[16px] font-bold">Activity</span>
                    <span className="block text-sm font-normal text-muted-foreground">What Ezyourlife did in your apps</span>
                  </span>
                </AccordionTrigger>
                <AccordionContent>
                  {events.length ? (
                    <ul className="space-y-1.5 text-sm">
                      {events.slice(0, 50).map((ev, i) => (
                        <li key={i} className="no-scrollbar flex gap-3 overflow-x-auto whitespace-nowrap">
                          <span className="shrink-0 text-muted-foreground">{new Date(ev.at).toLocaleString()}</span>
                          <span className="shrink-0 font-semibold">{names.get(ev.slug)?.name ?? ev.slug}</span>
                          <span className={cn("shrink-0", !ev.ok && "text-red-600")}>{EVENT_LABEL[ev.event] ?? ev.event}{ev.tool ? `: ${ev.tool}` : ""}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="pb-2 text-sm text-muted-foreground">Nothing yet.</p>
                  )}
                </AccordionContent>
              </AccordionItem>
            )}
          </Accordion>
        )}
      </section>
    </ModernPage>
  );
}
