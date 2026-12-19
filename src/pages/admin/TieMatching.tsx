import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Armchair, Ban, Clock, Compass, Eye, Layers, ListChecks, Loader2, Pause, Play, RotateCcw, Shuffle, SkipBack, SkipForward, Sparkles, Undo2, Users, Wand2 } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { PageSeo } from "@/components/seo/PageSeo";
import { supabase } from "@/integrations/supabase/client";
import { hasTieAccess } from "@/lib/devApps";
import { cn } from "@/lib/utils";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { HScroll, MerlinBar, Panel } from "@/furniture/ui";
import { TieAccessCodeGate } from "@/components/tie/AccessGate";
import { Photo, StatTile } from "@/components/tie/parts";
import { ProfileSheet } from "@/components/tie/ProfileSheet";
import type { HallView, SeatPick, TableState } from "@/components/tie/HallScene";
import { buildPeople, photoSources, ROLE_BY_ID, stubPerson, type AttendeeRow, type Person } from "@/lib/tie/approved";
import {
  BUFFER_SLOT, MEET_SLOTS, ROLE_COLOR, ROUNDS, SLOT_MIN, TABLES, THEMES, buildSchedule, loadMatching, matchPct, pairKey, rematch, slotTime,
  type MatchData, type SlotMeeting, type Theme,
} from "@/lib/tie/matching";

const HallScene = lazy(() => import("@/components/tie/HallScene").then((m) => ({ default: m.HallScene })));

