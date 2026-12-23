import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Download, ImagePlus, Loader2, Mic, MicOff, Send, Sparkles, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Markdown } from "@/components/common/Markdown";
import { cn } from "@/lib/utils";
import { FieldInput, serializeValues } from "../shell/Fields";
import { OutputPanel } from "../shell/OutputPanel";
import { NeedsCredits, errorText, retryAfterOf } from "../lib/api";
import { downloadBlob, dataUrlToBlob } from "../lib/files";
import type { Field, FormValues } from "../types";
import type { FlagshipDef } from "./types";
import { runFlagship } from "./api";
import { cropToAspect } from "@/lib/cropToAspect";
import { BrandBoard } from "../output/brandBoard";
import { BrandMockups } from "../output/brandMockups";
import { LogoConcepts, type LogoState } from "../output/logoConcepts";
import { SectionRegen } from "../output/sectionRegen";
import { ScoreCard } from "../output/ScoreCard";
import { LINKEDIN_APP, linkedinWhatsApp } from "./linkedin";
import type { DeckContext } from "../pitchdeck/deck";
import { PITCH_DECK_APP, pitchDeckWhatsApp } from "../../../supabase/functions/_shared/pitchDeck";
import { LinkedInChecklist, LinkedInWorkbench } from "./LinkedInWorkbench";
import { LinkedInScore } from "./LinkedInScore";
import { JobPostMatch } from "./JobPostMatch";
import { buildEvidenceText, draftMatchOptions } from "./profileScore";
// TEMPORARY job-match diagnostics (logging only; switch: DEBUG_JOBMATCH in jobmatchDebug.ts).
import { jmEnabled, jmLog, jmRunId, logDraft, logInputs } from "../../../supabase/functions/_shared/linkedin/jobmatchDebug.ts";
import { markdownToBlocks } from "../output/markdown";
import { extractPalette, roledSwatches } from "../output/palette";
import { extractFonts, extractTagline } from "../output/typography";
import type { BrandContext, Handoff } from "../lib/handoff";

/** The brand's colours, fonts, tagline and (once picked) logo, for "Use in…" — see ../lib/handoff. */
function brandContextFrom(text: string, logos?: LogoState): BrandContext {
  const { title, blocks } = markdownToBlocks(text);
  const { palette } = extractPalette(blocks);
  const fonts = extractFonts(text);
  const selected = logos?.slots[logos.selected];
  return {
    name: title || "Your brand",
    tagline: extractTagline(text),
    colors: roledSwatches(palette).map(({ swatch }) => `${swatch.hex.toUpperCase()} (${swatch.name})`),
    fonts: fonts.heading || fonts.body ? fonts : undefined,
    logoUrl: selected?.status === "ready" ? selected.url : undefined,
  };
}

export const card = "rounded-2xl border-2 border-ink bg-card p-4 shadow-block sm:p-5";

export function emptyValues(fields: Field[]): FormValues {
  const v: FormValues = {};
  for (const f of fields) v[f.key] = f.type === "rows" ? (f.defaultRows ?? []).map((r) => ({ ...r })) : f.default ?? "";
  return v;
}

export const missingFields = (fields: Field[], v: FormValues) =>
  fields.filter((f) => f.required && !(typeof v[f.key] === "string" ? (v[f.key] as string).trim() : (v[f.key] as unknown[])?.length));

export const inputsOf = (fields: Field[], v: FormValues) => serializeValues(fields, v);

/** Money and number fields holding a value out of range or not a number, with the message to show under each. Blank is fine.
 *  Money and numbers can't be negative unless the field sets its own `min`; a field may also set `max`. */
