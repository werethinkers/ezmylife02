import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, Download, FileText, Loader2, MessageCircle, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { useToolsCatalog } from "@/hooks/useToolsCatalog";
import { useToolPricing } from "@/hooks/useToolPricing";
import { cn } from "@/lib/utils";
import { CONTROL, LABEL } from "../flagship/studioUi";
import { AppShell } from "../shell/AppShell";
import { EDIT_COL, EXAMPLE_BTN, FormHead, MAIN_CTA, PREVIEW_COL, PreviewHead, SPLIT, TEXT_BTN, exportBtn } from "../shell/Workspace";
import { useWorkspace } from "../lib/workspace";
import { docFromCalc } from "../output/buildDoc";
import { usePreparedPdf } from "../output/usePreparedPdf";
import { saveFile } from "../output/save";
import { OutputPanel } from "../shell/OutputPanel";
import { num } from "../shell/Fields";
import { useReportInvalidInput } from "../shell/UsageGate";
import { HistoryList, addHistory, type HistoryItem } from "../shell/HistoryList";
import { useAppStore, uid } from "../lib/store";
import { runApp, NeedsCredits, errorText } from "../lib/api";
import { csvCell, downloadText } from "../lib/files";
import type { CalcOutput } from "../types";
import { emi } from "../defs/calculators";

/*
 * EMI Calculator's own screen (sliders and quick amounts on the left, the answer, its split and the year-by-year
 * table on the right) instead of the generic CalcApp engine. All the maths (`emi.calc`) and the field list, sample
 * and related apps come from src/apps/defs/calculators.ts.
 */

type Values = Record<string, string>;

const blank = (): Values => Object.fromEntries(emi.fields.map((f) => [f.key, f.default ?? ""]));

function summaryText(name: string, v: Values, out: CalcOutput) {
  const given = emi.fields
    .filter((f) => (v[f.key] ?? "").trim())
    .map((f) => `${f.label}: ${v[f.key]}`)
    .join("\n");
  const res = out.results.map((r) => `${r.label}: ${r.value}`).join("\n");
  return `${name}\n\n${given}\n\n${res}${out.note ? `\n\n${out.note}` : ""}`;
}


const AMOUNT_CHIPS = [
  { label: "₹5L", value: "500000" },
  { label: "₹10L", value: "1000000" },
  { label: "₹25L", value: "2500000" },
  { label: "₹50L", value: "5000000" },
];

function NumberWithSlider({
  label,
  value,
  onChange,
  min,
  max,
  step,
  prefix,
  suffix,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  min: number;
  max: number;
  step: number;
  prefix?: string;
  suffix?: string;
}) {
  const n = num(value);
  const sliderValue = Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
  return (
    <div>
      <label className={LABEL}>{label}</label>
      <div className="mt-1.5 flex items-center gap-2">
        {prefix && <span className="text-sm font-semibold text-black/40 dark:text-white/40">{prefix}</span>}
        <input
          type="number"
          inputMode="decimal"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          // A focused number input scrolls its value on the mouse wheel in Chrome (and a range
          // input does the same in Firefox) — blurring on wheel stops that before it fires a
          // change event, so scrolling past the field never silently edits it.
          onWheel={(e) => e.currentTarget.blur()}
          className={cn("h-10 w-full px-3 text-sm font-semibold text-[#111111] outline-none dark:text-white", CONTROL)}
        />
        {suffix && <span className="text-sm font-semibold text-black/40 dark:text-white/40">{suffix}</span>}
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={sliderValue}
        onChange={(e) => onChange(e.target.value)}
        onWheel={(e) => e.currentTarget.blur()}
        aria-label={label}
        className="mt-2.5 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-black/10 accent-[#111111] dark:bg-white/15 dark:accent-[#F472D0]"
      />
    </div>
  );
}

