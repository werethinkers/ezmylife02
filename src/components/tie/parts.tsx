import { useEffect, useState, type ReactNode } from "react";
import { ExternalLink, Linkedin, Mail, Phone } from "lucide-react";
import { cn } from "@/lib/utils";
import { MEETINGS, ROLE_BY_ID, fmtN, initials, photoSources, type Person } from "@/lib/tie/approved";

/*
 * Small building blocks for /admin/tie-linkedin. Shapes follow the 21st.dev admin-dashboard cards
 * (KPI stat tile, donut with legend, ranked bars) and profile card (cover band, avatar, mini stats),
 * redrawn in this site's block look: ink outlines, hard shadows, one colour per group.
 */

export type Tone = "sun" | "pink" | "lime" | "sky" | "teal" | "coral" | "sand";
const BG: Record<Tone, string> = { sun: "bg-sun", pink: "bg-pink", lime: "bg-lime", sky: "bg-sky", teal: "bg-teal", coral: "bg-coral", sand: "bg-sand" };
const STROKE: Record<Tone, string> = { sun: "stroke-sun", pink: "stroke-pink", lime: "stroke-lime", sky: "stroke-sky", teal: "stroke-teal", coral: "stroke-coral", sand: "stroke-sand" };
export const toneBg = (t: Tone) => BG[t];

// ─── KPI tile ───────────────────────────────────────────────────────────────────────────
export function StatTile({ label, value, hint, tone = "sun", icon }: { label: string; value: ReactNode; hint?: string; tone?: Tone; icon?: ReactNode }) {
  return (
    <div className="relative flex w-[210px] shrink-0 snap-start flex-col justify-between gap-3 overflow-hidden rounded-2xl border-2 border-ink bg-card p-4 shadow-block-sm">
      <span aria-hidden className={cn("absolute inset-x-0 top-0 h-1.5", BG[tone])} />
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</span>
        {icon && <span className={cn("flex h-8 w-8 items-center justify-center rounded-lg border-2 border-ink", BG[tone])}>{icon}</span>}
      </div>
      <div>
        <div className="font-display text-3xl font-bold leading-none tabular-nums">{value}</div>
        {hint && <div className="mt-1.5 text-[12px] leading-snug text-muted-foreground">{hint}</div>}
      </div>
    </div>
  );
}

