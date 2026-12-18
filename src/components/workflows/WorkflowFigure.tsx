import { Fragment } from "react";
import {
  AppWindow,
  ArrowDown,
  ArrowRight,
  BadgeCheck,
  BookOpen,
  Calculator,
  Camera,
  Check,
  CircleDot,
  CreditCard,
  FileText,
  Globe,
  Layers,
  Link2,
  List,
  Mail,
  MessageSquareText,
  Plus,
  QrCode,
  Receipt,
  Repeat,
  Rocket,
  ScanSearch,
  Scale,
  Search,
  Send,
  Smartphone,
  Star,
  Target,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { FigureStep, WorkflowFigureSpec } from "@/data/workflowShowcase";

/** Icons a figure step can use, by key (see FigureStep.icon). */
const FIGURE_ICONS: Record<string, LucideIcon> = {
  app: AppWindow,
  approve: BadgeCheck,
  book: BookOpen,
  calc: Calculator,
  camera: Camera,
  card: CreditCard,
  check: Check,
  compare: Scale,
  file: FileText,
  globe: Globe,
  layers: Layers,
  link: Link2,
  list: List,
  mail: Mail,
  message: MessageSquareText,
  phone: Smartphone,
  plus: Plus,
  qr: QrCode,
  receipt: Receipt,
  repeat: Repeat,
  rocket: Rocket,
  scan: ScanSearch,
  search: Search,
  send: Send,
  star: Star,
  target: Target,
  wallet: Wallet,
};

const iconOf = (key: string) => FIGURE_ICONS[key] ?? CircleDot;

/** The panel every figure sits on: a soft grid and a pink glow, like the site's dark panels. */
function Canvas({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <figure
      role="img"
      aria-label={label}
      className={cn(
        "relative isolate overflow-hidden rounded-2xl border border-border bg-background/60 p-4 sm:p-6",
        "bg-[linear-gradient(to_right,hsl(var(--border)/0.45)_1px,transparent_1px),linear-gradient(to_bottom,hsl(var(--border)/0.45)_1px,transparent_1px)] bg-[size:28px_28px]",
        className,
      )}
    >
      <div aria-hidden className="pointer-events-none absolute -right-20 -top-24 -z-10 h-64 w-64 rounded-full bg-[radial-gradient(circle,hsl(var(--ember)/0.28),transparent_65%)]" />
      {children}
    </figure>
  );
}

/** One step: an icon tile and a short label. `tone` lights the first or last step. */
function Node({ step, index, tone = "plain", compact }: { step: FigureStep; index?: number; tone?: "plain" | "start" | "end"; compact?: boolean }) {
  const Icon = iconOf(step.icon);
  return (
    <div
      className={cn(
        "flex min-w-0 items-center gap-3 rounded-xl border bg-card px-3 py-2.5 shadow-soft-sm md:flex-col md:items-center md:gap-2 md:px-2.5 md:py-3 md:text-center",
        tone === "start" && "border-ember/60",
        tone === "end" && "border-emerald-500/50",
        tone === "plain" && "border-border",
        compact && "md:py-2.5",
      )}
    >
      <span
        className={cn(
          "relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
          tone === "start" ? "bg-ember/20 text-ember" : tone === "end" ? "bg-emerald-500/15 text-emerald-400" : "bg-secondary text-foreground",
        )}
      >
        <Icon className="h-4 w-4" aria-hidden />
        {index !== undefined && (
          <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-foreground px-1 text-[9px] font-bold tabular-nums text-background">
            {index}
          </span>
        )}
      </span>
      <span className="text-[12.5px] font-medium leading-snug text-foreground">{step.label}</span>
    </div>
  );
}

/** Arrow between steps: down on phones, right from md up. */
function Arrow({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("flex shrink-0 items-center justify-center text-muted-foreground", className)}>
      <ArrowDown className="h-4 w-4 md:hidden" />
      <ArrowRight className="hidden h-4 w-4 md:block" />
    </span>
  );
}

function Chain({ steps, numbered = true }: { steps: FigureStep[]; numbered?: boolean }) {
  return (
    <div className="flex flex-col gap-1.5 md:flex-row md:items-stretch md:gap-1">
      {steps.map((s, i) => (
        <Fragment key={s.label}>
          {i > 0 && <Arrow />}
          <div className="md:flex-1 [&>div]:h-full">
            <Node step={s} index={numbered ? i + 1 : undefined} tone={i === 0 ? "start" : i === steps.length - 1 ? "end" : "plain"} />
          </div>
        </Fragment>
      ))}
    </div>
  );
}

function describe(spec: WorkflowFigureSpec): string {
  switch (spec.kind) {
    case "chain":
      return `Steps: ${spec.steps.map((s) => s.label).join(", then ")}.`;
    case "fan":
      return `${spec.from.label} gives you: ${spec.to.map((s) => s.label).join(", ")}.`;
    case "decision":
      return `Steps: ${spec.steps.map((s) => s.label).join(", then ")}. Then a check: ${spec.check} If yes: ${spec.yes.map((s) => s.label).join(", ")}. If no: ${spec.no}`;
    case "package":
      return `${spec.from.label} becomes: ${spec.to.join(", ")}.`;
    case "tiers":
      return spec.tiers.map((t) => `${t.label}: ${t.line}`).join(". ");
    case "layers":
      return `${spec.request} Under it: ${spec.layers.join(", ")}. Across all of them: ${spec.across}.`;
  }
}