export default function EmiCalculator({ toolId }: { toolId: string }) {
  const { data: catalog = [] } = useToolsCatalog();
  const tool = catalog.find((t) => t.id === toolId);
  const appName = tool?.name ?? "EMI Calculator";
  const { creditCost } = useToolPricing(toolId);
  const store = useAppStore<{ history: HistoryItem[]; savedAt?: number }>(toolId, { history: [] });
  const [values, setValues] = useState<Values>(() => ({ ...blank(), ...emi.sample }));
  const [dirty, setDirty] = useState(false);
  const [explanation, setExplanation] = useState("");
  const [busy, setBusy] = useState(false);
  const [allRows, setAllRows] = useState(false);
  const [copied, setCopied] = useState(false);
  const activeId = useRef<string | null>(null);

  const out = useMemo(() => {
    try {
      return emi.calc(values);
    } catch {
      return { error: "Check the numbers you entered." };
    }
  }, [values]);
  const ok = !("error" in out);
  useReportInvalidInput(!ok);

  useEffect(() => setExplanation(""), [values]);

  useEffect(() => {
    if (!dirty || !ok) return;
    const t = setTimeout(() => {
      const main = out.results.find((r) => r.main) ?? out.results[0];
      const item: HistoryItem = {
        id: activeId.current ?? uid(),
        at: Date.now(),
        title: main ? `${main.label}: ${main.value}` : appName,
        output: summaryText(appName, values, out),
        inputs: values,
      };
      activeId.current = item.id;
      store.update((d) => ({ history: addHistory(d.history, item) }));
    }, 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values, dirty, ok]);

  const set = (k: string, v: string) => {
    setDirty(true);
    setValues((p) => ({ ...p, [k]: v }));
  };

  const copy = async () => {
    if (!ok) return;
    try {
      await navigator.clipboard.writeText(summaryText(appName, values, out));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Copy was blocked by the browser.");
    }
  };

  const whatsapp = () => {
    if (!ok) return;
    window.open(`https://wa.me/?text=${encodeURIComponent(summaryText(appName, values, out))}`, "_blank", "noopener");
  };

  const csv = () => {
    if (!ok || !out.table) return;
    const lines = [out.table.columns, ...out.table.rows].map((r) => r.map(csvCell).join(","));
    downloadText(lines.join("\n"), `${emi.fileName}.csv`, "text/csv");
  };

  const explain = async () => {
    if (!ok) return;
    setBusy(true);
    try {
      const inputs: Record<string, string> = {};
      for (const f of emi.fields) if ((values[f.key] ?? "").trim()) inputs[f.label] = values[f.key];
      for (const r of out.results) inputs[`Result — ${r.label}`] = r.value;
      if (out.note) inputs["Note shown with the result"] = out.note;
      if (out.table) inputs["Breakdown (first rows)"] = [out.table.columns.join(" | "), ...out.table.rows.slice(0, 12).map((r) => r.join(" | "))].join("\n");
      const text = await runApp<string>(toolId, { inputs, action: "generate" });
      setExplanation(text);
      requestAnimationFrame(() => document.getElementById(`${toolId}-explain`)?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (e) {
      if (!(e instanceof NeedsCredits)) toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const { profile } = useWorkspace();
  const statement = useMemo(
    () => (ok ? docFromCalc({ toolId, appName, fileName: emi.fileName, profile, fields: emi.fields, values, out, explanation }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ok, out, explanation, appName, profile],
  );
  const statementPdf = usePreparedPdf(statement, { wait: 1200 });
  const savePdf = () => {
    if (statementPdf.state === "ready") void saveFile(statementPdf.pdf.blob, `${emi.fileName}.pdf`, appName);
    else if (statementPdf.state === "error") toast.error("The PDF could not be made on this device.");
    else toast.info("Your PDF is nearly ready — try again in a moment.");
  };

  const rows = ok && out.table ? (allRows ? out.table.rows : out.table.rows.slice(0, 10)) : [];
  const splitTotal = ok && out.split ? out.split.reduce((a, s) => a + Math.max(0, s.value), 0) : 0;
  const main = ok ? out.results.find((r) => r.main) : undefined;
  const rest = ok ? out.results.filter((r) => r !== main) : [];
  const tenureMax = values.unit === "Months" ? 360 : 30;

  return (
    <AppShell toolId={toolId} intro={emi.intro} related={emi.related} syncState={store.syncState}>
      <div className={SPLIT} data-busy={busy || undefined}>
        <div className={EDIT_COL} data-pane="edit">
          <FormHead title="Enter your numbers">
            <button
              type="button"
              className={EXAMPLE_BTN}
              onClick={() => {
                activeId.current = null;
                setValues({ ...blank(), ...emi.sample });
              }}
            >
              Fill an example
            </button>
            <button
              type="button"
              className={TEXT_BTN}
              onClick={() => {
                activeId.current = null;
                setValues(blank());
              }}
            >
              Clear
            </button>
          </FormHead>
          <div className="panel-surface rounded-2xl p-4 sm:p-5">
            <div>
                <div className="flex flex-wrap gap-1.5">
                {AMOUNT_CHIPS.map((c) => (
                  <button
                    key={c.label}
                    type="button"
                    onClick={() => set("amount", c.value)}
                    className={cn(
                      "rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                      values.amount === c.value
                        ? "border-transparent bg-[#111111] text-white dark:bg-limePill dark:text-black"
                        : "border-black/10 bg-cream hover:border-black/40 dark:border-white/15 dark:bg-black/30 dark:hover:border-white/50",
                    )}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
              <div className="mt-4 space-y-5">
                <NumberWithSlider label="Loan amount (₹)" value={values.amount} onChange={(v) => set("amount", v)} min={50000} max={10000000} step={10000} prefix="₹" />
                <NumberWithSlider label="Interest rate (% a year)" value={values.rate} onChange={(v) => set("rate", v)} min={1} max={20} step={0.1} suffix="%" />
                <div className="grid grid-cols-2 gap-3">
                  <NumberWithSlider label="Tenure" value={values.tenure} onChange={(v) => set("tenure", v)} min={1} max={tenureMax} step={1} />
                  <div>
                    <label className={LABEL}>Tenure in</label>
                    <select
                      value={values.unit || "Years"}
                      onChange={(e) => set("unit", e.target.value)}
                      className={cn("mt-1.5 h-10 w-full px-3 text-sm font-semibold text-[#111111] outline-none dark:text-white", CONTROL)}
                    >
                      <option>Years</option>
                      <option>Months</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <HistoryList
            items={store.data.history ?? []}
            onOpen={(h) => {
              activeId.current = h.id;
              if (h.inputs) setValues({ ...blank(), ...h.inputs });
            }}
            onDelete={(id) => store.update((d) => ({ history: (d.history ?? []).filter((h) => h.id !== id) }))}
          />
        </div>

        <div className={PREVIEW_COL} data-pane="preview">
          <div className="panel-surface space-y-4 rounded-3xl p-4 sm:p-5" data-output-ready={ok || undefined}>
            <PreviewHead title="Your answer">
              {ok && (
                <div className="flex flex-wrap items-center gap-1.5" data-export="">
              <button type="button" className={exportBtn()} onClick={() => void copy()}>
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {copied ? "Copied" : "Copy"}
              </button>
              <button type="button" className={exportBtn()} onClick={savePdf}>
                {statementPdf.state === "making" && !statementPdf.previous ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />} PDF
              </button>
              <button type="button" className={exportBtn()} onClick={whatsapp}>
                <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
              </button>
              {out.table && (
                <button type="button" className={exportBtn()} onClick={csv}>
                  <Download className="h-3.5 w-3.5" /> CSV
                </button>
              )}
                </div>
              )}
            </PreviewHead>
            <div className="bento-dark rounded-2xl p-5 text-white" aria-live="polite">
            {!ok ? (
              <p className="mt-4 rounded-xl border border-white/15 bg-white/5 p-6 text-center text-sm text-white/60">{out.error}</p>
            ) : (
              <>
                {main && (
                  <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                    <p className="text-xs font-semibold text-white/60">{main.label}</p>
                    <div className="mt-1 flex flex-wrap items-baseline gap-2">
                      <p className="font-display text-3xl font-extrabold text-limePill sm:text-4xl">
                        {main.value}
                      </p>
                      <span className="rounded-full border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-white/70">Reducing balance</span>
                    </div>
                  </div>
                )}
                {rest.length > 0 && (
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {rest.map((r) => (
                      <div key={r.label} className="rounded-xl border border-white/10 bg-white/[0.06] p-3.5">
                        <p className="text-[11px] font-semibold text-white/50">{r.label}</p>
                        <p className="mt-1 text-base font-bold tabular-nums">{r.value}</p>
                      </div>
                    ))}
                  </div>
                )}
                {out.split && splitTotal > 0 && (
                  <div className="mt-4">
                    <div className="flex h-3 overflow-hidden rounded-full bg-white/10" role="img" aria-label={out.split.map((s) => `${s.label} ${Math.round((s.value / splitTotal) * 100)}%`).join(", ")}>
                      {out.split.map((s, i) => (
                        <div key={s.label} style={{ width: `${(Math.max(0, s.value) / splitTotal) * 100}%`, backgroundColor: i === 0 ? "#C8E967" : "#F472D0" }} />
                      ))}
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/70">
                      {out.split.map((s, i) => (
                        <span key={s.label} className="flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: i === 0 ? "#C8E967" : "#F472D0" }} />
                          {s.label} · {Math.round((Math.max(0, s.value) / splitTotal) * 100)}%
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {out.note && <p className="mt-3 text-xs text-white/50">{out.note}</p>}
              </>
            )}
            </div>
            {ok && (
              <button
                type="button"
                className={cn("mt-4", MAIN_CTA)}
                onClick={() => void explain()}
                disabled={busy}
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                Explain in plain words · {creditCost} credit{creditCost === 1 ? "" : "s"}
              </button>
            )}
          </div>

          {ok && out.table && out.table.rows.length > 0 && (
            <section className="panel-surface overflow-hidden rounded-3xl" aria-label="Year-by-year breakdown">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[480px] text-sm">
                  <thead className="bg-[#FAF7F2] text-left text-xs dark:bg-white/5">
                    <tr>
                      {out.table.columns.map((c, i) => (
                        <th key={c} className={cn("px-4 py-3 font-bold text-[#111111] dark:text-white", i > 0 && "text-right")}>
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.08] dark:divide-white/10">
                    {rows.map((r, i) => (
                      <tr key={i} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.03]">
                        {r.map((cell, j) => (
                          <td key={j} className={cn("px-4 py-2.5 text-[#111111]/80 dark:text-white/80", j > 0 && "text-right tabular-nums")}>
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {out.table.rows.length > 10 && (
                <div className="flex justify-center border-t border-black/10 p-3 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => setAllRows((s) => !s)}
                    className="rounded-full border border-black/15 px-4 py-1.5 text-xs font-semibold text-[#111111] transition hover:bg-black/5 dark:border-white/20 dark:text-white dark:hover:bg-white/10"
                  >
                    {allRows ? "Show fewer" : `Show all ${out.table.rows.length} rows`}
                  </button>
                </div>
              )}
            </section>
          )}

          {explanation && (
            <div id={`${toolId}-explain`} className="scroll-mt-[var(--tool-top,6rem)]">
              <OutputPanel toolId={toolId} text={explanation} title={appName} fileName={`${emi.fileName}-explained`} sendTo={emi.related} pdfDoc={statement ?? undefined} />
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