// ─── Donut with a legend (slices are buttons, so keyboard and screen readers work) ───────────────
export type Slice = { id: string; label: string; n: number; tone: Tone };
export function Donut({ items, centre, sub, active, onPick }: { items: Slice[]; centre: ReactNode; sub: string; active?: string | null; onPick?: (id: string) => void }) {
  const total = items.reduce((s, i) => s + i.n, 0) || 1;
  const R = 52, C = 2 * Math.PI * R;
  let acc = 0;
  return (
    <div className="flex flex-nowrap items-center gap-5 overflow-x-auto no-scrollbar">
      <div className="relative h-[150px] w-[150px] shrink-0">
        <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90" role="img" aria-label={items.map((i) => `${i.label} ${i.n}`).join(", ")}>
          <circle cx="70" cy="70" r={R} fill="none" strokeWidth="18" className="stroke-ink/10" />
          {items.filter((i) => i.n > 0).map((i) => {
            const len = (i.n / total) * C;
            const dash = `${Math.max(len - 2, 0)} ${C - Math.max(len - 2, 0)}`;
            const el = (
              <circle key={i.id} cx="70" cy="70" r={R} fill="none" strokeWidth={active === i.id ? 22 : 18} strokeDasharray={dash} strokeDashoffset={-acc}
                className={cn(STROKE[i.tone], "transition-all", onPick && "cursor-pointer", active && active !== i.id && "opacity-35")} onClick={() => onPick?.(i.id)}>
                <title>{`${i.label}: ${i.n}`}</title>
              </circle>
            );
            acc += len;
            return el;
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-display text-xl font-bold leading-none">{centre}</span>
          <span className="mt-1 max-w-[84px] text-[10.5px] leading-tight text-muted-foreground">{sub}</span>
        </div>
      </div>
      <ul className="min-w-[190px] flex-1 space-y-1.5">
        {items.map((i) => (
          <li key={i.id}>
            <button type="button" onClick={() => onPick?.(i.id)} disabled={!onPick}
              className={cn("flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-[13px] transition", onPick && "hover:bg-secondary", active === i.id && "bg-secondary font-semibold")}>
              <span className={cn("h-3 w-3 shrink-0 rounded-sm border border-ink", BG[i.tone])} />
              <span className="min-w-0 flex-1 truncate">{i.label}</span>
              <span className="tabular-nums font-semibold">{i.n}</span>
              <span className="w-10 text-right tabular-nums text-muted-foreground">{Math.round((i.n / total) * 100)}%</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ─── Ranked bars ────────────────────────────────────────────────────────────────────────
export function BarList({ items, total, tone = "sun", active, onPick, limit }: { items: { label: string; n: number; note?: string }[]; total?: number; tone?: Tone; active?: string | null; onPick?: (label: string) => void; limit?: number }) {
  const shown = limit ? items.slice(0, limit) : items;
  const max = Math.max(1, ...shown.map((i) => i.n));
  const base = total ?? items.reduce((s, i) => s + i.n, 0);
  if (!shown.length) return <p className="text-sm text-muted-foreground">Nothing to show yet.</p>;
  return (
    <ul className="space-y-1.5">
      {shown.map((i) => (
        <li key={i.label}>
          <button type="button" onClick={() => onPick?.(i.label)} disabled={!onPick}
            className={cn("group block w-full rounded-lg px-2 py-1 text-left transition", onPick && "hover:bg-secondary", active === i.label && "bg-secondary")}>
            <span className="flex items-baseline justify-between gap-3 text-[13px]">
              <span className="min-w-0 truncate font-medium">{i.label}</span>
              <span className="shrink-0 tabular-nums"><b>{i.n}</b> <span className="text-muted-foreground">· {pctOf(i.n, base)}</span></span>
            </span>
            <span className="mt-1 block h-2.5 overflow-hidden rounded-full border border-ink/70 bg-background">
              <span className={cn("block h-full rounded-full", BG[tone])} style={{ width: `${(i.n / max) * 100}%` }} />
            </span>
            {i.note && <span className="mt-0.5 block text-[11.5px] text-muted-foreground">{i.note}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}
const pctOf = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : "0%");

// ─── Photo with fallbacks: saved copy → LinkedIn address → initials ──────────────────────────────
export function Photo({ person, className }: { person: Person; className?: string }) {
  const sources = photoSources(person);
  const [i, setI] = useState(0);
  useEffect(() => setI(0), [person.key]);
  const src = sources[i];
  return src ? (
    <img src={src} alt={person.name} loading="lazy" referrerPolicy="no-referrer" onError={() => setI((n) => n + 1)} className={cn("object-cover", className)} />
  ) : (
    <span aria-label={person.name} className={cn("flex items-center justify-center bg-secondary font-display font-bold text-foreground/70", className)}>{initials(person.name)}</span>
  );
}

// ─── Profile card (compact shelf card) ──────────────────────────────────────────────────────────
export function ProfileCard({ person, onOpen }: { person: Person; onOpen: (p: Person) => void }) {
  const role = person.role ? ROLE_BY_ID[person.role] : null;
  return (
    <article className="flex w-[262px] shrink-0 snap-start flex-col overflow-hidden rounded-2xl border-2 border-ink bg-card shadow-block-sm transition hover:-translate-y-0.5 hover:shadow-block">
      <div className={cn("h-14", role ? role.tone : "bg-secondary")} />
      <div className="flex flex-1 flex-col gap-2.5 px-4 pb-4">
        <Photo person={person} className="-mt-8 h-16 w-16 shrink-0 rounded-full border-2 border-ink bg-card text-lg ring-4 ring-card" />
        <div className="min-w-0">
          <h3 className="truncate font-display text-[15px] font-bold leading-tight" title={person.name}>{person.name}</h3>
          <p className="mt-0.5 line-clamp-2 min-h-[2.4em] text-[12.5px] leading-snug text-muted-foreground">{person.current || person.headline || "No title on file"}</p>
        </div>
        <div className="flex flex-nowrap gap-1.5 overflow-hidden">
          {role && <span className={cn("shrink-0 rounded-full border border-ink px-2 py-0.5 text-[11px] font-semibold", role.tone)}>{role.short}</span>}
          {person.domain && person.domain !== "Not enough information" && <span className="min-w-0 truncate rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground">{person.domain}</span>}
        </div>
        <dl className="grid grid-cols-3 divide-x divide-border rounded-xl border border-border py-1.5 text-center">
          {[["Followers", fmtN(person.rec?.fo)], ["Connections", fmtN(person.rec?.cn)], ["Tickets", String(person.rows.length)]].map(([k, v]) => (
            <div key={k} className="flex flex-col-reverse px-1"><dt className="text-[10px] text-muted-foreground">{k}</dt><dd className="text-[13px] font-bold tabular-nums">{v}</dd></div>
          ))}
        </dl>
        <div className="flex flex-nowrap items-center gap-1.5 overflow-hidden" aria-label="Meetings asked for">
          {MEETINGS.filter((m) => person.wants.includes(m.id)).map((m) => (
            <span key={m.id} title={m.long} className="shrink-0 rounded-md bg-secondary px-1.5 py-0.5 text-[10.5px] font-semibold">{m.label}</span>
          ))}
          {!person.wants.length && <span className="text-[11px] text-muted-foreground">No meeting chosen</span>}
        </div>
        <div className="mt-auto flex items-center gap-2 pt-1">
          <button type="button" onClick={() => onOpen(person)} className="flex-1 rounded-full border-2 border-ink bg-sun px-3 py-1.5 text-[13px] font-bold shadow-block-sm transition hover:-translate-y-px">Full data</button>
          <a href={`https://www.linkedin.com/in/${person.handle}/`} target="_blank" rel="noopener noreferrer" aria-label={`${person.name} on LinkedIn`} className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-ink bg-card hover:bg-sky"><Linkedin className="h-4 w-4" /></a>
        </div>
      </div>
    </article>
  );
}

export function ContactLines({ person }: { person: Person }) {
  const r = person.rows[0];
  return (
    <ul className="space-y-1 text-[13px]">
      {r.email && <li className="flex items-center gap-2"><Mail className="h-3.5 w-3.5 text-muted-foreground" /><a className="underline-offset-2 hover:underline" href={`mailto:${r.email}`}>{r.email}</a></li>}
      {r.phone && <li className="flex items-center gap-2"><Phone className="h-3.5 w-3.5 text-muted-foreground" /><a className="hover:underline" href={`tel:${r.phone}`}>{r.phone}</a></li>}
      <li className="flex items-center gap-2"><ExternalLink className="h-3.5 w-3.5 text-muted-foreground" /><a className="hover:underline" target="_blank" rel="noopener noreferrer" href={`https://www.linkedin.com/in/${person.handle}/`}>linkedin.com/in/{person.handle}</a></li>
    </ul>
  );
}