export function moneyErrors(fields: Field[], v: FormValues): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of fields) {
    const raw = v[f.key];
    // A date that already happened (an accident) can't be after today (retest B067).
    if (f.type === "date" && f.notFuture && typeof raw === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim()) && raw.trim() > todayIso()) {
      out[f.key] = "Can't be a future date.";
      continue;
    }
    if ((f.type !== "money" && f.type !== "number") || typeof raw !== "string" || !raw.trim()) continue;
    const t = raw.replace(/[\s,₹]/g, "");
    const n = Number(t);
    const min = f.min ?? 0;
    if (!/^-?\d+(\.\d+)?$|^-?\.\d+$/.test(t) || !Number.isFinite(n)) out[f.key] = f.type === "money" ? "Enter a number, like 50000 or 50000.50." : "Enter a number.";
    else if (n < min) out[f.key] = min === 0 ? "Can't be negative." : `Must be at least ${min}.`;
    else if (f.max !== undefined && n > f.max) out[f.key] = `Must be ${f.max} or less.`;
  }
  return out;
}

/** Today as YYYY-MM-DD in India. */
const todayIso = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

/** Same check under the name the engines read it by. */
export const numberErrors = moneyErrors;

/** A grid of form fields, with "Fill in an example". */
export function FieldGrid({
  toolId,
  fields,
  values,
  onChange,
  sample,
  disabled,
  errors,
  onFillExample,
}: {
  toolId: string;
  fields: Field[];
  values: FormValues;
  onChange: (v: FormValues) => void;
  sample?: FormValues;
  disabled?: boolean;
  errors?: Record<string, string>;
  /** Also run by "Fill in an example", for inputs outside these fields (e.g. the analyse screen's paste box). */
  onFillExample?: () => void;
}) {
  if (!fields.length) return null;
  return (
    <div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {fields.map((f) => (
          <FieldInput key={f.key} field={f} idPrefix={toolId} value={values[f.key]} onChange={(x) => onChange({ ...values, [f.key]: x })} error={errors?.[f.key]} />
        ))}
      </div>
      {sample && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="mt-3 gap-1.5"
          disabled={disabled}
          onClick={() => {
            onChange({ ...values, ...sample });
            onFillExample?.();
          }}
        >
          <Wand2 className="h-3.5 w-3.5" /> Fill in an example
        </Button>
      )}
    </div>
  );
}

