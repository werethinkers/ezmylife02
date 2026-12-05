import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, ChevronLeft, ChevronRight, Download, ExternalLink, Loader2, Search, Upload, UserX, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Navbar } from "@/components/Navbar";
import { PageSeo } from "@/components/seo/PageSeo";
import { supabase } from "@/integrations/supabase/client";
import { isAdmin } from "@/lib/devApps";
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
  id: string; sort_order: number; duplicate_of: string | null; name: string; email: string | null; phone: string | null;
  company: string | null; designation: string | null; email_domain: string | null; chapter: string | null;
  member_type: string | null; ticket: string | null; city: string | null; interests: string | null; purchaser_name: string | null;
  candidate_url: string | null; candidate_name: string | null; candidate_headline: string | null; candidate_location: string | null;
  candidate_source: string | null; other_candidates: Alt[] | null; match_confidence: "high" | "medium" | "low" | null;
  searched_at: string | null; booked_by_other: boolean; status: Status; linkedin_url: string | null; notes: string | null; reviewed_at: string | null;
};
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

/*
 * Sync with the LinkedIn search tab. The search runs in a linkedin.com tab (its script is added by
 * Claude in Chrome) and opens this page with ?sync=1. The two pages talk with postMessage only:
 * this page sends the next people to search (A to Z) and saves the profiles the tab found.
 */
const LINKEDIN_ORIGIN = "https://www.linkedin.com";
type Found = { u: string; n?: string; h?: string; l?: string; s?: number; why?: string };
type SearchResult = { id: string; q?: string[]; conf?: Row["match_confidence"]; best?: Found | null; alts?: Found[] };

function useLinkedInSync(enabled: boolean, onSaved: () => void) {
  const [state, setState] = useState({ linked: false, saved: 0, sent: 0, last: "" });
  const sentIds = useRef(new Set<string>());
  useEffect(() => {
    const opener = window.opener as Window | null;
    if (!enabled || !opener) return;
    let busy = false;
    const sendQueue = async (need: number) => {
      if (need > 15) return;
      const { data } = await db().select("id, search_clues").is("searched_at", null).is("duplicate_of", null).eq("status", "pending")
        .not("search_clues", "is", null).order("sort_order").limit(60);
      const items = ((data ?? []) as { id: string; search_clues: Record<string, unknown> }[])
        .filter((r) => !sentIds.current.has(r.id)).slice(0, 40).map((r) => ({ ...r.search_clues, id: r.id }));
      items.forEach((i) => sentIds.current.add(i.id as string));
      if (items.length) opener.postMessage({ type: "tgs-queue", items }, LINKEDIN_ORIGIN);
      setState((s) => ({ ...s, sent: s.sent + items.length }));
    };
    const save = async (results: SearchResult[]) => {
      const ok: string[] = [];
      for (const r of results) {
        if (!/^TGS\d{3,4}$/.test(r.id)) continue;
        const b = r.best && liUrl(r.best.u) ? r.best : null;
        const alts = (r.alts ?? []).filter((a) => liUrl(a.u)).slice(0, 4)
          .map((a) => ({ url: liUrl(a.u), name: a.n, headline: a.h, location: a.l, score: a.s, why: a.why }));
        const patch = {
          candidate_url: b ? liUrl(b.u) : null, candidate_name: b?.n ?? null, candidate_headline: b?.h ?? null, candidate_location: b?.l ?? null,
          candidate_source: b ? `LinkedIn search, matched on ${b.why ?? "name"} (searched: ${(r.q ?? []).join(" / ")})` : `LinkedIn search found no one who fits (searched: ${(r.q ?? []).join(" / ")})`,
          other_candidates: b ? alts : [], match_confidence: b ? r.conf ?? "low" : null, searched_at: new Date().toISOString(),
          status: b ? "candidate" : "pending",
        };
        // never touch a row an admin already decided
        const { error } = await db().update(patch).or(`id.eq.${r.id},duplicate_of.eq.${r.id}`).in("status", ["pending", "candidate", "rejected"]).is("reviewed_at", null);
        if (!error) ok.push(r.id);
      }
      return ok;
    };
    const onMsg = async (e: MessageEvent) => {
      if (e.origin !== LINKEDIN_ORIGIN || e.source !== opener || busy) return;
      const m = e.data as { type?: string; results?: SearchResult[]; need?: number };
      if (m?.type !== "tgs-results") return;
      busy = true;
      try {
        const ok = await save(Array.isArray(m.results) ? m.results.slice(0, 200) : []);
        opener.postMessage({ type: "tgs-saved", ids: ok }, LINKEDIN_ORIGIN);
        setState((s) => ({ linked: true, saved: s.saved + ok.length, sent: s.sent, last: new Date().toLocaleTimeString() }));
        if (ok.length) onSaved();
        await sendQueue(typeof m.need === "number" ? m.need : 0);
      } finally { busy = false; }
    };
    window.addEventListener("message", onMsg);
    opener.postMessage({ type: "tgs-hello" }, LINKEDIN_ORIGIN);
    return () => window.removeEventListener("message", onMsg);
  }, [enabled, onSaved]);
  return state;
}

