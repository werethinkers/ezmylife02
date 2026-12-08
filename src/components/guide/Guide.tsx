import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, History, Loader2, MessageCircle, Mic, Send, Sparkles, Square, Wand2, X, Zap } from "lucide-react";
import { appPreviewUrl } from "@/data/previewManifest";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { HELP_WHATSAPP, HELP_WHATSAPP_LABEL } from "@/components/WhatsAppFab";
import { Markdown } from "@/components/common/Markdown";
import { useAuth } from "@/contexts/AuthContext";
import { useToolsCatalog } from "@/hooks/useToolsCatalog";
import { usePricingMap } from "@/hooks/usePricingMap";
import { isModernPath, useModernTheme } from "@/components/modern/theme";
import { sendHandoff } from "@/apps/lib/handoff";
import { cn } from "@/lib/utils";
import { Tik } from "./Tik";

/*
 * Tik, the website guide. A small clock character in the corner that:
 *  - says one useful thing about the page you are on (once per page per visit),
 *  - "Do it for me": you type a job in plain words, it picks the app, fills in its form from what you
 *    wrote, and runs it when you tap Run (the app charges as usual; nothing is spent before that tap),
 *  - "Ask": the existing assistant chat (smart-assistant),
 *  - can be switched off; it then shrinks to a plain help button and stays quiet.
 * Server: supabase/functions/app-agent (pick + fill, free).
 */

const FN = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1`;
const HEADERS = { "Content-Type": "application/json", Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}` };
const OFF_KEY = "ez.guide.off";
const SEEN_KEY = "ez.guide.seen";
const HIDE_PREFIXES = ["/auth", "/admin", "/bulk/", "/p/", "/create", "/my-pages", "/developer/preview/", "/dev/"];

const TIPS: [string, string][] = [
  ["/credits", "+30% credits on every pack until 31 Dec."],
  ["/websites", "Pick a design, add details, go live."],
  ["/cards", "Pick a card, add names, share on WhatsApp."],
  ["/studios", "Tell me the job. I'll pick the studio."],
  ["/creators", "Earn on every sale you bring."],
  ["/ai-apps", "Not sure which app? Just tell me the job."],
  ["/tool/", "Stuck? Tell me what you want. I'll fill it in."],
  ["/", "Hi, I'm Tik. Tell me the job, I'll find the app."],
];

/** Sent with every question so answers stay short and point at an app. Not shown in the chat. */
const SHORT_NOTE = "\n\n(Reply in at most 2 short sentences. If an app in the store fits, name it exactly.)";
const RECENT_KEY = "ez.guide.recent";

