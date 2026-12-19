// Adapted from 21st.dev: Share Popover — https://21st.dev/@emiralbayrak038/components/share-popover
// Source code by its author on 21st.dev; imports and Tailwind classes adjusted for this app.
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  Copy,
  Download,
  EyeOff,
  Flag,
  Heart,
  Link2,
  Mail,
  MessageCircle,
  MoreHorizontal,
  Phone,
  Search,
  Send,
  Share,
  X,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";

export interface ShareContact {
  name: string;
  handle: string;
  avatar: string;
}

export interface ShareApp {
  id: string;
  label: string;
  className: string;
  icon: ReactNode;
}

export interface SharePopoverProps {
  url?: string;
  likes?: number;
  comments?: number;
  contacts?: ShareContact[];
  apps?: ShareApp[];
  defaultOpen?: boolean;
  defaultSaved?: boolean;
  onShare?: (target: string) => void;
  className?: string;
}

const DEFAULT_CONTACTS: ShareContact[] = [
  { name: "Maya Chen", handle: "@mayachen", avatar: "https://cdn.21st.dev/assets/mirror/ff/ff69e06d986306dd387813d2e4f8afda62c6ee5f9fbc7bb83dc69b323b9d3869.jpg" },
  { name: "Jonas Weber", handle: "@jonasw", avatar: "https://cdn.21st.dev/assets/mirror/1e/1eae7b973d325c8ed9241a4b11415e1f2b1b1ab8a21b7ae27889dc55766505d9.jpg" },
  { name: "Priya Raman", handle: "@priyadesigns", avatar: "https://cdn.21st.dev/assets/mirror/c0/c0343948e45281027b004b3ffe9dcff420da60fd519ffc5fb07aa3234748c0af.jpg" },
  { name: "Leo Martins", handle: "@leo.m", avatar: "https://cdn.21st.dev/assets/mirror/83/830f976a24975b5bde710b97f173f8172a7ee959e4a778d6af78fa36ed87735f.jpg" },
  { name: "Sofia Alvarez", handle: "@sofiaalv", avatar: "https://cdn.21st.dev/assets/mirror/44/44d7b692dce7679d125396bf6eb4f0ed528dc8b834e73f163115941d1c3218ef.jpg" },
];

