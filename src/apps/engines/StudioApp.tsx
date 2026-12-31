import { useEffect, useRef, useState } from "react";
import { Camera, Check, Download, Loader2, RotateCcw, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useToolsCatalog } from "@/hooks/useToolsCatalog";
import { cn } from "@/lib/utils";
import { NeedsCredits, errorText } from "../lib/api";
import { dataUrlToBlob, downloadBlob, imageToDataUrl } from "../lib/files";
import { takeHandoff } from "../lib/handoff";
import { prefillFrom } from "../lib/handoffPrefill";
import { HandoffBanner } from "../shell/HandoffBanner";
import { FieldInput } from "../shell/Fields";
import type { Field, FormValues } from "../types";
import type { StudioDef } from "../flagship/types";
import { runFlagship } from "../flagship/api";
import { emptyValues, inputsOf, missingFields } from "../flagship/parts";
import { cropToAspect } from "@/lib/cropToAspect";
import { CONTROL, HINT, LABEL, WhatYouGet } from "../flagship/studioUi";
import { AppShell } from "../shell/AppShell";
import { EDIT_COL, MAIN_CTA, PREVIEW_COL, PreviewFrame, SPLIT } from "../shell/Workspace";

const CARD = "panel-surface rounded-2xl p-4";

interface Shot {
  key: string;
  label: string;
  status: "waiting" | "making" | "done" | "failed";
  url?: string;
}

