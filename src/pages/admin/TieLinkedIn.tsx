import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, CheckCircle2, ChevronLeft, ChevronRight, Download, ExternalLink, Loader2, Pencil, Search, Upload, UserX, XCircle } from "lucide-react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { Navbar } from "@/components/Navbar";
import { PageSeo } from "@/components/seo/PageSeo";
import { supabase } from "@/integrations/supabase/client";
import { isAdmin, hasTieAccess, claimTieAccessCode } from "@/lib/devApps";
import { cn } from "@/lib/utils";

/*
 * TiE Global Summit 2026 (Indore, 13–15 Dec): every attendee from the organiser's list with the
 * LinkedIn profile we found for them, and an approval queue. Admins only: the page checks the
 * admin role and the table's row-level security lets no one else read or change a row
 * (supabase/migrations/20261205180000_tie_linkedin_review.sql). Not in src/lib/seo/pages.ts.
 *
 * Keys: A approve · R wrong person · N not on LinkedIn · 1–4 pick a profile · O open · J/K next/previous.
 */

type Alt = { url: string; name?: string; headline?: string; location?: string; score?: number; why?: string };
type Row = {
  id: string; sort_order: number; duplicate_of: string | null; name: string; first_name: string | null; last_name: string | null; email: string | null; phone: string | null;
  company: string | null; designation: string | null; email_domain: string | null; chapter: string | null;
  member_type: string | null; ticket: string | null; city: string | null; interests: string | null; purchaser_name: string | null;
  candidate_url: string | null; candidate_name: string | null; candidate_headline: string | null; candidate_location: string | null;
  candidate_source: string | null; other_candidates: Alt[] | null; match_confidence: "high" | "medium" | "low" | null;
  searched_at: string | null; booked_by_other: boolean; search_clues: Clues | null; status: Status; linkedin_url: string | null; notes: string | null; reviewed_at: string | null;
};
type Clues = { first?: string; last?: string; comp?: string[]; stem?: string; loc?: string[] };
type Status = "pending" | "candidate" | "approved" | "rejected" | "not_found";

const TABLE = "tie_attendees";
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- table is not in the generated types yet
const db = () => supabase.from(TABLE as never) as any;

const STATUS_LABEL: Record<Status, string> = {
  candidate: "To approve", pending: "No match yet", approved: "Approved", rejected: "Wrong, needs a new match", not_found: "Not on LinkedIn",
};
const STATUS_STYLE: Record<Status, string> = {
  candidate: "bg-sky", pending: "bg-card", approved: "bg-lime", rejected: "bg-coral", not_found: "bg-secondary",
};
const TABS: { id: "all" | Status; label: string }[] = [
  { id: "candidate", label: "To approve" }, { id: "rejected", label: "Wrong" }, { id: "pending", label: "No match yet" },
  { id: "approved", label: "Approved" }, { id: "not_found", label: "Not on LinkedIn" }, { id: "all", label: "All" },
];
const ROSTER_COLS = ["id", "sort_order", "source_row", "duplicate_of", "name", "first_name", "last_name", "email", "phone", "company", "designation", "email_domain", "chapter", "member_type", "ticket", "city", "interests", "purchaser_name", "search_clues", "booked_by_other"];