const DEFAULT_APPS: ShareApp[] = [
  { id: "whatsapp", label: "WhatsApp", className: "bg-[#25D366] text-white", icon: <Phone className="h-[18px] w-[18px]" fill="currentColor" strokeWidth={0} /> },
  { id: "messenger", label: "Messenger", className: "bg-gradient-to-br from-[#00B2FF] via-[#7B5CFF] to-[#FF5C87] text-white", icon: <Zap className="h-[18px] w-[18px]" fill="currentColor" strokeWidth={0} /> },
  { id: "x", label: "X", className: "bg-zinc-950 text-white ring-1 ring-inset ring-white/10", icon: <span className="text-[17px] font-semibold leading-none">𝕏</span> },
  { id: "facebook", label: "Facebook", className: "bg-[#1877F2] text-white", icon: <span className="translate-y-[1px] font-[system-ui] text-[22px] font-bold leading-none">f</span> },
  { id: "email", label: "Email", className: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200", icon: <Mail className="h-[18px] w-[18px]" /> },
];

const MORE_ITEMS = [
  { id: "download", label: "Download image", icon: <Download className="h-4 w-4" /> },
  { id: "hide", label: "Hide Pin", icon: <EyeOff className="h-4 w-4" /> },
  { id: "report", label: "Report Pin", icon: <Flag className="h-4 w-4" /> },
];

const iconBtn =
  "relative grid h-10 w-10 place-items-center rounded-full text-zinc-700 transition-colors hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400/60 dark:text-zinc-200 dark:hover:bg-zinc-800";

function Tooltip({ label, show }: { label: string; show: boolean }) {
  return (
    <AnimatePresence>
      {show && (
        <motion.span
          role="tooltip"
          initial={{ opacity: 0, y: 4, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 4, scale: 0.95 }}
          transition={{ duration: 0.12 }}
          className="pointer-events-none absolute bottom-full left-0 right-0 z-30 mx-auto mb-2 w-max rounded-lg bg-zinc-900 px-2 py-1 text-[11px] font-medium text-white shadow-md dark:bg-white dark:text-zinc-900"
        >
          {label}
        </motion.span>
      )}
    </AnimatePresence>
  );
}

function compact(n: number) {
  return n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : String(n);
}

export function SharePopover({
  url = "pin.it/7Hk2QmA",
  likes = 1284,
  comments = 36,
  contacts = DEFAULT_CONTACTS,
  apps = DEFAULT_APPS,
  defaultOpen = true,
  defaultSaved = false,
  onShare,
  className,
}: SharePopoverProps) {
  const [open, setOpen] = useState<"share" | "more" | null>(defaultOpen ? "share" : null);
  const [liked, setLiked] = useState(false);
  const [saved, setSaved] = useState(defaultSaved);
  const [copied, setCopied] = useState(false);
  const [query, setQuery] = useState("");
  const [sent, setSent] = useState<Set<string>>(new Set());
  const [flash, setFlash] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [moreActive, setMoreActive] = useState(0);
  const [moreDone, setMoreDone] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const shareRef = useRef<HTMLButtonElement>(null);
  const moreRef = useRef<HTMLButtonElement>(null);
  const moreItemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const popId = useId();
  const moreId = useId();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter((c) => c.name.toLowerCase().includes(q) || c.handle.toLowerCase().includes(q));
  }, [contacts, query]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(null);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(t);
  }, [copied]);

  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 1200);
    return () => clearTimeout(t);
  }, [flash]);

  useEffect(() => {
    if (!moreDone) return;
    const t = setTimeout(() => setMoreDone(null), 1600);
    return () => clearTimeout(t);
  }, [moreDone]);

  const closeAll = (focus?: "share" | "more") => {
    setOpen(null);
    if (focus === "share") shareRef.current?.focus();
    if (focus === "more") moreRef.current?.focus();
  };

  const copy = async () => {
    try {
      await navigator.clipboard?.writeText(`https://${url}`);
    } catch {
      /* clipboard can be unavailable in sandboxed previews; feedback still shows */
    }
    setCopied(true);
    onShare?.("copy");
  };

  const shareTo = (id: string) => {
    setFlash(id);
    onShare?.(id);
  };

  const toggleSent = (handle: string) => {
    setSent((prev) => {
      const next = new Set(prev);
      if (next.has(handle)) next.delete(handle);
      else {
        next.add(handle);
        onShare?.(handle);
      }
      return next;
    });
  };

  const onMoreKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const n = MORE_ITEMS.length;
    let next = -1;
    if (e.key === "ArrowDown") next = (moreActive + 1) % n;
    else if (e.key === "ArrowUp") next = (moreActive - 1 + n) % n;
    else if (e.key === "Escape") {
      e.preventDefault();
      closeAll("more");
      return;
    }
    if (next < 0) return;
    e.preventDefault();
    setMoreActive(next);
    moreItemRefs.current[next]?.focus();
  };

  return (
    <div
      ref={wrapRef}
      className={cn("relative w-full max-w-sm font-sans", className)}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open === "share") {
          e.preventDefault();
          closeAll("share");
        }
      }}
    >
      <div className="flex items-center gap-0.5 rounded-full border border-zinc-200/80 bg-white p-1.5 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_8px_24px_-12px_rgba(0,0,0,0.1)] dark:border-zinc-800 dark:bg-zinc-900 dark:shadow-[0_1px_2px_rgba(0,0,0,0.4)]">
        <motion.button
          type="button"
          aria-label={liked ? "Unlike" : "Like"}
          aria-pressed={liked}
          whileTap={{ scale: 0.88 }}
          onClick={() => setLiked((v) => !v)}
          className={cn(iconBtn, "w-auto gap-1.5 px-3")}
        >
          <motion.span
            key={liked ? "on" : "off"}
            initial={liked ? { scale: 0.4 } : false}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 600, damping: 14 }}
          >
            <Heart
              className={cn("h-5 w-5 transition-colors", liked && "text-rose-500 dark:text-rose-400")}
              fill={liked ? "currentColor" : "none"}
            />
          </motion.span>
          <span className="relative h-4 overflow-hidden text-[13px] font-semibold tabular-nums leading-4">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={liked ? "a" : "b"}
                initial={{ y: liked ? 12 : -12, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: liked ? -12 : 12, opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="block"
              >
                {compact(likes + (liked ? 1 : 0))}
              </motion.span>
            </AnimatePresence>
          </span>
        </motion.button>

        <button type="button" aria-label={`${comments} comments`} className={cn(iconBtn, "w-auto gap-1.5 px-3")}>
          <MessageCircle className="h-5 w-5" />
          <span className="text-[13px] font-semibold tabular-nums">{comments}</span>
        </button>

        <div className="relative">
          <button
            ref={shareRef}
            type="button"
            aria-label="Share"
            aria-haspopup="dialog"
            aria-expanded={open === "share"}
            aria-controls={popId}
            onMouseEnter={() => setHover("share")}
            onMouseLeave={() => setHover(null)}
            onFocus={() => setHover("share")}
            onBlur={() => setHover(null)}
            onClick={() => setOpen((o) => (o === "share" ? null : "share"))}
            className={cn(
              iconBtn,
              open === "share" &&
                "bg-white ring-2 ring-zinc-900 hover:bg-white dark:bg-zinc-900 dark:ring-zinc-100 dark:hover:bg-zinc-900",
            )}
          >
            <Share className="h-5 w-5" />
          </button>
          <Tooltip label="Share" show={hover === "share" && open !== "share"} />
        </div>

        <div className="relative">
          <button
            ref={moreRef}
            type="button"
            aria-label="More options"
            aria-haspopup="menu"
            aria-expanded={open === "more"}
            aria-controls={moreId}
            onMouseEnter={() => setHover("more")}
            onMouseLeave={() => setHover(null)}
            onFocus={() => setHover("more")}
            onBlur={() => setHover(null)}
            onClick={() => {
              setMoreActive(0);
              setOpen((o) => (o === "more" ? null : "more"));
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setOpen("more");
                setMoreActive(0);
                requestAnimationFrame(() => moreItemRefs.current[0]?.focus());
              }
            }}
            className={cn(iconBtn, open === "more" && "bg-zinc-100 dark:bg-zinc-800")}
          >
            <MoreHorizontal className="h-5 w-5" />
          </button>
          <Tooltip label="More" show={hover === "more" && open !== "more"} />
          <AnimatePresence>
            {open === "more" && (
              <motion.div
                id={moreId}
                role="menu"
                aria-label="More options"
                onKeyDown={onMoreKey}
                initial={{ opacity: 0, y: -6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.97 }}
                transition={{ type: "spring", stiffness: 450, damping: 32 }}
                style={{ transformOrigin: "top center" }}
                className="absolute right-0 top-full z-20 mt-3 w-52 rounded-2xl border border-zinc-200/80 bg-white p-1.5 shadow-[0_12px_32px_-8px_rgba(0,0,0,0.14)] dark:border-zinc-800 dark:bg-zinc-900 dark:shadow-[0_12px_32px_-8px_rgba(0,0,0,0.7)]"
              >
                {MORE_ITEMS.map((item, i) => (
                  <button
                    key={item.id}
                    ref={(el) => {
                      moreItemRefs.current[i] = el;
                    }}
                    type="button"
                    role="menuitem"
                    tabIndex={moreActive === i ? 0 : -1}
                    onMouseEnter={() => setMoreActive(i)}
                    onClick={() => {
                      setMoreDone(item.label);
                      closeAll("more");
                    }}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] font-medium outline-none transition-colors",
                      moreActive === i
                        ? "bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-50"
                        : "text-zinc-600 dark:text-zinc-300",
                    )}
                  >
                    <span className="text-zinc-400 dark:text-zinc-500">{item.icon}</span>
                    {item.label}
                  </button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <motion.button
          type="button"
          aria-pressed={saved}
          whileTap={{ scale: 0.94 }}
          onClick={() => setSaved((v) => !v)}
          className={cn(
            "ml-auto inline-flex h-10 min-w-[84px] items-center justify-center gap-1 rounded-full px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-zinc-900",
            saved
              ? "bg-zinc-900 text-white hover:bg-zinc-800 focus-visible:ring-zinc-500 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
              : "bg-[#E60023] text-white hover:bg-[#cc001f] focus-visible:ring-rose-400",
          )}
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={saved ? "saved" : "save"}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.14 }}
              className="inline-flex items-center gap-1"
            >
              {saved && <Check className="h-4 w-4" strokeWidth={3} />}
              {saved ? "Saved" : "Save"}
            </motion.span>
          </AnimatePresence>
        </motion.button>
      </div>


      <AnimatePresence>
        {moreDone && !open && (
          <motion.p
            role="status"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="absolute left-0 right-0 top-full mt-3 text-center text-xs text-zinc-500 dark:text-zinc-400"
          >
            {moreDone} — done
          </motion.p>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {open === "share" && (
          <motion.div
            id={popId}
            role="dialog"
            aria-label="Share this Pin"
            initial={{ opacity: 0, y: -8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 420, damping: 32 }}
            style={{ transformOrigin: "top center" }}
            className="absolute inset-x-0 top-full z-20 mt-2 rounded-3xl border border-zinc-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_20px_48px_-16px_rgba(0,0,0,0.18)] dark:border-zinc-800 dark:bg-zinc-900 dark:shadow-[0_20px_48px_-16px_rgba(0,0,0,0.75)]"
          >
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">Share</p>
              <button
                type="button"
                aria-label="Close share"
                onClick={() => closeAll("share")}
                className="grid h-7 w-7 place-items-center rounded-full text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400/60 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 flex justify-between">
              {apps.map((a, i) => (
                <motion.button
                  key={a.id}
                  type="button"
                  aria-label={`Share to ${a.label}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.03 * i }}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.92 }}
                  onClick={() => shareTo(a.id)}
                  className="group flex w-14 flex-col items-center gap-1.5 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-zinc-400/60"
                >
                  <span
                    className={cn(
                      "relative grid h-11 w-11 place-items-center overflow-hidden rounded-full shadow-sm transition-shadow group-hover:shadow-md",
                      a.className,
                    )}
                  >
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span
                        key={flash === a.id ? "ok" : "icon"}
                        initial={{ scale: 0.5, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0.5, opacity: 0 }}
                        transition={{ duration: 0.14 }}
                        className="grid place-items-center"
                      >
                        {flash === a.id ? <Check className="h-5 w-5" strokeWidth={3} /> : a.icon}
                      </motion.span>
                    </AnimatePresence>
                  </span>
                  <span className="text-[10px] text-zinc-500 dark:text-zinc-400">{a.label}</span>
                </motion.button>
              ))}
            </div>

            <div className="mt-4 flex items-center gap-2 rounded-2xl border border-zinc-200 bg-zinc-50 py-1 pl-3 pr-1 dark:border-zinc-700 dark:bg-zinc-800/60">
              <Link2 className="h-4 w-4 shrink-0 text-zinc-400 dark:text-zinc-500" />
              <input
                readOnly
                value={url}
                aria-label="Pin link"
                onFocus={(e) => e.currentTarget.select()}
                className="min-w-0 flex-1 bg-transparent text-[13px] text-zinc-600 outline-none dark:text-zinc-300"
              />
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={copy}
                className={cn(
                  "inline-flex h-8 min-w-[88px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400/60",
                  copied
                    ? "bg-emerald-500 text-white dark:bg-emerald-500"
                    : "bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white",
                )}
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={copied ? "c" : "n"}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.12 }}
                    className="inline-flex items-center gap-1.5"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? "Copied!" : "Copy"}
                  </motion.span>
                </AnimatePresence>
              </motion.button>
            </div>

            <div className="mt-3 flex items-center gap-2 rounded-2xl border border-zinc-200 px-3 focus-within:border-zinc-300 focus-within:ring-4 focus-within:ring-zinc-100 dark:border-zinc-700 dark:focus-within:border-zinc-600 dark:focus-within:ring-zinc-800">
              <Search className="h-4 w-4 shrink-0 text-zinc-400 dark:text-zinc-500" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by name or email"
                aria-label="Search contacts"
                className="h-9 min-w-0 flex-1 bg-transparent text-[13px] text-zinc-800 outline-none placeholder:text-zinc-400 dark:text-zinc-100 dark:placeholder:text-zinc-500"
              />
            </div>

            <ul className="mt-2 h-[112px] space-y-0.5 overflow-y-auto pr-0.5 [scrollbar-width:thin]">
              <AnimatePresence initial={false}>
                {filtered.map((c) => {
                  const isSent = sent.has(c.handle);
                  return (
                    <motion.li
                      key={c.handle}
                      layout
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.15 }}
                      className="flex items-center gap-2.5 rounded-xl px-1.5 py-1.5 transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
                    >
                      <img src={c.avatar} alt="" className="h-8 w-8 rounded-full object-cover" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-medium text-zinc-800 dark:text-zinc-100">{c.name}</p>
                        <p className="truncate text-[11px] text-zinc-400 dark:text-zinc-500">{c.handle}</p>
                      </div>
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.94 }}
                        aria-label={isSent ? `Undo send to ${c.name}` : `Send to ${c.name}`}
                        onClick={() => toggleSent(c.handle)}
                        className={cn(
                          "inline-flex h-7 items-center gap-1 rounded-full px-3 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400/60",
                          isSent
                            ? "bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400"
                            : "bg-[#E60023] text-white hover:bg-[#cc001f]",
                        )}
                      >
                        {isSent ? <Check className="h-3 w-3" strokeWidth={3} /> : <Send className="h-3 w-3" />}
                        {isSent ? "Sent" : "Send"}
                      </motion.button>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
              {filtered.length === 0 && (
                <li className="px-2 py-6 text-center text-xs text-zinc-400 dark:text-zinc-500">
                  No one matches “{query}”
                </li>
              )}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default SharePopover;
