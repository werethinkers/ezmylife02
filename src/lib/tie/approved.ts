import peopleRaw from "@/data/tie/people.json";
import unscrapedRaw from "@/data/tie/unscraped.json";
import photoManifest from "@/data/tie/photos.json";

/*
 * TiE Global Summit 2026: approved attendees joined with their LinkedIn profile, plus the numbers
 * for the /admin/tie-linkedin dashboard. The approved rows come live from Supabase (tie_attendees,
 * status = approved); the LinkedIn side is the scraped profile data kept in src/data/tie/.
 * Gender, role, investor type and founder domain are our own estimates, worked out once from the
 * headline, current roles and first name (see "How these numbers were worked out" on the page).
 */

export type Role = "Investor" | "Founder + angel/investor" | "Founder / business owner" | "Advisor, coach & consultant" | "Corporate professional" | "Academia & students";
export type Gender = "male" | "female" | "unknown";
export type Meeting = "N" | "I" | "M" | "S";

export type ProfileRec = {
  h: string; lh: string; n: string; hl: string | null; loc: string; ctry: string | null; role: Role; inv: string[]; dom: string | null;
  g: Gender; cur: string; fo: number | null; cn: number | null; ph: string | null; otw: boolean; pr: boolean; ids: string[]; codes: string; ev?: string;
};
export type AttendeeRow = {
  id: string; sort_order: number; name: string; email: string | null; phone: string | null; company: string | null; designation: string | null;
  chapter: string | null; member_type: string | null; ticket: string | null; city: string | null; interests: string | null; linkedin_url: string | null;
};
export type Person = {
  key: string; handle: string; name: string; rows: AttendeeRow[]; rec: ProfileRec | null;
  company: string; designation: string; chapter: string; city: string; wants: Meeting[]; role: Role | null; gender: Gender | null;
  domain: string | null; inv: string[]; headline: string; location: string; current: string;
};

export const ROLES: { id: Role; label: string; short: string; tone: string }[] = [
  { id: "Investor", label: "Investors", short: "Investor", tone: "bg-sky" },
  { id: "Founder + angel/investor", label: "Founders who also invest", short: "Founder + investor", tone: "bg-lime" },
  { id: "Founder / business owner", label: "Founders & business owners", short: "Founder", tone: "bg-sun" },
  { id: "Advisor, coach & consultant", label: "Advisors, coaches & consultants", short: "Advisor", tone: "bg-teal" },
  { id: "Corporate professional", label: "Corporate professionals", short: "Professional", tone: "bg-sand" },
  { id: "Academia & students", label: "Academia & students", short: "Academia", tone: "bg-pink" },
];
export const ROLE_BY_ID = Object.fromEntries(ROLES.map((r) => [r.id, r])) as Record<Role, (typeof ROLES)[number]>;

export const MEETINGS: { id: Meeting; label: string; long: string; match: RegExp }[] = [
  { id: "N", label: "Networking", long: "Networking Connect: meet other delegates", match: /networking/i },
  { id: "I", label: "Investors", long: "Investor Connect: meetings with investors", match: /investor/i },
  { id: "M", label: "Mentors", long: "Mentor Connect: meetings with mentors", match: /mentor/i },
  { id: "S", label: "Stall", long: "Wants a stall for themselves or a startup", match: /stall/i },
];
export const wantsOf = (interests: string | null | undefined): Meeting[] =>
  MEETINGS.filter((m) => m.match.test(interests ?? "")).map((m) => m.id);

export const FOUNDER_ROLES: Role[] = ["Investor", "Founder + angel/investor", "Founder / business owner"];