/** What the finished result contains. While it is being made, the items tick off one by one. */
export function YouGet({ items, working, title = "What you get" }: { items: string[]; working?: boolean; title?: string }) {
  const [done, setDone] = useState(0);
  useEffect(() => {
    if (!working) {
      setDone(0);
      return;
    }
    const t = setInterval(() => setDone((d) => Math.min(d + 1, items.length - 1)), 2600);
    return () => clearInterval(t);
  }, [working, items.length]);
  return (
    // While working the card turns sand, which stays light in dark mode too, so its text goes ink.
    <div className={cn(card, working && "bg-sand text-ink")} aria-live="polite">
      <p className="flex items-center gap-2 text-[15px] font-bold">
        {working ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
        {working ? "Writing your result — usually 20 to 60 seconds" : title}
      </p>
      <ul className="mt-3 space-y-1.5 text-sm">
        {items.map((s, i) => (
          <li key={s} className={cn("flex items-start gap-2", working && i > done && "text-zinc-600")}>
            {working && i === done ? (
              <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin" />
            ) : (
              <Check className={cn("mt-0.5 h-4 w-4 shrink-0", working && i > done ? "opacity-30" : "text-teal")} />
            )}
            {s}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Speech-to-text in the browser (no AI cost). Hidden where the browser cannot do it. */
export function VoiceButton({ onText, lang = "en-IN" }: { onText: (t: string) => void; lang?: string }) {
  const [on, setOn] = useState(false);
  const rec = useRef<{ stop: () => void } | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const SR = typeof window !== "undefined" ? ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition) : null;
  useEffect(() => () => rec.current?.stop(), []);
  if (!SR) return null;
  const toggle = () => {
    if (on) {
      rec.current?.stop();
      return;
    }
    const r = new SR();
    r.lang = lang;
    r.continuous = true;
    r.interimResults = false;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    r.onresult = (e: any) => {
      let t = "";
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) t += e.results[i][0].transcript;
      if (t.trim()) onText(t.trim());
    };
    r.onend = () => setOn(false);
    r.onerror = () => setOn(false);
    rec.current = r;
    r.start();
    setOn(true);
  };
  return (
    <Button type="button" size="icon" variant={on ? "default" : "outline"} className={cn("h-10 w-10 shrink-0", on && "animate-pulse")} onClick={toggle} aria-label={on ? "Stop speaking" : "Speak your answer"} aria-pressed={on}>
      {on ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
    </Button>
  );
}

interface Msg {
  role: "user" | "assistant";
  content: string;
}

/** Questions about the finished result, 2 credits each. */
function FollowUp({ toolId, result, placeholder = "e.g. Explain the second table in simple words" }: { toolId: string; result: string; placeholder?: string }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => setMsgs([]), [result]);
  const ask = async () => {
    const text = q.trim();
    if (!text || busy) return;
    const next: Msg[] = [...msgs, { role: "user", content: text }];
    setMsgs(next);
    setQ("");
    setBusy(true);
    try {
      const { output } = await runFlagship<string>(toolId, "ask", { result, messages: next.slice(-8) });
      setMsgs([...next, { role: "assistant", content: output }]);
    } catch (e) {
      setMsgs(msgs);
      setQ(text);
      if (!(e instanceof NeedsCredits)) toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={card}>
      <p className="text-[15px] font-bold">Ask about your result</p>
      <p className="mt-0.5 text-xs text-muted-foreground">Ask what anything means, or ask for one part to be rewritten — cheaper than a full revision, at 2 credits a question.</p>
      {msgs.length > 0 && (
        <div className="mt-3 space-y-2">
          {msgs.map((m, i) => (
            <div key={i} className={cn("rounded-xl px-3 py-2 text-sm", m.role === "user" ? "ml-8 bg-primary text-primary-foreground" : "mr-4 bg-muted/60")}>
              {m.role === "user" ? m.content : <Markdown className="text-sm prose-p:my-1">{m.content}</Markdown>}
            </div>
          ))}
        </div>
      )}
      <form
        className="mt-3 flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void ask();
        }}
      >
        <Textarea rows={1} value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} className="min-h-10 resize-none" aria-label="Your question" />
        <Button type="submit" size="icon" className="h-10 w-10 shrink-0" disabled={busy || !q.trim()} aria-label="Ask">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        </Button>
      </form>
    </div>
  );
}

/** The title and opening of a result, as a short note of what pictures made from it should show. */
export function resultSubject(md: string): string {
  const plain = md
    .replace(/```[\s\S]*?```/g, "")
    .replace(/^\s*\|.*$/gm, "")
    .replace(/[#*_`>]/g, "")
    .replace(/\n{2,}/g, "\n")
    .trim();
  return plain.slice(0, 600);
}

/** The shape a picture idea asks for: "wide banner" is 16:9, "story" 9:16, "portrait" / "book cover" 2:3, else none. */
export function aspectFromIdea(idea: string): string | undefined {
  const t = idea.toLowerCase();
  const written = t.match(/\b(1:1|2:3|3:2|3:4|4:3|4:5|5:4|9:16|16:9|21:9)\b/);
  if (written) return written[1];
  if (/\b(story|reel|vertical|9:16)\b/.test(t)) return "9:16";
  if (/\b(wide|banner|landscape|header|cover photo|16:9|youtube)\b/.test(t)) return "16:9";
  if (/\b(book cover|poster|portrait|4:5|2:3|tall)\b/.test(t)) return "3:4";
  if (/\b(square|1:1|instagram post|dp|profile)\b/.test(t)) return "1:1";
  return undefined;
}

/** AI pictures made from the result, 30 credits each. */
function Pictures({ toolId, label, ideas, result }: { toolId: string; label: string; ideas: string[]; result: string }) {
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [pics, setPics] = useState<string[]>([]);
  // When the picture service is busy, the server says how long to wait; Make stays off until then.
  const [waitUntil, setWaitUntil] = useState(0);
  const [failNote, setFailNote] = useState("");
  const [, tick] = useState(0);
  const waiting = waitUntil > Date.now();
  useEffect(() => {
    if (!waiting) return;
    const t = window.setTimeout(() => tick((n) => n + 1), Math.min(waitUntil - Date.now() + 50, 60_000));
    return () => window.clearTimeout(t);
  }, [waiting, waitUntil]);
  const make = async () => {
    if (!prompt.trim() || busy || waitUntil > Date.now()) return;
    setBusy(true);
    setFailNote("");
    try {
      // What the result is about goes with the idea, so "Wide top banner with the product" shows this product
      // (retest B063: it drew a serum bottle for a pillow brand), and the shape the idea asks for is sent too.
      const aspect = aspectFromIdea(prompt);
      const { output } = await runFlagship<string>(toolId, "image", { prompt, subject: resultSubject(result), aspect });
      const shaped = await cropToAspect(output, aspect);
      setPics((p) => [shaped, ...p]);
    } catch (e) {
      if (!(e instanceof NeedsCredits)) {
        toast.error(errorText(e));
        setFailNote(errorText(e));
        const after = retryAfterOf(e);
        if (after) setWaitUntil(Date.now() + after * 1000);
      }
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={card}>
      <p className="flex items-center gap-2 text-[15px] font-bold">
        <ImagePlus className="h-4 w-4" /> {label}
      </p>
      <p className="mt-0.5 text-xs text-muted-foreground">Optional. 30 credits a picture, charged only when it is made.</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {ideas.map((i) => (
          <button key={i} type="button" onClick={() => setPrompt(i)} className="rounded-full border-2 border-ink/30 px-3 py-1 text-xs font-semibold hover:border-ink hover:bg-sun hover:text-ink">
            {i}
          </button>
        ))}
      </div>
      <div className="mt-3 flex items-end gap-2">
        <Textarea rows={2} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Describe the picture" aria-label="Describe the picture" />
        <Button onClick={make} disabled={busy || waiting || !prompt.trim()} className="shrink-0 gap-1.5">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} Make
        </Button>
      </div>
      {failNote && (
        <p role="status" className="mt-2 text-xs font-medium text-foreground">
          {failNote}
          {waiting && ` You can try again at ${new Date(waitUntil).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}.`}
        </p>
      )}
      {pics.length > 0 && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          {pics.map((src, i) => (
            <div key={i} className="group relative overflow-hidden rounded-xl border-2 border-ink">
              <img src={src} alt={`Picture ${pics.length - i}`} className="aspect-square w-full object-cover" />
              <Button size="sm" variant="secondary" className="absolute bottom-2 right-2 h-7 gap-1" onClick={async () => downloadBlob(await dataUrlToBlob(src), `${toolId}-picture-${pics.length - i}.png`)}>
                <Download className="h-3.5 w-3.5" /> Save
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** The finished result with every action: save, share, revise, ask about it, add pictures. */
export function ResultView({
  toolId,
  def,
  text,
  title,
  fileName,
  onRefine,
  refining,
  onEdit,
  refineChips,
  resultId,
  logoState,
  onLogoStateChange,
  category,
  onSectionPatched,
  pdfSubtitle,
  handoffInput,
  sourceText,
  scoreSource,
  jobPosts,
  scoredPosts,
  onJobPostsChange,
  deck,
}: {
  toolId: string;
  def: FlagshipDef;
  text: string;
  title: string;
  fileName: string;
  onRefine?: (instruction: string) => void;
  refining?: boolean;
  onEdit?: (t: string) => void;
  /** Overrides def.refineChips (e.g. to drop a chip that doesn't apply to what was submitted). */
  refineChips?: string[];
  /** This result's own id (e.g. r.activeId) — scopes the 3 auto-generated logo concepts to this
   *  one result, so a different result (or a brand-new version) gets its own fresh set. Brand
   *  Identity Kit only; every other flagship app can leave these out. */
  resultId?: string | null;
  logoState?: LogoState;
  onLogoStateChange?: (id: string, state: LogoState) => void;
  /** The form's own category/role value, shown on the visiting-card mock-up. */
  category?: string;
  /** Saves a result whose text was just patched by a 2-credit section regeneration (see
   *  SectionRegen) back into the caller's saved copy — not just updated on screen like onEdit.
   *  Works on any flagship result; leave it out to simply not offer the control. */
  onSectionPatched?: (next: string) => void;
  /** The line under the PDF's title, when the app builds its own (see OutputPanel). */
  pdfSubtitle?: string;
  /** What the result was made from, sent with it by "Use in…" (see ../lib/handoff.ts). */
  handoffInput?: Handoff["input"];
  /** What the result was made from (the pasted profile or a file's text), for LinkedIn's Before | After view. */
  sourceText?: string;
  /** LinkedIn Profile Makeover: the exact text the report was scored from, when the app still has it (else the
   *  score card uses the report's own numbers; see AnalyseApp's scoreSource). */
  scoreSource?: string;
  /** LinkedIn Profile Makeover: the target job posts (up to 3), compared with the rewritten draft. */
  jobPosts?: string[];
  /** LinkedIn Profile Makeover: the job posts the report's score was worked out with, so "Check again" on the draft
   *  scores with exactly those and gives the report's own number (undefined: not known, use jobPosts). */
  scoredPosts?: string[];
  onJobPostsChange?: (posts: string[]) => void;
  /** Pitch Deck Builder: the Step 2 answers and chosen deck style, for the Slides tab, slide PDF and .pptx. */
  deck?: DeckContext;
}) {
  const isBrandKit = toolId === "brand-identity-studio";
  const brand = isBrandKit ? brandContextFrom(text, logoState) : undefined;
  // The tax planner's WhatsApp message is a short summary read from the report's calculated sections;
  // the LinkedIn makeover's is its score, best headline and top quick wins (the full report is far too long for a chat).
  const [waSummary, setWaSummary] = useState<string | undefined>();
  // The impact answers count as the person's own facts, as on the server.
  const impactAnswers = ["built", "scale", "result"].map((k) => handoffInput?.values?.[k] ?? "").filter(Boolean);
  const factsKey = impactAnswers.join("\n");
  const target = handoffInput?.values?.target ?? "";
  const postsKey = (jobPosts ?? []).join("\u0001");
  useEffect(() => {
    if (toolId === LINKEDIN_APP) return setWaSummary(linkedinWhatsApp(text, { originalText: scoreSource, jobPosts: jobPosts ?? [], facts: factsKey, target }) ?? undefined);
    // The pitch deck's is a digest (one-liner, key numbers, one line per slide, top investor questions), not the first 3,500 characters.
    if (toolId === PITCH_DECK_APP) return setWaSummary(pitchDeckWhatsApp(text) ?? undefined);
    if (toolId !== "income-tax-regime-planner") return setWaSummary(undefined);
    let live = true;
    void import("../../../supabase/functions/_shared/taxEngine").then((m) => live && setWaSummary(m.taxWhatsAppSummary(text) ?? undefined));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toolId, text, scoreSource, postsKey, factsKey, target]);
  const selectedLogo = logoState?.slots[logoState.selected];
  // The whole rewritten draft, for the job-post keyword match, from the one evidence function the score uses
  // (buildEvidenceText): the rewrite plus every original section it keeps (Projects, Education…), the numbers answers
  // and the target role. Suggested Additions never count. A rewrite never loses a match its original had unless it
  // deleted that text.
  const draftText = useMemo(
    () => (toolId === LINKEDIN_APP ? buildEvidenceText({ profileText: scoreSource ?? sourceText, facts: factsKey, target }, text, { jobPosts: jobPosts ?? [] }) : ""),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [toolId, text, scoreSource, sourceText, factsKey, target, postsKey],
  );
  // The original's side of "Original → Rewritten draft": the same evidence as the score's original.
  const baselineText = useMemo(() => {
    const original = scoreSource ?? sourceText ?? "";
    return toolId === LINKEDIN_APP && original.trim() ? buildEvidenceText({ profileText: original, facts: factsKey, target }) : undefined;
  }, [toolId, scoreSource, sourceText, factsKey, target]);
  // Honest: a draft keyword counts only with evidence in their profile, their numbers or their target role (as in the
  // score), and never one of its suggested skills.
  const draftMatch = useMemo(
    () => (toolId === LINKEDIN_APP ? draftMatchOptions(text, scoreSource ?? sourceText, factsKey, target) : undefined),
    [toolId, text, sourceText, scoreSource, factsKey, target],
  );
  const selectedLogoUrl = selectedLogo?.status === "ready" ? selectedLogo.url : undefined;
  // TEMPORARY job-match diagnostics: the exact inputs the Job match card (JobPostMatch) and the score card use.
  useEffect(() => {
    if (toolId !== LINKEDIN_APP || !jmEnabled()) return;
    jmRunId("result page");
    const t = Date.now();
    const where = "browser (result page: Job match card + score card)";
    const inputs = { posts: jobPosts ?? [], originalText: scoreSource ?? sourceText ?? "", baselineText: baselineText ?? "", facts: impactAnswers, target };
    logInputs(where, inputs);
    logDraft(where, { ...inputs, md: text, scoredPosts });
    jmLog("STAGE timing", { ranIn: where, allStagesMs: Date.now() - t });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toolId, text, scoreSource, sourceText, postsKey, factsKey, target]);

  return (
    <div className="space-y-4">
      {toolId === LINKEDIN_APP ? <LinkedInScore text={text} originalText={scoreSource} jobPosts={jobPosts ?? []} scoredPosts={scoredPosts} facts={impactAnswers.join("\n")} target={target} /> : <ScoreCard toolId={toolId} text={text} />}
      {toolId === LINKEDIN_APP && onJobPostsChange && (
        <JobPostMatch
          resultOnly
          // The boxes for the posts live in step 4 of the form: this only shows the match, and takes the person there.
          onEditPosts={() => window.dispatchEvent(new CustomEvent("ez:open-step", { detail: { toolId, step: "s4" } }))}
          className="bg-card"
          posts={jobPosts ?? []}
          onChange={onJobPostsChange}
          profileText={draftText}
          matchOptions={draftMatch}
          profileLabel="Rewritten draft"
          baselineText={baselineText}
        />
      )}
      {toolId === LINKEDIN_APP && <LinkedInWorkbench text={text} sourceText={sourceText} verifySource={scoreSource ? [scoreSource, ...impactAnswers].join("\n") : undefined} />}
      {def.note && <p className="rounded-xl border-2 border-ink/20 bg-sand px-3 py-2 text-xs text-zinc-800">{def.note}</p>}
      <BrandBoard text={text} fallbackName={title} />
      {isBrandKit && resultId && onLogoStateChange && (
        <>
          <LogoConcepts toolId={toolId} resultId={resultId} text={text} state={logoState} onStateChange={onLogoStateChange} />
          <BrandMockups text={text} category={category} fallbackName={title} logoUrl={selectedLogoUrl} />
        </>
      )}
      {onSectionPatched && <SectionRegen toolId={toolId} text={text} onPatched={onSectionPatched} />}
      <OutputPanel
        toolId={toolId}
        text={text}
        title={title}
        fileName={fileName}
        onRefine={onRefine}
        refining={refining}
        refineChips={refineChips ?? def.refineChips ?? ["Make it shorter", "Add more detail", "Translate to Hindi", "Make it more formal"]}
        sendTo={def.related}
        editable={!!onEdit}
        onEdit={onEdit}
        brand={brand}
        logoUrls={logoState?.slots.filter((s) => s.status === "ready" && s.url).map((s) => s.url as string)}
        whatsappText={waSummary}
        pdfSubtitle={pdfSubtitle}
        handoffInput={handoffInput}
        deck={deck}
        plainHeader={toolId === LINKEDIN_APP}
        flowing={toolId === LINKEDIN_APP}
      />
      {toolId === LINKEDIN_APP && <LinkedInChecklist text={text} resultId={resultId} sourceText={sourceText} />}
      <FollowUp toolId={toolId} result={text} placeholder={toolId === LINKEDIN_APP ? "e.g. Make headline #2 punchier for Series B fintech roles" : undefined} />
      {def.pictures && <Pictures toolId={toolId} label={def.pictures.label} ideas={def.pictures.ideas} result={text} />}
    </div>
  );
}
