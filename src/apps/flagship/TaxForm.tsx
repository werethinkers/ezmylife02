import { useDeferredValue, useMemo, useState } from "react";
import { Calculator, Check, FileText, MessageCircle, Sparkles, Target, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { FieldInput } from "../shell/Fields";
import { CONTROL } from "./softInputs";
import { FOCUS_RING } from "@/components/modern/styles";
import type { Field, FormValues } from "../types";
import {
  amountError,
  compareRegimes,
  explicitZeroIncome,
  hraExemption,
  inr,
  parseAmount,
  readTaxForm,
  standardDeductionFor,
  taxCapHints,
  taxInputFromForm,
  verdict,
  type Regime,
  type TaxFormKey,
} from "../../../supabase/functions/_shared/taxEngine";

/** Yes/no fields shown as a checkbox: the field's one option is its "yes" value. */
const CHECKBOXES = new Set(["noStd", "nonResident"]);

/** The site's SaaS input: soft grey fill, hairline border, white with a pink ring on focus. */
const TAX_CONTROL = cn(
  CONTROL,
  "h-11 border-black/10 px-3.5 py-2.5 focus-visible:ring-2 focus-visible:ring-[#F472D0]/25 focus-visible:ring-offset-0 focus:ring-offset-0",
);
/** Selects: tighter right side for the chevron and a slightly smaller font, so "FY 2026-27 (AY 2027-28)"
 *  fits a half-width column; if a column is narrower still it wraps rather than being cut to "…". */
const TAX_SELECT = "h-auto min-h-11 gap-1.5 pl-3.5 pr-2.5 text-left text-[13px] md:text-[13px] [&>span]:line-clamp-none [&>span]:whitespace-normal [&>span]:leading-snug";

/** The Income Tax Regime Planner's form: the app's fields plus the tax helpers around them. */
export default function TaxForm({
  toolId,
  fields,
  values,
  onChange,
  sample,
  disabled,
  errors,
}: {
  toolId: string;
  fields: Field[];
  values: FormValues;
  onChange: (v: FormValues) => void;
  sample?: FormValues;
  disabled?: boolean;
  errors: Record<string, string>;
}) {
  const [hraOpen, setHraOpen] = useState(false);
  const form = useMemo(() => readTaxForm(values as Record<string, unknown>), [values]);
  const hints = useMemo(() => taxCapHints(form.values), [form]);
  const std = useMemo(() => standardDeductionFor(form.values), [form]);
  const set = (key: string, v: string) => onChange({ ...values, [key]: v });

  const noteFor = (key: string) => {
    const h = hints[key as TaxFormKey];
    return (
      <>
        {key === "hra" && (
          <button
            type="button"
            onClick={() => setHraOpen(true)}
            disabled={disabled}
            className={cn("inline-flex items-center gap-1 rounded-md text-xs font-semibold text-pink-hover underline-offset-2 hover:underline disabled:opacity-50", FOCUS_RING)}
          >
            <Calculator className="h-3.5 w-3.5" aria-hidden /> Calculate HRA
          </button>
        )}
        {key === "salary" && std && (
          <p className="inline-flex rounded-md bg-teal/15 px-2 py-0.5 text-[11px] font-semibold text-ink dark:text-white">
            Auto-applied standard deduction: {inr(std.old)} (Old) / {inr(std.new)} (New)
          </p>
        )}
        {h && !errors[key] && <p className="text-xs font-medium text-amber-700 dark:text-amber-400">{h}</p>}
      </>
    );
  };

  return (
    <div>
      {/* No row gap: each field is three subgrid rows (label, box, help) so boxes side by side line up. */}
      <div className="grid grid-cols-1 gap-x-4 gap-y-0 sm:grid-cols-2">
        {fields.map((f) =>
          CHECKBOXES.has(f.key) ? (
            <div key={f.key} className={cn("flex items-start gap-2 pb-4", f.half ? "sm:col-span-1" : "sm:col-span-2")}>
              <Checkbox
                id={`${toolId}-${f.key}`}
                checked={!!values[f.key] && values[f.key] === f.options?.[0]}
                onCheckedChange={(on) => set(f.key, on === true ? f.options?.[0] ?? "yes" : "")}
                disabled={disabled}
                className="mt-0.5"
              />
              <div>
                <Label htmlFor={`${toolId}-${f.key}`} className="text-sm font-semibold">
                  {f.options?.[0] ?? f.label}
                </Label>
                {f.help && <p className="text-xs text-muted-foreground">{f.help}</p>}
              </div>
            </div>
          ) : (
            <FieldInput
              key={f.key}
              field={f}
              idPrefix={toolId}
              value={values[f.key]}
              onChange={(x) => onChange({ ...values, [f.key]: x })}
              error={errors[f.key]}
              note={noteFor(f.key)}
              variant="soft"
              subgrid
              controlClassName={cn(TAX_CONTROL, f.type === "select" && TAX_SELECT)}
            />
          ),
        )}
      </div>
      {sample && (
        <Button type="button" variant="ghost" size="sm" className="mt-3 gap-1.5" disabled={disabled} onClick={() => onChange({ ...values, ...sample })}>
          <Wand2 className="h-3.5 w-3.5" /> Fill in an example
        </Button>
      )}
      <p className="mt-2 text-[11px] text-muted-foreground">Paise are fine. Taxable income and tax are rounded to the nearest ₹10 (sections 288A and 288B).</p>
      <HraDialog open={hraOpen} onOpenChange={setHraOpen} onUse={(v) => set("hra", v)} />
    </div>
  );
}

/**
 * Free, instant result from the same engine the paid report uses: no API call, no credits.
 * Recalculates on every keystroke (deferred, so typing never waits on it).
 */
export function TaxLivePanel({ values, className }: { values: FormValues; className?: string }) {
  const deferred = useDeferredValue(values);
  const form = useMemo(() => readTaxForm(deferred as Record<string, unknown>), [deferred]);
  const c = useMemo(
    () => ((form.entered || explicitZeroIncome(form.values)) && !form.invalid.length ? compareRegimes(taxInputFromForm(form.values)) : null),
    [form],
  );
  const shell = cn("rounded-2xl border-2 border-ink bg-card p-4 shadow-block", className);

  if (!c) {
    return (
      <div className={shell} aria-live="polite">
        <p className="flex items-center gap-2 text-sm font-bold">
          <Sparkles className="h-4 w-4" aria-hidden /> Live tax preview · free
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {form.invalid.length ? "Fix the amounts marked in red to see your tax." : "Type your salary or other income. Both regimes are worked out as you type, at no cost."}
        </p>
      </div>
    );
  }
  const v = verdict(c);
  const tile = (r: Regime) => {
    const win = !v.same && c.recommended === r;
    return (
      <div className={cn("min-w-0 rounded-xl border-2 p-3", win ? "border-ink bg-sun/40" : "border-ink/20")}>
        <p className="flex items-center gap-1 text-xs font-semibold text-muted-foreground">
          {r === "old" ? "Old Regime" : "New Regime"} {win && <Check className="h-3.5 w-3.5 text-ink" aria-label="recommended" />}
        </p>
        <p className="font-display text-lg font-bold tabular-nums sm:text-xl">{inr(c[r].totalTax)}</p>
        <p className="text-[11px] text-muted-foreground">
          {c[r].effectiveRate}% effective · taxable {inr(c[r].taxableIncome)}
        </p>
      </div>
    );
  };
  return (
    <div className={shell} aria-live="polite">
      <p className="mb-2 flex items-center justify-between gap-2 text-xs font-semibold text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5" aria-hidden /> Live preview · free
        </span>
        <span>{c.fy.short}</span>
      </p>
      <div className={cn("rounded-xl px-3 py-2", v.same ? "bg-sand" : "bg-ink text-white dark:bg-white dark:text-ink")}>
        <p className="text-sm font-bold leading-snug">{v.headline}</p>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {tile("old")}
        {tile("new")}
      </div>
      <p className="mt-2 text-sm">
        Annual savings: <strong className="tabular-nums">{inr(c.savings)}</strong>
      </p>
    </div>
  );
}

/** What the 15-credit report adds on top of the free numbers, shown right above its button. */
export function TaxReportPitch({ credits }: { credits: number }) {
  const items = [
    { Icon: FileText, t: "PDF, Word and WhatsApp report with every line and slab" },
    { Icon: Target, t: "Break-even and a tax-saving plan for your numbers" },
    { Icon: MessageCircle, t: "Ready-to-sign regime letter for HR or payroll" },
    { Icon: Sparkles, t: "Reads your Form 16 or salary slip, if you add one" },
  ];
  return (
    <div className="rounded-xl bg-sand px-3 py-2.5">
      <p className="text-xs font-bold">The numbers above are free. The {credits}-credit report adds:</p>
      <ul className="mt-1.5 grid gap-1 text-xs sm:grid-cols-2">
        {items.map(({ Icon, t }) => (
          <li key={t} className="flex items-start gap-1.5">
            <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> {t}
          </li>
        ))}
      </ul>
    </div>
  );
}

const HRA_FIELDS = [
  { key: "basicDa", label: "Basic salary + DA for the year (₹)" },
  { key: "hraReceived", label: "HRA received for the year (₹)" },
  { key: "rentPaid", label: "Rent paid for the year (₹)" },
] as const;
type HraKey = (typeof HRA_FIELDS)[number]["key"];

/** Section 10(13A) exempt HRA: the least of three amounts, worked out as the person types. */
function HraDialog({ open, onOpenChange, onUse }: { open: boolean; onOpenChange: (o: boolean) => void; onUse: (v: string) => void }) {
  const [v, setV] = useState<Record<HraKey, string>>({ basicDa: "", hraReceived: "", rentPaid: "" });
  const [metro, setMetro] = useState(true);
  const errs = Object.fromEntries(HRA_FIELDS.map((f) => [f.key, amountError(v[f.key])])) as Record<HraKey, string | null>;
  const ok = HRA_FIELDS.every((f) => !errs[f.key]) && HRA_FIELDS.every((f) => (parseAmount(v[f.key]) ?? 0) > 0);
  const r = ok
    ? hraExemption({ basicDa: parseAmount(v.basicDa) ?? 0, hraReceived: parseAmount(v.hraReceived) ?? 0, rentPaid: parseAmount(v.rentPaid) ?? 0, metro })
    : null;
  const least = r ? Math.min(r.received, r.rentOver, r.share) : 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Calculate exempt HRA</DialogTitle>
          <DialogDescription>Section 10(13A). Use yearly figures (monthly × 12). Only rent you actually pay counts.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {HRA_FIELDS.map((f) => (
            <div key={f.key} className="space-y-1">
              <Label htmlFor={`hra-${f.key}`} className="text-sm font-semibold">
                {f.label}
              </Label>
              <Input
                id={`hra-${f.key}`}
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                value={v[f.key]}
                onChange={(e) => setV((x) => ({ ...x, [f.key]: e.target.value }))}
                onWheel={(e) => e.currentTarget.blur()}
                aria-invalid={!!errs[f.key]}
                className={cn(TAX_CONTROL, "[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none", errs[f.key] && "border-destructive")}
              />
              {errs[f.key] && <p className="text-xs font-medium text-destructive">{errs[f.key]}</p>}
            </div>
          ))}
          <div className="space-y-1">
            <p className="text-sm font-semibold">Where you live</p>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Where you live">
              {[
                { on: true, label: "Metro", sub: "50% of basic + DA" },
                { on: false, label: "Non-metro", sub: "40% of basic + DA" },
              ].map((o) => (
                <button
                  key={o.label}
                  type="button"
                  aria-pressed={metro === o.on}
                  onClick={() => setMetro(o.on)}
                  className={cn("rounded-lg border-2 px-3 py-2 text-left text-sm", metro === o.on ? "border-ink bg-sun/40 font-semibold" : "border-ink/20")}
                >
                  {o.label}
                  <span className="block text-[11px] font-normal text-muted-foreground">{o.sub}</span>
                </button>
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground">Metro means Delhi, Mumbai, Kolkata or Chennai. Check incometax.gov.in for the current list.</p>
          </div>
          {r && (
            <table className="w-full text-sm">
              <tbody>
                {[
                  ["HRA received", r.received],
                  ["Rent paid minus 10% of basic + DA", r.rentOver],
                  [`${metro ? "50%" : "40%"} of basic + DA`, r.share],
                ].map(([label, n]) => (
                  <tr key={label as string} className={cn(n === least && "font-semibold")}>
                    <td className="py-0.5">{label}</td>
                    <td className="py-0.5 text-right tabular-nums">{inr(n as number)}</td>
                  </tr>
                ))}
                <tr className="border-t">
                  <td className="pt-1.5 font-bold">Exempt HRA (the least)</td>
                  <td className="pt-1.5 text-right font-bold tabular-nums">{inr(r.exempt)}</td>
                </tr>
                <tr>
                  <td className="text-xs text-muted-foreground">Taxable HRA</td>
                  <td className="text-right text-xs tabular-nums text-muted-foreground">{inr(r.taxable)}</td>
                </tr>
              </tbody>
            </table>
          )}
        </div>
        <DialogFooter>
          <Button
            type="button"
            disabled={!r}
            onClick={() => {
              onUse(String(r!.exempt));
              onOpenChange(false);
            }}
          >
            {r ? `Use ${inr(r.exempt)}` : "Fill in all three"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
