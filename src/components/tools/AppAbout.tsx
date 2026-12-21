import { useMemo, useState } from "react";
import { APPS } from "@/apps/registry";
import { categoryInfo, goalOf, giveGetFor } from "@/data/goals";
import { appKindOf } from "@/data/appKind";
import { appDetail } from "@/lib/appDetail";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { cn } from "@/lib/utils";
import { FOCUS, SURFACE } from "@/apps/flagship/intakeStyles";

/*
 * "About this app": the same app-specific text the build writes into the page for search engines
 * (scripts/prerender-apps.mjs), so a visitor and a crawler read the same words. Built from the
 * app's own definition; see src/lib/appDetail.ts.
 *
 * `wide` is an opt-in layout for Studio tool pages (card grid + accordion FAQ, matching their wider
 * container); every other caller keeps the original narrow prose layout by leaving it out.
 */
export function AppAbout({
  toolId,
  name,
  description,
  category,
  wide,
  accordion,
}: {
  toolId: string;
  name: string;
  description?: string;
  category: string;
  wide?: boolean;
  /** The same text as accordion panels (the first open), with Expand all / Collapse all; for apps whose page is built that way. */
  accordion?: boolean;
}) {
  const detail = useMemo(() => {
    const info = categoryInfo(category);
    // A calculator works out numbers whatever shelf it sits on: the category's wording ("a study plan
    // or sheet, from your subjects and dates" under For Students) described Age Calculator wrongly.
    const { give, get } = APPS[toolId]?.engine === "calc"
      ? { give: "the numbers and dates you know", get: "the answer worked out, with the figures shown" }
      : giveGetFor(category, { kind: appKindOf(toolId, category), id: toolId });
    return appDetail({ name, description, category }, APPS[toolId], { categoryLine: info.line, give, get, goalName: goalOf(category).name });
  }, [toolId, name, description, category]);

  if (!detail.sections.length) return null;

  if (accordion) return <AboutAccordion toolId={toolId} name={name} sections={detail.sections} faqs={detail.faqs} />;

  if (!wide) {
    return (
      <section aria-label={`About ${name}`} className="mx-auto w-full max-w-3xl px-4 py-10">
        <h2 className="font-display text-2xl font-bold">About {name}</h2>
        {detail.sections.map((s) => (
          <div key={s.heading} className="mt-6">
            <h3 className="text-lg font-bold">{s.heading}</h3>
            {s.paragraphs?.map((p) => (
              <p key={p} className="mt-1 text-muted-foreground">{p}</p>
            ))}
            {s.items?.length ? (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
                {s.items.map((i) => (
                  <li key={i}>{i}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ))}
        <h3 className="mt-8 text-lg font-bold">Questions about {name}</h3>
        {detail.faqs.map(([q, a]) => (
          <div key={q} className="mt-3">
            <p className="font-semibold">{q}</p>
            <p className="text-muted-foreground">{a}</p>
          </div>
        ))}
      </section>
    );
  }

  return (
    <section aria-label={`About ${name}`} className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <h2 className="font-display text-2xl font-bold text-[#111111] dark:text-white">About {name}</h2>
      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {detail.sections.map((s) => (
          <div key={s.heading} className="rounded-3xl border border-black/[0.08] bg-white p-5 dark:border-white/10 dark:bg-[#16161A]">
            <h3 className="text-base font-bold text-[#111111] dark:text-white">{s.heading}</h3>
            {s.paragraphs?.map((p) => (
              <p key={p} className="mt-2 text-sm text-black/60 dark:text-white/60">{p}</p>
            ))}
            {s.items?.length ? (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-black/60 dark:text-white/60">
                {s.items.map((i) => (
                  <li key={i}>{i}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ))}
      </div>

      <h3 className={cn("mt-10 font-display text-xl font-bold text-[#111111] dark:text-white")}>Questions about {name}</h3>
      <Accordion type="single" collapsible className="mt-4 rounded-3xl border border-black/[0.08] bg-white px-5 dark:border-white/10 dark:bg-[#16161A]">
        {detail.faqs.map(([q, a], i) => (
          <AccordionItem key={q} value={`faq-${i}`} className="border-black/[0.08] dark:border-white/10">
            <AccordionTrigger className="text-left text-sm font-semibold text-[#111111] hover:no-underline dark:text-white">{q}</AccordionTrigger>
            <AccordionContent className="text-sm text-black/60 dark:text-white/60">{a}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  );
}

/** "+" / "−" in a round badge, pink while open. */
function Badge({ open }: { open: boolean }) {
  return (
    <span aria-hidden className={cn("flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full text-[22px] font-semibold leading-none", open ? "bg-[#F472D0] text-[#111111]" : "bg-black/[0.06] text-[#111111] dark:bg-[#26262D] dark:text-[#F4F4F7]")}>
      {open ? "−" : "+"}
    </span>
  );
}

/** One accordion row: a heading button and a panel that stays in the page, hidden, while closed. */
function Row({ id, title, open, onToggle, first, children }: { id: string; title: string; open: boolean; onToggle: () => void; first?: boolean; children: React.ReactNode }) {
  return (
    <div className={cn(!first && "border-t border-black/[0.08] dark:border-[#2A2A31]")}>
      <h3 className="m-0">
        <button
          type="button"
          id={`${id}-h`}
          aria-expanded={open}
          aria-controls={`${id}-p`}
          onClick={onToggle}
          className={cn("flex min-h-[72px] w-full items-center gap-4 px-6 py-4 text-left font-display text-[19px] font-semibold leading-snug text-[#111111] transition-colors hover:bg-black/[0.03] dark:text-[#F4F4F7] dark:hover:bg-white/[0.04] sm:text-[20px]", FOCUS)}
        >
          <span className="min-w-0 flex-1">{title}</span>
          <Badge open={open} />
        </button>
      </h3>
      <div id={`${id}-p`} role="region" aria-labelledby={`${id}-h`} hidden={!open} className="li-panel px-6 pb-6 text-[17px] text-black/75 dark:text-[#D4D4DC]">
        {children}
      </div>
    </div>
  );
}

const pillBtn = cn("min-h-12 rounded-full border border-black/25 bg-transparent px-5 text-[16px] font-semibold text-[#111111] hover:border-[#F472D0] dark:border-[#4A4A54] dark:text-[#F4F4F7]", FOCUS);

/** The page's "About" and "Questions" as accordions: the same sections and answers the build writes for search engines. */
function AboutAccordion({ toolId, name, sections, faqs }: { toolId: string; name: string; sections: { heading: string; paragraphs?: string[]; items?: string[] }[]; faqs: [string, string][] }) {
  // One state for every row of both lists (the About panels and the questions), so "Expand all" and "Collapse all" reach
  // all of them. (The "More apps" box below is its own section and is not part of either button.)
  const [open, setOpen] = useState<Record<string, boolean>>({ "s-0": true, "f-0": true });
  const ids = [...sections.map((_, i) => `s-${i}`), ...faqs.map((_, i) => `f-${i}`)];
  const toggle = (id: string) => setOpen((o) => ({ ...o, [id]: !o[id] }));
  return (
    <section aria-label={`About ${name}`} className="mx-auto w-full max-w-7xl px-4 py-12">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <h2 className="font-display text-[28px] font-bold leading-tight text-[#111111] dark:text-[#F4F4F7] sm:text-[32px]">About {name}</h2>
        <div className="flex gap-2.5">
          <button type="button" className={pillBtn} onClick={() => setOpen(Object.fromEntries(ids.map((i) => [i, true])))}>
            Expand all
          </button>
          <button type="button" className={pillBtn} onClick={() => setOpen({})}>
            Collapse all
          </button>
        </div>
      </div>
      <div className={cn(SURFACE, "overflow-hidden")}>
        {sections.map((s, i) => (
          <Row key={s.heading} id={`${toolId}-about-${i}`} title={s.heading} open={!!open[ids[i]]} onToggle={() => toggle(ids[i])} first={i === 0}>
            {s.paragraphs?.map((p) => (
              <p key={p} className="mb-3 max-w-[680px]">
                {p}
              </p>
            ))}
            {s.items?.length ? (
              <ul className="list-disc space-y-1.5 pl-5">
                {s.items.map((it) => (
                  <li key={it}>{it}</li>
                ))}
              </ul>
            ) : null}
            {s.heading === "An example of what to enter" && (
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent("ez:fill-example", { detail: { toolId } }))}
                className={cn("mt-5 min-h-12 rounded-full border-2 border-[#111111] bg-[#F472D0] px-6 text-[17px] font-bold text-[#111111] shadow-[3px_3px_0_#111111] hover:brightness-105 dark:shadow-[3px_3px_0_#0A0A0C]", FOCUS)}
              >
                Use this example in the form
              </button>
            )}
          </Row>
        ))}
      </div>

      <h2 className="mb-5 mt-14 font-display text-[28px] font-bold leading-tight text-[#111111] dark:text-[#F4F4F7] sm:text-[32px]">Questions about {name}</h2>
      <div className={cn(SURFACE, "overflow-hidden")}>
        {faqs.map(([q, a], i) => (
          <Row key={q} id={`${toolId}-faq-${i}`} title={q} open={!!open[`f-${i}`]} onToggle={() => toggle(`f-${i}`)} first={i === 0}>
            <p className="max-w-[760px]">{a}</p>
          </Row>
        ))}
      </div>
    </section>
  );
}