/*
 * TiE Global Summit 2026 match hall: 3 meetings for every approved attendee (one per round, 20 minutes,
 * one of 50 tables), 2 backups each, a 3D hall to watch the day, and the rules behind every pairing.
 * Accordions start closed and open one at a time; rows scroll sideways; search is the Merlin bar.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- table is not in the generated types yet
const db = () => supabase.from("tie_attendees" as never) as any;
const COLS = "id, sort_order, name, email, phone, company, designation, chapter, member_type, ticket, city, interests, linkedin_url";
const VIEWS: { id: HallView; label: string }[] = [{ id: "iso", label: "Overview" }, { id: "detail", label: "Names & faces" }, { id: "top", label: "From above" }, { id: "floor", label: "Floor level" }];
const first = (n: string) => n.split(/\s+/)[0];

function Mini({ p, className }: { p: Person; className?: string }) {
  const role = p.role ? ROLE_BY_ID[p.role] : null;
  return (
    <div className={cn("flex min-w-0 items-center gap-2.5", className)}>
      <Photo person={p} className="h-10 w-10 shrink-0 rounded-full border-2 border-ink bg-card text-xs" />
      <div className="min-w-0">
        <div className="truncate text-[13.5px] font-bold leading-tight" title={p.name}>{p.name}</div>
        <div className="truncate text-[11.5px] text-muted-foreground" title={p.current}>{p.current || "No title on file"}</div>
        {role && <span className="mt-0.5 inline-flex items-center gap-1 text-[10.5px] font-semibold"><span className="h-2 w-2 rounded-full border border-ink" style={{ background: ROLE_COLOR(p.role!) }} />{role.short}</span>}
      </div>
    </div>
  );
}

function ThemeBadge({ th, className }: { th: Theme; className?: string }) {
  return <span className={cn("inline-flex shrink-0 items-center rounded-full border-2 border-ink px-2 py-0.5 text-[10.5px] font-bold", THEMES[th].cls, className)}>{THEMES[th].label}</span>;
}

export default function TieMatching() {
  const access = useQuery({ queryKey: ["tie-access"], queryFn: hasTieAccess, staleTime: 10 * 60 * 1000 });
  const hasAccess = !!access.data;
  const [rows, setRows] = useState<AttendeeRow[]>([]);
  const [data, setData] = useState<MatchData | null>(null);
  const [loading, setLoading] = useState(true);

  const [round, setRound] = useState(1);
  const [slot, setSlot] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [view, setView] = useState<HallView>("iso");
  const [open, setOpen] = useState("");
  const [rejected, setRejected] = useState<Set<string>>(new Set());
  const [pickTable, setPickTable] = useState<number | null>(null);
  const [seat, setSeat] = useState<SeatPick | null>(null);
  const hallBox = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<{ table: number; x: number; y: number } | null>(null);
  const [q, setQ] = useState("");
  const [who, setWho] = useState<string | null>(null);
  const [profile, setProfile] = useState<Person | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const all: AttendeeRow[] = [];
    for (let from = 0; ; from += 1000) {
      const { data: d, error } = await db().select(COLS).eq("status", "approved").order("sort_order").range(from, from + 999);
      if (error) break;
      all.push(...(d as AttendeeRow[]));
      if (!d || d.length < 1000) break;
    }
    setRows(all);
    setData(await loadMatching());
    setLoading(false);
  }, []);
  useEffect(() => { if (hasAccess) load(); }, [hasAccess, load]);

  const people = useMemo(() => buildPeople(rows), [rows]);
  const byHandle = useMemo(() => new Map(people.map((p) => [p.handle, p])), [people]);
  const P = useCallback((h: string) => byHandle.get(h) ?? stubPerson(h), [byHandle]);

  const grid = useMemo(() => (data ? buildSchedule(data) : null), [data]);
  const re = useMemo(() => (data && grid ? rematch(data, grid, rejected) : null), [data, grid, rejected]);

  // the meetings of the chosen slot, with rejected seats and the re-matched buffer seats
  const here: SlotMeeting[] = useMemo(() => {
    if (!grid) return [];
    const base = grid[round - 1][slot - 1];
    return slot === BUFFER_SLOT ? [...base, ...(re?.added[round - 1] ?? [])] : base;
  }, [grid, re, round, slot]);

  const tables: TableState[] = useMemo(() => here.map((m) => {
    const a = P(m.a), b = P(m.b);
    return { table: m.table, th: m.th, a: { name: a.name, role: a.role ?? "", photo: photoSources(a)[0], sub: a.current }, b: { name: b.name, role: b.role ?? "", photo: photoSources(b)[0], sub: b.current }, rejected: rejected.has(m.key), rematch: m.kind === "rematch" };
  }), [here, P, rejected]);

  const follow = useMemo(() => new Set(who ? here.filter((m) => m.a === who || m.b === who).map((m) => m.table) : []), [who, here]);

  // auto-play through the day
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setSlot((s) => {
        if (s < BUFFER_SLOT) return s + 1;
        setRound((r) => (r < ROUNDS.length ? r + 1 : 1));
        return 1;
      });
    }, 2600);
    return () => window.clearInterval(id);
  }, [playing]);

  const step = (d: number) => {
    let r = round, s = slot + d;
    if (s > BUFFER_SLOT) { s = 1; r = r < ROUNDS.length ? r + 1 : 1; }
    if (s < 1) { s = BUFFER_SLOT; r = r > 1 ? r - 1 : ROUNDS.length; }
    setRound(r); setSlot(s);
  };

  const toggleReject = (m: SlotMeeting) => setRejected((s) => { const n = new Set(s); if (n.has(m.key)) n.delete(m.key); else n.add(m.key); return n; });
  const randomRejects = () => {
    if (!grid) return;
    const all = grid.flatMap((r) => r.slice(0, MEET_SLOTS).flat());
    const pick = new Set<string>();
    while (pick.size < 14) pick.add(all[Math.floor(Math.random() * all.length)].key);
    setRejected(pick); setOpen("no");
  };

  // person finder
  const found = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    return people.filter((p) => data?.p[p.handle] && [p.name, p.company, p.current, p.headline, p.domain].join(" ").toLowerCase().includes(s)).slice(0, 12);
  }, [q, people, data]);
  const plan = who && data ? data.p[who] : null;
  const me = who ? P(who) : null;

  const sheetMeeting = pickTable != null ? here.find((m) => m.table === pickTable) ?? null : null;
  const hoverMeeting = hover ? here.find((m) => m.table === hover.table) ?? null : null;
  const st = slotTime(round, slot);

  return (
    <div className="min-h-dvh bg-background">
      <PageSeo title="TiE match hall | EZYOURLIFE" description="Private admin page." path="/admin/tie-linkedin/matching" noindex />
      <Navbar />
      <main className="mx-auto w-full max-w-[1400px] space-y-5 px-4 py-6">
        {access.isLoading && <p className="p-8">Checking your access…</p>}
        {!access.isLoading && !hasAccess && <TieAccessCodeGate onGranted={() => access.refetch()} />}
        {hasAccess && (
          <>
            <header className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <Link to="/admin/tie-linkedin" className="mb-1 inline-flex items-center gap-1.5 text-[12px] font-semibold text-muted-foreground hover:text-foreground"><ArrowLeft className="h-3.5 w-3.5" />Approved attendees</Link>
                <h1 className="font-display text-2xl font-bold leading-tight sm:text-3xl">Match hall</h1>
                <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Everyone gets 3 meetings of {SLOT_MIN} minutes at one of {TABLES} tables, and 2 backups if someone says no. Pick a time, watch the hall fill, tap a table to see who meets and why.</p>
              </div>
            </header>

            {loading || !data || !grid ? (
              <p className="flex items-center gap-2 p-6 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Setting up the hall…</p>
            ) : (
              <>
                <HScroll className="gap-3.5 pb-3">
                  <StatTile label="People matched" value={data.meta.people} hint="3 meetings each, 2 backups each" tone="sun" icon={<Users className="h-4 w-4" />} />
                  <StatTile label="Meetings planned" value={data.meta.meetings} hint={`${data.meta.rounds} rounds × ${MEET_SLOTS} slots × ${TABLES} tables`} tone="pink" icon={<Armchair className="h-4 w-4" />} />
                  <StatTile label="Asked for investors" value={`${Math.round((data.meta.coverage.I[1] / data.meta.coverage.I[0]) * 100)}%`} hint={`${data.meta.coverage.I[1]} of ${data.meta.coverage.I[0]} meet at least one`} tone="sky" icon={<Sparkles className="h-4 w-4" />} />
                  <StatTile label="Funds that meet an LP" value={`${data.meta.coverage.L[1]} of ${data.meta.coverage.L[0]}`} hint="funds asking for investors get a likely LP" tone="coral" icon={<Wand2 className="h-4 w-4" />} />
                  <StatTile label="Asked for mentors" value={`${Math.round((data.meta.coverage.M[1] / data.meta.coverage.M[0]) * 100)}%`} hint={`${data.meta.coverage.M[1]} of ${data.meta.coverage.M[0]} meet one`} tone="teal" icon={<Compass className="h-4 w-4" />} />
                  <StatTile label="Average match" value={matchPct(data.meta.avgScore)} hint="score of the 3 planned meetings" tone="lime" icon={<Layers className="h-4 w-4" />} />
                  <StatTile label="Rejections now" value={rejected.size} hint={`${re?.log.length ?? 0} re-seated from backups`} tone="coral" icon={<Ban className="h-4 w-4" />} />
                </HScroll>

                {/* ── the hall ── */}
                <section className="overflow-hidden rounded-2xl border-2 border-ink bg-card shadow-block">
                  <div className="space-y-2.5 border-b-2 border-ink p-3">
                    <HScroll className="items-center gap-2 pb-1">
                      {ROUNDS.map((r) => (
                        <button key={r.n} type="button" onClick={() => { setRound(r.n); setPlaying(false); }} className={cn("shrink-0 rounded-full border-2 border-ink px-4 py-1.5 text-[13px] font-bold", round === r.n ? "bg-sun shadow-block-sm" : "bg-card hover:bg-secondary")}>
                          Round {r.n}<span className="ml-1.5 font-normal text-muted-foreground">{r.day}</span>
                        </button>
                      ))}
                      <span className="mx-1 h-6 w-px shrink-0 bg-ink/20" />
                      {VIEWS.map((v) => (
                        <button key={v.id} type="button" onClick={() => { setView(v.id); setPickTable(null); setSeat(null); }} className={cn("shrink-0 rounded-full border-2 border-ink px-3 py-1.5 text-[12.5px] font-semibold", !seat && view === v.id ? "bg-ink text-background" : "bg-card hover:bg-secondary")}>{v.label}</button>
                      ))}
                      <button type="button" onClick={() => { const m = here[0]; if (m) { setPickTable(null); setSeat({ table: m.table, side: 0 }); } }} disabled={!here.length} className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full border-2 border-ink px-3 py-1.5 text-[12.5px] font-semibold disabled:opacity-50", seat ? "bg-ink text-background" : "bg-sun hover:bg-sun/80")}><Eye className="h-3.5 w-3.5" />Seat view</button>
                    </HScroll>
                    <HScroll className="items-center gap-1.5 pb-1">
                      <button type="button" aria-label="Previous slot" onClick={() => { step(-1); setPlaying(false); }} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-card hover:bg-secondary"><SkipBack className="h-4 w-4" /></button>
                      <button type="button" aria-label={playing ? "Pause" : "Play the day"} onClick={() => setPlaying((p) => !p)} className="flex h-9 shrink-0 items-center gap-1.5 rounded-full border-2 border-ink bg-sun px-4 text-[13px] font-bold shadow-block-sm">{playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}{playing ? "Pause" : "Play the day"}</button>
                      <button type="button" aria-label="Next slot" onClick={() => { step(1); setPlaying(false); }} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-card hover:bg-secondary"><SkipForward className="h-4 w-4" /></button>
                      {Array.from({ length: BUFFER_SLOT }, (_, i) => i + 1).map((s) => {
                        const t = slotTime(round, s);
                        const buf = s === BUFFER_SLOT;
                        return (
                          <button key={s} type="button" onClick={() => { setSlot(s); setPlaying(false); }} className={cn("shrink-0 rounded-xl border-2 border-ink px-3 py-1 text-left leading-tight", slot === s ? (buf ? "bg-coral shadow-block-sm" : "bg-ink text-background shadow-block-sm") : "bg-card hover:bg-secondary")}>
                            <span className="block text-[12.5px] font-bold tabular-nums">{t.from}</span>
                            <span className={cn("block text-[10px]", slot === s ? "opacity-80" : "text-muted-foreground")}>{buf ? "Backups" : `Slot ${s}`}</span>
                          </button>
                        );
                      })}
                    </HScroll>
                  </div>
                  <div ref={hallBox} className="relative h-[560px] bg-background">
                    <Suspense fallback={<div className="flex h-full items-center justify-center text-sm text-muted-foreground"><Loader2 className="mr-2 h-4 w-4 animate-spin" />Building the hall…</div>}>
                      <HallScene className="absolute inset-0" tables={tables} follow={follow} selected={pickTable} view={view} seat={seat} onPick={(t, side) => { if (seat) { if (side != null) setSeat({ table: t, side }); } else setPickTable(t); }} onHover={(t, x, y) => setHover(t ? { table: t, x, y } : null)} />
                    </Suspense>
                    <div className="pointer-events-none absolute left-3 top-3 rounded-xl border-2 border-ink bg-card/95 px-3 py-2 shadow-block-sm">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground"><Clock className="h-3.5 w-3.5" />{st.day}</div>
                      <div className="font-display text-xl font-bold leading-tight tabular-nums">{st.label}</div>
                      <div className="text-[11.5px] text-muted-foreground">{slot === BUFFER_SLOT ? "Backup slot: seats freed by rejections" : `${here.length} meetings · ${here.length * 2} people seated`}</div>
                    </div>
                    <div className="pointer-events-none absolute bottom-3 left-3 flex flex-nowrap gap-2 overflow-x-auto rounded-xl border-2 border-ink bg-card/95 px-3 py-2 text-[11px] font-semibold shadow-block-sm">
                      {(Object.keys(THEMES) as Theme[]).map((t) => <span key={t} className="inline-flex shrink-0 items-center gap-1.5"><span className="h-3 w-3 rounded-sm border border-ink" style={{ background: THEMES[t].hex }} />{THEMES[t].long}</span>)}
                      <span className="inline-flex shrink-0 items-center gap-1.5"><span className="h-3 w-3 rounded-sm border border-ink bg-[#ff8a6b]" />Rejected</span>
                    </div>
                    {hover && hoverMeeting && (
                      <div className="pointer-events-none absolute z-20 w-[240px] rounded-xl border-2 border-ink bg-card px-3 py-2 text-[12px] shadow-block-sm" style={{ left: Math.max(8, Math.min(hover.x + 14, (hallBox.current?.clientWidth ?? 600) - 250)), top: Math.max(8, Math.min(hover.y + 14, (hallBox.current?.clientHeight ?? 400) - 100)) }}>
                        <div className="mb-0.5 flex items-center gap-1.5 font-bold">Table {hoverMeeting.table}<ThemeBadge th={hoverMeeting.th} /></div>
                        <div>{P(hoverMeeting.a).name}</div><div>{P(hoverMeeting.b).name}</div>
                        <div className="mt-0.5 text-muted-foreground">{matchPct(hoverMeeting.sc)} match · {seat ? "tap a person to sit there" : "tap for details"}</div>
                      </div>
                    )}
                    {seat && (() => {
                      const m = here.find((x) => x.table === seat.table);
                      const me2 = m ? P(seat.side === 0 ? m.a : m.b) : null, other = m ? P(seat.side === 0 ? m.b : m.a) : null;
                      return (
                        <div className="absolute bottom-3 right-3 w-[300px] max-w-[calc(100%-1.5rem)] rounded-2xl border-2 border-ink bg-card p-3 shadow-block-sm">
                          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground"><Eye className="h-3.5 w-3.5" />Seat view · Table {seat.table}</div>
                          {me2 && other ? (
                            <>
                              <div className="mt-1 text-[13px] font-bold leading-tight">From {me2.name}'s chair</div>
                              <div className="text-[12px] text-muted-foreground">Across the table: {other.name}{other.current ? `, ${other.current}` : ""}</div>
                            </>
                          ) : <div className="mt-1 text-[12.5px] text-muted-foreground">Nobody sits at table {seat.table} in this slot. Click a person to sit there.</div>}
                          <div className="mt-1.5 text-[11px] text-muted-foreground">Drag to look around · scroll to zoom · click anyone to sit in their chair</div>
                          <div className="mt-2 flex flex-wrap gap-2">
                            {m && <button type="button" onClick={() => setSeat({ table: seat.table, side: seat.side === 0 ? 1 : 0 })} className="rounded-full border-2 border-ink bg-sun px-3 py-1 text-[12px] font-bold">Swap chairs</button>}
                            <button type="button" onClick={() => { setSeat(null); setView("iso"); }} className="rounded-full border-2 border-ink bg-card px-3 py-1 text-[12px] font-bold hover:bg-secondary">Back to the hall</button>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </section>

                <Accordion type="single" collapsible value={open} onValueChange={setOpen} className="space-y-3">
                  <Panel id="tables" title="Who sits where" hint={`${st.day} ${st.label}: ${here.length} tables in use.`} icon={<Armchair className="h-[18px] w-[18px]" />}>
                    <HScroll className="gap-3 pb-3">
                      {here.length === 0 && <p className="text-sm text-muted-foreground">No meetings in this slot.</p>}
                      {here.map((m) => (
                        <button key={m.key} type="button" onClick={() => setPickTable(m.table)} className={cn("flex w-[290px] shrink-0 snap-start flex-col gap-2.5 rounded-2xl border-2 border-ink bg-card p-3 text-left shadow-block-sm transition hover:-translate-y-0.5 hover:shadow-block", rejected.has(m.key) && "opacity-50")}>
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2 font-display text-[15px] font-bold"><span className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-ink bg-sun text-[13px]">{m.table}</span>Table {m.table}</span>
                            <span className="flex items-center gap-1.5"><ThemeBadge th={m.th} /><span className="text-[12px] font-bold tabular-nums">{matchPct(m.sc)}</span></span>
                          </div>
                          <Mini p={P(m.a)} /><Mini p={P(m.b)} />
                          {m.kind !== "planned" && <span className="text-[11px] font-semibold text-muted-foreground">{m.kind === "rematch" ? `Re-seated from ${m.via}` : "Fills the odd headcount"}</span>}
                        </button>
                      ))}
                    </HScroll>
                  </Panel>

                  <Panel id="person" title="Follow one person through the day" hint="Search anyone: their 3 meetings, 2 backups, and why each was chosen." icon={<Users className="h-[18px] w-[18px]" />}>
                    <div className="space-y-3">
                      <MerlinBar value={q} onChange={setQ} placeholder="Search a name, company or headline" className="max-w-2xl" />
                      {found.length > 0 && (
                        <HScroll className="gap-2 pb-1">
                          {found.map((p) => (
                            <button key={p.key} type="button" onClick={() => { setWho(p.handle); setQ(""); }} className="flex w-[260px] shrink-0 items-center rounded-xl border-2 border-ink bg-card p-2 text-left hover:bg-sun/40"><Mini p={p} /></button>
                          ))}
                        </HScroll>
                      )}
                      {me && plan ? (
                        <div className="space-y-4">
                          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-ink bg-secondary/40 p-3">
                            <Mini p={me} className="max-w-md" />
                            <button type="button" onClick={() => setProfile(me)} className="shrink-0 rounded-full border-2 border-ink bg-sun px-4 py-1.5 text-[12.5px] font-bold shadow-block-sm">Full data</button>
                          </div>
                          <ol className="space-y-3 border-l-2 border-ink/20 pl-4">
                            {plan.m.map((m) => {
                              const t = slotTime(m.r, m.s);
                              const key = pairKey(m.r, who!, m.p);
                              const gone = rejected.has(key);
                              const sm: SlotMeeting | undefined = grid[m.r - 1][m.s - 1].find((x) => x.key === key);
                              const repl = re?.log.find((l) => l.for === who && l.round === m.r && l.rejected.key === key);
                              return (
                                <li key={key} className="relative">
                                  <span className="absolute -left-[25px] top-4 h-3 w-3 rounded-full border-2 border-ink bg-sun" />
                                  <div className={cn("rounded-2xl border-2 border-ink bg-card p-3 shadow-block-sm", gone && "opacity-60")}>
                                    <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                                      <span className="font-display text-[15px] font-bold tabular-nums">{t.day} · {t.label}</span>
                                      <span className="text-[12px] font-semibold">Table {m.t}</span>
                                      <ThemeBadge th={m.th} /><span className="text-[12px] font-bold tabular-nums">{matchPct(m.sc)} match</span>
                                      <span className="ml-auto flex items-center gap-3">
                                        <button type="button" onClick={() => { setRound(m.r); setSlot(m.s); setPlaying(false); setPickTable(m.t); setSeat(null); }} className="text-[12px] font-semibold underline">Show in hall</button>
                                        {sm && <button type="button" onClick={() => { setRound(m.r); setSlot(m.s); setPlaying(false); setPickTable(null); setSeat({ table: m.t, side: sm.a === who ? 0 : 1 }); }} className="inline-flex items-center gap-1 text-[12px] font-semibold underline"><Eye className="h-3.5 w-3.5" />View from their seat</button>}
                                      </span>
                                    </div>
                                    <Mini p={P(m.p)} />
                                    <ul className="mt-2 list-disc space-y-0.5 pl-5 text-[12.5px] leading-snug text-muted-foreground">{m.why.map((w, i) => <li key={i}>{w}</li>)}</ul>
                                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                                      {sm && <button type="button" onClick={() => toggleReject(sm)} className={cn("inline-flex items-center gap-1.5 rounded-full border-2 border-ink px-3 py-1 text-[12px] font-bold", gone ? "bg-sun" : "bg-card hover:bg-coral/30")}>{gone ? <><Undo2 className="h-3.5 w-3.5" />Restore</> : <><Ban className="h-3.5 w-3.5" />Reject this meeting</>}</button>}
                                      {gone && repl && <span className="text-[12px] font-semibold">Replaced at {slotTime(m.r, BUFFER_SLOT).from} with {P(repl.with).name} ({repl.source})</span>}
                                      {gone && !repl && <span className="text-[12px] font-semibold text-destructive">No free backup left in this round</span>}
                                    </div>
                                  </div>
                                </li>
                              );
                            })}
                          </ol>
                          <div>
                            <h3 className="mb-2 text-[13px] font-bold">On standby: 2 backups</h3>
                            <HScroll className="gap-3 pb-2">
                              {plan.b.slice(0, 2).map((b, i) => (
                                <div key={b.p} className="w-[320px] shrink-0 rounded-2xl border-2 border-dashed border-ink bg-background p-3">
                                  <div className="mb-2 flex items-center justify-between"><span className="text-[12px] font-bold">Backup {i + 1}</span><span className="flex items-center gap-1.5"><ThemeBadge th={b.th} /><span className="text-[12px] font-bold tabular-nums">{matchPct(b.sc)}</span></span></div>
                                  <Mini p={P(b.p)} />
                                  <ul className="mt-2 list-disc space-y-0.5 pl-5 text-[12px] leading-snug text-muted-foreground">{b.why.map((w, j) => <li key={j}>{w}</li>)}</ul>
                                </div>
                              ))}
                            </HScroll>
                            <p className="text-[12px] text-muted-foreground">If one of the 3 meetings is rejected, a backup takes the seat in that round's backup slot ({slotTime(1, BUFFER_SLOT).from}, {slotTime(2, BUFFER_SLOT).from}, {slotTime(3, BUFFER_SLOT).from}), once their own agreement is in.</p>
                          </div>
                        </div>
                      ) : <p className="text-sm text-muted-foreground">Search for a person above to see their day.</p>}
                    </div>
                  </Panel>

                  <Panel id="no" title="When someone says no" hint={rejected.size ? `${rejected.size} rejected, ${re?.log.length ?? 0} seats re-filled.` : "Try it: reject meetings and watch the backups take over."} icon={<Shuffle className="h-[18px] w-[18px]" />}>
                    <div className="space-y-3">
                      <HScroll className="items-center gap-2 pb-1">
                        <button type="button" onClick={randomRejects} className="inline-flex shrink-0 items-center gap-1.5 rounded-full border-2 border-ink bg-sun px-4 py-1.5 text-[13px] font-bold shadow-block-sm"><Wand2 className="h-4 w-4" />Reject 14 at random</button>
                        <button type="button" onClick={() => setRejected(new Set())} disabled={!rejected.size} className="inline-flex shrink-0 items-center gap-1.5 rounded-full border-2 border-ink bg-card px-4 py-1.5 text-[13px] font-bold disabled:opacity-50"><RotateCcw className="h-4 w-4" />Clear</button>
                        <span className="shrink-0 text-[12.5px] text-muted-foreground">Or open a table and press Reject. The backup slot shows the new pairs.</span>
                      </HScroll>
                      <HScroll className="gap-3 pb-2">
                        {re?.log.length === 0 && <p className="text-sm text-muted-foreground">Nothing rejected yet.</p>}
                        {re?.log.map((l, i) => (
                          <div key={i} className="w-[330px] shrink-0 rounded-2xl border-2 border-ink bg-card p-3 shadow-block-sm">
                            <div className="mb-1.5 text-[11.5px] text-muted-foreground">Round {l.round}, table {l.rejected.table}: {first(P(l.rejected.a).name)} and {first(P(l.rejected.b).name)} did not meet</div>
                            <Mini p={P(l.for)} />
                            <div className="my-1.5 flex items-center gap-2 text-[12px] font-bold"><span className="h-px flex-1 bg-ink/20" />re-seated at {slotTime(l.round, BUFFER_SLOT).from} ({l.source})<span className="h-px flex-1 bg-ink/20" /></div>
                            <Mini p={P(l.with)} />
                          </div>
                        ))}
                      </HScroll>
                      {re && re.unresolved.length > 0 && <p className="text-[12.5px] font-semibold text-destructive">{re.unresolved.length} people found no free partner in their round and keep an open slot.</p>}
                    </div>
                  </Panel>

                  <Panel id="rules" title="How people were matched: the rules" hint="Hard rules, the scoring, the rounds, backups and what the data cannot know." icon={<ListChecks className="h-[18px] w-[18px]" />}>
                    <Rules data={data} />
                  </Panel>

                  <Panel id="quality" title="How well it worked" hint="Who got what they asked for." icon={<Layers className="h-[18px] w-[18px]" />}>
                    <Quality data={data} />
                  </Panel>
                </Accordion>
              </>
            )}
          </>
        )}
      </main>

      <Sheet open={!!sheetMeeting} onOpenChange={(o) => !o && setPickTable(null)}>
        <SheetContent className="w-full overflow-y-auto border-l-2 border-ink p-0 sm:max-w-lg">
          {sheetMeeting && (
            <>
              <SheetHeader className="space-y-1 border-b-2 border-ink bg-sun p-5 text-left">
                <SheetTitle className="font-display text-xl">Table {sheetMeeting.table}</SheetTitle>
                <SheetDescription className="text-ink/80">{slotTime(sheetMeeting.round, sheetMeeting.slot).day} · {slotTime(sheetMeeting.round, sheetMeeting.slot).label} · {matchPct(sheetMeeting.sc)} match</SheetDescription>
              </SheetHeader>
              <div className="space-y-4 p-5">
                <div className="flex flex-wrap items-center gap-2"><ThemeBadge th={sheetMeeting.th} /><span className="text-[12.5px] text-muted-foreground">{THEMES[sheetMeeting.th].long}</span>{sheetMeeting.via && <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold">Re-seated from {sheetMeeting.via}</span>}</div>
                <Accordion type="single" collapsible className="space-y-2.5">
                  {[0, 1].map((i) => {
                    const h = i === 0 ? sheetMeeting.a : sheetMeeting.b;
                    const other = i === 0 ? sheetMeeting.b : sheetMeeting.a;
                    const p = P(h);
                    return (
                      <AccordionItem key={h} value={h} className="overflow-hidden rounded-xl border-2 border-ink bg-card">
                        <AccordionTrigger className="px-3 py-3 text-left hover:no-underline"><Mini p={p} /></AccordionTrigger>
                        <AccordionContent className="space-y-2.5 border-t border-border px-3 pb-3 pt-3">
                          <div className="text-[12px] font-bold">Why {first(P(other).name)} is good for {first(p.name)}</div>
                          <ul className="list-disc space-y-1 pl-5 text-[12.5px] leading-snug text-muted-foreground">{(sheetMeeting.why[i === 0 ? 0 : 1].length ? sheetMeeting.why[i === 0 ? 0 : 1] : ["Chosen as the best free partner for this slot."]).map((w, j) => <li key={j}>{w}</li>)}</ul>
                          <div className="text-[12px] text-muted-foreground">Asked for: {p.wants.length ? p.wants.map((w) => ({ N: "networking", I: "investors", M: "mentors", S: "a stall" })[w]).join(", ") : "nothing specific"}</div>
                          <div className="flex flex-wrap gap-2">
                            <button type="button" onClick={() => setProfile(p)} className="rounded-full border-2 border-ink bg-sun px-4 py-1.5 text-[12.5px] font-bold shadow-block-sm">Full data</button>
                            <button type="button" onClick={() => { setSeat({ table: sheetMeeting.table, side: i === 0 ? 0 : 1 }); setPickTable(null); }} className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-card px-4 py-1.5 text-[12.5px] font-bold hover:bg-secondary"><Eye className="h-3.5 w-3.5" />See the hall from {first(p.name)}'s seat</button>
                          </div>
                        </AccordionContent>
                      </AccordionItem>
                    );
                  })}
                </Accordion>
                {sheetMeeting.kind === "planned" && (
                  <button type="button" onClick={() => toggleReject(sheetMeeting)} className={cn("inline-flex items-center gap-2 rounded-full border-2 border-ink px-4 py-2 text-[13px] font-bold", rejected.has(sheetMeeting.key) ? "bg-sun" : "bg-card hover:bg-coral/30")}>
                    {rejected.has(sheetMeeting.key) ? <><Undo2 className="h-4 w-4" />Restore this meeting</> : <><Ban className="h-4 w-4" />One of them rejects: re-match from backups</>}
                  </button>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
      <ProfileSheet person={profile} onClose={() => setProfile(null)} />
    </div>
  );
}

// ─── Rules ───────────────────────────────────────────────────────────────────────────────────────
function Rules({ data }: { data: MatchData }) {
  const [open, setOpen] = useState("");
  const item = (id: string, title: string, body: React.ReactNode) => (
    <AccordionItem key={id} value={id} className="overflow-hidden rounded-xl border-2 border-ink bg-card">
      <AccordionTrigger className="px-3.5 py-3 text-left text-[14px] font-bold hover:no-underline">{title}</AccordionTrigger>
      <AccordionContent className="border-t border-border px-3.5 pb-3.5 pt-3 text-[13px] leading-relaxed text-muted-foreground [&_b]:text-foreground [&_li]:mb-1 [&_ul]:list-disc [&_ul]:pl-5">{body}</AccordionContent>
    </AccordionItem>
  );
  return (
    <Accordion type="single" collapsible value={open} onValueChange={setOpen} className="max-w-3xl space-y-2.5">
      {item("hard", "1. Rules that are never broken", <ul>
        <li>Each person has <b>3 meetings</b>, one in each of 3 rounds, and never two in the same slot.</li>
        <li>A meeting is <b>{SLOT_MIN} minutes</b> at one of <b>{TABLES} tables</b>. A round has {MEET_SLOTS} meeting slots ({TABLES} × {MEET_SLOTS} = {TABLES * MEET_SLOTS} seats for about 339 meetings) plus one backup slot where every table is free.</li>
        <li>The same two people never meet twice. Across the 3 meetings and the 2 backups, all 5 partners are different.</li>
        <li>People from the same company, and people holding tickets together, are never paired.</li>
        <li>Two backups per person, so every meeting has a fallback.</li>
      </ul>)}
      {item("score", "2. How a pair is scored", <>
        <p className="mb-2">For each person we first work out how useful the other one is to them, then combine both directions. Mutual benefit counts: a pair scores well only when it helps <b>both</b> sides.</p>
        <ul>
          <li><b>Asked for investors (Investor Connect or a stall):</b> the partner counts as an investor if their LinkedIn shows investing as their main role (full credit), a founder who also invests (80%), or some other investing signal (55%). Multiplied by how close their field is to yours.</li>
          <li><b>A fund asking for investors needs LPs, not other funds:</b> if a VC, PE, family-office or fund manager asked for investors, the partner is scored as a likely <b>LP</b> (limited partner): someone who has run a large business for a long time, holds a top title (chairman, MD, promoter, founder), shows scale (group, franchisees, listed, crores, thousands of customers) and invests already. Tenure 30+ years counts fully, 20+ years 80%, 15+ years 60%, 10+ years 35%. An operating-business owner who invests counts fully; one who does not invest counts about half; another fund counts 55%. Funds with a longer track record get the scarce LP seats first. In this plan every fund that asked for investors meets at least one likely LP.</li>
          <li><b>Asked for a mentor:</b> the partner's mentoring strength comes from role and years of experience: advisors and coaches 90%, investors 65%, founders 40% to 75% by years in business (10, 15, 20+), senior corporate people with 16+ years. Full credit when they are 8 or more years ahead of you, none if they are behind you. Multiplied by field closeness.</li>
          <li><b>Networking:</b> field closeness 55%, founder-to-founder peers 25%, complements such as founder and advisor or founder and corporate buyer 20%.</li>
          <li><b>What the other person wants from you:</b> investors want founders in their field, advisors and mentors want mentees in their field. This counts up to 70%, so a mentor is seated with people they can really help.</li>
          <li><b>Pair score</b> = half the average of the two directions + half the weaker direction + a little for shared field and shared country.</li>
          <li><b>Field closeness</b> reads each person's headline, About text, current company description, skills, job titles and company names, drops generic words (manager, director, services, solutions…), and measures how much the two texts share. People in the same field bucket get a bonus.</li>
          <li>The match percentage shown on every card is this score. Each card also lists the real reasons: who asked for what, years of experience, company and role, shared terms.</li>
        </ul>
      </>)}
      {item("rounds", "3. How the three rounds work", <ul>
        <li>Each round is a best-possible pairing of <b>everyone at once</b> (a maximum-weight matching), so nobody is picked over by someone else's top choice.</li>
        <li>After a round, the needs a person has now been served count for less (investor and mentor asks to 30%, networking to 60%). So meeting 2 and 3 cover <b>different</b> needs: an investor first, then a mentor, then peers, instead of three people of one kind.</li>
        <li>Rounds 4 and 5 are run the same way and become the <b>2 backups</b>.</li>
        <li>With 677 people, 3 meetings each is an odd total. One person is left out of each round; those people are paired with each other at the backup slot, and the last one is given a 4th, bonus meeting with their best free partner{data.meta.bonus.length ? "" : "."}.</li>
      </ul>)}
      {item("backup", "4. What happens when someone says no", <ul>
        <li>Both people of the rejected meeting are free again. Each is offered their own <b>backup 1, then backup 2, then the next best runner-up</b>, in that round's backup slot ({slotTime(1, BUFFER_SLOT).from}, {slotTime(2, BUFFER_SLOT).from}, {slotTime(3, BUFFER_SLOT).from}).</li>
        <li>The substitute must be free then, not already met, and not the person who was just rejected. A free table is given on the spot.</li>
        <li>Try it under "When someone says no": the hall shows the new pairs in the backup slot.</li>
      </ul>)}
      {item("limits", "5. What the data cannot know", <ul>
        <li>Investor, mentor and field are read from LinkedIn by keyword, so they are estimates. A few people will be mislabelled.</li>
        <li>"Mentor Connect" is taken as wanting to meet a mentor; we cannot tell who offers to mentor beyond experience and role.</li>
        <li>Only the approved people with a scraped LinkedIn profile are matched ({data.meta.people}). Approved attendees without one are not in the hall yet.</li>
        <li>The days and start times (14 Dec 10:00 and 14:00, 15 Dec 10:00) are an assumption and can be changed in one place. Nobody's availability or arrival day is known.</li>
        <li>{data.meta.unknownYears} people show no work history, so a median experience is assumed for them.</li>
      </ul>)}
    </Accordion>
  );
}

// ─── Results ─────────────────────────────────────────────────────────────────────────────────────
function Quality({ data }: { data: MatchData }) {
  const rows: { label: string; asked: number; got: number; note: string; cls: string }[] = [
    { label: "Asked for investors", asked: data.meta.coverage.I[0], got: data.meta.coverage.I[1], note: "meet at least one investor", cls: "bg-sky" },
    { label: "Funds asking for investors", asked: data.meta.coverage.L[0], got: data.meta.coverage.L[1], note: "meet at least one likely LP", cls: "bg-pink" },
    { label: "Asked for mentors", asked: data.meta.coverage.M[0], got: data.meta.coverage.M[1], note: "meet someone clearly more experienced", cls: "bg-teal" },
    { label: "Asked for networking", asked: data.meta.coverage.N[0], got: data.meta.coverage.N[1], note: "meet peers in or near their field", cls: "bg-sun" },
  ];
  const t = data.meta.themes, tot = t.I + t.L + t.M + t.N;
  return (
    <HScroll className="gap-8 pb-3">
      <div className="w-[420px] shrink-0 space-y-3.5">
        <h3 className="text-[13px] font-bold">Asked for, and got</h3>
        {rows.map((r) => (
          <div key={r.label}>
            <div className="mb-1 flex justify-between text-[13px]"><span>{r.label}</span><span className="font-bold tabular-nums">{r.got} of {r.asked} · {Math.round((r.got / r.asked) * 100)}%</span></div>
            <div className="h-3 overflow-hidden rounded-full border-2 border-ink bg-background"><div className={cn("h-full", r.cls)} style={{ width: `${(r.got / r.asked) * 100}%` }} /></div>
            <div className="mt-0.5 text-[11.5px] text-muted-foreground">{r.note}</div>
          </div>
        ))}
        <p className="text-[12px] text-muted-foreground">Investors and mentors also have only 3 meetings each, so a few asks cannot be served in full.</p>
      </div>
      <div className="w-[380px] shrink-0 space-y-3.5">
        <h3 className="text-[13px] font-bold">What the {data.meta.meetings} meetings are</h3>
        {(Object.keys(THEMES) as Theme[]).map((k) => (
          <div key={k}>
            <div className="mb-1 flex justify-between text-[13px]"><span>{THEMES[k].long}</span><span className="font-bold tabular-nums">{t[k]} · {Math.round((t[k] / tot) * 100)}%</span></div>
            <div className="h-3 overflow-hidden rounded-full border-2 border-ink bg-background"><div className={cn("h-full", THEMES[k].cls)} style={{ width: `${(t[k] / tot) * 100}%` }} /></div>
          </div>
        ))}
        <p className="text-[12px] text-muted-foreground">Average match {matchPct(data.meta.avgScore)}. Backups were run with the same rules.</p>
      </div>
    </HScroll>
  );
}
