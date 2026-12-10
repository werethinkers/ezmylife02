import { useEffect, useState, type ReactNode } from "react";
import { Linkedin } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { HScroll } from "@/furniture/ui";
import { cn } from "@/lib/utils";
import { MEETINGS, ROLE_BY_ID, fmtN, loadDetail, type Detail, type Person } from "@/lib/tie/approved";
import { ContactLines, Photo } from "./parts";

type Entry = Record<string, string | number | null | undefined>;

const TITLE_KEYS = ["position", "title", "name", "schoolName", "degree", "role", "issuer", "organization"];
const SKIP = new Set(["companyLinkedinUrl", "schoolLinkedinUrl", "schoolId", "companyId", "associatedWithLink", "durationMonths", "skills"]);
const LABEL: Record<string, string> = { companyName: "Company", startDate: "From", endDate: "To", fieldOfStudy: "Field", workplaceType: "Workplace", employmentType: "Type", schoolName: "School" };
const nice = (k: string) => LABEL[k] ?? k.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());

function EntryCard({ e }: { e: Entry }) {
  const tk = TITLE_KEYS.find((k) => e[k]);
  const title = tk ? String(e[tk]) : "Entry";
  const when = [e.startDate, e.endDate].filter(Boolean).join(" → ");
  const dur = e.durationMonths ? `${Math.floor(Number(e.durationMonths) / 12)}y ${Number(e.durationMonths) % 12}m` : "";
  const company = e.companyName || e.schoolName;
  const rest = Object.entries(e).filter(([k, v]) => v != null && v !== "" && !SKIP.has(k) && k !== tk && !["startDate", "endDate", "companyName", "schoolName", "description"].includes(k));
  return (
    <li className="rounded-xl border border-border bg-background/60 p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="text-[14px] font-semibold leading-snug">{title}{company && tk !== "schoolName" && tk !== "name" ? <span className="font-normal text-muted-foreground"> · {String(company)}</span> : null}</span>
        {(when || dur) && <span className="text-[11.5px] text-muted-foreground">{when}{dur ? ` · ${dur}` : ""}</span>}
      </div>
      {rest.length > 0 && <p className="mt-1 text-[12px] text-muted-foreground">{rest.map(([k, v]) => `${nice(k)}: ${String(v)}`).join(" · ")}</p>}
      {e.description && <p className="mt-1.5 whitespace-pre-line text-[12.5px] leading-relaxed">{String(e.description)}</p>}
    </li>
  );
}

function Section({ id, title, count, children }: { id: string; title: string; count?: number; children: ReactNode }) {
  return (
    <AccordionItem value={id} className="overflow-hidden rounded-xl border-2 border-ink bg-card">
      <AccordionTrigger className="px-3.5 py-3 text-left text-[14px] font-bold hover:no-underline">
        <span>{title}{count != null && <span className="ml-2 rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold">{count}</span>}</span>
      </AccordionTrigger>
      <AccordionContent className="border-t border-border px-3.5 pb-3.5 pt-3">{children}</AccordionContent>
    </AccordionItem>
  );
}

const LISTS: [keyof Detail, string][] = [
  ["experience", "Experience"], ["education", "Education"], ["certifications", "Certifications"], ["honorsAndAwards", "Honours and awards"],
  ["volunteering", "Volunteering"], ["projects", "Projects"], ["publications", "Publications"], ["courses", "Courses"], ["patents", "Patents"],
  ["receivedRecommendations", "Recommendations received"],
];

