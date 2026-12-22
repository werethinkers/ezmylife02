import type { CSSProperties, ReactNode } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { CONTROL, HINT, LABEL } from "../flagship/softInputs";
import type { Field, FormValues, RowColumn } from "../types";

type Rows = Record<string, string>[];

/** One form field, rendered the same way in every app. */
export function FieldInput({
  field,
  value,
  onChange,
  idPrefix,
  controlClassName,
  labelClassName,
  hintClassName,
  variant = "block",
  error,
  labelAside,
  note,
  subgrid,
  prefix,
  suffix,
}: {
  field: Field;
  value: string | Rows | undefined;
  onChange: (v: string | Rows) => void;
  idPrefix: string;
  /** Opt-in style override for the input/textarea/select control (default look is unchanged when omitted). */
  controlClassName?: string;
  labelClassName?: string;
  hintClassName?: string;
  /** "soft" is the refined neo-brutalist look (homepage-style fills, no thick borders) — opt-in, so
   * every engine that doesn't pass it keeps today's thick-bordered look unchanged. */
  variant?: "block" | "soft";
  /** Shown under the field in red, with the control outlined to match — set only once the person
   * has tried to move on, so a blank required field isn't shown as "wrong" before they've touched it. */
  error?: string;
  /** Shown at the end of the label row (a helper button, a badge). */
  labelAside?: ReactNode;
  /** Shown under the field, above any error (a live hint). */
  note?: ReactNode;
  /** Lay the field out as three rows of the parent grid (label, control, help) via CSS subgrid, so
   *  controls side by side line up whatever their labels' or helpers' lengths. The parent must be a
   *  grid with no row gap (e.g. `grid gap-x-4 gap-y-0`). */
  subgrid?: boolean;
  /** A unit shown inside a text/number box: prefix on the left (₹), suffix on the right (%, "/ month"). */
  prefix?: string;
  suffix?: string;
}) {
  const id = `${idPrefix}-${field.key.replace(/\W+/g, "-")}`;
  const t = field.type ?? "text";
  const str = typeof value === "string" ? value : "";
  const soft = variant === "soft";
  const ctrlCls = cn(controlClassName ?? (soft ? CONTROL : undefined), error && "border-destructive focus-visible:ring-destructive dark:border-destructive");
  const lblCls = labelClassName ?? (soft ? LABEL : undefined);
  const hntCls = hintClassName ?? (soft ? HINT : undefined);
  const errorId = error ? `${id}-error` : undefined;
  const counter = field.maxLength && (t === "text" || t === "textarea") ? (
    <span className={cn("ml-auto shrink-0 text-[11px] tabular-nums text-muted-foreground", str.length >= field.maxLength * 0.9 && "text-amber-600 dark:text-amber-400", str.length >= field.maxLength && "text-destructive")}>
      {str.length}/{field.maxLength}
    </span>
  ) : null;

  const below = (
    <>
      {(field.help || counter) && (
        <div className="flex items-start gap-2">
          {field.help && <p className={cn("text-xs text-muted-foreground", hntCls)}>{field.help}</p>}
          {counter}
        </div>
      )}
      {note}
      {error && (
        <p id={errorId} role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      )}
    </>
  );

  return (
    <div
      className={cn(
        subgrid ? "row-span-3 grid grid-rows-subgrid gap-y-1.5 pb-4" : "space-y-1.5",
        field.half ? "sm:col-span-1" : "sm:col-span-2",
      )}
    >
      <div className={cn("flex flex-wrap items-end justify-between gap-x-2 gap-y-1", subgrid && "self-end")}>
        <Label htmlFor={id} className={cn("text-sm font-semibold", lblCls)}>
          {field.label}
          {(prefix || suffix) && <span className="sr-only"> ({prefix ?? suffix})</span>}
          {field.required && <span className="ml-0.5 text-destructive">*</span>}
        </Label>
        {labelAside}
      </div>
      {t === "textarea" ? (
        <Textarea
          id={id}
          value={str}
          rows={field.rows ?? 4}
          placeholder={field.placeholder}
          maxLength={field.maxLength}
          onChange={(e) => onChange(e.target.value)}
          className={ctrlCls}
          aria-invalid={!!error}
          aria-describedby={errorId}
        />
      ) : t === "select" ? (
        // Always controlled ("" shows the placeholder), and remounted when cleared: an `undefined`
        // value would leave Radix showing the last choice after the form state was reset.
        <Select key={str ? "set" : "empty"} value={str} onValueChange={(v) => onChange(v)}>
          <SelectTrigger id={id} className={ctrlCls} aria-invalid={!!error} aria-describedby={errorId}>
            <SelectValue placeholder={field.placeholder ?? "Choose…"} />
          </SelectTrigger>
          <SelectContent>
            {(field.options ?? []).map((o) => (
              <SelectItem key={o} value={o}>
                {o}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : t === "chips" ? (
        <div className="flex flex-wrap gap-1.5" role="group" aria-labelledby={id}>
          {(field.options ?? []).map((o) => {
            const on = str.split("|").includes(o);
            return (
              <button
                key={o}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  const set = new Set(str ? str.split("|") : []);
                  if (on) set.delete(o);
                  else set.add(o);
                  onChange(Array.from(set).join("|"));
                }}
                className={cn(
                  "rounded-full px-3 py-1 text-sm font-semibold transition-colors",
                  soft
                    ? cn(
                        "border",
                        on
                          ? "border-[1.5px] border-[#111111] bg-[#C8E967]/40 text-[#111111] dark:border-white/70 dark:bg-white/15 dark:text-white"
                          : "border-black/15 bg-white text-[#111111] hover:border-[#111111] dark:border-white/20 dark:bg-[#1F1F24] dark:text-white",
                      )
                    : cn("border-2", on ? "border-ink bg-sun text-ink" : "border-ink/30 bg-card text-card-foreground hover:border-ink"),
                )}
              >
                {o}
              </button>
            );
          })}
        </div>
      ) : t === "rows" ? (
        <RowsEditor columns={field.columns ?? []} rows={Array.isArray(value) ? value : field.defaultRows ?? []} onChange={onChange} variant={variant} />
      ) : prefix || suffix ? (
        <div className="relative">
          {prefix && <span aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-black/45 dark:text-white/45">{prefix}</span>}
          {textInput(cn(prefix && "pl-7"), suffix ? { paddingRight: `${1.25 + 0.5 * suffix.length}rem` } : undefined)}
          {suffix && <span aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-black/45 dark:text-white/45">{suffix}</span>}
        </div>
      ) : (
        textInput()
      )}
      {subgrid ? <div className="space-y-1.5 self-start">{below}</div> : below}
    </div>
  );

  function textInput(extraCls?: string, style?: CSSProperties) {
    return (
      <Input
        id={id}
        type={t === "number" || t === "money" ? "number" : t === "date" ? "date" : "text"}
        inputMode={t === "number" || t === "money" ? "decimal" : undefined}
        // Rupees can have paise: the default step of 1 makes the browser refuse 50000.50 on submit.
        step={t === "money" || t === "number" ? "any" : undefined}
        min={t === "money" || t === "number" ? field.min ?? 0 : undefined}
        max={t === "money" || t === "number" ? field.max : t === "date" && field.notFuture ? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date()) : undefined}
        value={str}
        placeholder={field.placeholder}
        maxLength={field.maxLength}
        onChange={(e) => onChange(e.target.value)}
        // A focused number input scrolls its value on the mouse wheel in Chrome (and a range
        // input does the same in Firefox) — blurring on wheel stops that before it fires a
        // change event, so scrolling past the field never silently edits it or looks like a click.
        onWheel={t === "number" || t === "money" ? (e) => e.currentTarget.blur() : undefined}
        className={cn(
          ctrlCls,
          // No native up/down arrows: they only show on some fields (hover/focus) and the wheel is blocked anyway.
          (t === "number" || t === "money") && "[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
          extraCls,
        )}
        style={style}
        aria-invalid={!!error}
        aria-describedby={errorId}
      />
    );
  }
}

/** A small editable table inside a form (line items, criteria, staff…). */
export function RowsEditor({
  columns,
  rows,
  onChange,
  variant = "block",
}: {
  columns: RowColumn[];
  rows: Rows;
  onChange: (r: Rows) => void;
  /** "soft" fixes the fixed-width table's horizontal clipping with a type-sized CSS grid instead
   * (opt-in — every caller that doesn't pass it keeps today's bordered, min-width table). */
  variant?: "block" | "soft";
}) {
  const blank = () => Object.fromEntries(columns.map((c) => [c.key, ""]));
  const set = (i: number, k: string, v: string) => onChange(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));

  if (variant === "soft") {
    const widthOf = (c: RowColumn) => (c.type === "select" ? "116px" : c.type === "date" ? "124px" : c.type === "number" ? "64px" : c.type === "money" ? "92px" : "minmax(110px,1fr)");
    const template = `${columns.map(widthOf).join(" ")} 32px`;
    const cell = "h-9 w-full rounded-lg border border-black/10 bg-[#F3F4F6] px-2 text-sm text-[#111111] outline-none focus:border-[#111111] focus:bg-white focus:ring-2 focus:ring-[#F472D0]/30 dark:border-white/15 dark:bg-[#1F1F24] dark:text-white dark:focus:border-white";
    return (
      <div className="space-y-2">
        <div className="overflow-x-auto rounded-xl border border-black/10 dark:border-white/15">
          <div className="hidden gap-2 bg-[#FAF7F2] px-3 py-2 text-xs font-bold text-[#111111] dark:bg-white/5 dark:text-white sm:grid" style={{ gridTemplateColumns: template }}>
            {columns.map((c) => (
              <span key={c.key} className="truncate">
                {c.label}
              </span>
            ))}
            <span aria-hidden />
          </div>
          <div className="divide-y divide-black/[0.06] dark:divide-white/10">
            {rows.map((r, i) => (
              <div key={i} className="grid gap-2 p-2.5 sm:px-3 sm:py-2" style={{ gridTemplateColumns: template }}>
                {columns.map((c) => (
                  <div key={c.key} className="min-w-0">
                    <span className="mb-1 block text-[10px] font-semibold text-black/40 dark:text-white/40 sm:hidden">{c.label}</span>
                    {c.type === "select" ? (
                      <select className={cell} value={r[c.key] ?? ""} onChange={(e) => set(i, c.key, e.target.value)} aria-label={c.label}>
                        <option value="">—</option>
                        {(c.options ?? []).map((o) => (
                          <option key={o}>{o}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        className={cell}
                        type={c.type === "number" || c.type === "money" ? "number" : c.type === "date" ? "date" : "text"}
                        inputMode={c.type === "number" || c.type === "money" ? "decimal" : undefined}
                        value={r[c.key] ?? ""}
                        placeholder={c.placeholder}
                        onChange={(e) => set(i, c.key, e.target.value)}
                        onWheel={c.type === "number" || c.type === "money" ? (e) => e.currentTarget.blur() : undefined}
                        aria-label={c.label}
                      />
                    )}
                  </div>
                ))}
                <div className="flex items-end justify-center sm:items-center">
                  <button
                    type="button"
                    onClick={() => onChange(rows.filter((_, j) => j !== i))}
                    aria-label="Remove row"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-black/40 transition hover:bg-black/5 hover:text-black/70 dark:text-white/40 dark:hover:bg-white/10 dark:hover:text-white/80"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
        <button
          type="button"
          onClick={() => onChange([...rows, blank()])}
          className="inline-flex items-center gap-1.5 rounded-full border border-black/15 px-3 py-1.5 text-xs font-semibold text-[#111111] transition hover:border-[#111111] dark:border-white/20 dark:text-white dark:hover:border-white"
        >
          <Plus className="h-3.5 w-3.5" /> Add row
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-xl border-2 border-ink">
        <table className="w-full min-w-[480px] text-sm">
          <thead className="border-b-2 border-ink bg-sand text-left text-xs font-bold text-ink">
            <tr>
              {columns.map((c) => (
                <th key={c.key} className="px-2 py-2 font-bold">
                  {c.label}
                </th>
              ))}
              <th className="w-8" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-ink/15">
                {columns.map((c) => (
                  <td key={c.key} className="p-1">
                    {c.type === "select" ? (
                      <select
                        className="h-9 w-full rounded-lg border-2 border-ink/30 bg-card px-2 text-sm focus:border-ink focus:outline-none"
                        value={r[c.key] ?? ""}
                        onChange={(e) => set(i, c.key, e.target.value)}
                        aria-label={c.label}
                      >
                        <option value="">—</option>
                        {(c.options ?? []).map((o) => (
                          <option key={o}>{o}</option>
                        ))}
                      </select>
                    ) : (
                      <Input
                        className="h-8"
                        type={c.type === "number" || c.type === "money" ? "number" : c.type === "date" ? "date" : "text"}
                        inputMode={c.type === "number" || c.type === "money" ? "decimal" : undefined}
                        value={r[c.key] ?? ""}
                        placeholder={c.placeholder}
                        onChange={(e) => set(i, c.key, e.target.value)}
                        onWheel={c.type === "number" || c.type === "money" ? (e) => e.currentTarget.blur() : undefined}
                        aria-label={c.label}
                      />
                    )}
                  </td>
                ))}
                <td className="p-1 text-right">
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8"
                    onClick={() => onChange(rows.filter((_, j) => j !== i))}
                    aria-label="Remove row"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Button type="button" size="sm" variant="outline" className="h-8 gap-1.5" onClick={() => onChange([...rows, blank()])}>
        <Plus className="h-3.5 w-3.5" /> Add row
      </Button>
    </div>
  );
}

/** Turns form values into the plain text the AI receives (tables become Markdown tables). */
export function serializeValues(fields: Field[], values: FormValues): Record<string, string> {
  const out: Record<string, string> = {};
  // Two fields can share a label ("Their address" under each party). Keying both by the label would let
  // the second overwrite the first, so a repeated label falls back to the field's own key.
  const labelCount = new Map<string, number>();
  for (const f of fields) labelCount.set(f.label, (labelCount.get(f.label) ?? 0) + 1);
  for (const f of fields) {
    const v = values[f.key];
    const name = (labelCount.get(f.label) ?? 0) > 1 ? f.key : f.label;
    if (Array.isArray(v)) {
      const cols = f.columns ?? [];
      const filled = v.filter((r) => cols.some((c) => (r[c.key] ?? "").trim()));
      if (!filled.length) continue;
      out[name] =
        `\n| ${cols.map((c) => c.label).join(" | ")} |\n| ${cols.map(() => "---").join(" | ")} |\n` +
        filled.map((r) => `| ${cols.map((c) => (r[c.key] ?? "").replace(/\|/g, "/")).join(" | ")} |`).join("\n");
    } else if (typeof v === "string" && v.trim()) {
      out[name] = f.type === "chips" ? v.split("|").join(", ") : v.trim();
    }
  }
  return out;
}

export const num = (v: unknown) => {
  // A plain number first ("1e7", "-2.5", "10,00,000"): stripping to digits would read 1e7 as 17.
  const plain = String(v ?? "").replace(/[,\s₹]/g, "");
  if (plain && Number.isFinite(Number(plain))) return Number(plain);
  const n = parseFloat(String(v ?? "").replace(/[^0-9.-]/g, ""));
  return Number.isFinite(n) ? n : 0;
};

export const inr = (n: number) => `₹${(Math.round(n * 100) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
