import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Loader2, MessageCircle, Send, Sparkles, Wand2, X, Zap } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { HELP_WHATSAPP, HELP_WHATSAPP_LABEL } from "@/components/WhatsAppFab";
import { Markdown } from "@/components/common/Markdown";
import { useAuth } from "@/contexts/AuthContext";
import { useToolsCatalog } from "@/hooks/useToolsCatalog";
import { usePricingMap } from "@/hooks/usePricingMap";
import { useOverlayTheme } from "@/components/modern/theme";
import { sendHandoff } from "@/apps/lib/handoff";
import { cn } from "@/lib/utils";
import { Tik } from "./Tik";
import { GUIDE_DOCK_EVENT, GUIDE_DOCK_ID } from "./dock";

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
const HIDE_PREFIXES = ["/auth", "/admin", "/bulk/", "/p/", "/pitch/", "/create", "/my-pages", "/developer/preview/"];

const TIPS: [string, string][] = [
  ["/credits", "Year-end sale: every pack gives 30% more credits until 31 December. Same price."],
  ["/websites", "Pick a design, add your details, and your website goes live with one link."],
  ["/cards", "Pick a card, add the names and the date, and share it on WhatsApp."],
  ["/studios", "Studios finish big jobs step by step. Tell me the job and I'll pick one."],
  ["/creators", "Share EZYOURLIFE with your followers and earn on every sale you bring."],
  ["/ai-apps", "Not sure which app? Tell me the job in plain words and I'll find it."],
  ["/tool/", "Stuck on this app? Tell me what you want and I'll fill it in."],
  ["/", "Hi, I'm Tik! Tell me what you need done. I'll pick the app and fill it in for you."],
];
const tipFor = (path: string) => (path === "/" ? TIPS[TIPS.length - 1][1] : TIPS.find(([p]) => p !== "/" && path.startsWith(p))?.[1] ?? null);

const EXAMPLES = ["Make a GST invoice for Sharma Traders, 3 chairs at ₹2,500", "Write an Instagram caption for my new cafe menu", "Salary slip for Ravi, ₹28,000 for November", "A rent agreement for my shop in Indore"];

interface Pick { id: string; why: string }
interface Filled { id: string; values: Record<string, string>; labels: Record<string, string>; engine: string; required: string[] }
interface ChatMsg { role: "user" | "assistant"; content: string }

