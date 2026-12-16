import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check, CircleDashed, Quote } from "lucide-react";
import { PageSeo } from "@/components/seo/PageSeo";
import { seoFor } from "@/lib/seo/pages";
import { APP_COUNT_FALLBACK, useAppCountLabel } from "@/lib/appCount";
import { useToolsCatalog } from "@/hooks/useToolsCatalog";
import { ROLES } from "@/apps/workflows";
import { ModernPage } from "@/components/modern/ModernPage";
import { CtaBand, PageHeader, SectionHead } from "@/components/modern/ui";
import { BTN_OUTLINE, BTN_PRIMARY, CARD, CONTAINER, FOCUS_RING, pillClass } from "@/components/modern/styles";
import { WorkflowFigure } from "@/components/workflows/WorkflowFigure";
import { WorkflowRunner } from "@/components/workflows/WorkflowRunner";
import {
  BEHIND_ONE_SENTENCE,
  BUILDING_BLOCKS,
  FACTORY_STEPS,
  HORIZONS,
  LIVE_WORKFLOWS,
  SAFEGUARDS,
  STATUS_LABEL,
  STORY_WORKFLOWS,
  type ShowcaseWorkflow,
  type WorkflowStatus,
} from "@/data/workflowShowcase";
import { cn } from "@/lib/utils";

/*
 * /workflows: every workflow we have, each with a figure. Live ones first, then the ready-made
 * workflows for each kind of work (src/apps/workflows.ts), then where single apps are heading.
 * Words follow docs/design.md: plain, true, no numbers that are not real.
 */

function StatusChip({ status }: { status: WorkflowStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
        status === "live" && "border-emerald-500/40 bg-emerald-500/10 text-emerald-400",
        status === "parts" && "border-amber-400/40 bg-amber-400/10 text-amber-300",
        status === "next" && "border-border bg-secondary text-muted-foreground",
      )}
    >
      {status === "next" ? <CircleDashed className="h-3 w-3" aria-hidden /> : <Check className="h-3 w-3" aria-hidden />}
      {STATUS_LABEL[status]}
    </span>
  );
}

function WorkflowCard({ w }: { w: ShowcaseWorkflow }) {
  return (
    <article id={w.id} aria-labelledby={`${w.id}-h`} className={cn(CARD, "scroll-mt-28 space-y-5 p-5 shadow-soft-sm sm:p-7")}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h3 id={`${w.id}-h`} className="font-display text-xl font-semibold tracking-[-0.02em] sm:text-2xl">
          {w.title}
        </h3>
        <StatusChip status={w.status} />
      </div>
      {w.ask && (
        <p className="flex gap-2 text-[15px] font-medium italic text-foreground">
          <Quote className="mt-0.5 h-4 w-4 shrink-0 text-ember" aria-hidden />
          {w.ask}
        </p>
      )}
      <p className="max-w-3xl text-[15px] leading-relaxed text-muted-foreground">{w.line}</p>
      <WorkflowFigure spec={w.figure} />
      {w.today && w.today.length > 0 && (
        <div>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            {w.status === "live" ? "Try it" : "Do these steps today"}
          </p>
          <div className="flex flex-wrap gap-2">
            {w.today.map((t) => (
              <Link key={t.to} to={t.to} className={cn(BTN_OUTLINE, "px-3 py-1.5 text-xs")}>
                {t.label} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
            ))}
          </div>
        </div>
      )}
      {w.note && <p className="text-xs leading-relaxed text-muted-foreground">{w.note}</p>}
    </article>
  );
}

