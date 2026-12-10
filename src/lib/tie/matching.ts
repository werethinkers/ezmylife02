/*
 * TiE Global Summit 2026 matchmaking: reads src/data/tie/matching.json (built offline by the
 * matching engine from the approved attendees' LinkedIn profiles and the meetings they asked for)
 * and turns it into what the hall shows: who sits at which of the 50 tables in which 20-minute slot,
 * and what happens when somebody says no (backups and runner-ups take the freed seat).
 */

export type Theme = "I" | "L" | "M" | "N";
export type Pick = { p: string; sc: number; th: Theme; why: string[] };
export type Meet = Pick & { r: number; s: number; t: number; fill: boolean };
export type PersonPlan = { m: Meet[]; b: Pick[]; t: Pick[]; ev?: string };
export type MatchData = {
  meta: {
    people: number; tables: number; slotMinutes: number; meetSlots: number; rounds: number; meetings: number; fills: number;
    bonus: string[]; leftOut: [number, string][]; coverage: Record<"I" | "L" | "M" | "N", [number, number]>; avgScore: number; themes: Record<Theme, number>; unknownYears: number;
  };
  p: Record<string, PersonPlan>;
};

export const TABLES = 50;
export const MEET_SLOTS = 7;
export const BUFFER_SLOT = 8;
export const SLOT_MIN = 20;

/** Assumed days and start times (change here if the programme moves). Every round: 7 meeting slots + 1 buffer slot. */
export const ROUNDS = [
  { n: 1, day: "Mon 14 Dec", startMin: 10 * 60 },
  { n: 2, day: "Mon 14 Dec", startMin: 14 * 60 },
  { n: 3, day: "Tue 15 Dec", startMin: 10 * 60 },
] as const;

const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export const slotTime = (round: number, slot: number) => {
  const r = ROUNDS[round - 1];
  const a = r.startMin + (slot - 1) * SLOT_MIN;
  return { day: r.day, from: hhmm(a), to: hhmm(a + SLOT_MIN), label: `${hhmm(a)}–${hhmm(a + SLOT_MIN)}` };
};

export const THEMES: Record<Theme, { label: string; long: string; hex: string; cls: string }> = {
  I: { label: "Investor", long: "Investor ↔ founder", hex: "#8db3ff", cls: "bg-sky" },
  L: { label: "LP", long: "Fund ↔ LP (capital)", hex: "#ff7fb5", cls: "bg-pink" },
  M: { label: "Mentor", long: "Mentor ↔ mentee", hex: "#20c9a8", cls: "bg-teal" },
  N: { label: "Networking", long: "Peer networking", hex: "#ffc918", cls: "bg-sun" },
};

export const matchPct = (sc: number) => `${Math.max(1, Math.min(99, Math.round(sc * 100)))}%`;

let cache: Promise<MatchData> | null = null;
export const loadMatching = () => (cache ??= import("@/data/tie/matching.json").then((m) => (m.default ?? m) as unknown as MatchData));

// ─── The day, slot by slot ──────────────────────────────────────────────────────────────────────
export type SlotMeeting = { key: string; round: number; slot: number; table: number; a: string; b: string; th: Theme; sc: number; why: [string[], string[]]; kind: "planned" | "fill" | "rematch"; via?: string };
export const pairKey = (r: number, a: string, b: string) => `${r}|${a < b ? a : b}|${a < b ? b : a}`;

/** Every planned meeting, keyed by round and slot. */
export function buildSchedule(d: MatchData): SlotMeeting[][][] {
  const grid: SlotMeeting[][][] = ROUNDS.map(() => Array.from({ length: BUFFER_SLOT }, () => []));
  for (const [a, plan] of Object.entries(d.p)) {
    for (const m of plan.m) {
      if (a > m.p) continue; // each pair once
      const other = d.p[m.p].m.find((x) => x.p === a && x.r === m.r && x.s === m.s);
      grid[m.r - 1][m.s - 1].push({
        key: pairKey(m.r, a, m.p), round: m.r, slot: m.s, table: m.t, a, b: m.p, th: m.th, sc: m.sc,
        why: [m.why, other?.why ?? []], kind: m.fill ? "fill" : "planned",
      });
    }
  }
  for (const r of grid) for (const s of r) s.sort((x, y) => x.table - y.table);
  return grid;
}