export default function TieLinkedIn() {
  const admin = useQuery({ queryKey: ["dev-is-admin"], queryFn: isAdmin, staleTime: 10 * 60 * 1000 });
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

  useEffect(() => {
    if (!cur) return;
    setPicked(liUrl(cur.linkedin_url) || liUrl(opts[0]?.url) || "");
    setPaste(""); setNotes(cur.notes ?? "");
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
      if (k === "a") approve(); else if (k === "r") wrong(); else if (k === "n") notFound();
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

  return (
    <div className="min-h-screen bg-background">
      <PageSeo title="TiE attendees LinkedIn | EZYOURLIFE" description="Private admin page." path="/admin/tie-linkedin" noindex />
      <Navbar />
      <main className="container mx-auto max-w-7xl px-4 py-6">
        {admin.isLoading && <p className="p-8">Checking your access…</p>}
        {!admin.isLoading && admin.data !== true && <p className="p-8">This page is for admins only.</p>}
        {admin.data === true && (
          <>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Private · admins only</p>
                <h1 className="mt-1 font-display text-2xl font-bold md:text-3xl">TiE Global Summit 2026 · LinkedIn check</h1>
                <p className="mt-1 text-muted-foreground">Indore, 13–15 Dec. Every attendee, A to Z. Open the profile, check it is the right person, approve.</p>
              </div>
              <div className="flex gap-2">
                <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" aria-label="Import attendee list"
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = ""; }} />
                <button type="button" onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-card px-4 py-1.5 text-sm font-bold hover:bg-secondary">
                  <Upload className="h-4 w-4" aria-hidden /> Import list
                </button>
                <button type="button" onClick={exportCsv} disabled={!rows.length} className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-card px-4 py-1.5 text-sm font-bold hover:bg-secondary disabled:opacity-50">
                  <Download className="h-4 w-4" aria-hidden /> Export CSV
                </button>
              </div>
            </div>

            <div className="mt-5 block-card bg-card p-4">
              <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
                <span><b className="text-lg">{counts.all || 0}</b> attendees</span>
                <span><b className="text-lg">{counts.approved || 0}</b> approved</span>
                <span><b className="text-lg">{counts.candidate || 0}</b> to approve</span>
                <span><b className="text-lg">{counts.rejected || 0}</b> wrong</span>
                <span><b className="text-lg">{counts.pending || 0}</b> no match yet</span>
                <span><b className="text-lg">{counts.not_found || 0}</b> not on LinkedIn</span>
              </div>
              <div className="mt-3 h-3 overflow-hidden rounded-full border-2 border-ink bg-background" role="progressbar" aria-valuenow={done} aria-valuemax={counts.all || 0} aria-label="Checked">
                <div className="h-full bg-lime transition-all" style={{ width: `${counts.all ? (done / counts.all) * 100 : 0}%` }} />
              </div>
            </div>

            {syncMode && (
              <p role="status" className="mt-3 rounded-xl border-2 border-ink bg-sky px-4 py-2 text-sm font-semibold">
                {sync.linked ? `Linked to the LinkedIn search tab · ${sync.saved} results saved · ${sync.sent} people sent to search · last update ${sync.last}` : "Waiting for the LinkedIn search tab…"} Keep this tab open while the search runs.
              </p>
            )}

            {loading ? (
              <p className="flex items-center gap-2 p-8"><Loader2 className="h-4 w-4 animate-spin" /> Loading attendees…</p>
            ) : !rows.length ? (
              <div className="mt-6 block-card bg-card p-6">
                <h2 className="font-display text-lg font-bold">No attendees yet</h2>
                <p className="mt-1 text-muted-foreground">Use Import list with the attendee file (JSON) to load all 959 rows.</p>
              </div>
            ) : (
              <div className="mt-5 grid gap-5 lg:grid-cols-[360px_1fr]">
                <section aria-label="Attendees" className="block-card flex max-h-[78vh] flex-col overflow-hidden bg-card">
                  <div className="space-y-2 border-b-2 border-ink p-3">
                    <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Status">
                      {TABS.map((t) => (
                        <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => { setTab(t.id); setCurId(null); }}
                          className={cn("rounded-full border-2 border-ink px-2.5 py-0.5 text-xs font-bold", tab === t.id ? "bg-sun" : "bg-card hover:bg-secondary")}>
                          {t.label} {counts[t.id] || 0}
                        </button>
                      ))}
                    </div>
                    <label className="flex items-center gap-2 rounded-lg border-2 border-ink bg-background px-2">
                      <Search className="h-4 w-4 text-muted-foreground" aria-hidden />
                      <input value={q} onChange={(e) => { setQ(e.target.value); setCurId(null); }} placeholder="Name, company, email, chapter" aria-label="Search attendees" className="w-full bg-transparent py-1.5 text-sm outline-none" />
                    </label>
                    <div className="flex gap-2">
                      <select value={chapter} onChange={(e) => { setChapter(e.target.value); setCurId(null); }} aria-label="Chapter" className="w-full rounded-lg border-2 border-ink bg-background px-2 py-1 text-sm">
                        <option value="">All chapters</option>
                        {chapters.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                      <select value={conf} onChange={(e) => { setConf(e.target.value); setCurId(null); }} aria-label="Match strength" className="rounded-lg border-2 border-ink bg-background px-2 py-1 text-sm">
                        <option value="">Any match</option><option value="high">Strong</option><option value="medium">Medium</option><option value="low">Weak</option>
                      </select>
                    </div>
                  </div>
                  <ul className="flex-1 overflow-y-auto">
                    {view.map((r) => (
                      <li key={r.id}>
                        <button type="button" onClick={() => setCurId(r.id)} aria-current={cur?.id === r.id}
                          className={cn("flex w-full items-center gap-2 border-b border-border px-3 py-2 text-left hover:bg-secondary", cur?.id === r.id && "bg-secondary shadow-[inset_4px_0_0_hsl(var(--ink))]")}>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-semibold">{r.name}</span>
                            <span className="block truncate text-xs text-muted-foreground">{[r.company || r.email_domain, r.chapter].filter(Boolean).join(" · ") || r.email}</span>
                          </span>
                          <span className={cn("shrink-0 rounded-full border-2 border-ink px-2 py-0.5 text-[11px] font-bold", STATUS_STYLE[r.status])}>{STATUS_LABEL[r.status]}</span>
                        </button>
                      </li>
                    ))}
                    {!view.length && <li className="p-4 text-sm text-muted-foreground">Nobody here.</li>}
                  </ul>
                </section>

                {cur ? (
                  <section aria-label={`Attendee ${cur.name}`} className="block-card bg-card">
                    <div className="flex flex-wrap items-start gap-3 border-b-2 border-ink p-5">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-muted-foreground">{cur.id} · {cur.ticket}</p>
                        <h2 className="font-display text-2xl font-bold">{cur.name}</h2>
                        <p className="text-muted-foreground">{[cur.designation, cur.company || cur.email_domain, cur.city].filter(Boolean).join(" · ") || "No company given"}</p>
                        {dupOf && <p className="mt-1 text-sm">Second ticket for the same person as <button type="button" className="underline" onClick={() => setCurId(dupOf.id)}>{dupOf.id}</button>. A decision here applies to both.</p>}
                        {cur.booked_by_other && <p className="mt-1 text-sm">Ticket booked by {cur.purchaser_name}. Chapter and member details belong to the booker, so they are not used for this person.</p>}
                        {!dupOf && repeats > 0 && <p className="mt-1 text-sm">This person has {repeats + 1} tickets. A decision here applies to all of them.</p>}
                      </div>
                      <span className={cn("rounded-full border-2 border-ink px-3 py-1 text-xs font-bold", STATUS_STYLE[cur.status])}>{STATUS_LABEL[cur.status]}</span>
                      <div className="flex gap-1">
                        <button type="button" onClick={() => step(-1)} aria-label="Previous attendee" className="rounded-full border-2 border-ink p-1 hover:bg-secondary"><ChevronLeft className="h-4 w-4" /></button>
                        <button type="button" onClick={() => step(1)} aria-label="Next attendee" className="rounded-full border-2 border-ink p-1 hover:bg-secondary"><ChevronRight className="h-4 w-4" /></button>
                      </div>
                    </div>

                    <dl className="grid grid-cols-2 gap-x-6 gap-y-3 border-b-2 border-ink p-5 text-sm md:grid-cols-3">
                      {([["Email", cur.email], ["Phone", cur.phone], ["Company / billing name", cur.company], ["Email domain", cur.email_domain || "personal email"],
                        ["Chapter", cur.chapter], ["Member type", cur.member_type], ["City", cur.city], ["Booked by", cur.booked_by_other ? cur.purchaser_name : "Self"], ["Wants", cur.interests?.replace(/;/g, ", ")]] as const).map(([k, v]) => (
                        <div key={k}><dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{k}</dt><dd className="break-words">{v || "—"}</dd></div>
                      ))}
                    </dl>

                    <div className="border-b-2 border-ink p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Profiles found</h3>
                        {cur.match_confidence && (
                          <span className={cn("rounded-full border-2 border-ink px-2 py-0.5 text-xs font-bold", cur.match_confidence === "high" ? "bg-lime" : cur.match_confidence === "medium" ? "bg-sun" : "bg-coral")}>
                            {cur.match_confidence === "high" ? "Strong match" : cur.match_confidence === "medium" ? "Medium match" : "Weak match"}
                          </span>
                        )}
                      </div>
                      {opts.length ? (
                        <ul className="mt-3 space-y-2">
                          {opts.map((o, i) => {
                            const u = liUrl(o.url);
                            return (
                              <li key={u}>
                                <div className={cn("flex items-center gap-3 rounded-xl border-2 border-ink p-3", picked === u ? "bg-sky/40 shadow-block-sm" : "bg-background")}>
                                  <input type="radio" name="pick" checked={picked === u} onChange={() => setPicked(u)} aria-label={`Pick ${o.name || u}`} className="h-4 w-4 accent-current" />
                                  <button type="button" onClick={() => setPicked(u)} className="min-w-0 flex-1 text-left">
                                    <span className="block font-semibold">{o.name || u.replace("https://www.linkedin.com", "")}{o.why ? <span className="ml-2 text-xs font-normal text-muted-foreground">matched on {o.why}</span> : null}</span>
                                    {o.headline && <span className="block truncate text-sm text-muted-foreground">{o.headline}</span>}
                                    {o.location && <span className="block text-xs text-muted-foreground">{o.location}</span>}
                                  </button>
                                  <kbd className="hidden rounded border border-ink px-1.5 text-xs md:inline">{i + 1}</kbd>
                                  <a href={safe(u)} target="tgs-linkedin" rel="noopener noreferrer" onClick={() => setPicked(u)} className="inline-flex items-center gap-1 rounded-full border-2 border-ink bg-card px-3 py-1 text-xs font-bold hover:bg-secondary">
                                    Open <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                                  </a>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      ) : (
                        <p className="mt-2 text-sm text-muted-foreground">{cur.searched_at ? "The search found no one who fits. Search yourself and paste the link." : "Not searched yet."}</p>
                      )}
                      {cur.candidate_source && <p className="mt-2 text-xs text-muted-foreground">Found by: {cur.candidate_source}</p>}
                      <div className="mt-3 flex flex-wrap gap-2">
                        <a href={searchUrl(cur)} target="tgs-linkedin" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-full border-2 border-ink bg-card px-3 py-1 text-sm font-bold hover:bg-secondary">
                          Search LinkedIn <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                        </a>
                        <input value={paste} onChange={(e) => { setPaste(e.target.value); const u = liUrl(e.target.value); if (u) setPicked(u); }}
                          placeholder="Or paste the right linkedin.com/in/… link" aria-label="LinkedIn link" className="min-w-[240px] flex-1 rounded-lg border-2 border-ink bg-background px-3 py-1 text-sm" />
                      </div>
                    </div>

                    <div className="border-b-2 border-ink p-5">
                      <label htmlFor="tie-notes" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Notes for the meeting (optional)</label>
                      <textarea id="tie-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="e.g. Founder in fintech, worth meeting on day 2"
                        className="mt-1 w-full rounded-lg border-2 border-ink bg-background px-3 py-2 text-sm" />
                    </div>

                    <div className="flex flex-wrap items-center gap-2 p-5">
                      <button type="button" onClick={approve} disabled={busy || !(liUrl(paste) || picked)} className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-lime px-5 py-2 font-bold shadow-block-sm disabled:opacity-50">
                        <CheckCircle2 className="h-4 w-4" aria-hidden /> Right person, approve <kbd className="ml-1 text-xs">A</kbd>
                      </button>
                      <button type="button" onClick={wrong} disabled={busy || !opts.length} className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-coral px-4 py-2 font-bold disabled:opacity-50">
                        <XCircle className="h-4 w-4" aria-hidden /> Wrong person <kbd className="ml-1 text-xs">R</kbd>
                      </button>
                      <button type="button" onClick={notFound} disabled={busy} className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-card px-4 py-2 font-bold hover:bg-secondary disabled:opacity-50">
                        <UserX className="h-4 w-4" aria-hidden /> Not on LinkedIn <kbd className="ml-1 text-xs">N</kbd>
                      </button>
                      {cur.status === "approved" && safe(cur.linkedin_url) && (
                        <a href={safe(cur.linkedin_url)} target="tgs-linkedin" rel="noopener noreferrer" className="ml-auto text-sm font-semibold underline">Approved: {cur.linkedin_url!.replace("https://www.", "")}</a>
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
