import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { CONTAINER_CLASS } from "@/components/Container";
import { ArrowLeft } from "lucide-react";
import { CreditCostBadge } from "@/components/tools/CreditCostBadge";
import { PANE_EVENT, type Pane } from "@/apps/shell/panes";
import { cn } from "@/lib/utils";
import { FOCUS_RING } from "@/components/modern/styles";

/** What the running app says about itself through the marks in src/apps/shell/panes.ts. `watch` is off in full screen. */
export function useToolPanes(root: RefObject<HTMLElement>, key: string | undefined, watch: boolean) {
  const [marks, setMarks] = useState({ split: false, ready: false });
  const [exported, setExported] = useState(false);
  const [pane, setPane] = useState<Pane>("edit");
  const busyBefore = useRef(false);

  useEffect(() => {
    setPane("edit");
    setExported(false);
    busyBefore.current = false;
  }, [key]);

  useEffect(() => {
    const el = root.current;
    if (!el || !watch) return;
    let frame = 0;
    const read = () => {
      frame = 0;
      const split = !!el.querySelector('[data-pane="edit"]') && !!el.querySelector('[data-pane="preview"]');
      const busy = !!el.querySelector("[data-busy]");
      const ready = !!el.querySelector("[data-output-ready]");
      setMarks((m) => (m.split === split && m.ready === ready ? m : { split, ready }));
      if (busy && !busyBefore.current) {
        setExported(false);
        setPane("preview");
        if (split && window.matchMedia("(max-width: 1023.98px)").matches) requestAnimationFrame(() => el.scrollIntoView({ block: "start" }));
      }
      // A run that made nothing and has nothing to say (sign in or credits needed): back to the form.
      if (!busy && busyBefore.current && !ready && !el.querySelector('[data-pane="preview"] [role="alert"]')) setPane("edit");
      busyBefore.current = busy;
    };
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    read();
    const mo = new MutationObserver(queue);
    mo.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-pane", "data-busy", "data-output-ready"] });
    const onClick = (e: Event) => {
      if ((e.target as Element).closest?.("[data-export] button, [data-export] a") && el.querySelector("[data-output-ready]")) setExported(true);
    };
    el.addEventListener("click", onClick);
    return () => {
      mo.disconnect();
      cancelAnimationFrame(frame);
      el.removeEventListener("click", onClick);
    };
  }, [root, key, watch]);

  useEffect(() => {
    const on = (e: Event) => setPane((e as CustomEvent<Pane>).detail);
    window.addEventListener(PANE_EVENT, on);
    return () => window.removeEventListener(PANE_EVENT, on);
  }, []);

  /** A tap on a tab: also puts the top of the app back in view. */
  const choose = useCallback(
    (p: Pane) => {
      setPane(p);
      requestAnimationFrame(() => root.current?.scrollIntoView({ block: "start" }));
    },
    [root],
  );

  const step = !marks.ready ? 1 : exported ? 3 : 2;
  return { split: marks.split, step, pane, choose };
}

const STEPS = ["Input", "Preview", "Export"];

/** Input, Preview, Export: where the person is with this app. */
function Progress({ step, className }: { step: number; className?: string }) {
  return (
    <ol className={cn("flex items-center gap-2 sm:gap-3", className)} aria-label="Progress">
      {STEPS.map((label, i) => {
        const n = i + 1;
        const current = n === step;
        const done = n < step;
        return (
          <li key={label} aria-current={current ? "step" : undefined} className="flex items-center gap-2 sm:gap-3">
            {i > 0 && <span className="h-px w-3 bg-black/15 sm:w-4 dark:bg-white/20" aria-hidden />}
            <span
              className={cn(
                "flex items-center gap-1.5 text-xs",
                current ? "font-bold" : done ? "font-semibold text-emerald-700 dark:text-emerald-400" : "text-black/60 dark:text-white/60",
              )}
            >
              <span
                className={cn(
                  "flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold",
                  current || done ? "bg-limePill text-black" : "bg-black/[0.08] dark:bg-white/10",
                  current && "step-pulse",
                )}
              >
                {n}
              </span>
              <span className="max-sm:sr-only">{label}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

const TABS: { pane: Pane; label: string }[] = [
  { pane: "edit", label: "1. Edit details" },
  { pane: "preview", label: "2. Live preview" },
];

/**
 * The one bar over an app: back, its name and price, where the person is, and the page's own buttons. It stays on
 * screen. On a phone, an app with a form and a result also gets the two tabs here.
 */
export function ToolBar({
  toolId,
  title,
  heading,
  onBack,
  panes,
  actions,
  priced = true,
}: {
  toolId: string;
  title: string;
  /** The title is the page's <h1> (the app draws none of its own). */
  heading: boolean;
  onBack: () => void;
  panes: ReturnType<typeof useToolPanes>;
  actions?: ReactNode;
  priced?: boolean;
}) {
  const { split, step, pane, choose } = panes;
  const Title = heading ? "h1" : "p";
  return (
    <div className={cn(CONTAINER_CLASS, "sticky top-2 z-30 pt-4 lg:top-[4.75rem]")}>
      <div className="card-surface rounded-2xl px-3 py-2.5 sm:px-4 sm:py-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to what this app does"
              className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/[0.05] transition hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/20", FOCUS_RING)}
            >
              <ArrowLeft className="h-4 w-4" aria-hidden />
            </button>
            <Title className="min-w-0 font-display text-sm font-bold leading-tight max-sm:line-clamp-2 sm:truncate sm:text-base">{title}</Title>
            {priced && <CreditCostBadge toolId={toolId} className="shrink-0 max-sm:hidden" />}
          </div>
          {split && <Progress step={step} className="max-lg:hidden" />}
          <div className="flex shrink-0 items-center gap-1.5">
            {priced && <CreditCostBadge toolId={toolId} short className="sm:hidden" />}
            {actions}
          </div>
        </div>
        {split && (
          <div className="mt-2.5 flex items-center justify-between gap-2 lg:hidden">
            <div role="tablist" aria-label="Show" className="inline-flex rounded-full border border-black/10 bg-white p-1 dark:border-white/15 dark:bg-surfaceDark">
              {TABS.map((t) => (
                <button
                  key={t.pane}
                  type="button"
                  role="tab"
                  aria-selected={pane === t.pane}
                  onClick={() => choose(t.pane)}
                  className={cn(
                    "min-h-8 whitespace-nowrap rounded-full px-3 text-xs font-bold transition sm:px-4",
                    FOCUS_RING,
                    pane === t.pane && "bg-[#111111] text-white dark:bg-limePill dark:text-black",
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <Progress step={step} />
          </div>
        )}
      </div>
    </div>
  );
}