// ─── Rejections: backups first, then runner-ups, always at the round's buffer slot ───────────────
export type Rematch = { round: number; rejected: SlotMeeting; for: string; with: string; source: string };

export function rematch(d: MatchData, grid: SlotMeeting[][][], rejected: Set<string>): { added: SlotMeeting[][]; log: Rematch[]; unresolved: { round: number; person: string }[] } {
  const added: SlotMeeting[][] = ROUNDS.map(() => []);
  const log: Rematch[] = [];
  const unresolved: { round: number; person: string }[] = [];
  // everyone a person has already been seated with, so the same stand-in never comes back in another round
  const extra = new Map<string, Set<string>>();
  const met = (h: string) => new Set([...d.p[h].m.map((m) => m.p), ...(extra.get(h) ?? [])]);
  const noted = (a: string, b: string) => { for (const [x, y] of [[a, b], [b, a]]) { if (!extra.has(x)) extra.set(x, new Set()); extra.get(x)!.add(y); } };
  for (let ri = 0; ri < ROUNDS.length; ri++) {
    const round = ri + 1;
    const busy = new Set<string>();
    let next = grid[ri][BUFFER_SLOT - 1].reduce((n, m) => Math.max(n, m.table), 0) + 1;
    for (const m of grid[ri][BUFFER_SLOT - 1]) { busy.add(m.a); busy.add(m.b); }
    const freed: { who: string; from: SlotMeeting }[] = [];
    for (let s = 0; s < MEET_SLOTS; s++) for (const m of grid[ri][s]) if (rejected.has(m.key)) { freed.push({ who: m.a, from: m }, { who: m.b, from: m }); }
    for (const f of freed) {
      if (busy.has(f.who)) continue;
      const plan = d.p[f.who];
      const options: (Pick & { source: string })[] = [
        ...[...plan.b].sort((x, y) => y.sc - x.sc).map((b, i) => ({ ...b, source: `backup ${i + 1}` })),
        ...plan.t.map((t) => ({ ...t, source: "runner-up" })),
      ];
      const already = met(f.who);
      const choice = options.find((o) => !busy.has(o.p) && o.p !== f.from.a && o.p !== f.from.b && !already.has(o.p) && next <= TABLES);
      if (!choice) { unresolved.push({ round, person: f.who }); continue; }
      const back = d.p[choice.p];
      const mirror = [...back.b, ...back.t].find((x) => x.p === f.who);
      const m: SlotMeeting = {
        key: pairKey(round, f.who, choice.p), round, slot: BUFFER_SLOT, table: next++, a: f.who, b: choice.p, th: choice.th, sc: choice.sc,
        why: [choice.why, mirror?.why ?? []], kind: "rematch", via: choice.source,
      };
      busy.add(f.who); busy.add(choice.p); noted(f.who, choice.p);
      added[ri].push(m);
      log.push({ round, rejected: f.from, for: f.who, with: choice.p, source: choice.source });
    }
  }
  return { added, log, unresolved };
}

// ─── Role colours (figures in the hall, dots on cards) ─────────────────────────────────────────────
export const ROLE_HEX: Record<string, number> = {
  "Investor": 0x6ea0ff, "Founder + angel/investor": 0xa9d63f, "Founder / business owner": 0xf5b800,
  "Advisor, coach & consultant": 0x12b594, "Corporate professional": 0xb8ad94, "Academia & students": 0xff5fa2,
};
export const ROLE_COLOR = (r: string) => `#${(ROLE_HEX[r] ?? 0x999999).toString(16).padStart(6, "0")}`;