/** One photo in, several finished pictures out, charged per picture that is made. */
export default function StudioApp({ toolId, def }: { toolId: string; def: StudioDef }) {
  const { data: catalog = [] } = useToolsCatalog();
  const appName = catalog.find((t) => t.id === toolId)?.name ?? "Result";
  const appCategory = catalog.find((t) => t.id === toolId)?.category;
  const [photo, setPhoto] = useState<string | null>(null);
  const [values, setValues] = useState<FormValues>(() => emptyValues(def.fields));
  const [picked, setPicked] = useState<string[]>(def.variants.slice(0, Math.min(3, def.variants.length)).map((v) => v.key));
  const [shots, setShots] = useState<Shot[]>([]);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Brand context sent from another app ("Use in…", e.g. Brand Identity Kit) — matched onto
  // whichever of this tool's own fields look like a brand-name / colours field, by label, so it
  // works for any studio tool that has them (not hardcoded to Packaging Design Studio).
  // Any other result (e.g. LinkedIn Profile Makeover → AI Headshot Studio) fills the matching fields and
  // pre-picks the looks that suit it (../lib/handoffPrefill.ts), with a note saying where it came from.
  const [handoff, setHandoff] = useState<{ fromName: string; stillNeeded?: string } | null>(null);
  useEffect(() => {
    const h = takeHandoff(toolId);
    if (!h) return;
    if (!h.brand) {
      const p = prefillFrom(h, toolId, def.fields);
      const looks = (p.variants ?? []).filter((k) => def.variants.some((v) => v.key === k));
      if (!Object.keys(p.values).length && !looks.length) return;
      setValues((v) => ({ ...v, ...p.values }));
      if (looks.length) setPicked(looks);
      setHandoff({ fromName: h.fromName, stillNeeded: p.stillNeeded });
      return;
    }
    const brandField = def.fields.find((f) => /\bbrand\b/i.test(f.label) && f.type !== "select");
    const colourField = def.fields.find((f) => /colou?rs?\b/i.test(f.label));
    setValues((v) => ({
      ...v,
      ...(brandField ? { [brandField.key]: h.brand!.name } : {}),
      ...(colourField && h.brand!.colors.length ? { [colourField.key]: h.brand!.colors.join(", ") } : {}),
    }));
    if (h.brand.logoUrl) setPhoto(h.brand.logoUrl);
    toast.success(`Brought in your brand from ${h.fromName}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toolId]);

  const addPhoto = async (f?: File) => {
    if (!f) return;
    if (!f.type.startsWith("image/")) return toast.error("Choose a photo (JPG, PNG, WebP or HEIC converted to JPG).");
    try {
      setPhoto(await imageToDataUrl(f, 1536, 0.88));
    } catch (e) {
      toast.error(errorText(e));
    }
  };

  const toggle = (k: string) => setPicked((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]));

  const make = async () => {
    if (def.photo.required && !photo) return toast.error(`Add ${def.photo.label.toLowerCase()} first.`);
    const miss = missingFields(def.fields, values);
    if (miss.length) return toast.error(`Please fill: ${miss.map((f) => f.label).join(", ")}`);
    if (!picked.length) return toast.error("Pick at least one picture to make.");
    const list: Shot[] = def.variants.filter((v) => picked.includes(v.key)).map((v) => ({ key: v.key, label: v.label, status: "waiting" }));
    setShots(list);
    setBusy(true);
    requestAnimationFrame(() => document.getElementById(`${toolId}-output`)?.scrollIntoView({ behavior: "smooth", block: "start" }));
    const inputs = inputsOf(def.fields, values);
    // One at a time: each picture is its own charge, and a stop (no credits) leaves the rest untouched.
    // Busy is released in finally, so nothing unexpected can leave the Make button stuck (batch 5, F099).
    try {
      for (const s of list) {
        setShots((x) => x.map((y) => (y.key === s.key ? { ...y, status: "making" } : y)));
        try {
          const { output, aspect } = await runFlagship<string>(toolId, "variant", { variant: s.key, inputs, images: photo ? [photo] : [] });
          // The server names the shape the option asks for (book cover portrait, wide banner); the picture is trimmed
          // to it when it comes back in another shape (retest B049).
          const url = await cropToAspect(output, aspect);
          setShots((x) => x.map((y) => (y.key === s.key ? { ...y, status: "done", url } : y)));
        } catch (e) {
          setShots((x) => x.map((y) => (y.key === s.key ? { ...y, status: "failed" } : y)));
          if (e instanceof NeedsCredits) break;
          toast.error(`${s.label}: ${errorText(e)}`);
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const saveAll = async () => {
    for (const s of shots.filter((x) => x.url)) downloadBlob(await dataUrlToBlob(s.url as string), `${toolId}-${s.key}.png`);
  };

  const showPreview = !shots.length;

  return (
    <AppShell toolId={toolId} intro={def.intro} related={def.related}>
      <div className={SPLIT} data-busy={busy || undefined}>
        <div className={EDIT_COL} data-pane="edit">
          {handoff && <HandoffBanner fromName={handoff.fromName} stillNeeded={handoff.stillNeeded} onDismiss={() => setHandoff(null)} />}
          <div className={CARD}>
            <p className={cn("mb-3", LABEL)}>{def.photo.label}</p>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { void addPhoto(e.target.files?.[0]); e.target.value = ""; }} />
            {photo ? (
              <div className="relative overflow-hidden rounded-xl border border-black/10 dark:border-white/15">
                <img src={photo} alt="Your photo" className="max-h-72 w-full bg-[#F3F4F6] object-contain dark:bg-[#1F1F24]" />
                <Button size="icon" variant="secondary" className="absolute right-2 top-2 h-8 w-8" onClick={() => setPhoto(null)} aria-label="Remove photo">
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="flex w-full flex-col items-center gap-1 rounded-xl border border-dashed border-black/20 bg-[#F3F4F6] px-4 py-8 text-sm font-semibold text-[#111111] hover:border-[#111111] dark:border-white/20 dark:bg-[#1F1F24] dark:text-white"
              >
                <Camera className="h-6 w-6" /> Add a photo
                <span className={cn("font-normal", HINT)}>{def.photo.hint}</span>
              </button>
            )}
            {def.fields.length > 0 && (
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-end">
                {def.fields.map((f) => (
                  <div key={f.key} className={cn(f.half ? "sm:col-span-1" : "sm:col-span-2")}>
                    <FieldInput
                      field={{ ...f, half: false }}
                      idPrefix={toolId}
                      value={values[f.key]}
                      onChange={(x) => setValues({ ...values, [f.key]: x })}
                      controlClassName={CONTROL}
                      labelClassName={LABEL}
                      hintClassName={HINT}
                    />
                  </div>
                ))}
                {def.sample && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="gap-1.5 text-[#111111] hover:bg-black/5 dark:text-white dark:hover:bg-white/10 sm:col-span-2 sm:w-fit"
                    disabled={busy}
                    onClick={() => setValues({ ...values, ...def.sample })}
                  >
                    <Sparkles className="h-3.5 w-3.5" /> Fill in an example
                  </Button>
                )}
              </div>
            )}
          </div>
          <div className={CARD}>
            <p className={cn("mb-3", LABEL)}>Pick the pictures to make</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {def.variants.map((v) => {
                const on = picked.includes(v.key);
                return (
                  <button
                    key={v.key}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(v.key)}
                    className={cn(
                      "flex items-start gap-2 rounded-xl border p-2.5 text-left text-sm transition-colors",
                      on ? "border-black/30 bg-limePill/35 dark:border-limePill/60 dark:bg-limePill/10" : "border-black/10 hover:border-black/40 dark:border-white/15 dark:hover:border-white/50",
                    )}
                  >
                    <span
                      className={cn(
                        "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                        on ? "border-[#111111] bg-[#111111] text-white dark:border-white dark:bg-white dark:text-[#111111]" : "border-black/30 dark:border-white/30",
                      )}
                    >
                      {on && <Check className="h-3 w-3" />}
                    </span>
                    <span>
                      <span className="block font-semibold text-[#111111] dark:text-white">{v.label}</span>
                      <span className={HINT}>{v.hint}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            <button type="button" className={cn("mt-4", MAIN_CTA)} onClick={make} disabled={busy || !picked.length}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              Make {picked.length} picture{picked.length === 1 ? "" : "s"} · {picked.length * def.credits} credits
            </button>
            <p className={cn("mt-2", HINT)}>{def.credits} credits a picture, charged only for pictures that come out. Your photo is not stored.</p>
          </div>
        </div>
        <div id={`${toolId}-output`} data-pane="preview" className={PREVIEW_COL}>
          {showPreview ? (
            <PreviewFrame>
              <WhatYouGet items={def.youGet} working={false} sample={false} />
            </PreviewFrame>
          ) : (
            <div className="panel-surface rounded-3xl p-4 sm:p-5" data-output-ready={shots.some((s) => s.url) || undefined}>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.07] pb-3 dark:border-white/10">
                <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden /> Your pictures
                </p>
                <div className="flex gap-1.5" data-export="">
                  {shots.some((s) => s.url) && (
                    <Button size="sm" variant="outline" className="h-8 gap-1.5" onClick={saveAll}>
                      <Download className="h-3.5 w-3.5" /> Save all
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" className="h-8 gap-1.5" onClick={() => setShots([])} disabled={busy}>
                    <RotateCcw className="h-3.5 w-3.5" /> Clear
                  </Button>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" data-export="">
                {shots.map((s) => (
                  <figure key={s.key} className="overflow-hidden rounded-xl border border-black/10 bg-[#F3F4F6] dark:border-white/15 dark:bg-[#1F1F24]">
                    <div className="flex aspect-square items-center justify-center">
                      {s.url ? (
                        <img src={s.url} alt={s.label} className="h-full w-full object-contain" />
                      ) : s.status === "failed" ? (
                        <p className={cn("p-4 text-center", HINT)}>Not made. You were not charged.</p>
                      ) : (
                        <Loader2 className={cn("h-6 w-6", s.status === "making" ? "animate-spin" : "opacity-30")} />
                      )}
                    </div>
                    <figcaption className="flex items-center justify-between gap-2 border-t border-black/10 bg-white px-3 py-2 text-sm font-semibold text-[#111111] dark:border-white/15 dark:bg-[#16161A] dark:text-white">
                      {s.label}
                      {s.url && (
                        <Button size="sm" variant="ghost" className="h-7 gap-1" onClick={async () => downloadBlob(await dataUrlToBlob(s.url as string), `${toolId}-${s.key}.png`)}>
                          <Download className="h-3.5 w-3.5" /> Save
                        </Button>
                      )}
                    </figcaption>
                  </figure>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