function liUrl(u: string | null | undefined): string {
  const m = (u || "").trim().match(/linkedin\.com\/in\/([^/?#\s]+)/i);
  return m ? `https://www.linkedin.com/in/${decodeURIComponent(m[1])}/` : "";
}
const safe = (u: string | null | undefined) => (u && /^https:\/\//.test(u) ? u : undefined);
const searchUrl = (r: Row) =>
  "https://www.linkedin.com/search/results/people/?keywords=" + encodeURIComponent([r.name, r.company || (r.email_domain || "").split(".")[0]].filter(Boolean).join(" "));

function choices(r: Row): Alt[] {
  const list: Alt[] = [];
  if (r.candidate_url) list.push({ url: r.candidate_url, name: r.candidate_name ?? undefined, headline: r.candidate_headline ?? undefined, location: r.candidate_location ?? undefined });
  for (const a of r.other_candidates ?? []) if (a?.url && !list.some((x) => liUrl(x.url) === liUrl(a.url))) list.push(a);
  return list;
}


/* What this attendee and a profile have in common: name, company (billing name or email domain),
   location (city or TiE chapter) and TiE itself. Shown as ticks and as highlighted words. */
const GENERIC = new Set("private pvt ltd limited llp inc co company corp india group the and of services solutions technologies technology tech global consulting ventures capital partners".split(" "));
const fold = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
function cluesFor(r: Row) {
  const c = r.search_clues ?? {};
  const words = (t?: string | null) => fold(t ?? "").split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !GENERIC.has(w));
  const nameWords = words(r.name);
  const comp = [...new Set([...(c.comp ?? []), ...words(r.company)])].filter((w) => !nameWords.includes(w));
  const stem = c.stem || fold((r.email_domain ?? "").split(".")[0]);
  const loc = [...new Set([...(c.loc ?? []), r.city ?? "", (r.chapter ?? "").replace(/^TiE\s+/i, "")].map((x) => x.trim()).filter((x) => x.length >= 3))];
  return { first: c.first || fold(r.first_name ?? r.name.split(" ")[0] ?? ""), last: c.last || fold(r.last_name ?? ""), comp, stem: stem.length >= 4 ? stem : "", loc };
}
type Clue = ReturnType<typeof cluesFor>;
function commonPoints(cl: Clue, o: Alt) {
  const nameT = fold(o.name ?? "").split(/[^a-z]+/);
  const text = fold([o.name, o.headline, o.location].join(" | "));
  const squashed = text.replace(/[^a-z0-9]/g, "");
  const tokens = text.split(/[^a-z0-9]+/);
  const pts: string[] = [];
  if (nameT.includes(cl.first) && (!cl.last || nameT.includes(cl.last))) pts.push("Name");
  if (cl.comp.some((w) => text.includes(w)) || (cl.stem && (squashed.includes(cl.stem) || tokens.some((t) => t.length >= 5 && (cl.stem.startsWith(t) || t.startsWith(cl.stem)) && t !== cl.first && t !== cl.last)))) pts.push("Company");
  if (cl.loc.some((l) => text.includes(fold(l)))) pts.push("Location");
  if (/\btie\b/.test(text)) pts.push("TiE");
  return pts;
}
function highlight(text: string | undefined, cl: Clue): ReactNode {
  if (!text) return null;
  const terms = [...cl.comp, ...cl.loc, cl.stem, "TiE"].filter((t) => t && t.length >= 3).map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!terms.length) return text;
  const re = new RegExp(`(${terms.join("|")})`, "ig");
  return text.split(re).map((part, i) => (i % 2 ? <mark key={i} className="rounded bg-sun px-0.5 text-ink">{part}</mark> : part));
}

/*
 * Sync with the LinkedIn search tab. The search runs in a linkedin.com tab (its script is added by
 * Claude in Chrome) and opens this page with ?sync=1. The two pages talk with postMessage only:
 * this page sends the next people to search (A to Z) and saves the profiles the tab found.
 */
// The search can run from a LinkedIn tab or a Google tab (Google first: it has no LinkedIn search limit).
const SEARCH_ORIGINS = ["https://www.linkedin.com", "https://www.google.com"];
type Found = { u: string; n?: string; h?: string; l?: string; s?: number; why?: string };
type SearchResult = { id: string; src?: string; q?: string[]; conf?: Row["match_confidence"]; best?: Found | null; alts?: Found[] };

function useLinkedInSync(enabled: boolean, onSaved: () => void) {
  const [state, setState] = useState({ linked: false, saved: 0, sent: 0, last: "" });
  const sentIds = useRef(new Set<string>());
  useEffect(() => {
    const opener = window.opener as Window | null;
    if (!enabled || !opener) return;
    let busy = false;
    // postMessage drops a message whose target origin does not match, so only the real opener receives it
    const send = (msg: unknown) => SEARCH_ORIGINS.forEach((o) => opener.postMessage(msg, o));
    const sendQueue = async (need: number) => {
      if (need > 15) return;
      const { data } = await db().select("id, search_clues, email_domain, chapter").is("searched_at", null).is("duplicate_of", null).in("status", ["pending", "candidate"]).is("reviewed_at", null)
        .not("search_clues", "is", null).order("sort_order").limit(60);
      // the full email domain (e.g. in.gt.com) goes into the Google query, as a person would type it
      const items = ((data ?? []) as { id: string; search_clues: Record<string, unknown>; email_domain: string | null; chapter: string | null }[])
        .filter((r) => !sentIds.current.has(r.id)).slice(0, 40)
        .map((r) => ({ ...r.search_clues, id: r.id, domain: r.email_domain ?? "", chapter: r.chapter ?? "" }));
      items.forEach((i) => sentIds.current.add(i.id as string));
      if (items.length) send({ type: "tgs-queue", items });
      setState((s) => ({ ...s, sent: s.sent + items.length }));
    };
    const RANK: Record<string, number> = { high: 3, medium: 2, low: 1 };
    const save = async (results: SearchResult[]) => {
      const ok: string[] = [];
      for (const r of results) {
        if (!/^TGS\d{3,4}$/.test(r.id)) continue;
        const via = r.src === "google" ? "Google" : "LinkedIn";
        const tried = (r.q ?? []).join(" / ");
        const b = r.best && liUrl(r.best.u) ? r.best : null;
        const toAlt = (a: Found): Alt => ({ url: liUrl(a.u), name: a.n, headline: a.h, location: a.l, score: a.s, why: a.why });
        const found = [...(b ? [b] : []), ...(r.alts ?? [])].filter((a) => liUrl(a.u)).map(toAlt);
        // what the row already has: a new search only replaces it when it is stronger
        const { data: cur } = await db().select("candidate_url, candidate_name, candidate_headline, candidate_location, candidate_source, other_candidates, match_confidence, status, reviewed_at").eq("id", r.id).maybeSingle();
        if (cur?.reviewed_at) { ok.push(r.id); continue; } // an admin already decided: never touch it
        const had: Alt[] = cur?.candidate_url ? [{ url: liUrl(cur.candidate_url), name: cur.candidate_name ?? undefined, headline: cur.candidate_headline ?? undefined, location: cur.candidate_location ?? undefined }, ...((cur.other_candidates as Alt[] | null) ?? [])] : [];
        const newRank = b ? RANK[r.conf ?? "low"] ?? 1 : 0;
        const oldRank = cur?.candidate_url ? RANK[cur.match_confidence ?? "low"] ?? 1 : 0;
        const better = newRank > oldRank;
        const ordered = better ? [...found, ...had] : [...had, ...found];
        const seen = new Set<string>();
        const merged = ordered.filter((a) => a.url && !seen.has(a.url) && (seen.add(a.url), true));
        const [first, ...rest] = merged;
        const patch = first ? {
          candidate_url: first.url, candidate_name: first.name ?? null, candidate_headline: first.headline ?? null, candidate_location: first.location ?? null,
          candidate_source: better ? `${via} search, matched on ${b?.why ?? "name"} (searched: ${tried})` : `${cur?.candidate_source ?? ""} · also checked on ${via}`.replace(/^ · /, ""),
          other_candidates: rest.slice(0, 5), match_confidence: better ? r.conf ?? "low" : cur?.match_confidence ?? null,
          searched_at: new Date().toISOString(), status: "candidate",
        } : {
          candidate_source: `${via} search found no one who fits (searched: ${tried})`, searched_at: new Date().toISOString(), status: "pending",
        };
        const { error } = await db().update(patch).or(`id.eq.${r.id},duplicate_of.eq.${r.id}`).in("status", ["pending", "candidate", "rejected"]).is("reviewed_at", null);
        if (!error) ok.push(r.id);
      }
      return ok;
    };
    const onMsg = async (e: MessageEvent) => {
      if (!SEARCH_ORIGINS.includes(e.origin) || e.source !== opener || busy) return;
      const m = e.data as { type?: string; results?: SearchResult[]; need?: number };
      if (m?.type !== "tgs-results") return;
      busy = true;
      try {
        const ok = await save(Array.isArray(m.results) ? m.results.slice(0, 200) : []);
        send({ type: "tgs-saved", ids: ok });
        setState((s) => ({ linked: true, saved: s.saved + ok.length, sent: s.sent, last: new Date().toLocaleTimeString() }));
        if (ok.length) onSaved();
        await sendQueue(typeof m.need === "number" ? m.need : 0);
      } finally { busy = false; }
    };
    window.addEventListener("message", onMsg);
    send({ type: "tgs-hello" });
    return () => window.removeEventListener("message", onMsg);
  }, [enabled, onSaved]);
  return state;
}

function TieAccessCodeGate({ onGranted }: { onGranted: () => void }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const submit = async () => {
    if (!code.trim()) return;
    setBusy(true); setErr("");
    const r = await claimTieAccessCode(code.trim());
    setBusy(false);
    if (r.ok) onGranted(); else setErr(r.error || "Invalid code");
  };
  return (
    <div className="mx-auto max-w-sm space-y-4 p-8">
      <h2 className="font-display text-lg font-bold">TiE Global Summit 2026</h2>
      <p className="text-sm text-muted-foreground">Enter your personal member ID (e.g. TIE-A3K9) or the shared access code to view attendee LinkedIn profiles.</p>
      <input value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()}
        placeholder="Member ID or access code" className="w-full rounded-lg border-2 border-ink bg-background px-3 py-2 text-sm" autoFocus />
      {err && <p className="text-sm font-semibold text-destructive">{err}</p>}
      <button type="button" onClick={submit} disabled={busy || !code.trim()}
        className="inline-flex items-center gap-2 rounded-full border-2 border-ink bg-sun px-5 py-2 font-bold shadow-block-sm disabled:opacity-50">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Access
      </button>
    </div>
  );
}

export default function TieLinkedIn() {
  const access = useQuery({ queryKey: ["tie-access"], queryFn: hasTieAccess, staleTime: 10 * 60 * 1000 });
  const isAdminUser = access.data === "admin";
  const isViewer = access.data === "viewer";
  const hasAccess = isAdminUser || isViewer;
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"all" | Status>("candidate");
  const [q, setQ] = useState("");
  const [chapter, setChapter] = useState("");
  const [conf, setConf] = useState("");
  const [curId, setCurId] = useState<string | null>(null);
  const [picked, setPicked] = useState("");
  const [paste, setPaste] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const all: Row[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await db().select("*").order("sort_order").range(from, from + 999);
      if (error) { toast.error(error.message); break; }
      all.push(...(data as Row[]));
      if (!data || data.length < 1000) break;
    }
    setRows(all);
    setLoading(false);
  }, []);
  useEffect(() => { if (admin.data === true) load(); }, [admin.data, load]);
  const syncMode = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("sync") === "1";
  const reloadSoon = useRef<number>();
  const onSaved = useCallback(() => { window.clearTimeout(reloadSoon.current); reloadSoon.current = window.setTimeout(load, 4000); }, [load]);
  const sync = useLinkedInSync(admin.data === true && syncMode, onSaved);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: rows.length };
    for (const r of rows) c[r.status] = (c[r.status] || 0) + 1;
    return c;
  }, [rows]);
  const chapters = useMemo(() => [...new Set(rows.map((r) => r.chapter).filter(Boolean) as string[])].sort(), [rows]);
  const view = useMemo(() => {
    const s = q.trim().toLowerCase();
    return rows.filter((r) =>
      (tab === "all" || r.status === tab) && (!chapter || r.chapter === chapter) && (!conf || r.match_confidence === conf) &&
      (!s || [r.name, r.company, r.email, r.email_domain, r.chapter, r.id].join(" ").toLowerCase().includes(s)));
  }, [rows, tab, q, chapter, conf]);
  const cur = useMemo(() => rows.find((r) => r.id === curId) ?? view[0] ?? null, [rows, curId, view]);
  const opts = useMemo(() => (cur ? choices(cur) : []), [cur]);
  const clue = useMemo(() => (cur ? cluesFor(cur) : null), [cur]);

  useEffect(() => {
    if (!cur) return;
    setPicked(liUrl(cur.linkedin_url) || liUrl(opts[0]?.url) || "");
    setPaste(""); setNotes(cur.notes ?? ""); setEditing(false);
  }, [cur?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const goNext = (from: Row) => {
    const i = view.findIndex((r) => r.id === from.id);
    const next = view.slice(i + 1).find((r) => r.id !== from.id) ?? null;
    setCurId(next?.id ?? null);
  };
  const step = (d: number) => {
    if (!cur) return;
    const i = view.findIndex((r) => r.id === cur.id);
    const n = view[Math.min(view.length - 1, Math.max(0, i + d))];
    if (n) setCurId(n.id);
  };

  // Writes go to this row and to its repeat tickets (same name and email) so they never disagree.
  const save = async (r: Row, patch: Partial<Row>, msg: string) => {
    setBusy(true);
    const { data: u } = await supabase.auth.getUser();
    const full = { ...patch, reviewed_by: u.user?.id ?? null, reviewed_at: new Date().toISOString() };
    const main = r.duplicate_of ?? r.id;
    const { error } = await db().update(full).or(`id.eq.${main},duplicate_of.eq.${main}`);
    setBusy(false);
    if (error) { toast.error(error.message); return false; }
    setRows((rs) => rs.map((x) => (x.id === main || x.duplicate_of === main ? { ...x, ...(full as Partial<Row>) } : x)));
    toast.success(msg);
    return true;
  };

  const approve = async () => {
    if (!cur) return;
    const url = liUrl(paste) || picked;
    if (!url) { toast.error("Pick a profile or paste a LinkedIn link first"); return; }
    if (await save(cur, { status: "approved", linkedin_url: url, notes: notes || null }, `${cur.name}: approved`)) goNext(cur);
  };
  const wrong = async () => {
    if (!cur) return;
    const rest = opts.filter((o) => liUrl(o.url) !== picked);
    const [first, ...others] = rest;
    const patch: Partial<Row> = first
      ? { status: "candidate", candidate_url: first.url, candidate_name: first.name ?? null, candidate_headline: first.headline ?? null, candidate_location: first.location ?? null, other_candidates: others, linkedin_url: null, notes: notes || null }
      : { status: "rejected", candidate_url: null, candidate_name: null, candidate_headline: null, candidate_location: null, other_candidates: [], linkedin_url: null, notes: notes || null };
    if (await save(cur, patch, first ? "Removed. Showing the next match" : `${cur.name}: marked wrong, needs a new search`) && !first) goNext(cur);
  };
  const notFound = async () => {
    if (!cur) return;
    if (await save(cur, { status: "not_found", linkedin_url: null, notes: notes || null }, `${cur.name}: not on LinkedIn`)) goNext(cur);
  };
  const open = (u?: string) => { const s = safe(u); if (s) window.open(s, "tgs-linkedin", "noopener"); };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.matches("input, textarea, select") || e.metaKey || e.ctrlKey || e.altKey || busy) return;
      const k = e.key.toLowerCase();
      if (isAdminUser && k === "a") approve(); else if (isAdminUser && k === "r") wrong(); else if (isAdminUser && k === "n") notFound();
      else if (k === "o") open(picked); else if (k === "j" || k === "arrowdown") step(1); else if (k === "k" || k === "arrowup") step(-1);
      else if (/^[1-4]$/.test(k) && opts[+k - 1]) { setPicked(liUrl(opts[+k - 1].url)); open(opts[+k - 1].url); }
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const importFile = async (f: File) => {
    try {
      const list = JSON.parse(await f.text()) as Record<string, unknown>[];
      if (!Array.isArray(list) || !list.every((x) => typeof x.id === "string" && typeof x.name === "string")) throw new Error("Not an attendee list");
      const clean = list.map((x) => Object.fromEntries(ROSTER_COLS.filter((c) => c in x).map((c) => [c, x[c] === "" ? null : x[c]])));
      clean.sort((a, b) => (a.duplicate_of ? 1 : 0) - (b.duplicate_of ? 1 : 0)); // first tickets before repeat tickets
      for (let i = 0; i < clean.length; i += 200) {
        const { error } = await db().upsert(clean.slice(i, i + 200), { onConflict: "id" });
        if (error) throw error;
      }
      toast.success(`Imported ${clean.length} attendees`);
      load();
    } catch (e) { toast.error(e instanceof Error ? e.message : String(e)); }
  };

  const exportCsv = () => {
    const cols = ["id", "name", "email", "phone", "company", "designation", "chapter", "member_type", "ticket", "city", "status", "linkedin_url", "candidate_url", "match_confidence", "notes", "reviewed_at"] as const;
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csv = [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "TGS 2026 attendees LinkedIn.csv";
    a.click();
  };

  const done = (counts.approved || 0) + (counts.not_found || 0);
  const dupOf = cur?.duplicate_of ? rows.find((r) => r.id === cur.duplicate_of) : null;
  const repeats = cur ? rows.filter((r) => r.duplicate_of === (cur.duplicate_of ?? cur.id) && r.id !== cur.id).length : 0;

  const showOnlyApproved = cur?.status === "approved" && !!safe(cur.linkedin_url) && !editing;
  const statsLine = `${counts.approved || 0} approved · ${counts.candidate || 0} to approve · ${counts.pending || 0} no match yet · ${counts.not_found || 0} not on LinkedIn · ${counts.all || 0} attendees`;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background">
      <PageSeo title="TiE attendees LinkedIn | EZYOURLIFE" description="Private admin page." path="/admin/tie-linkedin" noindex />
      <Navbar />
      <main className="mx-auto flex min-h-0 w-full max-w-[1500px] flex-1 flex-col gap-3 px-4 py-3">
        {access.isLoading && <p className="p-8">Checking your access…</p>}
        {!access.isLoading && !hasAccess && <TieAccessCodeGate onGranted={() => access.refetch()} />}
        {hasAccess && (
          <>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <h1 className="font-display text-lg font-bold">TiE Global Summit 2026 · LinkedIn check</h1>
              <div className="flex min-w-[220px] flex-1 items-center gap-3">
                <div className="h-2.5 flex-1 overflow-hidden rounded-full border-2 border-ink bg-background" role="progressbar" aria-valuenow={done} aria-valuemax={counts.all || 0} aria-label="Checked">
                  <div className="h-full bg-lime transition-all" style={{ width: `${counts.all ? (done / counts.all) * 100 : 0}%` }} />
                </div>
                <span className="whitespace-nowrap text-xs text-muted-foreground">{statsLine}</span>
              </div>
              {isAdminUser && (
                <>
                  <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" aria-label="Import attendee list"
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = ""; }} />
                  <button type="button" onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-1 rounded-full border-2 border-ink bg-card px-3 py-1 text-xs font-bold hover:bg-secondary">
                    <Upload className="h-3.5 w-3.5" aria-hidden /> Import
                  </button>
                  <button type="button" onClick={exportCsv} disabled={!rows.length} className="inline-flex items-center gap-1 rounded-full border-2 border-ink bg-card px-3 py-1 text-xs font-bold hover:bg-secondary disabled:opacity-50">
                    <Download className="h-3.5 w-3.5" aria-hidden /> Export CSV
                  </button>
                </>
              )}
            </div>
            {isAdminUser && syncMode && (
              <p role="status" className="rounded-lg border-2 border-ink bg-sky px-3 py-1 text-xs font-semibold">
                {sync.linked ? `Linked to the LinkedIn search tab · ${sync.saved} saved · ${sync.sent} sent · ${sync.last}` : "Waiting for the LinkedIn search tab…"}
              </p>
            )}

            {loading ? (
              <p className="flex items-center gap-2 p-8"><Loader2 className="h-4 w-4 animate-spin" /> Loading attendees…</p>
            ) : !rows.length ? (
              <div className="block-card bg-card p-6">
                <h2 className="font-display text-lg font-bold">No attendees yet</h2>
                <p className="mt-1 text-muted-foreground">Use Import with the attendee file (JSON) to load all 959 rows.</p>
              </div>
            ) : (
              <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[280px_minmax(0,1fr)]">
                {/* list */}
                <section aria-label="Attendees" className="block-card flex min-h-0 flex-col overflow-hidden bg-card">
                  <div className="space-y-2 border-b-2 border-ink p-2.5">
                    <div className="flex flex-wrap gap-1" role="tablist" aria-label="Status">
                      {TABS.map((t) => (
                        <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => { setTab(t.id); setCurId(null); }}
                          className={cn("rounded-full border-2 border-ink px-2 py-0.5 text-[11px] font-bold", tab === t.id ? "bg-sun" : "bg-card hover:bg-secondary")}>
                          {t.label} {counts[t.id] || 0}
                        </button>
                      ))}
                    </div>
                    <label className="flex items-center gap-2 rounded-lg border-2 border-ink bg-background px-2">
                      <Search className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                      <input value={q} onChange={(e) => { setQ(e.target.value); setCurId(null); }} placeholder="Name, company, chapter" aria-label="Search attendees" className="w-full bg-transparent py-1 text-sm outline-none" />
                    </label>
                    <div className="flex gap-1.5">
                      <select value={chapter} onChange={(e) => { setChapter(e.target.value); setCurId(null); }} aria-label="Chapter" className="min-w-0 flex-1 rounded-lg border-2 border-ink bg-background px-1.5 py-0.5 text-xs">
                        <option value="">All chapters</option>
                        {chapters.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                      <select value={conf} onChange={(e) => { setConf(e.target.value); setCurId(null); }} aria-label="Match strength" className="rounded-lg border-2 border-ink bg-background px-1.5 py-0.5 text-xs">
                        <option value="">Any match</option><option value="high">Strong</option><option value="medium">Medium</option><option value="low">Weak</option>
                      </select>
                    </div>
                  </div>
                  <ul className="min-h-0 flex-1 overflow-y-auto">
                    {view.map((r) => (
                      <li key={r.id}>
                        <button type="button" onClick={() => setCurId(r.id)} aria-current={cur?.id === r.id}
                          className={cn("flex w-full items-center gap-2 border-b border-border px-2.5 py-1.5 text-left hover:bg-secondary", cur?.id === r.id && "bg-secondary shadow-[inset_4px_0_0_hsl(var(--ink))]")}>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold">{r.name}</span>
                            <span className="block truncate text-[11px] text-muted-foreground">{[r.company || r.email_domain, r.chapter].filter(Boolean).join(" · ") || r.email}</span>
                          </span>
                          {r.status === "approved" ? <Check className="h-4 w-4 shrink-0" aria-label="Approved" />
                            : r.match_confidence ? <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full border border-ink", r.match_confidence === "high" ? "bg-lime" : r.match_confidence === "medium" ? "bg-sun" : "bg-coral")} aria-label={`${r.match_confidence} match`} /> : null}
                        </button>
                      </li>
                    ))}
                    {!view.length && <li className="p-4 text-sm text-muted-foreground">Nobody here.</li>}
                  </ul>
                </section>

                {cur && clue ? (
                  <section aria-label={`Attendee ${cur.name}`} className="block-card grid min-h-0 overflow-hidden bg-card md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
                    {/* attendee */}
                    <div className="flex min-h-0 flex-col border-b-2 border-ink p-4 md:border-b-0 md:border-r-2">
                      <div className="flex items-start gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] text-muted-foreground">{cur.id} · {cur.ticket}</p>
                          <h2 className="font-display text-2xl font-bold leading-tight">{cur.name}</h2>
                          <p className="text-sm text-muted-foreground">{[cur.designation, cur.company || cur.email_domain].filter(Boolean).join(" · ") || "No company given"}</p>
                        </div>
                        <button type="button" onClick={() => step(-1)} aria-label="Previous attendee" className="rounded-full border-2 border-ink p-1 hover:bg-secondary"><ChevronLeft className="h-4 w-4" /></button>
                        <button type="button" onClick={() => step(1)} aria-label="Next attendee" className="rounded-full border-2 border-ink p-1 hover:bg-secondary"><ChevronRight className="h-4 w-4" /></button>
                      </div>
                      <p className="mt-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Clues we match on</p>
                      <dl className="mt-1 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
                        {([["Company", cur.company || "—"], ["Email domain", cur.email_domain || "personal email"], ["Chapter", cur.chapter || "—"], ["City", cur.city || "—"]] as const).map(([k, v]) => (
                          <div key={k} className="min-w-0"><dt className="text-[11px] text-muted-foreground">{k}</dt><dd className="truncate font-semibold" title={v}>{v}</dd></div>
                        ))}
                      </dl>
                      <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 border-t border-border pt-2 text-xs">
                        {([["Email", cur.email], ["Phone", cur.phone], ["Member type", cur.member_type], ["Booked by", cur.booked_by_other ? cur.purchaser_name : "Self"], ["Wants", cur.interests?.replace(/;/g, ", ")]] as const).map(([k, v]) => (
                          <div key={k} className={cn("min-w-0", k === "Wants" && "col-span-2")}><dt className="text-[11px] text-muted-foreground">{k}</dt><dd className="truncate" title={v ?? ""}>{v || "—"}</dd></div>
                        ))}
                      </dl>
                      {(dupOf || repeats > 0) && (
                        <p className="mt-2 text-xs">{dupOf ? <>Second ticket of <button type="button" className="underline" onClick={() => setCurId(dupOf.id)}>{dupOf.id}</button>. One decision covers both.</> : `${repeats + 1} tickets. One decision covers all.`}</p>
                      )}
                      {isAdminUser && (
                        <>
                          <label htmlFor="tie-notes" className="mt-auto pt-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Notes for the meeting</label>
                          <textarea id="tie-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="e.g. Fintech founder, meet on day 2"
                            className="mt-1 w-full resize-none rounded-lg border-2 border-ink bg-background px-2.5 py-1.5 text-sm" />
                        </>
                      )}
                      {isViewer && notes && (
                        <>
                          <p className="mt-auto pt-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Notes</p>
                          <p className="mt-1 text-sm text-muted-foreground">{notes}</p>
                        </>
                      )}
                    </div>

                    {/* profiles */}
                    <div className="flex min-h-0 flex-col p-4">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{showOnlyApproved ? "Approved LinkedIn profile" : "LinkedIn profiles found"}</h3>
                        {!showOnlyApproved && cur.match_confidence && (
                          <span className={cn("rounded-full border-2 border-ink px-2 py-0.5 text-[11px] font-bold", cur.match_confidence === "high" ? "bg-lime" : cur.match_confidence === "medium" ? "bg-sun" : "bg-coral")}>
                            {cur.match_confidence === "high" ? "Strong match" : cur.match_confidence === "medium" ? "Medium match" : "Weak match"}
                          </span>
                        )}
                      </div>

                      {showOnlyApproved ? (
                        <div className="mt-2 rounded-xl border-2 border-ink bg-lime/30 p-4 shadow-block-sm">
                          <p className="flex items-center gap-2 font-bold"><CheckCircle2 className="h-5 w-5" aria-hidden /> Approved</p>
                          <a href={safe(cur.linkedin_url)} target="tgs-linkedin" rel="noopener noreferrer" className="mt-1 block break-all text-lg font-semibold underline">{cur.linkedin_url!.replace("https://www.", "")}</a>
                          {(() => {
                            const a = opts.find((o) => liUrl(o.url) === liUrl(cur.linkedin_url));
                            if (!a) return null;
                            const pts = commonPoints(clue, a);
                            return (
                              <div className="mt-2 text-sm">
                                <p className="font-semibold">{a.name}</p>
                                {a.headline && <p className="text-muted-foreground">{highlight(a.headline, clue)}</p>}
                                {a.location && <p className="text-xs text-muted-foreground">{highlight(a.location, clue)}</p>}
                                {pts.length > 0 && <p className="mt-1.5 flex flex-wrap gap-1">{pts.map((p) => <span key={p} className="inline-flex items-center gap-0.5 rounded-full border border-ink bg-card px-2 py-0.5 text-[11px] font-bold"><Check className="h-3 w-3" aria-hidden />{p}</span>)}</p>}
                              </div>
                            );
                          })()}
                          {isAdminUser && (
                            <button type="button" onClick={() => setEditing(true)} className="mt-3 inline-flex items-center gap-1 rounded-full border-2 border-ink bg-card px-3 py-1 text-xs font-bold hover:bg-secondary">
                              <Pencil className="h-3.5 w-3.5" aria-hidden /> Change
                            </button>
                          )}
                        </div>
                      ) : (
                        <>
                          <ul className="mt-2 min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
                            {opts.map((o, i) => {
                              const u = liUrl(o.url);
                              const pts = commonPoints(clue, o);
                              return (
                                <li key={u}>
                                  <div role="radio" aria-checked={picked === u} tabIndex={0} onClick={() => setPicked(u)} onKeyDown={(e) => { if (e.key === " ") { e.preventDefault(); setPicked(u); } }}
                                    className={cn("flex cursor-pointer gap-3 rounded-xl border-2 border-ink p-2.5", picked === u ? "bg-sky/40 shadow-block-sm" : "bg-background hover:bg-secondary")}>
                                    <span className={cn("mt-1 h-4 w-4 shrink-0 rounded-full border-2 border-ink", picked === u && "bg-ink shadow-[inset_0_0_0_3px_hsl(var(--background))]")} aria-hidden />
                                    <div className="min-w-0 flex-1">
                                      <p className="flex items-center gap-2 font-semibold">
                                        <span className="truncate">{o.name || u.replace("https://www.linkedin.com", "")}</span>
                                        <kbd className="hidden rounded border border-ink px-1 text-[10px] font-normal md:inline">{i + 1}</kbd>
                                      </p>
                                      {o.headline && <p className="line-clamp-2 text-sm text-muted-foreground">{highlight(o.headline, clue)}</p>}
                                      {o.location && <p className="text-xs text-muted-foreground">{highlight(o.location, clue)}</p>}
                                      <p className="mt-1 flex flex-wrap gap-1">
                                        {pts.length ? pts.map((p) => <span key={p} className="inline-flex items-center gap-0.5 rounded-full border border-ink bg-lime px-1.5 py-0.5 text-[10px] font-bold"><Check className="h-3 w-3" aria-hidden />{p}</span>)
                                          : <span className="text-[11px] text-muted-foreground">Name only, nothing else in common</span>}
                                      </p>
                                    </div>
                                    <a href={safe(u)} target="tgs-linkedin" rel="noopener noreferrer" onClick={(e) => { e.stopPropagation(); setPicked(u); }}
                                      className="self-start inline-flex items-center gap-1 rounded-full border-2 border-ink bg-card px-2.5 py-0.5 text-xs font-bold hover:bg-secondary">
                                      Open <ExternalLink className="h-3 w-3" aria-hidden />
                                    </a>
                                  </div>
                                </li>
                              );
                            })}
                            {!opts.length && <li className="text-sm text-muted-foreground">{cur.searched_at ? "The search found no one who fits. Search yourself and paste the link." : "Not searched yet. Search yourself and paste the link."}</li>}
                          </ul>
                          {isAdminUser && (
                            <div className="mt-2 flex gap-2">
                              <a href={searchUrl(cur)} target="tgs-linkedin" rel="noopener noreferrer" className="inline-flex shrink-0 items-center gap-1 rounded-full border-2 border-ink bg-card px-3 py-1 text-xs font-bold hover:bg-secondary">
                                Search LinkedIn <ExternalLink className="h-3 w-3" aria-hidden />
                              </a>
                              <input value={paste} onChange={(e) => { setPaste(e.target.value); const u = liUrl(e.target.value); if (u) setPicked(u); }}
                                placeholder="Or paste the right linkedin.com/in/… link" aria-label="LinkedIn link" className="min-w-0 flex-1 rounded-lg border-2 border-ink bg-background px-2.5 py-1 text-sm" />
                            </div>
                          )}
                        </>
                      )}

                      {isAdminUser && (
                        <div className="mt-3 flex flex-wrap items-center gap-2 border-t-2 border-ink pt-3">
                          {!showOnlyApproved && (
                            <>
                              <button type="button" onClick={approve} disabled={busy || !(liUrl(paste) || picked)} className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-lime px-5 py-2 font-bold shadow-block-sm disabled:opacity-50">
                                <CheckCircle2 className="h-4 w-4" aria-hidden /> Approve <kbd className="text-xs">A</kbd>
                              </button>
                              <button type="button" onClick={wrong} disabled={busy || !opts.length} className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-coral px-4 py-2 font-bold disabled:opacity-50">
                                <XCircle className="h-4 w-4" aria-hidden /> Wrong person <kbd className="text-xs">R</kbd>
                              </button>
                            </>
                          )}
                          <button type="button" onClick={notFound} disabled={busy} className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-card px-4 py-2 font-bold hover:bg-secondary disabled:opacity-50">
                            <UserX className="h-4 w-4" aria-hidden /> Not on LinkedIn <kbd className="text-xs">N</kbd>
                          </button>
                          {showOnlyApproved && (
                            <button type="button" onClick={() => step(1)} className="ml-auto inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-sun px-4 py-2 font-bold">
                              Next <ChevronRight className="h-4 w-4" aria-hidden />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </section>
                ) : (
                  <section className="block-card bg-card p-8 text-muted-foreground">Nobody left in this view. Pick another tab.</section>
                )}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
