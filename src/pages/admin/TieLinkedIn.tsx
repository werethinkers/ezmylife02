import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Armchair, BadgeCheck, Briefcase, Download, Globe2, HandCoins, Handshake, Loader2, Users, UserRoundCheck, X } from "lucide-react";
import { toast } from "sonner";
import { Navbar } from "@/components/Navbar";
import { PageSeo } from "@/components/seo/PageSeo";
import { supabase } from "@/integrations/supabase/client";
import { hasTieAccess } from "@/lib/devApps";
import { cn } from "@/lib/utils";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { HScroll, MerlinBar, Panel } from "@/furniture/ui";
import { TieAccessCodeGate } from "@/components/tie/AccessGate";
import { BarList, Donut, ProfileCard, StatTile, toneBg, type Slice, type Tone } from "@/components/tie/parts";
import { ProfileSheet } from "@/components/tie/ProfileSheet";
import {
  MEETINGS, ROLES, ROLE_BY_ID, buildPeople, computeStats, fmtN, pct, unscrapedCount,
  type AttendeeRow, type Meeting, type Person, type Role,
} from "@/lib/tie/approved";

/*
 * TiE Global Summit 2026 (Indore, 13–15 Dec): the approved attendees only, with their full LinkedIn
 * data, and the numbers behind the room (gender, investors, what founders build, which meetings
 * people asked for). Admins and TiE viewers only; the table's row-level security does the real
 * gating. The step-by-step approval queue now lives at /admin/tie-linkedin/review.
 *
 * Rules for this page: accordions start closed and opening one closes the others; rows of cards
 * and chips stay on one line and scroll sideways; search uses the Merlin bar.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- table is not in the generated types yet
const db = () => supabase.from("tie_attendees" as never) as any;
const COLS = "id, sort_order, name, email, phone, company, designation, chapter, member_type, ticket, city, interests, linkedin_url";

type Filter = { role?: Role; gender?: "male" | "female" | "unknown"; domain?: string; meeting?: Meeting; inv?: string; chapter?: string };
const GENDER_LABEL = { male: "Men", female: "Women", unknown: "Unclear" } as const;

export default function TieLinkedIn() {
  const access = useQuery({ queryKey: ["tie-access"], queryFn: hasTieAccess, staleTime: 10 * 60 * 1000 });
  const isAdminUser = access.data === "admin";
  const hasAccess = !!access.data;

  const [rows, setRows] = useState<AttendeeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState("");
  const [groupOpen, setGroupOpen] = useState("");
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>({});
  const [shown, setShown] = useState<Record<string, number>>({});
  const [sheet, setSheet] = useState<Person | null>(null);
  const dirRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const all: AttendeeRow[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await db().select(COLS).eq("status", "approved").order("sort_order").range(from, from + 999);
      if (error) { toast.error(error.message); break; }
      all.push(...(data as AttendeeRow[]));
      if (!data || data.length < 1000) break;
    }
    setRows(all);
    setLoading(false);
  }, []);
  useEffect(() => { if (hasAccess) load(); }, [hasAccess, load]);

  const people = useMemo(() => buildPeople(rows), [rows]);
  const stats = useMemo(() => computeStats(people, rows.length), [people, rows.length]);

  const apply = (patch: Filter) => {
    setFilter(patch);
    setQ("");
    setOpen("people");
    setGroupOpen("");
    setShown({});
    window.setTimeout(() => dirRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 250);
  };

  const visible = useMemo(() => {
    const s = q.trim().toLowerCase();
    return people.filter((p) => {
      if (filter.role && p.role !== filter.role) return false;
      if (filter.gender && p.gender !== filter.gender) return false;
      if (filter.domain && p.domain !== filter.domain) return false;
      if (filter.meeting && !p.wants.includes(filter.meeting)) return false;
      if (filter.inv && !p.inv.includes(filter.inv)) return false;
      if (filter.chapter && p.chapter !== filter.chapter) return false;
      if (!s) return true;
      return [p.name, p.company, p.designation, p.headline, p.current, p.chapter, p.city, p.location, p.domain, p.rec?.role, p.rows.map((r) => r.id).join(" ")].join(" ").toLowerCase().includes(s);
    });
  }, [people, q, filter]);

  const groups = useMemo(() => {
    const g = ROLES.map((r) => ({ id: r.id as string, label: r.label, tone: r.tone, list: visible.filter((p) => p.role === r.id) }));
    g.push({ id: "none", label: "No LinkedIn data scraped yet", tone: "bg-secondary", list: visible.filter((p) => !p.rec) });
    return g.filter((x) => x.list.length > 0);
  }, [visible]);

  const filterChips = (Object.entries(filter) as [keyof Filter, string][]).filter(([, v]) => v);
  const chipLabel = (k: keyof Filter, v: string) =>
    k === "role" ? ROLE_BY_ID[v as Role].label : k === "gender" ? GENDER_LABEL[v as keyof typeof GENDER_LABEL] : k === "meeting" ? `Asked for ${MEETINGS.find((m) => m.id === v)!.label.toLowerCase()}` : k === "inv" ? v : k === "chapter" ? v : v;

  const exportCsv = () => {
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const head = ["ticket_ids", "name", "email", "phone", "company", "designation", "chapter", "member_type", "ticket", "city", "meetings_asked_for", "linkedin", "role", "gender", "founder_domain", "investor_types", "headline", "location", "followers", "connections"];
    const lines = people.map((p) => {
      const r = p.rows[0];
      return [p.rows.map((x) => x.id).join(" "), p.name, r.email, r.phone, r.company, r.designation, r.chapter, r.member_type, p.rows.map((x) => x.ticket).join("; "), r.city,
        MEETINGS.filter((m) => p.wants.includes(m.id)).map((m) => m.label).join("; "), `https://www.linkedin.com/in/${p.handle}/`, p.role, p.gender, p.domain, p.inv.join("; "), p.headline, p.location, p.rec?.fo, p.rec?.cn].map(esc).join(",");
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([[head.join(","), ...lines].join("\n")], { type: "text/csv" }));
    a.download = "TGS 2026 approved attendees.csv";
    a.click();
  };

  // ── numbers for the panels ──
  const genderSlices: Slice[] = [
    { id: "male", label: "Men", n: stats.male, tone: "sky" }, { id: "female", label: "Women", n: stats.female, tone: "pink" }, { id: "unknown", label: "Unclear name", n: stats.unclear, tone: "sand" },
  ];
  const roleSlices: Slice[] = stats.roles.map((r) => ({ id: r.role.id, label: r.role.label, n: r.n, tone: r.role.tone.replace("bg-", "") as Tone }));
  const roleOf = (label: string) => ROLES.find((r) => r.label === label)?.id;
  const domainFilter = (label: string) => apply({ domain: label });
  const ratio = stats.female ? `${(stats.male / stats.female).toFixed(1)} : 1` : "–";

  return (
    <div className="min-h-dvh bg-background">
      <PageSeo title="TiE approved attendees | EZYOURLIFE" description="Private admin page." path="/admin/tie-linkedin" noindex />
      <Navbar />
      <main className="mx-auto w-full max-w-[1400px] space-y-5 px-4 py-6">
        {access.isLoading && <p className="p-8">Checking your access…</p>}
        {!access.isLoading && !hasAccess && <TieAccessCodeGate onGranted={() => access.refetch()} />}
        {hasAccess && (
          <>
            <header className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">TiE Global Summit 2026 · Indore · 13–15 Dec</p>
                <h1 className="mt-1 font-display text-2xl font-bold leading-tight sm:text-3xl">Approved attendees</h1>
                <p className="mt-1 text-sm text-muted-foreground">Only people whose LinkedIn profile has been approved, with everything we hold on them.</p>
              </div>
              <div className="flex flex-nowrap items-center gap-2 overflow-x-auto no-scrollbar">
                <button type="button" onClick={exportCsv} disabled={!people.length} className="inline-flex shrink-0 items-center gap-2 rounded-full border-2 border-ink bg-card px-4 py-2 text-sm font-bold shadow-block-sm hover:bg-sun disabled:opacity-50"><Download className="h-4 w-4" />Download CSV</button>
                <Link to="/admin/tie-linkedin/matching" className="inline-flex shrink-0 items-center gap-2 rounded-full border-2 border-ink bg-sun px-4 py-2 text-sm font-bold shadow-block-sm hover:bg-lime"><Armchair className="h-4 w-4" />Match hall</Link>
                {isAdminUser && <Link to="/admin/tie-linkedin/review" className="inline-flex shrink-0 items-center gap-2 rounded-full border-2 border-ink bg-card px-4 py-2 text-sm font-bold shadow-block-sm hover:bg-sky"><UserRoundCheck className="h-4 w-4" />Review queue</Link>}
              </div>
            </header>

            {loading ? (
              <p className="flex items-center gap-2 p-6 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Loading approved attendees…</p>
            ) : (
              <>
                <HScroll className="gap-3.5 pb-3">
                  <StatTile label="Approved tickets" value={stats.tickets} hint={`${stats.people} different people`} tone="sun" icon={<BadgeCheck className="h-4 w-4" />} />
                  <StatTile label="Men : women" value={ratio} hint={`${pct(stats.male, stats.analysed)} men · ${pct(stats.female, stats.analysed)} women`} tone="pink" icon={<Users className="h-4 w-4" />} />
                  <StatTile label="Investors" value={stats.roles.find((r) => r.role.id === "Investor")?.n ?? 0} hint={`${stats.investingPeople} people show some investing`} tone="sky" icon={<HandCoins className="h-4 w-4" />} />
                  <StatTile label="Founders & owners" value={stats.founderCount} hint={`${pct(stats.founderCount, stats.analysed)} of profiles read`} tone="lime" icon={<Briefcase className="h-4 w-4" />} />
                  <StatTile label="Asked for investors" value={stats.meeting.find((m) => m.id === "I")?.n ?? 0} hint="Investor Connect meetings" tone="coral" icon={<Handshake className="h-4 w-4" />} />
                  <StatTile label="Countries" value={stats.countries.length} hint={`${stats.countries[0]?.label ?? "–"} first, ${stats.countries[0]?.n ?? 0} people`} tone="teal" icon={<Globe2 className="h-4 w-4" />} />
                </HScroll>

                <Accordion type="single" collapsible value={open} onValueChange={setOpen} className="space-y-3">
                  <Panel id="who" title="Who is coming" hint={`Men and women, and what people do. ${stats.analysed} of ${stats.people} profiles read.`} icon={<Users className="h-[18px] w-[18px]" />}>
                    <HScroll className="gap-7 pb-3">
                      <div className="w-[390px] shrink-0">
                        <h3 className="mb-2 text-[13px] font-bold">Men and women <span className="font-normal text-muted-foreground">(tap to see them)</span></h3>
                        <Donut items={genderSlices} centre={ratio} sub="men to women" active={filter.gender} onPick={(id) => apply({ gender: id as Filter["gender"] })} />
                      </div>
                      <div className="w-[440px] shrink-0">
                        <h3 className="mb-2 text-[13px] font-bold">What they do</h3>
                        <Donut items={roleSlices} centre={stats.analysed} sub="profiles read" active={filter.role} onPick={(id) => apply({ role: id as Role })} />
                      </div>
                      <div className="w-[360px] shrink-0">
                        <h3 className="mb-2 text-[13px] font-bold">Women in each group</h3>
                        <BarList tone="pink" items={stats.female_by_role.filter((x) => x.m + x.f > 0).map((x) => ({ label: x.role.label, n: x.f, note: `${x.f} of ${x.m + x.f} (${pct(x.f, x.m + x.f)})` }))} total={stats.female} />
                      </div>
                    </HScroll>
                  </Panel>

                  <Panel id="investors" title="Investors" hint={`${stats.investingPeople} people show some investing, ${stats.roles.find((r) => r.role.id === "Investor")?.n ?? 0} are investors first.`} icon={<HandCoins className="h-[18px] w-[18px]" />}>
                    <HScroll className="gap-8 pb-3">
                      <div className="w-[420px] shrink-0">
                        <h3 className="mb-2 text-[13px] font-bold">What kind of investor</h3>
                        <BarList tone="sky" items={stats.investorTypes} total={stats.investingPeople} active={filter.inv} onPick={(l) => apply({ inv: l })} />
                        <p className="mt-2 text-[11.5px] text-muted-foreground">One person can be in more than one group. “Unspecified” means they call themselves an investor and say no more.</p>
                      </div>
                      <div className="w-[420px] shrink-0">
                        <h3 className="mb-2 text-[13px] font-bold">What the investor-first people back</h3>
                        <BarList tone="lime" items={stats.investorDomains.filter((d) => d.label !== "Not enough information")} onPick={domainFilter} limit={9} active={filter.domain} />
                      </div>
                    </HScroll>
                  </Panel>

                  <Panel id="founders" title="What the founders build" hint={`The field of ${stats.founderCount} founders and business owners.`} icon={<Briefcase className="h-[18px] w-[18px]" />}>
                    <div className="max-w-3xl">
                      <BarList tone="sun" items={stats.founderDomains} total={stats.founderCount} active={filter.domain} onPick={domainFilter} />
                    </div>
                    <p className="mt-3 text-[11.5px] text-muted-foreground">Tap a field to list the people in it.</p>
                  </Panel>

                  <Panel id="meetings" title="Meetings people asked for" hint="What each person ticked when they registered." icon={<Handshake className="h-[18px] w-[18px]" />}>
                    <HScroll className="gap-8 pb-3">
                      <div className="w-[400px] shrink-0">
                        <h3 className="mb-2 text-[13px] font-bold">People per meeting type</h3>
                        <BarList tone="coral" items={stats.meeting.map((m) => ({ label: m.label, n: m.n, note: m.long }))} total={stats.people}
                          active={filter.meeting ? MEETINGS.find((m) => m.id === filter.meeting)?.label : null} onPick={(l) => apply({ meeting: MEETINGS.find((m) => m.label === l)!.id })} />
                        <p className="mt-2 text-[11.5px] text-muted-foreground">{stats.noMeeting} people ticked nothing. A person can ask for several.</p>
                      </div>
                      <div className="w-[400px] shrink-0">
                        <h3 className="mb-2 text-[13px] font-bold">The exact mix they picked</h3>
                        <BarList tone="teal" items={stats.combos} total={stats.people} limit={8} />
                      </div>
                      <div className="w-[520px] shrink-0">
                        <h3 className="mb-2 text-[13px] font-bold">Who asks for what</h3>
                        <table className="w-full text-[12.5px]">
                          <thead><tr className="text-left text-muted-foreground"><th className="pb-1.5 font-medium">Group</th><th className="pb-1.5 text-right font-medium">People</th>{MEETINGS.map((m) => <th key={m.id} className="pb-1.5 text-right font-medium">{m.label}</th>)}</tr></thead>
                          <tbody>
                            {stats.roleMeeting.filter((r) => r.total > 0).map((r) => (
                              <tr key={r.role.id} className="border-t border-border">
                                <td className="py-1.5"><span className={cn("mr-1.5 inline-block h-2.5 w-2.5 rounded-sm border border-ink align-middle", r.role.tone)} />{r.role.short}</td>
                                <td className="py-1.5 text-right tabular-nums">{r.total}</td>
                                {r.cells.map((c) => <td key={c.id} className="py-1.5 text-right tabular-nums">{c.n}<span className="ml-1 text-muted-foreground">{pct(c.n, r.total)}</span></td>)}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </HScroll>
                  </Panel>

                  <Panel id="where" title="Where they come from" hint="TiE chapters, countries and ticket types." icon={<Globe2 className="h-[18px] w-[18px]" />}>
                    <HScroll className="gap-8 pb-3">
                      <div className="w-[380px] shrink-0"><h3 className="mb-2 text-[13px] font-bold">TiE chapters</h3><BarList tone="sun" items={stats.chapters.filter((c) => c.label)} total={stats.people} limit={14} active={filter.chapter} onPick={(l) => apply({ chapter: l })} /></div>
                      <div className="w-[340px] shrink-0"><h3 className="mb-2 text-[13px] font-bold">Countries</h3><BarList tone="teal" items={stats.countries} total={stats.analysed} limit={10} /></div>
                      <div className="w-[380px] shrink-0"><h3 className="mb-2 text-[13px] font-bold">Ticket types (per ticket)</h3><BarList tone="pink" items={stats.tiers} total={stats.tickets} limit={8} /></div>
                      <div className="w-[300px] shrink-0"><h3 className="mb-2 text-[13px] font-bold">Member type</h3><BarList tone="lime" items={stats.memberTypes} total={stats.people} limit={8} /></div>
                    </HScroll>
                  </Panel>

                  <Panel id="people" title="Approved profiles" hint={`${visible.length} of ${people.length} people${filterChips.length || q ? " match" : ""}. Open a card for everything we hold.`} icon={<UserRoundCheck className="h-[18px] w-[18px]" />}>
                    <div ref={dirRef} className="scroll-mt-24 space-y-3">
                      <MerlinBar value={q} onChange={setQ} placeholder="Search name, company, headline, chapter or city" className="max-w-2xl" />
                      <HScroll className="gap-2 pb-1">
                        {filterChips.length === 0 && <span className="shrink-0 self-center text-[12.5px] text-muted-foreground">No filters. Tap a bar or a slice above to filter.</span>}
                        {filterChips.map(([k, v]) => (
                          <button key={k} type="button" onClick={() => setFilter((f) => ({ ...f, [k]: undefined }))} className="inline-flex shrink-0 items-center gap-1.5 rounded-full border-2 border-ink bg-sun px-3 py-1 text-[12.5px] font-bold">
                            {chipLabel(k, v)}<X className="h-3.5 w-3.5" />
                          </button>
                        ))}
                        {filterChips.length > 0 && <button type="button" onClick={() => setFilter({})} className="shrink-0 rounded-full border-2 border-ink bg-card px-3 py-1 text-[12.5px] font-semibold hover:bg-secondary">Clear all</button>}
                      </HScroll>

                      {groups.length === 0 && <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">Nobody matches. Clear a filter or change the search.</p>}
                      <Accordion type="single" collapsible value={groupOpen} onValueChange={setGroupOpen} className="space-y-2.5">
                        {groups.map((g) => {
                          const n = shown[g.id] ?? 40;
                          return (
                            <AccordionItem key={g.id} value={g.id} className="overflow-hidden rounded-xl border-2 border-ink bg-card">
                              <AccordionTrigger className="px-3.5 py-3 text-left hover:no-underline">
                                <span className="flex items-center gap-2.5 text-[14px] font-bold">
                                  <span className={cn("h-3.5 w-3.5 rounded-sm border border-ink", g.tone.startsWith("bg-") ? g.tone : toneBg(g.tone as Tone))} />
                                  {g.label}<span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold">{g.list.length}</span>
                                </span>
                              </AccordionTrigger>
                              <AccordionContent className="border-t border-border px-3.5 pb-3.5 pt-3.5">
                                <HScroll className="gap-3.5 pb-3">
                                  {g.list.slice(0, n).map((p) => <ProfileCard key={p.key} person={p} onOpen={setSheet} />)}
                                  {g.list.length > n && (
                                    <button type="button" onClick={() => setShown((s) => ({ ...s, [g.id]: n + 60 }))} className="flex w-[150px] shrink-0 snap-start flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-ink bg-background p-4 text-sm font-bold hover:bg-sun">
                                      Show more<span className="text-[12px] font-normal text-muted-foreground">{g.list.length - n} left</span>
                                    </button>
                                  )}
                                </HScroll>
                              </AccordionContent>
                            </AccordionItem>
                          );
                        })}
                      </Accordion>
                    </div>
                  </Panel>

                  <Panel id="how" title="How these numbers were worked out" hint="Read this before quoting them." icon={<BadgeCheck className="h-[18px] w-[18px]" />}>
                    <ul className="max-w-3xl list-disc space-y-1.5 pl-5 text-[13px] leading-relaxed text-muted-foreground">
                      <li><b className="text-foreground">Approved</b> means the row's status is approved in the review queue. {stats.tickets} tickets belong to {stats.people} people, because some people hold more than one ticket. Every count below is per person unless it says tickets.</li>
                      <li><b className="text-foreground">Men and women</b> are an estimate from first names (the data holds no gender field). Names that could be either are shown as unclear. Treat the ratio as close, not exact.</li>
                      <li><b className="text-foreground">Role, investor type and field</b> are read from each LinkedIn headline, current roles and the first lines of the About text, by keyword. “Investors” are people whose headline or fund role leads with investing; “Founders who also invest” run a company and also invest. Titles like managing director count as business owner.</li>
                      <li><b className="text-foreground">Meetings</b> come from the Wants field on the ticket: Networking Connect, Investor Connect, Mentor Connect, or a stall. The page cannot tell whether someone wants to meet investors or is one, so read “Investors” under meetings as the meeting they asked for.</li>
                      <li>{unscrapedCount} approved profiles have no scraped LinkedIn data yet (shown last in the list). They count in tickets and meetings but not in gender, role or field.</li>
                    </ul>
                  </Panel>
                </Accordion>
              </>
            )}
          </>
        )}
      </main>
      <ProfileSheet person={sheet} onClose={() => setSheet(null)} />
    </div>
  );
}
