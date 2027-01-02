import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import { useToolsCatalog } from "@/hooks/useToolsCatalog";
import { useToolPricing } from "@/hooks/useToolPricing";
import { creditsLabel } from "@/components/modern/styles";
import { cn } from "@/lib/utils";
import { AppShell } from "../shell/AppShell";
import { showPane } from "../shell/panes";
import { EDIT_COL, EXAMPLE_BTN, FormHead, FormSection, MAIN_CTA, PREVIEW_COL, PreviewFrame, SPLIT, TEXT_BTN } from "../shell/Workspace";
import { StepProgress, onEnterKey, showField, useSteps } from "../shell/steps";
import { anyFilled, fieldsSummary } from "../shell/stepLogic";
import { OutputPanel } from "../shell/OutputPanel";
import { OutputChoice } from "../output/OutputChoice";
import { FORMAT_TEXT, formatsFor, useOutputChoice } from "../output/choice";
import { FieldInput, serializeValues } from "../shell/Fields";
import { numberErrors } from "../flagship/parts";
import { WorkspaceCard } from "../shell/WorkspaceCard";
import { HistoryList, addHistory, type HistoryItem } from "../shell/HistoryList";
import { useAppStore, uid } from "../lib/store";
import { useWorkspace, type WorkspaceProfile } from "../lib/workspace";
import { takeHandoff } from "../lib/handoff";
import { ctxValue, usePrefill } from "../lib/context";
import { runApp, NeedsCredits, errorText, failureText } from "../lib/api";
import { RunFailed } from "../shell/RunFailed";
import { slug } from "../lib/files";
import type { DocAppDef, Field, FormValues } from "../types";

function initialValues(def: DocAppDef, profile: WorkspaceProfile): FormValues {
  const v: FormValues = {};
  for (const f of def.fields) {
    if (f.type === "rows") v[f.key] = f.defaultRows ? f.defaultRows.map((r) => ({ ...r })) : [];
    else v[f.key] = (f.profile && profile[f.profile]) || f.default || "";
  }
  return v;
}

// The preview label's short kind word, from the tool's category — "Finance & Accounting" becomes
// "FINANCE TOOL", "HR & Staffing" becomes "HR TOOL", and so on for every doc-engine category.
const kindWord = (category?: string) => `${(category ? category.split(/\s*&\s*/)[0] : "Business").toUpperCase()} TOOL`;

const hasValue = (v: FormValues[string] | undefined) => !!(typeof v === "string" ? v.trim() : v?.length);