// What counts as page content under a floating tip: anything you can press, a picture, a line of text, or a card
// (a boxed element narrower than the screen; full-width section backgrounds don't count).
const PRESSABLE = "a,button,input,textarea,select,label,summary,[role=button],[role=link],img,svg,video,canvas,iframe";
const isContent = (el: Element) => {
  if (el === document.documentElement || el === document.body) return false;
  if (el.closest(PRESSABLE)) return true;
  if ([...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim())) return true;
  const cs = getComputedStyle(el);
  const boxed = cs.backgroundColor !== "rgba(0, 0, 0, 0)" || cs.backgroundImage !== "none" || parseFloat(cs.borderTopWidth) > 0;
  return boxed && el.getBoundingClientRect().width < window.innerWidth * 0.9;
};
/** True when any part of the rectangle (plus a small margin) sits over page content, ignoring the guide's own corner. */
const coversContent = (r: DOMRect, own: Element | null) => {
  for (let x = r.left - 8; x <= r.right + 8; x += 16)
    for (let y = r.top - 8; y <= r.bottom + 8; y += 16) {
      const top = document.elementsFromPoint(x, y).find((e) => !own?.contains(e));
      if (top && isContent(top)) return true;
    }
  return false;
};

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
  const theme = useOverlayTheme();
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
    { role: "assistant", content: "Ask me anything about EZYOURLIFE: which app to use, prices, websites or cards. If no app fits, I'll pass your idea to our team." },
  ]);
  const [chatInput, setChatInput] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  const hidden = HIDE_PREFIXES.some((p) => pathname.startsWith(p));

  // Escape closes the panel (unless a menu or dialog is open on top, which takes the key first).
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (document.querySelector("[role='menu'], [role='listbox'], [role='alertdialog'], [role='dialog'][data-state='open']")) return;
      setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // App pages give Tik a place in their header (AppShell's #guide-dock): there it sits in the page's own layout,
  // so it never covers results, text or buttons the way a floating corner button can. Elsewhere it floats.
  const [dock, setDock] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const find = () => {
      const el = document.getElementById(GUIDE_DOCK_ID);
      setDock(el?.isConnected ? el : null);
    };
    find();
    const t = window.setTimeout(find, 0);
    window.addEventListener(GUIDE_DOCK_EVENT, find);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener(GUIDE_DOCK_EVENT, find);
    };
  }, [pathname]);

  // One tip per page per visit, never while the guide is off or open, and never on a page where Tik is docked
  // (a floating tip there would sit over the result).
  useEffect(() => {
    setTip(null);
    if (off || hidden || dock) return;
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
  }, [pathname, off, hidden, dock]);

  // The tip is a nudge and must never sit over the page: it only shows where nothing of the page is under it
  // (checked before it paints), and it goes as soon as the page scrolls something new under it.
  const cornerRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!tip || open || !tipRef.current) return;
    if (coversContent(tipRef.current.getBoundingClientRect(), cornerRef.current)) setTip(null);
  }, [tip, open]);
  useEffect(() => {
    if (!tip) return;
    const y0 = window.scrollY;
    const onScroll = () => Math.abs(window.scrollY - y0) > 16 && setTip(null);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [tip]);

  // Tik steps aside while you scroll down, so nothing stays under the corner button (on phones: what scrolls up to
  // the bottom nav), and comes back when you scroll up or reach the top.
  const [tucked, setTucked] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) < 8) return;
      setTucked(y > last && y > 80);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => setTucked(false), [pathname]);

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

  const go = (id: string, run: boolean) => {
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
    try {
      const resp = await fetch(`${FN}/smart-assistant`, { method: "POST", headers: HEADERS, body: JSON.stringify({ messages: history.slice(1) }) });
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

  const shell = cn(theme, "contents");
  const panel = "border border-black/10 bg-white text-foreground shadow-2xl dark:border-white/10 dark:bg-surfaceDark";
  const field =
    "w-full rounded-full border border-black/10 bg-cream px-4 py-3 text-[15px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-limePill dark:border-white/10 dark:bg-black/30";

  return (
    <div className={shell}>
      {/* Docked in an app page's header: part of the layout, so it covers nothing. */}
      {dock &&
        createPortal(
          <button
            type="button"
            onClick={() => {
              setOpen((o) => !o);
              setTip(null);
            }}
            aria-label={open ? "Close the guide" : off ? "Get help" : "Open Tik, your guide"}
            aria-expanded={open}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-card px-2 pr-3 text-sm font-semibold text-foreground transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-limePill"
          >
            {open ? <X className="h-4 w-4" /> : off ? <MessageCircle className="h-4 w-4" /> : <Tik mood="idle" className="h-7 w-7" />}
            {open ? "Close" : off ? "Help" : "Ask Tik"}
          </button>,
          dock,
        )}
      {/* Corner button: Tik, or a plain help button while the guide is off. */}
      {!dock && <div
        ref={cornerRef}
        className={cn(
          "fixed bottom-[100px] right-3 z-[60] flex flex-col items-end gap-3 transition-[transform,opacity] duration-300 md:bottom-5 md:right-5",
          // A listing page has its own "Launch" bar above the phone tab bar: stay clear of it.
          pathname.startsWith("/promo/") && "bottom-[152px]",
          tucked && !open && "pointer-events-none translate-x-[calc(100%+1.5rem)] opacity-0",
        )}
      >
        <AnimatePresence>
          {tip && !open && (
            <motion.div
              ref={tipRef}
              initial={{ opacity: 0, y: 8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.97 }}
              transition={{ type: "spring", stiffness: 320, damping: 26 }}
              className={cn("relative mr-2 w-[min(280px,calc(100vw-5rem))] rounded-2xl p-3.5 pr-8 text-[13.5px] leading-snug", panel)}
              role="status"
            >
              <p>{tip}</p>
              <div className="mt-2.5 flex gap-2">
                <button type="button" onClick={() => { setOpen(true); setTab("do"); setTip(null); }} className="rounded-full bg-limePill px-3 py-1.5 text-xs font-semibold text-black">
                  Do it for me
                </button>
                <button type="button" onClick={() => setTip(null)} className="rounded-full px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground">
                  Not now
                </button>
              </div>
              <button type="button" aria-label="Close tip" onClick={() => setTip(null)} className="absolute right-2 top-2 -m-1 rounded-full p-2 text-muted-foreground hover:text-foreground">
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
            "float-bob magnetic-btn group relative inline-flex items-center gap-2 rounded-full bg-[#111111] text-sm font-semibold text-white shadow-lg transition hover:scale-[1.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-limePill focus-visible:ring-offset-2 dark:bg-limePill dark:text-black",
            off && !open ? "h-11 w-11 justify-center" : "px-4 py-2.5",
          )}
        >
          {open ? (
            <>
              <X className="h-4 w-4" aria-hidden /> Close
            </>
          ) : off ? (
            <MessageCircle className="h-5 w-5" aria-hidden />
          ) : (
            <>
              <span aria-hidden className="h-2 w-2 rounded-full bg-limePill dark:bg-black" /> Ask Tik
            </>
          )}
        </button>
      </div>}

      <AnimatePresence>
        {open && (
          <motion.section
            aria-label="Tik, your guide"
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 300, damping: 28 }}
            className={cn(
              "fixed bottom-[164px] right-3 z-[60] flex h-[min(600px,calc(100dvh-240px))] w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-3xl sm:w-[400px] md:bottom-20 md:right-5 md:h-[min(620px,calc(100dvh-140px))]",
              panel,
            )}
          >
            {/* Header */}
            <div className="flex items-center gap-3 bg-[#111111] px-4 py-3 text-white">
              <Tik mood={picking || filling || chatBusy ? "think" : "idle"} className="h-11 w-11" />
              <div className="min-w-0 flex-1">
                <p className="font-display text-[15px] font-semibold leading-tight">Tik · your guide</p>
                <p className="text-xs text-white/65">{picking || filling ? "Finding the right app…" : "Tell me the job. I'll do the clicking."}</p>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-[11px] text-white/65">
                <span>{off ? "Off" : "On"}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={!off}
                  aria-label="Tik tips and the corner character"
                  onClick={() => setGuideOff(!off)}
                  className={cn("relative h-5 w-9 rounded-full transition", off ? "bg-white/25" : "bg-limePill")}
                >
                  <span className={cn("absolute top-0.5 h-4 w-4 rounded-full shadow transition-all", off ? "bg-white" : "bg-black", off ? "left-0.5" : "left-[18px]")} />
                </button>
              </label>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close Tik"
                className="-mr-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white/80 transition hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-limePill"
              >
                <X className="h-[18px] w-[18px]" aria-hidden />
              </button>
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
                  className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold transition", tab === t.id ? "bg-limePill text-black" : "text-muted-foreground hover:text-foreground")}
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
                      <p className="text-[14px] text-muted-foreground">Write the job the way you'd say it to a person. I'll pick the app, fill it in, and run it when you say so.</p>
                      <div className="flex flex-col gap-2">
                        {EXAMPLES.map((e) => (
                          <button key={e} type="button" onClick={() => { setJob(e); void pick(e); }} className="rounded-2xl border border-border px-3.5 py-2.5 text-left text-[13.5px] transition hover:border-transparent hover:bg-limePill hover:text-black">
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
                          <motion.div key={p.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }} className={cn("rounded-2xl border p-3.5", i === 0 ? "border-limePill bg-limePill/15" : "border-border")}>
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
                                <button type="button" onClick={() => fill(p.id)} disabled={!!filling} className="inline-flex items-center gap-1.5 rounded-full bg-limePill px-3.5 py-2 text-[13px] font-semibold text-black disabled:opacity-60">
                                  {filling === p.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />} Fill it in
                                </button>
                              ) : filled?.engine === "doc" && filled.required.length === 0 ? (
                                <button type="button" onClick={() => go(p.id, true)} className="inline-flex items-center gap-1.5 rounded-full cta-crazy px-3.5 py-2 text-[13px] font-semibold">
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
                  <input value={job} onChange={(e) => setJob(e.target.value)} placeholder="What do you need done?" aria-label="What do you need done?" className={field} maxLength={600} />
                  <button type="submit" aria-label="Find the app" disabled={!job.trim() || picking} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#111111] text-white dark:bg-limePill dark:text-black disabled:opacity-50">
                    {picking ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
                  </button>
                </form>
              </div>
            ) : (
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
                  {chat.map((m, i) => (
                    <div key={i} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
                      <div className={cn("max-w-[86%] rounded-2xl px-3.5 py-2.5 text-[14px]", m.role === "user" ? "bg-[#111111] text-white dark:bg-limePill dark:text-black" : "bg-secondary")}>
                        {m.role === "assistant" ? <Markdown className="prose prose-sm max-w-none dark:prose-invert">{m.content}</Markdown> : m.content}
                      </div>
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
                  <input value={chatInput} onChange={(e) => setChatInput(e.target.value)} placeholder="Ask about apps, prices, websites…" aria-label="Ask Tik" className={field} maxLength={1000} />
                  <button type="submit" aria-label="Send" disabled={!chatInput.trim() || chatBusy} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#111111] text-white dark:bg-limePill dark:text-black disabled:opacity-50">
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