export function ProfileSheet({ person, onClose }: { person: Person | null; onClose: () => void }) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "none">("idle");
  const [open, setOpen] = useState("");
  useEffect(() => {
    setOpen("");
    setDetail(null);
    if (!person) return;
    if (!person.rec) { setState("none"); return; }
    let live = true;
    setState("loading");
    loadDetail(person.handle).then((d) => { if (!live) return; setDetail(d); setState(d ? "idle" : "none"); });
    return () => { live = false; };
  }, [person]);

  const role = person?.role ? ROLE_BY_ID[person.role] : null;
  const flat = detail ? Object.entries(detail).filter(([, v]) => v != null && typeof v !== "object" && v !== "") : [];
  return (
    <Sheet open={!!person} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto border-l-2 border-ink bg-background p-0 sm:max-w-xl">
        {person && (
          <>
            <SheetHeader className={cn("space-y-0 border-b-2 border-ink p-5 text-left", role?.tone ?? "bg-secondary")}>
              <div className="flex items-center gap-4">
                <Photo person={person} className="h-20 w-20 shrink-0 rounded-full border-2 border-ink bg-card text-2xl" />
                <div className="min-w-0">
                  <SheetTitle className="font-display text-xl font-bold leading-tight">{person.name}</SheetTitle>
                  <SheetDescription className="mt-1 line-clamp-3 text-[13px] leading-snug text-foreground/80">{person.headline || person.current}</SheetDescription>
                  {person.location && <p className="mt-1 text-[12px] text-foreground/70">{person.location}</p>}
                </div>
              </div>
              <div className="mt-4 flex flex-nowrap items-center gap-2 overflow-x-auto no-scrollbar">
                {role && <span className="shrink-0 rounded-full border border-ink bg-card px-2.5 py-0.5 text-[11.5px] font-semibold">{role.short}</span>}
                {person.domain && <span className="shrink-0 rounded-full border border-ink bg-card px-2.5 py-0.5 text-[11.5px]">{person.domain}</span>}
                {person.inv.map((t) => <span key={t} className="shrink-0 rounded-full border border-ink bg-card px-2.5 py-0.5 text-[11.5px]">{t}</span>)}
                <a href={`https://www.linkedin.com/in/${person.handle}/`} target="_blank" rel="noopener noreferrer" className="ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-full border-2 border-ink bg-card px-3 py-1 text-[12px] font-bold hover:bg-sky"><Linkedin className="h-3.5 w-3.5" />LinkedIn</a>
              </div>
            </SheetHeader>

            <div className="space-y-3 p-5">
              <Accordion type="single" collapsible value={open} onValueChange={setOpen} className="space-y-2.5">
                {person.rec?.ev && (
                  <Section id="why" title="Why we call them an investor">
                    <p className="text-[13px] leading-relaxed">{person.rec.ev}</p>
                    <p className="mt-2 text-[11.5px] text-muted-foreground">Read from their LinkedIn positions, headline and About text. Labelled: {[person.role ? ROLE_BY_ID[person.role].short : null, ...person.inv].filter(Boolean).join(", ")}.</p>
                  </Section>
                )}
                <Section id="ticket" title="Ticket, contact and meetings asked for">
                  <ContactLines person={person} />
                  <dl className="mt-3 grid grid-cols-[110px_1fr] gap-x-3 gap-y-1.5 text-[13px]">
                    {person.rows.flatMap((r, i) => [
                      ["Ticket" + (person.rows.length > 1 ? ` ${i + 1}` : ""), `${r.id} · ${r.ticket ?? "–"}`],
                      ...(i === 0 ? [["Company", r.company ?? "–"], ["Designation", r.designation ?? "–"], ["Chapter", r.chapter ?? "–"], ["Member type", r.member_type ?? "–"], ["City", r.city ?? "–"]] : []),
                    ]).map(([k, v]) => (<div key={k + v} className="contents"><dt className="text-muted-foreground">{k}</dt><dd className="font-medium">{v}</dd></div>))}
                  </dl>
                  <p className="mt-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Meetings asked for</p>
                  <div className="mt-1.5 flex flex-nowrap gap-1.5 overflow-x-auto no-scrollbar">
                    {MEETINGS.map((m) => (
                      <span key={m.id} title={m.long} className={cn("shrink-0 rounded-full border px-2.5 py-1 text-[12px]", person.wants.includes(m.id) ? "border-ink bg-sun font-semibold" : "border-border text-muted-foreground line-through")}>{m.label}</span>
                    ))}
                  </div>
                </Section>

                {state === "loading" && <p className="px-1 text-sm text-muted-foreground">Loading the LinkedIn data…</p>}
                {state === "none" && <p className="rounded-xl border border-dashed border-border p-3 text-[13px] text-muted-foreground">No scraped LinkedIn data for this profile yet. Only the ticket details above are on file.</p>}

                {detail?.about && <Section id="about" title="About"><p className="whitespace-pre-line text-[13.5px] leading-relaxed">{detail.about}</p></Section>}
                {LISTS.map(([k, title]) => {
                  const list = detail?.[k] as Entry[] | undefined;
                  return list && list.length ? <Section key={String(k)} id={String(k)} title={title} count={list.length}><ul className="space-y-2">{list.map((e, i) => <EntryCard key={i} e={e} />)}</ul></Section> : null;
                })}
                {detail?.skills && detail.skills.length > 0 && (
                  <Section id="skills" title="Skills" count={detail.skills.length}>
                    <HScroll className="gap-1.5">
                      {detail.skills.map((s) => <span key={s.name} className="shrink-0 whitespace-nowrap rounded-full border border-border bg-secondary px-2.5 py-1 text-[12px]">{s.name}{s.endorsements ? <span className="ml-1.5 text-muted-foreground">{s.endorsements.replace(/ endorsements?/, "")}</span> : null}</span>)}
                    </HScroll>
                  </Section>
                )}
                {detail?.languages && detail.languages.length > 0 && (
                  <Section id="lang" title="Languages" count={detail.languages.length}>
                    <ul className="space-y-1 text-[13px]">{detail.languages.map((l) => <li key={l.name}><b>{l.name}</b>{l.proficiency ? <span className="text-muted-foreground"> · {l.proficiency}</span> : null}</li>)}</ul>
                  </Section>
                )}
                {detail && flat.length > 0 && (
                  <Section id="raw" title="Every other field" count={flat.length}>
                    <dl className="grid grid-cols-[130px_1fr] gap-x-3 gap-y-1.5 break-words text-[12.5px]">
                      {flat.filter(([k]) => k !== "about").map(([k, v]) => (<div key={k} className="contents"><dt className="text-muted-foreground">{k}</dt><dd className="min-w-0 break-all font-medium">{typeof v === "number" ? fmtN(v) : String(v)}</dd></div>))}
                    </dl>
                  </Section>
                )}
              </Accordion>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