/** Form → AI document, with revise, save, share and history. Used by most business apps. */
export default function DocApp({ toolId, def }: { toolId: string; def: DocAppDef }) {
  const ws = useWorkspace();
  const { data: catalog = [] } = useToolsCatalog();
  const tool = catalog.find((t) => t.id === toolId);
  const appName = tool?.name ?? "Result";
  const { creditCost } = useToolPricing(toolId);
  const store = useAppStore<{ history: HistoryItem[]; savedAt?: number }>(toolId, { history: [] });
  const [values, setValues] = useState<FormValues>(() => initialValues(def, ws.profile));
  const [output, setOutput] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [busy, setBusy] = useState<"generate" | "refine" | null>(null);
  // Why the last run made nothing, shown in the result area (batch 6, F115: Notice Reply Bot fell back to the empty preview).
  const [failNote, setFailNote] = useState("");
  // Fields a "Continue" or a run found empty; each clears once it is filled in.
  const [needed, setNeeded] = useState<string[]>([]);
  const [format] = useOutputChoice(toolId);
  // The form's steps: what is required first, the rest under "Extra details" (when there is enough of both), then the format.
  const split = def.fields.some((f) => f.required) && def.fields.filter((f) => !f.required).length > 1;
  const mainFields = split ? def.fields.filter((f) => f.required) : def.fields;
  const extraFields = split ? def.fields.filter((f) => !f.required) : [];
  const offersFormats = formatsFor(toolId).length > 1;

  const computed = useMemo(() => def.compute?.(values) ?? {}, [def, values]);
  const missing = def.fields.filter((f) => f.required && !hasValue(values[f.key]));
  // Numbers out of range (an NDA for 0 years, a negative count): shown under the field and refused before any charge.
  const numErr = numberErrors(def.fields, values);
  const wrongIn = (fields: Field[]) => fields.filter((f) => missing.includes(f) || numErr[f.key]);

  const pages = [
    { id: `${toolId}-main`, title: extraFields.length ? "The essentials" : "Fill in your details", fields: mainFields },
    ...(extraFields.length ? [{ id: `${toolId}-extra`, title: "Extra details", note: "Optional", fields: extraFields }] : []),
  ];
  const steps = useSteps([
    ...pages.map((p) => ({ id: p.id, ok: !wrongIn(p.fields).length, filled: anyFilled(p.fields, values) })),
    ...(offersFormats ? [{ id: `${toolId}-format`, ok: true, filled: false }] : []),
  ]);

  // Prefill from the business profile once it loads (only empty fields).
  useEffect(() => {
    setValues((prev) => {
      const next = { ...prev };
      for (const f of def.fields) if (f.profile && !prev[f.key] && ws.profile[f.profile]) next[f.key] = ws.profile[f.profile] as string;
      return next;
    });
    steps.arrive();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ws.profile, def.fields]);

  // Client / invoice details from the shared workspace context.
  usePrefill((ctx) => {
    setValues((prev) => {
      const next = { ...prev };
      for (const f of def.fields) {
        if (!f.ctxKey || prev[f.key]) continue;
        const v = ctxValue(ctx, f.ctxKey);
        if (v) next[f.key] = v;
      }
      return next;
    });
    steps.arrive();
  });

  // Text sent from another app ("Use in…"), or a filled form from the website guide's agent.
  const autorunRef = useRef(false);
  useEffect(() => {
    const h = takeHandoff(toolId);
    if (!h) return;
    if (h.values && Object.keys(h.values).length) {
      setValues((v) => {
        const next = { ...v };
        for (const f of def.fields) {
          const val = h.values![f.key];
          if (typeof val === "string" && val.trim() && f.type !== "rows") next[f.key] = val.slice(0, 6000);
        }
        return next;
      });
      autorunRef.current = !!h.autorun;
      steps.resume();
      toast.success(`${h.fromName} filled in your details`);
      return;
    }
    const target = def.fields.find((f) => f.acceptsHandoff) ?? def.fields.find((f) => f.type === "textarea");
    if (target) {
      setValues((v) => ({ ...v, [target.key]: h.text.slice(0, 6000) }));
      steps.resume();
      toast.success(`Brought in your result from ${h.fromName}`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toolId, def.fields]);

  const titleFor = () => {
    const first = def.fields.map((f) => values[f.key]).find((v) => typeof v === "string" && v.trim()) as string | undefined;
    return (first ?? appName).slice(0, 60);
  };

  /** Marks what is empty or out of range in these fields, opens its step and goes to the first one. True when all is well. */
  const check = (fields: Field[]): boolean => {
    const bad = wrongIn(fields);
    if (!bad.length) return true;
    const empty = bad.filter((f) => missing.includes(f));
    setNeeded((n) => [...new Set([...n, ...empty.map((f) => f.key)])]);
    toast.error(
      empty.length ? `Please fill: ${empty.map((f) => f.label).join(", ")}` : `Please fix: ${bad.map((f) => `${f.label} (${numErr[f.key]})`).join(", ")}`,
    );
    steps.reveal(Math.max(0, pages.findIndex((p) => p.fields.includes(bad[0]))));
    showField(`${toolId}-${bad[0].key.replace(/\W+/g, "-")}`);
    return false;
  };
  const advance = (i: number) => {
    if (!pages[i] || check(pages[i].fields)) steps.next(i);
  };

  const generate = async () => {
    if (!check(def.fields)) return;
    setBusy("generate");
    setFailNote("");
    try {
      const inputs = { ...serializeValues(def.fields, values), ...computed };
      const text = await runApp<string>(toolId, { inputs, action: "generate" });
      const item: HistoryItem = { id: uid(), at: Date.now(), title: titleFor(), output: text, inputs: values };
      setOutput(text);
      setActiveId(item.id);
      store.update((d) => ({ history: addHistory(d.history, item) }));
      requestAnimationFrame(() => document.getElementById(`${toolId}-output`)?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (e) {
      if (!(e instanceof NeedsCredits)) {
        toast.error(errorText(e));
        setFailNote(failureText(e));
        requestAnimationFrame(() => document.getElementById(`${toolId}-output`)?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
      }
    } finally {
      setBusy(null);
    }
  };

  // The agent's "Run it": one run once the filled values are in, if nothing required is missing.
  // If something is missing, the form stays open with those fields to fill.
  useEffect(() => {
    if (!autorunRef.current) return;
    autorunRef.current = false;
    if (missing.length) {
      toast.message(`Almost there: add ${missing.map((f) => f.label).join(", ")} and tap ${def.cta}.`);
      showPane("edit");
      requestAnimationFrame(() => document.getElementById(`${toolId}-form`)?.scrollIntoView({ behavior: "smooth", block: "start" }));
      return;
    }
    void generate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values]);

  const refine = async (instruction: string) => {
    setBusy("refine");
    setFailNote("");
    try {
      const inputs = { ...serializeValues(def.fields, values), ...computed };
      const text = await runApp<string>(toolId, { inputs, action: "refine", previous: output, instruction });
      setOutput(text);
      const item: HistoryItem = { id: activeId ?? uid(), at: Date.now(), title: titleFor(), output: text, inputs: values };
      setActiveId(item.id);
      store.update((d) => ({ history: addHistory(d.history, item) }));
    } catch (e) {
      if (!(e instanceof NeedsCredits)) {
        toast.error(errorText(e));
        setFailNote(failureText(e));
      }
    } finally {
      setBusy(null);
    }
  };

  const applyProfile = (p: WorkspaceProfile) =>
    setValues((prev) => {
      const next = { ...prev };
      for (const f of def.fields) if (f.profile && p[f.profile]) next[f.key] = p[f.profile] as string;
      return next;
    });

  const hasProfileFields = def.fields.some((f) => f.profile);

  const field = (f: Field) => (
    <FieldInput key={f.key} field={f} idPrefix={toolId} value={values[f.key]} onChange={(v) => setValues((prev) => ({ ...prev, [f.key]: v }))} error={numErr[f.key] ?? (needed.includes(f.key) && missing.includes(f) ? "This is needed." : undefined)} />
  );
  const grid = "grid grid-cols-1 gap-4 sm:grid-cols-2";

  return (
    <AppShell toolId={toolId} intro={def.intro} related={def.related} syncState={store.syncState}>
      <div className={SPLIT} data-busy={busy === "generate" || undefined}>
        <div className={EDIT_COL} data-pane="edit">
          {/* noValidate: check() looks at every field itself, also those in a closed step, before anything is charged. */}
          <form
            id={`${toolId}-form`}
            noValidate
            className="scroll-mt-[var(--tool-top,6rem)] space-y-3"
            onSubmit={(e) => e.preventDefault()}
            onKeyDown={onEnterKey(() => {
              if (busy) return;
              if (steps.open >= 0 && steps.open < steps.count - 1) advance(steps.open);
              else if (steps.atEnd) void generate();
            })}
          >
            <FormHead>
              {def.sample && (
                <button
                  type="button"
                  className={EXAMPLE_BTN}
                  disabled={!!busy}
                  onClick={() => {
                    setValues((v) => ({ ...v, ...def.sample }));
                    setNeeded([]);
                    steps.unlockAll();
                  }}
                >
                  Fill an example
                </button>
              )}
              <button
                type="button"
                className={TEXT_BTN}
                disabled={!!busy}
                onClick={() => {
                  setValues(initialValues(def, ws.profile));
                  setNeeded([]);
                  steps.reset();
                }}
              >
                Clear
              </button>
            </FormHead>
            <StepProgress steps={steps} />
            {pages.map((p, i) => (
              <FormSection key={p.id} id={p.id} step={steps.at(i)} title={p.title} note={p.note} summary={fieldsSummary(p.fields, values)} onContinue={() => advance(i)} disabled={!!busy}>
                <div className={grid}>{p.fields.map(field)}</div>
              </FormSection>
            ))}
            {offersFormats && (
              <FormSection id={`${toolId}-format`} step={steps.at(pages.length)} title="Result format" summary={FORMAT_TEXT[format].label}>
                <OutputChoice toolId={toolId} />
              </FormSection>
            )}
            {def.preview && (steps.atEnd || steps.reached > 0) && <div>{def.preview(values)}</div>}
            {steps.atEnd && (
              <button type="button" onClick={() => void generate()} disabled={!!busy} className={cn(MAIN_CTA, steps.count > 1 && "step-in")}>
                {busy === "generate" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Sparkles className="h-4 w-4" aria-hidden />}
                {def.cta}
                {creditCost > 0 && ` · ${creditsLabel(creditCost)}`}
              </button>
            )}
          </form>
          {hasProfileFields && <WorkspaceCard pill onApply={applyProfile} />}
          <HistoryList
            items={store.data.history ?? []}
            activeId={activeId}
            onOpen={(h) => {
              setOutput(h.output);
              setActiveId(h.id);
              if (h.inputs) {
                setValues({ ...initialValues(def, ws.profile), ...h.inputs });
                setNeeded([]);
                steps.resume();
              }
            }}
            onDelete={(id) => {
              store.update((d) => ({ history: (d.history ?? []).filter((h) => h.id !== id) }));
              if (id === activeId) {
                setOutput("");
                setActiveId(null);
              }
            }}
          />
        </div>

        <div id={`${toolId}-output`} data-pane="preview" className={PREVIEW_COL} aria-live="polite">
          {failNote && !busy && <RunFailed message={failNote} onRetry={() => void generate()} />}
          {output ? (
            <OutputPanel
              toolId={toolId}
              text={output}
              title={appName}
              fileName={`${def.fileName}-${slug(titleFor())}`}
              onRefine={refine}
              refining={busy === "refine"}
              refineChips={def.refineChips ?? ["Make it shorter", "More formal", "Translate to Hindi", "Add more detail"]}
              sendTo={def.related}
              editable
              onEdit={setOutput}
            />
          ) : (
            <PreviewFrame>
              {busy === "generate" ? (
                <div className="space-y-3 py-2" aria-busy="true">
                  <p className="flex items-center gap-2 text-sm text-black/65 dark:text-white/65">
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Writing — usually 5–20 seconds…
                  </p>
                  <Skeleton className="h-6 w-2/3" />
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-11/12" />
                  <Skeleton className="h-4 w-4/5" />
                  <Skeleton className="h-24 w-full" />
                </div>
              ) : (
                <div className="space-y-5 rounded-2xl border border-black/10 bg-white p-6 text-neutral-900 shadow-sm">
                  <div className="flex items-start justify-between gap-4 border-b border-black/10 pb-4">
                    <p className="font-display text-lg font-bold leading-tight">{appName}</p>
                    <span className="shrink-0 rounded-full bg-limePill px-2.5 py-1 text-[11px] font-bold uppercase text-black">{kindWord(tool?.category)}</span>
                  </div>
                  <div className="space-y-2.5" aria-hidden>
                    <div className="h-2.5 w-3/4 rounded-full bg-black/[0.07]" />
                    <div className="h-2.5 w-full rounded-full bg-black/[0.07]" />
                    <div className="h-2.5 w-5/6 rounded-full bg-black/[0.07]" />
                    <div className="h-2.5 w-2/3 rounded-full bg-black/[0.07]" />
                  </div>
                  <p className="text-sm text-neutral-600">
                    Fill in what you know — anything you leave out is marked as a [placeholder] for you to complete. Nothing is invented about your business.
                  </p>
                </div>
              )}
            </PreviewFrame>
          )}
        </div>
      </div>
    </AppShell>
  );
}