export function handleOf(url: string | null | undefined): string {
  const m = (url || "").trim().match(/linkedin\.com\/in\/([^/?#\s]+)/i);
  if (!m) return "";
  try { return decodeURIComponent(m[1]).toLowerCase(); } catch { return m[1].toLowerCase(); }
}

const records = new Map<string, ProfileRec>((peopleRaw as ProfileRec[]).map((p) => [p.h.toLowerCase(), p]));
export const unscrapedCount = (unscrapedRaw as unknown[]).length;

/** Group the approved ticket rows by LinkedIn profile (one person can hold several tickets) and attach the scraped profile. */
export function buildPeople(rows: AttendeeRow[]): Person[] {
  const groups = new Map<string, AttendeeRow[]>();
  for (const r of rows) {
    const h = handleOf(r.linkedin_url) || `row-${r.id}`;
    (groups.get(h) ?? groups.set(h, []).get(h)!).push(r);
  }
  const out: Person[] = [];
  for (const [h, rs] of groups) {
    const rec = records.get(h) ?? null;
    const first = rs[0];
    const wants = [...new Set(rs.flatMap((r) => wantsOf(r.interests)))];
    out.push({
      key: h, handle: h, name: (rec?.n || first.name).trim(), rows: rs, rec,
      company: first.company ?? "", designation: first.designation ?? "", chapter: first.chapter ?? "", city: first.city ?? "",
      wants, role: rec?.role ?? null, gender: rec?.g ?? null, domain: rec?.dom ?? null, inv: rec?.inv ?? [],
      headline: rec?.hl ?? first.designation ?? "", location: rec?.loc || first.city || "", current: rec?.cur || [first.designation, first.company].filter(Boolean).join(" · "),
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

export type Count = { label: string; n: number };
const tally = (items: (string | null | undefined)[]): Count[] => {
  const m = new Map<string, number>();
  for (const i of items) if (i) m.set(i, (m.get(i) ?? 0) + 1);
  return [...m].map(([label, n]) => ({ label, n })).sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
};

export function computeStats(people: Person[], tickets: number) {
  const analysed = people.filter((p) => p.rec);
  const male = analysed.filter((p) => p.gender === "male").length;
  const female = analysed.filter((p) => p.gender === "female").length;
  const unclear = analysed.length - male - female;
  const founders = analysed.filter((p) => p.role && FOUNDER_ROLES.includes(p.role) && p.role !== "Investor");
  const withInvesting = analysed.filter((p) => p.inv.length > 0);
  const meeting = MEETINGS.map((m) => ({ id: m.id, label: m.label, long: m.long, n: people.filter((p) => p.wants.includes(m.id)).length }));
  const combos = tally(people.map((p) => (p.wants.length ? MEETINGS.filter((m) => p.wants.includes(m.id)).map((m) => m.label).join(" + ") : "No meeting chosen")));
  const roleMeeting = ROLES.map((r) => {
    const sub = analysed.filter((p) => p.role === r.id);
    return { role: r, total: sub.length, cells: MEETINGS.map((m) => ({ id: m.id, n: sub.filter((p) => p.wants.includes(m.id)).length })) };
  });
  const female_by_role = ROLES.map((r) => {
    const sub = analysed.filter((p) => p.role === r.id);
    return { role: r, m: sub.filter((p) => p.gender === "male").length, f: sub.filter((p) => p.gender === "female").length };
  });
  return {
    tickets, people: people.length, analysed: analysed.length, notAnalysed: people.length - analysed.length,
    male, female, unclear, ratio: female ? male / female : 0,
    roles: ROLES.map((r) => ({ role: r, n: analysed.filter((p) => p.role === r.id).length })),
    investorTypes: tally(withInvesting.flatMap((p) => p.inv)),
    investingPeople: withInvesting.length,
    founderDomains: tally(founders.map((p) => p.domain)),
    founderCount: founders.length,
    investorDomains: tally(analysed.filter((p) => p.role === "Investor").map((p) => p.domain)),
    meeting, combos, roleMeeting, female_by_role,
    noMeeting: people.filter((p) => !p.wants.length).length,
    chapters: tally(people.map((p) => p.chapter)),
    countries: tally(analysed.map((p) => p.rec?.ctry)),
    memberTypes: tally(people.map((p) => p.rows[0].member_type)),
    tiers: tally(people.flatMap((p) => p.rows.map((r) => r.ticket))),
  };
}
export type Stats = ReturnType<typeof computeStats>;

/** Where a picture comes from: our saved copy first (public/tie/photos), then LinkedIn's address from the scrape. */
export function photoSources(p: Person): string[] {
  const ext = (photoManifest as Record<string, string>)[p.handle];
  const list: string[] = [];
  if (ext) list.push(`/tie/photos/${p.handle}.${ext}`);
  if (p.rec?.ph && /^https:\/\//.test(p.rec.ph)) list.push(p.rec.ph);
  return list;
}

export const fmtN = (n: number | null | undefined) => (n == null ? "–" : n >= 10000 ? `${(n / 1000).toFixed(n >= 100000 ? 0 : 1)}k` : n.toLocaleString("en-IN"));
export const pct = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : "0%");
export const initials = (name: string) => name.replace(/[^\p{L}\s]/gu, "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";

/** Lazy detail shards: one JSON per first letter of the handle, so a profile opens without loading all 8 MB. */
const shards = import.meta.glob("/src/data/tie/detail/*.json", { import: "default" }) as Record<string, () => Promise<Record<string, Detail>>>;
export type Detail = {
  about?: string; city?: string; state?: string; country?: string; headline?: string; followers?: number; connections?: number; photo?: string; profileUrl?: string; profileId?: string;
  coverPhoto?: string; experience?: Record<string, string | number | null>[]; education?: Record<string, string | number | null>[];
  skills?: { name: string; endorsements?: string }[]; languages?: { name: string; proficiency?: string }[]; certifications?: Record<string, string | null>[];
  honorsAndAwards?: Record<string, string | null>[]; volunteering?: Record<string, string | null>[]; projects?: Record<string, string | null>[];
  publications?: Record<string, string | null>[]; courses?: Record<string, string | null>[]; patents?: Record<string, string | null>[];
  receivedRecommendations?: Record<string, string | null>[]; causes?: string[]; [k: string]: unknown;
};
export async function loadDetail(handle: string): Promise<Detail | null> {
  const first = handle[0] ?? "_";
  const key = `/src/data/tie/detail/${/[a-z]/.test(first) ? first : "_"}.json`;
  const load = shards[key];
  if (!load) return null;
  const all = await load();
  return all[handle] ?? null;
}

/** A person known only from the scraped profile (used when their ticket row is not in the loaded list). */
export function stubPerson(handle: string): Person {
  const rec = records.get(handle.toLowerCase()) ?? null;
  return {
    key: handle, handle, name: rec?.n ?? handle, rows: [], rec, company: "", designation: "", chapter: "", city: "",
    wants: wantsFromCodes(rec?.codes), role: rec?.role ?? null, gender: rec?.g ?? null, domain: rec?.dom ?? null, inv: rec?.inv ?? [],
    headline: rec?.hl ?? "", location: rec?.loc ?? "", current: rec?.cur ?? "",
  };
}
const wantsFromCodes = (c: string | undefined): Meeting[] => (c ?? "").split("").filter((x): x is Meeting => "NIMS".includes(x));
