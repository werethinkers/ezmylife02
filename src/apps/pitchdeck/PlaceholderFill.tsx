import { useEffect, useId, useMemo, useState, type FormEvent } from "react";
import { Check, ChevronDown, PencilLine } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { cleanValue, fillPlaceholders, findPlaceholders, inputKind } from "./placeholders";

/**
 * "Fill 3 missing details: Free". Lists every [bracketed blank] left in the deck as a labelled field. Applying changes the
 * deck's text in place, so Text, Slides, PDF, PowerPoint and WhatsApp all update at once, with no AI call and no credits.
 */
export function PlaceholderFill({ text, onApply, className }: { text: string; onApply: (next: string) => void; className?: string }) {
  const found = useMemo(() => findPlaceholders(text), [text]);
  const [open, setOpen] = useState(true);
  const [values, setValues] = useState<Record<string, string>>({});
  const gid = useId();

  // A blank that is no longer in the deck (filled, or the deck was edited) drops its draft answer.
  useEffect(() => {
    setValues((v) => Object.fromEntries(Object.entries(v).filter(([k]) => found.some((f) => f.key === k))));
  }, [found]);

  if (!found.length) return null;
  const ready = found.filter((f) => cleanValue(values[f.key] ?? "")).length;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    onApply(fillPlaceholders(text, values));
    toast.success(`Filled ${ready} ${ready === 1 ? "detail" : "details"} in your deck. No credits used.`);
    setValues({});
  };

  return (
    <section aria-label="Missing details" className={cn("rounded-2xl border-2 border-ink bg-sun text-ink shadow-block-sm", className)}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={`${gid}-panel`}
        className="flex min-h-[52px] w-full items-center gap-3 rounded-2xl px-4 py-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
      >
        <PencilLine className="h-5 w-5 shrink-0" aria-hidden />
        <span className="min-w-0 flex-1 text-[15px] font-bold">
          Fill {found.length} missing {found.length === 1 ? "detail" : "details"}
          <span className="ml-2 inline-flex items-center rounded-full border-2 border-ink bg-lime px-2 py-0.5 align-middle text-[11px] font-extrabold uppercase tracking-wide">Free</span>
        </span>
        <ChevronDown className={cn("h-5 w-5 shrink-0 transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      {open && (
        <form id={`${gid}-panel`} noValidate onSubmit={submit} className="space-y-3 border-t-2 border-ink/20 px-4 pb-4 pt-3">
          <p className="text-[13px]">Your deck has blanks in [square brackets]. Type the real value for any of them. It updates your slides, PDF, PowerPoint and WhatsApp text instantly, and costs 0 credits.</p>
          <ul className="space-y-3">
            {found.map((f, i) => {
              const kind = inputKind(f.token);
              const id = `${gid}-f${i}`;
              return (
                <li key={f.key}>
                  <label htmlFor={id} className="block text-[12px] font-semibold uppercase tracking-wide text-ink/70">
                    {f.where}
                    {f.count > 1 && <span className="ml-1.5 normal-case tracking-normal">· used {f.count} times</span>}
                  </label>
                  <p className="mb-1 text-[13px] leading-snug">{f.context}</p>
                  <input
                    id={id}
                    // A website blank takes "khetimitra.in" as well as a full address, so it stays a text box (with a URL keyboard).
                    type={kind.type === "url" ? "text" : kind.type}
                    inputMode={kind.inputMode}
                    autoComplete="off"
                    maxLength={200}
                    value={values[f.key] ?? ""}
                    onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                    placeholder={f.token}
                    aria-label={`${f.token} (${f.where})`}
                    className="h-11 w-full rounded-lg border-2 border-ink bg-white px-3 text-[15px] text-ink placeholder:text-ink/45 focus:outline-none focus:ring-2 focus:ring-ink"
                  />
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={!ready} className="min-h-[44px] gap-1.5 border-2 border-ink bg-ink text-white hover:bg-ink/90">
              <Check className="h-4 w-4" aria-hidden /> {ready ? `Apply ${ready} to my deck` : "Apply to my deck"}
            </Button>
            <span className="text-[12px] text-ink/70">Blanks you leave empty stay as they are.</span>
          </div>
        </form>
      )}
    </section>
  );
}