/** The ready-made workflows for each kind of work: real apps in order, entering details once. */
function RoleWorkflows() {
  const { data: catalog = [] } = useToolsCatalog();
  const [roleId, setRoleId] = useState(ROLES[0].id);
  const role = ROLES.find((r) => r.id === roleId) ?? ROLES[0];
  const byId = useMemo(() => new Map(catalog.map((t) => [t.id, t])), [catalog]);
  // Before the catalogue loads, show every step; once it has, skip apps that are missing or not live.
  const steps = catalog.length ? role.steps.filter((s) => byId.get(s.toolId)?.is_live) : role.steps;

  return (
    <section id="for-your-work" aria-labelledby="roles-h" className="scroll-mt-28">
      <SectionHead
        id="roles-h"
        eyebrow="Live today"
        title="Ready-made workflows for your work"
        line="Pick your kind of work and follow the apps in order. Details like your client and this month's numbers carry from one app to the next, so you enter them once."
      />
      <div className="mb-5 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Kind of work">
        {ROLES.map((r) => (
          <button key={r.id} type="button" aria-pressed={r.id === roleId} onClick={() => setRoleId(r.id)} className={pillClass(r.id === roleId)}>
            <span aria-hidden>{r.emoji}</span> {r.label}
          </button>
        ))}
      </div>
      <div className={cn(CARD, "space-y-4 p-5 shadow-soft-sm sm:p-7")}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <p className="max-w-2xl text-[15px] font-medium leading-relaxed">{role.goal}</p>
          <StatusChip status="live" />
        </div>
        <figure
          aria-label={`Workflow for ${role.label}: ${steps.map((s) => byId.get(s.toolId)?.name ?? s.why).join(", then ")}.`}
          className="relative overflow-hidden rounded-2xl border border-border bg-background/60 bg-[linear-gradient(to_right,hsl(var(--border)/0.45)_1px,transparent_1px),linear-gradient(to_bottom,hsl(var(--border)/0.45)_1px,transparent_1px)] bg-[size:28px_28px] p-4 sm:p-6"
        >
          <ol className="relative grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((s, i) => {
              const tool = byId.get(s.toolId);
              return (
                <li key={s.toolId + i}>
                  <Link
                    to={`/tool/${s.toolId}`}
                    className={cn(
                      "group flex h-full gap-3 rounded-xl border bg-card p-3 shadow-soft-sm transition hover:border-ember/60",
                      i === 0 ? "border-ember/60" : i === steps.length - 1 ? "border-emerald-500/50" : "border-border",
                      FOCUS_RING,
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold tabular-nums",
                        i === 0 ? "bg-ember/20 text-ember" : i === steps.length - 1 ? "bg-emerald-500/15 text-emerald-400" : "bg-secondary text-foreground",
                      )}
                    >
                      {i + 1}
                    </span>
                    <span className="min-w-0">
                      {tool ? (
                        <>
                          <span className="block text-[13px] font-semibold leading-snug">{tool.name}</span>
                          <span className="block text-[12px] leading-snug text-muted-foreground">{s.why}</span>
                        </>
                      ) : (
                        <span className="block text-[13px] font-semibold leading-snug">{s.why}</span>
                      )}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </figure>
      </div>
    </section>
  );
}

export default function Workflows() {
  const count = useAppCountLabel();

  return (
    <ModernPage section="studios">
      <PageSeo
        {...seoFor("/workflows", APP_COUNT_FALLBACK)}
        jsonLd={{ "@context": "https://schema.org", "@type": "WebPage", name: "Workflows", url: "https://ezyourlife.com/workflows" }}
      />
      <main className="min-h-[75vh] py-12">
        <div className={cn(CONTAINER, "space-y-20")}>
          <PageHeader
            eyebrow="Workflows"
            title="One request. The whole job done."
            line={`Every one of our ${count} apps does one job well. Workflows put them in order, so a single request turns into finished work. Here is every workflow we have, what works today, and what we are building next.`}
          >
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <a href="#by-category" className={BTN_PRIMARY}>
                Your profession's flow <ArrowRight className="h-4 w-4" aria-hidden />
              </a>
              <a href="#live" className={BTN_OUTLINE}>
                Live today
              </a>
            </div>
          </PageHeader>

          <section id="live" aria-labelledby="live-h" className="scroll-mt-28">
            <SectionHead id="live-h" eyebrow="Live today" title="Workflows you can run now" line="These work on the site today." />
            <div className="space-y-6">
              {LIVE_WORKFLOWS.map((w) => (
                <WorkflowCard key={w.id} w={w} />
              ))}
            </div>
          </section>

          <RoleWorkflows />

          <section id="by-category" aria-labelledby="by-category-h" className="scroll-mt-28">
            <SectionHead
              id="by-category-h"
              eyebrow="End-to-end by profession"
              title="One request. The whole job done."
              line="Pick your profession or business type to see the full flow — every step, in order, with the right app for each one."
            />
            <WorkflowRunner />
          </section>

          <section id="next" aria-labelledby="next-h" className="scroll-mt-28">
            <SectionHead
              id="next-h"
              eyebrow="What we are building"
              title="Whole jobs from one request"
              line="Each of these is still several apps today. You can already do the steps one by one with the apps listed under each figure. Joining them into one request is what we are building next."
            />
            <div className="space-y-6">
              {STORY_WORKFLOWS.map((w) => (
                <WorkflowCard key={w.id} w={w} />
              ))}
            </div>
          </section>

          <section aria-labelledby="behind-h">
            <SectionHead
              id="behind-h"
              eyebrow="What we are building"
              title="Behind one sentence"
              line="The work does not disappear. We take on the job of putting it in order. This is our plan for how a request becomes a result, not a system that runs today."
            />
            <WorkflowFigure spec={BEHIND_ONE_SENTENCE} />
          </section>

          <section aria-labelledby="blocks-h">
            <SectionHead
              id="blocks-h"
              eyebrow="How we build"
              title="Every app is a building block"
              line="An app that is useful on its own becomes a step in a bigger job later. Each new app adds to what workflows can do."
            />
            <div className="grid gap-4 md:grid-cols-3">
              {BUILDING_BLOCKS.map((b) => (
                <Link key={b.app} to={b.to} className={cn(CARD, "group block space-y-3 p-5 shadow-soft-sm transition hover:border-ember/60", FOCUS_RING)}>
                  <p className="font-display text-lg font-semibold">{b.app}</p>
                  <div className="space-y-2 text-[13px]">
                    <p className="flex items-center gap-2 rounded-lg border border-border bg-background/60 px-3 py-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden />
                      {b.alone}
                    </p>
                    <p className="flex items-center gap-2 rounded-lg border border-dashed border-ember/50 px-3 py-2 text-muted-foreground">
                      <span className="h-1.5 w-1.5 rounded-full bg-ember" aria-hidden />
                      {b.step}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground group-hover:text-foreground">
                    Open <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                  </span>
                </Link>
              ))}
            </div>
            <div className="mt-8">
              <h3 className="mb-3 font-display text-lg font-semibold">How a new app is made</h3>
              <WorkflowFigure spec={{ kind: "chain", steps: FACTORY_STEPS }} />
              <p className="mt-2 text-xs text-muted-foreground">We start from the result someone needs, not from the technology.</p>
            </div>
          </section>

          <section aria-labelledby="safe-h">
            <SectionHead id="safe-h" eyebrow="How we build" title="Easy to use, and you stay in charge" line="Doing the work for you must never mean deciding for you." />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {SAFEGUARDS.map((s) => (
                <div key={s.h} className={cn(CARD, "p-5 shadow-soft-sm")}>
                  <p className="font-display text-base font-semibold">{s.h}</p>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">{s.d}</p>
                </div>
              ))}
            </div>
          </section>

          <section aria-labelledby="road-h">
            <SectionHead id="road-h" eyebrow="The road ahead" title="From apps to work done wherever you are" line="A direction, not dated promises. The first step is live today." />
            <ol className="grid gap-2 sm:grid-cols-5" aria-label="The road ahead">
              {HORIZONS.map((h, i) => (
                <li
                  key={h.label}
                  className={cn("relative rounded-2xl border p-4", h.live ? "border-emerald-500/50 bg-emerald-500/5" : "border-dashed border-border bg-card/50")}
                >
                  <span className="text-[11px] font-bold tabular-nums text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>
                  <p className="mt-1 text-sm font-semibold leading-snug">{h.label}</p>
                  <p className={cn("mt-2 text-[11px] font-semibold", h.live ? "text-emerald-400" : "text-muted-foreground")}>{h.live ? "Live today" : "Ahead"}</p>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <section className="mt-20">
          <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
            <CtaBand chip="Start now" title="Start with one app today." line="New accounts get 100 free credits. Credits are used only when you get a result.">
              <Link to="/studios" className={BTN_PRIMARY}>
                Browse studios
              </Link>
              <Link to="/ai-apps" className={cn("inline-flex items-center rounded-xl border border-white/25 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-white/10", FOCUS_RING)}>
                All {count} apps
              </Link>
            </CtaBand>
          </div>
        </section>
      </main>
    </ModernPage>
  );
}