/** Draws a workflow as a figure: steps, arrows, checks and results. Pure layout, no data loading. */
export function WorkflowFigure({ spec, className }: { spec: WorkflowFigureSpec; className?: string }) {
  const label = describe(spec);

  if (spec.kind === "chain") {
    return (
      <Canvas label={label} className={className}>
        <Chain steps={spec.steps} />
      </Canvas>
    );
  }

  if (spec.kind === "fan") {
    return (
      <Canvas label={label} className={className}>
        <div className="grid items-center gap-3 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,2fr)]">
          <Node step={spec.from} tone="start" />
          <Arrow />
          <div className="relative grid grid-cols-2 gap-2 md:pl-4">
            <span aria-hidden className="absolute bottom-4 left-0 top-4 hidden w-px bg-border md:block" />
            {spec.to.map((s) => (
              <div key={s.label} className="relative">
                <span aria-hidden className="absolute -left-4 top-1/2 hidden h-px w-4 bg-border md:block" />
                <Node step={s} tone="end" compact />
              </div>
            ))}
          </div>
        </div>
      </Canvas>
    );
  }

  if (spec.kind === "decision") {
    return (
      <Canvas label={label} className={className}>
        <div className="space-y-3">
          <Chain steps={spec.steps.map((s) => s)} />
          <div className="flex justify-center">
            <ArrowDown className="h-4 w-4 text-muted-foreground" aria-hidden />
          </div>
          <div className="flex justify-center">
            <div className="flex h-20 w-20 rotate-45 items-center justify-center rounded-xl border border-ember/60 bg-ember/10">
              <span className="-rotate-45 px-1 text-center text-[11px] font-semibold leading-tight text-foreground">{spec.check}</span>
            </div>
          </div>
          <div className="grid gap-3 md:grid-cols-[2fr_1fr]">
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/5 p-3">
              <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-400">
                <Check className="h-3.5 w-3.5" aria-hidden /> Yes
              </p>
              <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                {spec.yes.map((s, i) => (
                  <Node key={s.label} step={s} tone={i === spec.yes.length - 1 ? "end" : "plain"} compact />
                ))}
              </div>
            </div>
            <div className="rounded-xl border border-border bg-card/60 p-3">
              <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                <X className="h-3.5 w-3.5" aria-hidden /> No
              </p>
              <p className="text-[12.5px] leading-snug text-foreground">{spec.no}</p>
            </div>
          </div>
        </div>
      </Canvas>
    );
  }

  if (spec.kind === "package") {
    return (
      <Canvas label={label} className={className}>
        <div className="grid items-center gap-3 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1.6fr)]">
          <div className="space-y-2">
            <Node step={spec.from} tone="start" />
            {spec.note && (
              <p className="flex items-center justify-center gap-1.5 text-[11.5px] text-muted-foreground">
                <Repeat className="h-3.5 w-3.5" aria-hidden /> {spec.note}
              </p>
            )}
          </div>
          <Arrow />
          <ul className="space-y-1.5 rounded-xl border border-emerald-500/40 bg-card p-3">
            {spec.to.map((item, i) => (
              <li key={item} className="flex items-center gap-2 text-[12.5px] text-foreground">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-emerald-500/15 text-[10px] font-bold tabular-nums text-emerald-400">{i + 1}</span>
                {item}
              </li>
            ))}
          </ul>
        </div>
      </Canvas>
    );
  }

  if (spec.kind === "tiers") {
    return (
      <Canvas label={label} className={className}>
        <div className="flex flex-col gap-2 md:flex-row md:items-end md:gap-1">
          {spec.tiers.map((t, i) => {
            const Icon = iconOf(t.icon);
            return (
              <Fragment key={t.label}>
                {i > 0 && <Arrow className="md:mb-10" />}
                <div
                  className={cn(
                    "flex-1 rounded-xl border bg-card p-3",
                    i === 0 && "md:min-h-[120px]",
                    i === 1 && "border-ember/60 md:min-h-[160px]",
                    i === 2 && "border-emerald-500/50 md:min-h-[200px]",
                    i !== 1 && i !== 2 && "border-border",
                  )}
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-secondary text-foreground">
                    <Icon className="h-4 w-4" aria-hidden />
                  </span>
                  <p className="mt-2 font-display text-sm font-semibold">{t.label}</p>
                  <p className="mt-1 text-[12px] leading-snug text-muted-foreground">{t.line}</p>
                </div>
              </Fragment>
            );
          })}
        </div>
      </Canvas>
    );
  }

  // layers
  return (
    <Canvas label={label} className={className}>
      <div className="mx-auto max-w-3xl space-y-2">
        <div className="rounded-xl border border-ember/60 bg-card px-4 py-3 text-center text-sm font-medium">{spec.request}</div>
        <p className="text-center text-[11px] uppercase tracking-[0.14em] text-muted-foreground">You see one sentence. Underneath:</p>
        <ol className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
          {spec.layers.map((l, i) => (
            <li key={l} className="flex items-center gap-2 rounded-lg border border-border bg-card/80 px-3 py-2.5 text-[12px]">
              <span className="text-[10px] font-bold tabular-nums text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>
              {l}
            </li>
          ))}
        </ol>
        <div className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-ember/60 bg-ember/10 px-3 py-2.5 text-center text-[12px] font-medium">
          <span className="text-[10px] font-bold tabular-nums text-muted-foreground">{String(spec.layers.length + 1).padStart(2, "0")}</span>
          Across every step: {spec.across.charAt(0).toLowerCase() + spec.across.slice(1)}
        </div>
      </div>
    </Canvas>
  );
}