type SpeechRec = { lang: string; interimResults: boolean; continuous: boolean; start: () => void; stop: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };
const speechCtor = (): (new () => SpeechRec) | null => {
  const w = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

/** Speak instead of typing: fills the box as you talk (browsers with speech recognition only). */
function useDictation(onText: (t: string) => void) {
  const [on, setOn] = useState(false);
  const rec = useRef<SpeechRec | null>(null);
  const supported = typeof window !== "undefined" && !!speechCtor();
  const toggle = () => {
    if (on) {
      rec.current?.stop();
      return;
    }
    const Ctor = speechCtor();
    if (!Ctor) return;
    const r = new Ctor();
    r.lang = "en-IN";
    r.interimResults = true;
    r.continuous = false;
    r.onresult = (e) => onText(Array.from(e.results).map((x) => x[0].transcript).join(" "));
    r.onend = () => setOn(false);
    r.onerror = () => setOn(false);
    rec.current = r;
    setOn(true);
    r.start();
  };
  return { supported, on, toggle };
}
const tipFor = (path: string) => (path === "/" ? TIPS[TIPS.length - 1][1] : TIPS.find(([p]) => p !== "/" && path.startsWith(p))?.[1] ?? null);

const EXAMPLES = ["Make a GST invoice for Sharma Traders, 3 chairs at ₹2,500", "Write an Instagram caption for my new cafe menu", "Salary slip for Ravi, ₹28,000 for November", "A rent agreement for my shop in Indore"];

interface Pick { id: string; why: string }
interface Filled { id: string; values: Record<string, string>; labels: Record<string, string>; engine: string; required: string[] }
interface ChatMsg { role: "user" | "assistant"; content: string }

const readFlag = (k: string) => {
  try {
    return localStorage.getItem(k) === "1";
  } catch {
    return false;
  }
};

export function Guide() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const modern = isModernPath(pathname) || pathname.startsWith("/tool/");
  const { dark } = useModernTheme();
  const { data: catalog = [] } = useToolsCatalog();
  const { costOf } = usePricingMap();
  const byId = useMemo(() => new Map(catalog.map((t) => [t.id, t])), [catalog]);

  const [off, setOff] = useState(() => readFlag(OFF_KEY));
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"do" | "ask">("do");
  const [tip, setTip] = useState<string | null>(null);

  // agent
  const [job, setJob] = useState("");
  const [asked, setAsked] = useState("");
  const [picking, setPicking] = useState(false);
  const [picks, setPicks] = useState<Pick[] | null>(null);
  const [filling, setFilling] = useState<string | null>(null);
  const [filled, setFilled] = useState<Filled | null>(null);

  // chat
  const [chat, setChat] = useState<ChatMsg[]>([
    { role: "assistant", content: "Ask me anything: apps, prices, websites or cards." },
  ]);
  const [chatInput, setChatInput] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  // Apps Tik suggests under an answer (from the free app picker), keyed by the chat message index.
  const [chatPicks, setChatPicks] = useState<Record<number, Pick[]>>({});
  const [recent, setRecent] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
    } catch {
      return [];
    }
  });
  const jobMic = useDictation(setJob);
  const askMic = useDictation(setChatInput);

  const hidden = HIDE_PREFIXES.some((p) => pathname.startsWith(p));

  // One tip per page per visit, never while the guide is off or open.
  useEffect(() => {
    setTip(null);
    if (off || hidden) return;
    const t = tipFor(pathname);
    if (!t) return;
    let seen: string[] = [];
    try {
      seen = JSON.parse(sessionStorage.getItem(SEEN_KEY) || "[]");
    } catch {
      /* ignore */
    }
    const key = pathname.startsWith("/tool/") ? "/tool/" : pathname;
    if (seen.includes(key)) return;
    const show = window.setTimeout(() => {
      setTip(t);
      try {
        sessionStorage.setItem(SEEN_KEY, JSON.stringify([...seen, key]));
      } catch {
        /* ignore */
      }
    }, 1800);
    const hide = window.setTimeout(() => setTip(null), 11000);
    return () => {
      window.clearTimeout(show);
      window.clearTimeout(hide);
    };
  }, [pathname, off, hidden]);

  useEffect(() => endRef.current?.scrollIntoView({ behavior: "smooth" }), [chat, open]);

  if (hidden) return null;

  const setGuideOff = (v: boolean) => {
    setOff(v);
    setTip(null);
    try {
      localStorage.setItem(OFF_KEY, v ? "1" : "0");
    } catch {
      /* ignore */
    }
    if (v) toast.message("Tik is off. The help button stays in the corner if you need it.");
  };

  // ── Do it for me ──
  const pick = async (text = job) => {
    const message = text.trim();
    if (!message || picking) return;
    setAsked(message);
    setPicking(true);
    setPicks(null);
    setFilled(null);
    try {
      const r = await fetch(`${FN}/app-agent`, { method: "POST", headers: HEADERS, body: JSON.stringify({ step: "pick", message }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j?.error || "unavailable");
      setPicks((j.picks as Pick[]).filter((p) => byId.has(p.id)));
    } catch {
      toast.error("Tik couldn't reach the store just now. Try again in a moment.");
    } finally {
      setPicking(false);
    }
  };

  const fill = async (id: string) => {
    setFilling(id);
    try {
      // The app definitions are large: load them only when someone asks Tik to fill one in.
      const { APPS } = await import("@/apps/registry");
      const def = APPS[id] as { engine: string; fields?: { key: string; label: string; type?: string; options?: string[]; required?: boolean }[] } | undefined;
      const all = def?.engine === "doc" ? def.fields ?? [] : [];
      // Table fields (line items, earnings) stay for the person to fill in the app.
      const fields = all.filter((f) => f.type !== "rows");
      if (!fields.length) {
        setFilled({ id, values: {}, labels: {}, engine: def?.engine ?? "other", required: [] });
        return;
      }
      const r = await fetch(`${FN}/app-agent`, {
        method: "POST",
        headers: HEADERS,
        body: JSON.stringify({ step: "fill", message: asked, toolId: id, fields: fields.map(({ key, label, type, options }) => ({ key, label, type, options })) }),
      });
      const j = await r.json();
      const values = (r.ok ? j.values : {}) as Record<string, string>;
      setFilled({
        id,
        values,
        labels: Object.fromEntries(fields.map((f) => [f.key, f.label])),
        engine: "doc",
        required: all.filter((f) => f.required && !values[f.key]).map((f) => f.label),
      });
    } catch {
      setFilled({ id, values: {}, labels: {}, engine: "other", required: [] });
    } finally {
      setFilling(null);
    }
  };

  const remember = (id: string) => {
    const next = [id, ...recent.filter((x) => x !== id)].slice(0, 3);
    setRecent(next);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  };

  const go = (id: string, run: boolean) => {
    remember(id);
    const values = filled?.id === id ? filled.values : undefined;
    sendHandoff({ from: "guide", fromName: "Tik", to: id, text: asked, values, autorun: run });
    if (run && !user) {
      try {
        localStorage.setItem("auth_redirect_to", `/tool/${id}`);
      } catch {
        /* ignore */
      }
      toast.message("Sign in to run it: you get 100 free credits. Your details are kept.");
      navigate("/auth?mode=signup");
    } else {
      navigate(`/tool/${id}`);
    }
    setOpen(false);
  };

  // ── Ask (the existing assistant, streamed) ──
  const ask = async () => {
    const text = chatInput.trim();
    if (!text || chatBusy) return;
    const history = [...chat, { role: "user" as const, content: text }];
    setChat(history);
    setChatInput("");
    setChatBusy(true);
    const answerAt = history.length;
    // Find matching apps alongside the answer, so Tik can show them as cards under it.
    void fetch(`${FN}/app-agent`, { method: "POST", headers: HEADERS, body: JSON.stringify({ step: "pick", message: text }) })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const list = ((j?.picks ?? []) as Pick[]).filter((p) => byId.has(p.id)).slice(0, 2);
        if (list.length) setChatPicks((m) => ({ ...m, [answerAt]: list }));
      })
      .catch(() => undefined);
    try {
      const sent = history.slice(1).map((m, i, a) => (i === a.length - 1 ? { ...m, content: m.content + SHORT_NOTE } : m));
      const resp = await fetch(`${FN}/smart-assistant`, { method: "POST", headers: HEADERS, body: JSON.stringify({ messages: sent }) });
      if (!resp.ok || !resp.body) throw new Error("unavailable");
      const reader = resp.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      let acc = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let nl: number;
        while ((nl = buf.indexOf("\n")) !== -1) {
          const line = buf.slice(0, nl).replace(/\r$/, "");
          buf = buf.slice(nl + 1);
          if (!line.startsWith("data: ") || line.includes("[DONE]")) continue;
          try {
            const c = JSON.parse(line.slice(6)).choices?.[0]?.delta?.content;
            if (c) {
              acc += c;
              const shown = acc.replace(/<<<LEAD>>>[\s\S]*?(<<<END>>>|$)/g, "").trim();
              setChat([...history, { role: "assistant", content: shown }]);
            }
          } catch {
            /* partial line */
          }
        }
      }
      // The assistant asks for name + email when no app fits, then hands back a lead block: register it.
      const m = acc.match(/<<<LEAD>>>([\s\S]*?)<<<END>>>/);
      if (m) {
        try {
          const lead = JSON.parse(m[1]);
          if (lead?.email && lead?.name && lead?.description) {
            await supabase.functions.invoke("submit-tool-request", { body: { ...lead, source: "smart-assistant" } });
            toast.success("Request registered! Check your email shortly.");
          }
        } catch {
          /* not a complete lead */
        }
      }
    } catch {
      setChat([...history, { role: "assistant", content: "Sorry, I couldn't answer just now. You can also reach us on WhatsApp." }]);
    } finally {
      setChatBusy(false);
    }
  };

  const shell = cn(modern && "ez-modern !bg-transparent", modern && dark && "dark");
  const panel = modern ? "border border-border bg-card text-foreground shadow-soft-xl" : "border-2 border-ink bg-card text-foreground shadow-[6px_6px_0_0_hsl(var(--ink))]";
  const field = "w-full rounded-2xl border border-border bg-background px-4 py-3 text-[15px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[#8B5CF6]";

  return (
    <div className={shell || "contents"}>
      {/* Corner button: Tik, or a plain help button while the guide is off. */}
      <div className="fixed bottom-[100px] right-3 z-[60] flex flex-col items-end gap-2 md:bottom-6 md:right-6">
        <AnimatePresence>
          {tip && !open && (
            <motion.div
              initial={{ opacity: 0, y: 8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.97 }}
              transition={{ type: "spring", stiffness: 320, damping: 26 }}
              className={cn("relative mr-2 w-[min(280px,calc(100vw-5rem))] rounded-2xl p-3.5 pr-8 text-[13.5px] leading-snug", panel)}
              role="status"
            >
              <p>{tip}</p>
              <div className="mt-2.5 flex gap-2">
                <button type="button" onClick={() => { setOpen(true); setTab("do"); setTip(null); }} className="rounded-full bg-[#8B5CF6] px-3 py-1.5 text-xs font-semibold text-white">
                  Do it for me
                </button>
                <button type="button" onClick={() => setTip(null)} className="rounded-full px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground">
                  Not now
                </button>
              </div>
              <button type="button" aria-label="Close tip" onClick={() => setTip(null)} className="absolute right-2 top-2 rounded-full p-1 text-muted-foreground hover:text-foreground">
                <X className="h-3.5 w-3.5" />
              </button>
              <span aria-hidden className="absolute -bottom-1.5 right-8 h-3 w-3 rotate-45 border-b border-r border-border bg-card" />
            </motion.div>
          )}
        </AnimatePresence>

        <button
          type="button"
          onClick={() => { setOpen((o) => !o); setTip(null); }}
          aria-label={open ? "Close the guide" : off ? "Get help" : "Open Tik, your guide"}
          aria-expanded={open}
          className={cn(
            "group relative flex items-center justify-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] focus-visible:ring-offset-2",
            off || open ? "h-12 w-12 md:h-14 md:w-14" : "h-16 w-16 md:h-[76px] md:w-[76px]",
            off || open ? (modern ? "border border-border bg-card/90 shadow-soft-lg backdrop-blur-xl" : "border-2 border-ink bg-sun shadow-[3px_3px_0_0_hsl(var(--ink))]") : "",
          )}
        >
          {open ? (
            <X className="h-5 w-5" />
          ) : off ? (
            <MessageCircle className="h-5 w-5" />
          ) : (
            <Tik mood={tip ? "wave" : "idle"} className="h-full w-full drop-shadow-[0_8px_14px_rgba(0,0,0,0.25)] transition group-hover:scale-105" />
          )}
        </button>
      </div>

      <AnimatePresence>
        {open && (
          <motion.section
            aria-label="Tik, your guide"
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 300, damping: 28 }}
            className={cn(
              "fixed bottom-[164px] right-3 z-[60] flex h-[min(600px,calc(100dvh-240px))] w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-[24px] sm:w-[400px] md:bottom-24 md:right-6 md:h-[min(620px,calc(100dvh-140px))]",
              panel,
            )}
          >
            {/* Header */}
            <div className="flex items-center gap-3 border-b border-border px-4 py-3">
              <Tik mood={picking || filling || chatBusy ? "think" : "idle"} className="h-11 w-11" />
              <div className="min-w-0 flex-1">
                <p className="font-display text-[15px] font-semibold leading-tight">Tik · your guide</p>
                <p className="text-xs text-muted-foreground">{picking || filling ? "Finding the right app…" : "Tell me the job. I'll do the clicking."}</p>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-[11px] text-muted-foreground">
                <span>{off ? "Off" : "On"}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={!off}
                  aria-label="Tik tips and the corner character"
                  onClick={() => setGuideOff(!off)}
                  className={cn("relative h-5 w-9 rounded-full transition", off ? "bg-zinc-300 dark:bg-zinc-700" : "bg-[#8B5CF6]")}
                >
                  <span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all", off ? "left-0.5" : "left-[18px]")} />
                </button>
              </label>
            </div>

            {/* Tabs */}
            <div role="tablist" aria-label="Guide" className="flex gap-1 border-b border-border px-3 py-2">
              {[
                { id: "do" as const, label: "Do it for me", Icon: Wand2 },
                { id: "ask" as const, label: "Ask", Icon: Sparkles },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.id}
                  onClick={() => setTab(t.id)}
                  className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold transition", tab === t.id ? "bg-[#7C3AED] text-white" : "text-muted-foreground hover:text-foreground")}
                >
                  <t.Icon className="h-3.5 w-3.5" /> {t.label}
                </button>
              ))}
              <a href={HELP_WHATSAPP} target="_blank" rel="noreferrer" className="ml-auto inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] text-muted-foreground hover:text-foreground" title={HELP_WHATSAPP_LABEL}>
                <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
              </a>
            </div>

            {tab === "do" ? (
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
                  {!picks && !picking && (
                    <>
                      {recent.filter((id) => byId.has(id)).length > 0 && (
                        <div>
                          <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                            <History className="h-3 w-3" /> Pick up where you left off
                          </p>
                          <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                            {recent.filter((id) => byId.has(id)).map((id) => (
                              <button key={id} type="button" onClick={() => go(id, false)} className="flex shrink-0 items-center gap-2 rounded-full border border-border py-1 pl-1 pr-3 text-[12.5px] font-medium transition hover:bg-secondary">
                                {appPreviewUrl(id) ? <img src={appPreviewUrl(id)!} alt="" className="h-7 w-10 rounded-full object-cover" /> : <span className="h-7 w-7 rounded-full bg-secondary" />}
                                {byId.get(id)!.name}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      <p className="text-[14px] text-muted-foreground">Say the job like you'd tell a person. Tap the mic to speak.</p>
                      <div className="flex flex-col gap-2">
                        {EXAMPLES.map((e) => (
                          <button key={e} type="button" onClick={() => { setJob(e); void pick(e); }} className="rounded-2xl border border-border px-3.5 py-2.5 text-left text-[13.5px] transition hover:border-[#8B5CF6] hover:bg-secondary">
                            {e}
                          </button>
                        ))}
                      </div>
                    </>
                  )}

                  {picking && (
                    <div className="space-y-2" aria-busy="true">
                      {[0, 1, 2].map((i) => (
                        <div key={i} className="h-20 animate-pulse rounded-2xl bg-secondary" />
                      ))}
                    </div>
                  )}

                  {picks && (
                    <>
                      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">For “{asked.slice(0, 60)}{asked.length > 60 ? "…" : ""}”</p>
                      {picks.length === 0 && (
                        <div className="rounded-2xl bg-secondary p-4 text-[14px]">
                          No app does this yet. <button type="button" className="font-semibold underline underline-offset-4" onClick={() => { setTab("ask"); setChatInput(asked); }}>Tell our team</button> and we'll look at building it.
                        </div>
                      )}
                      {picks.map((p, i) => {
                        const t = byId.get(p.id)!;
                        const cost = costOf(p.id);
                        const isFilled = filled?.id === p.id;
                        return (
                          <motion.div key={p.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }} className={cn("rounded-2xl border p-3.5", i === 0 ? "border-[#8B5CF6]/60 bg-[#8B5CF6]/[0.06]" : "border-border")}>
                            {appPreviewUrl(p.id) && (
                              <img src={appPreviewUrl(p.id)!} alt="" loading="lazy" className="mb-3 aspect-video w-full rounded-xl border border-border object-cover" />
                            )}
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="font-display text-[15px] font-semibold leading-tight">{t.name}</p>
                                <p className="mt-0.5 text-[13px] text-muted-foreground">{p.why}</p>
                              </div>
                              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold">
                                <Zap className="h-3 w-3" /> {cost}
                              </span>
                            </div>

                            {isFilled && filled && Object.keys(filled.values).length > 0 && (
                              <dl className="mt-3 space-y-1 rounded-xl bg-background p-2.5 text-[12.5px]">
                                {Object.entries(filled.values).slice(0, 6).map(([k, v]) => (
                                  <div key={k} className="flex gap-2">
                                    <dt className="shrink-0 text-muted-foreground">{filled.labels[k] ?? k}:</dt>
                                    <dd className="line-clamp-2">{v}</dd>
                                  </div>
                                ))}
                              </dl>
                            )}
                            {isFilled && filled && filled.required.length > 0 && (
                              <p className="mt-2 text-[12px] text-muted-foreground">Still needed in the app: {filled.required.join(", ")}.</p>
                            )}

                            <div className="mt-3 flex flex-wrap gap-2">
                              {!isFilled ? (
                                <button type="button" onClick={() => fill(p.id)} disabled={!!filling} className="inline-flex items-center gap-1.5 rounded-full bg-[#8B5CF6] px-3.5 py-2 text-[13px] font-semibold text-white disabled:opacity-60">
                                  {filling === p.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />} Fill it in
                                </button>
                              ) : filled?.engine === "doc" && filled.required.length === 0 ? (
                                <button type="button" onClick={() => go(p.id, true)} className="inline-flex items-center gap-1.5 rounded-full bg-foreground px-3.5 py-2 text-[13px] font-semibold text-background">
                                  Run it · {cost} credit{cost === 1 ? "" : "s"} <ArrowRight className="h-3.5 w-3.5" />
                                </button>
                              ) : null}
                              <button type="button" onClick={() => go(p.id, false)} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3.5 py-2 text-[13px] font-semibold">
                                {isFilled ? "Open with these details" : "Open app"}
                              </button>
                            </div>
                          </motion.div>
                        );
                      })}
                      <button type="button" onClick={() => { setPicks(null); setFilled(null); setJob(""); }} className="text-[13px] text-muted-foreground underline underline-offset-4">
                        Start again
                      </button>
                    </>
                  )}
                </div>
                <form onSubmit={(e) => { e.preventDefault(); void pick(); }} className="flex gap-2 border-t border-border p-3">
                  <input value={job} onChange={(e) => setJob(e.target.value)} placeholder={jobMic.on ? "Listening…" : "What do you need done?"} aria-label="What do you need done?" className={field} maxLength={600} />
                  {jobMic.supported && (
                    <button type="button" onClick={jobMic.toggle} aria-label={jobMic.on ? "Stop listening" : "Speak the job"} className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-border transition", jobMic.on && "animate-pulse border-transparent bg-rose-500 text-white")}>
                      {jobMic.on ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-4 w-4" />}
                    </button>
                  )}
                  <button type="submit" aria-label="Find the app" disabled={!job.trim() || picking} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#8B5CF6] text-white disabled:opacity-50">
                    {picking ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
                  </button>
                </form>
              </div>
            ) : (
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
                  {chat.map((m, i) => (
                    <div key={i}>
                      <div className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
                        <div className={cn("max-w-[86%] rounded-2xl px-3.5 py-2.5 text-[14px]", m.role === "user" ? "bg-[#7C3AED] text-white" : "bg-secondary")}>
                          {m.role === "assistant" ? <Markdown className="prose prose-sm max-w-none dark:prose-invert">{m.content}</Markdown> : m.content}
                        </div>
                      </div>
                      {m.role === "assistant" && chatPicks[i] && (
                        <div className="mt-2 grid grid-cols-2 gap-2">
                          {chatPicks[i].map((p) => {
                            const t = byId.get(p.id)!;
                            return (
                              <button key={p.id} type="button" onClick={() => go(p.id, false)} className="group overflow-hidden rounded-2xl border border-border bg-card text-left transition hover:-translate-y-0.5 hover:shadow-soft">
                                {appPreviewUrl(p.id) ? (
                                  <img src={appPreviewUrl(p.id)!} alt="" loading="lazy" className="aspect-video w-full object-cover" />
                                ) : (
                                  <span className="block aspect-video w-full bg-secondary" />
                                )}
                                <span className="flex items-center justify-between gap-1 px-2.5 py-2">
                                  <span className="truncate text-[12.5px] font-semibold">{t.name}</span>
                                  <span className="shrink-0 text-[11px] text-muted-foreground">{costOf(p.id)} cr</span>
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ))}
                  {chatBusy && chat[chat.length - 1]?.role === "user" && (
                    <div className="flex gap-1 px-2" aria-label="Typing">
                      {[0, 1, 2].map((i) => (
                        <span key={i} className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground/60" style={{ animationDelay: `${i * 120}ms` }} />
                      ))}
                    </div>
                  )}
                  <div ref={endRef} />
                </div>
                <form onSubmit={(e) => { e.preventDefault(); void ask(); }} className="flex gap-2 border-t border-border p-3">
                  <input value={chatInput} onChange={(e) => setChatInput(e.target.value)} placeholder={askMic.on ? "Listening…" : "Ask about apps, prices, websites…"} aria-label="Ask Tik" className={field} maxLength={1000} />
                  {askMic.supported && (
                    <button type="button" onClick={askMic.toggle} aria-label={askMic.on ? "Stop listening" : "Speak your question"} className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-border transition", askMic.on && "animate-pulse border-transparent bg-rose-500 text-white")}>
                      {askMic.on ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-4 w-4" />}
                    </button>
                  )}
                  <button type="submit" aria-label="Send" disabled={!chatInput.trim() || chatBusy} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#8B5CF6] text-white disabled:opacity-50">
                    {chatBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  </button>
                </form>
              </div>
            )}

            {!user && (
              <p className="border-t border-border px-4 py-2 text-center text-[11.5px] text-muted-foreground">
                Asking is free. <Link to="/auth?mode=signup" className="font-semibold text-foreground underline underline-offset-4" onClick={() => setOpen(false)}>Sign up</Link> for 100 free credits to run apps.
              </p>
            )}
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}
