import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { FileAudio, FileText, Image as ImageIcon, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { useToolsCatalog } from "@/hooks/useToolsCatalog";
import { cn } from "@/lib/utils";
import { AppShell } from "../shell/AppShell";
import { EDIT_COL, EXAMPLE_BTN, FormHead, FormSection, MAIN_CTA, PREVIEW_COL, SPLIT, TEXT_BTN } from "../shell/Workspace";
import { StepProgress, onEnterKey, showField, useSteps } from "../shell/steps";
import { anyFilled, fieldsSummary, summaryLine as joinSummary } from "../shell/stepLogic";
import { HistoryList } from "../shell/HistoryList";
import { NeedsCredits, errorText, failureText } from "../lib/api";
import { RunFailed } from "../shell/RunFailed";
import { acceptedFormats, imageToDataUrl, openPdf, pdfPageImage, pdfPageText, slug } from "../lib/files";
import type { FormValues } from "../types";
import type { AnalyseDef } from "../flagship/types";
import { runFlagship } from "../flagship/api";
import { FieldGrid, ResultView, YouGet, emptyValues, inputsOf, missingFields, moneyErrors } from "../flagship/parts";
import { OutputChoice } from "../output/OutputChoice";
import { FORMAT_TEXT, formatsFor, useOutputChoice } from "../output/choice";
import { FieldInput } from "../shell/Fields";
import { BeforeYouStart, ExampleCard, FormatCards, PillRadios, ResultSummary, Step, WhatYouGet } from "../flagship/LinkedInIntake";
import { dropExampleAnswers, formatStep, goalStep, numbersStep, postsStep, profileStep, readiness, scoreIsStale, type StepKey } from "../flagship/intakeSteps";
import { useResults } from "../flagship/useResults";
import { LINKEDIN_APP, linkedinPdfSubtitle, linkedinTitle } from "../flagship/linkedin";
import type { HistoryItem } from "../shell/HistoryList";
import { AddFilesButton, FileChip, UploadErrors } from "../shell/FileUpload";
import { HandoffBanner } from "../shell/HandoffBanner";
import { takeHandoff, type Handoff } from "../lib/handoff";
import { prefillFrom } from "../lib/handoffPrefill";
import { JobPostMatch } from "../flagship/JobPostMatch";
import { JobPostImport, ProfileUrlImport } from "../flagship/LinkedInImport";
import type { ImportedJob, ProfileImport } from "@/lib/mindcase";
import { keywordMatch } from "../flagship/keywordMatch";
import { evidenceText, partsFromText, scoreProfile } from "../flagship/profileScore";
import { profileDetail, profileInputProblem } from "../flagship/linkedinSections";
import { exampleTitle, sameInputRun } from "../flagship/recentRuns";
import { finalizeDeterministic, readShownScores } from "../../../supabase/functions/_shared/linkedin/finalize.ts";
// TEMPORARY job-match diagnostics (logging only; switch: DEBUG_JOBMATCH in jobmatchDebug.ts).
import { jmLog, jmRunStart, logRaw } from "../../../supabase/functions/_shared/linkedin/jobmatchDebug.ts";

interface Item {
  name: string;
  kind: "text" | "image" | "audio";
  /** Text, or a data: URL for images and audio. */
  data: string;
  note?: string;
}

const TaxForm = lazy(() => import("../flagship/TaxForm"));
const TaxLivePanel = lazy(() => import("../flagship/TaxForm").then((m) => ({ default: m.TaxLivePanel })));
const TaxReportPitch = lazy(() => import("../flagship/TaxForm").then((m) => ({ default: m.TaxReportPitch })));
const TAX_APP = "income-tax-regime-planner";

const TEXT_BUDGET = 110_000; // characters of document text sent (~28k tokens)
const MAX_PICS = 8;
const MAX_AUDIO_MB = 10;
const SCANNED_PAGES = 6; // scanned PDFs: pages read as pictures
/** Saved with each result under this key: the pasted text (so reopening it from Recent refills the
 *  paste box) and the names of any files, which are never stored, so the person can be told to add them again. */
const SAVED_INPUT = "__input";
const SAVED_PASTE_LIMIT = 20_000;
const EMPTY_POSTS = ["", "", ""];
/** Apps whose form offers "Import from LinkedIn URL" and "Import job posts" (mindcase-proxy). */
const JOB_HUNT_APP = "job-hunt-command-centre";
interface SavedInput {
  pasted?: string;
  files?: string[];
  /** LinkedIn Profile Makeover: the target job posts compared with the profile. */
  jobPosts?: string[];
  /** The pasted text is everything the result was made from (no files, nothing cut off), so it can be scored again. */
  complete?: boolean;
  /** Made from "Fill in an example" (the example profile, unchanged): tagged as such in Recent. */
  example?: boolean;
}

const readAsDataUrl = (f: File) =>
  new Promise<string>((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result));
    fr.onerror = () => rej(new Error(`Could not read ${f.name}.`));
    fr.readAsDataURL(f);
  });

/** Upload documents, photos, a recording or pasted text, and get a deep report. */
export default function AnalyseApp({ toolId, def }: { toolId: string; def: AnalyseDef }) {
  const { data: catalog = [] } = useToolsCatalog();
  const appName = catalog.find((t) => t.id === toolId)?.name ?? "Report";
  const r = useResults(toolId);
  const [values, setValues] = useState<FormValues>(() => emptyValues(def.fields));
  const [items, setItems] = useState<Item[]>([]);
  const [pasted, setPasted] = useState("");
  const [reading, setReading] = useState<{ name: string; pct: number } | null>(null);
  const [busy, setBusy] = useState<"final" | "refine" | null>(null);
  // Why the last run made nothing, in the result area (batch 6, F115: Mutual Fund Comparator fell back to the empty preview).
  const [failNote, setFailNote] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const kinds = def.upload.kinds;
  // "Loaded from …" note while the form holds what another app sent ("Use in…").
  const [handoff, setHandoff] = useState<{ fromName: string; stillNeeded?: string } | null>(null);

  // The result on screen is kept in the address (?result=<id>), so Back from an app it was sent to
  // ("Use in…"), a reload or a shared tab reopens it instead of an empty form.
  const [params, setParams] = useSearchParams();
  const setResultParam = (id: string | null) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        if (id) next.set("result", id);
        else next.delete("result");
        return next;
      },
      { replace: true, preventScrollReset: true },
    );

  const accept = [
    kinds.includes("pdf") ? ".pdf,application/pdf,.txt,.md,.csv,text/plain,text/csv" : "",
    kinds.includes("photo") ? "image/*" : "",
    kinds.includes("audio") ? "audio/*" : "",
  ]
    .filter(Boolean)
    .join(",");

  // Why the last files could not be added, shown under the upload box (cleared on the next add).
  const [uploadErrors, setUploadErrors] = useState<string[]>([]);
  // LinkedIn Profile Makeover: up to 3 target job posts, kept with the result.
  const [jobPosts, setJobPosts] = useState<string[]>(EMPTY_POSTS);
  // LinkedIn Profile Makeover: the exact profile text and job posts a result made in this visit was scored from.
  const [madeFrom, setMadeFrom] = useState<{ id: string; text: string; jobPosts: string[] } | null>(null);
  // "Fill in an example" filled the form. Its target and real numbers are someone else's: they go the moment the
  // person adds their own profile (see forgetExample), so they never reach a real report.
  const [exampleLoaded, setExampleLoaded] = useState(false);
  // The paste box was left or pasted into: from then on a text that is not a profile is pointed out under it.
  const [pasteTouched, setPasteTouched] = useState(false);
  // "Very little detail" warning, and whether the person chose to continue anyway (asked again if the profile changes).
  const [thinWarn, setThinWarn] = useState(false);
  const [thinOk, setThinOk] = useState(false);
  // The paste box was filled by "Import from LinkedIn URL" (shows "Imported from LinkedIn ✓" while it has text).
  const [importedProfile, setImportedProfile] = useState(false);
  const formats = acceptedFormats(kinds);
  // LinkedIn Profile Makeover's page: its own look for the steps, with a readiness rail beside them.
  const LI = toolId === LINKEDIN_APP;
  // "Continue" or a submit found a required step missing: it opens and shows what is needed.
  const [flagged, setFlagged] = useState(false);
  // With a finished report open, the form folds into a summary bar (the report comes first); this brings it back.
  const [editInputs, setEditInputs] = useState(false);
  const [outputChoice] = useOutputChoice(toolId);

  /** The person is adding their own profile while the example is loaded: the example's target role and real numbers
   *  (any still as the example set them) are cleared. */
  const forgetExample = () => {
    if (!exampleLoaded) return;
    setExampleLoaded(false);
    setValues((v) => dropExampleAnswers(v, def.sample, ["target", ...(def.optionalBlock?.keys ?? [])]));
  };
  const editPasted = (text: string) => {
    setPasted(text);
    if (text !== def.upload.sample) forgetExample();
    if (!text.trim()) setImportedProfile(false);
  };
  /** "Import from LinkedIn URL": the makeover's paste box becomes the profile; Job Hunt adds it under the job posts
   *  (its box holds both) and fills an empty Cities field from the profile's city. */
  const profileImported = ({ text, profile }: ProfileImport) => {
    if (LI) {
      forgetExample();
      setPasted(text);
      setPasteTouched(true);
    } else {
      const block = `My LinkedIn profile\n${text}`;
      setPasted((p) => (p.includes(text) ? p : [p.trim(), block].filter(Boolean).join("\n\n---\n\n")));
      if (profile.city && def.fields.some((f) => f.key === "city")) setValues((v) => (typeof v.city === "string" && v.city.trim() ? v : { ...v, city: profile.city }));
    }
    setImportedProfile(true);
  };
  /** "Import job posts": the makeover fills its empty job post boxes; Job Hunt adds each post to its paste box, one per section. */
  const jobsImported = (jobs: ImportedJob[]) => {
    if (LI) {
      setJobPosts((posts) => {
        const next = Array.from({ length: EMPTY_POSTS.length }, (_, i) => posts[i] ?? "");
        for (const j of jobs) {
          const slot = next.findIndex((x) => !x.trim());
          if (slot < 0) break;
          next[slot] = j.text;
        }
        return next;
      });
    } else {
      setPasted((p) => [p.trim(), ...jobs.map((j) => j.text).filter((t) => !p.includes(t))].filter(Boolean).join("\n\n---\n\n"));
    }
  };

  const addFiles = async (files: FileList | null) => {
    if (!files) return;
    if (files.length) forgetExample();
    const errors: string[] = [];
    setUploadErrors([]);
    for (const f of Array.from(files)) {
      const isPdf = f.type === "application/pdf" || /\.pdf$/i.test(f.name);
      const isText = /\.(txt|md|csv)$/i.test(f.name) || f.type.startsWith("text/");
      try {
        if (f.type.startsWith("image/") && kinds.includes("photo")) {
          if (items.filter((i) => i.kind === "image").length >= MAX_PICS) {
            errors.push(`${f.name} wasn't added: up to ${MAX_PICS} photos at a time. Remove one to add another.`);
            continue;
          }
          setItems((x) => [...x, { name: f.name, kind: "image", data: "" }]);
          try {
            const url = await imageToDataUrl(f, 1600, 0.82);
            setItems((x) => x.map((i) => (i.name === f.name && !i.data ? { ...i, data: url } : i)));
          } catch {
            setItems((x) => x.filter((i) => !(i.name === f.name && !i.data)));
            errors.push(`We couldn't open ${f.name}. Try saving it again as a PNG or JPG.`);
          }
        } else if (f.type.startsWith("audio/") && kinds.includes("audio")) {
          if (f.size > MAX_AUDIO_MB * 1024 * 1024) {
            errors.push(`${f.name} is over ${MAX_AUDIO_MB} MB. Trim the recording, or paste a transcript instead.`);
            continue;
          }
          const url = await readAsDataUrl(f);
          setItems((x) => [...x.filter((i) => i.kind !== "audio"), { name: f.name, kind: "audio", data: url }]);
        } else if (isPdf && kinds.includes("pdf")) {
          setReading({ name: f.name, pct: 0 });
          let doc: Awaited<ReturnType<typeof openPdf>>;
          let total = 0;
          let text = "";
          try {
            doc = await openPdf(f);
            total = Math.min(doc.numPages, 300);
            for (let p = 1; p <= total; p++) {
              text += `\n--- Page ${p} ---\n${await pdfPageText(doc, p)}`;
              setReading({ name: f.name, pct: Math.round((p / total) * 100) });
            }
          } catch {
            // pdf.js says "Invalid PDF structure" or asks for a password: neither means anything to the person.
            errors.push(
              `We couldn't read ${f.name}—it may be damaged or password-protected. Try re-exporting it as PDF${kinds.includes("text") ? " or pasting your text directly" : ""}.`,
            );
            continue;
          }
          if (text.replace(/--- Page \d+ ---/g, "").trim().length < 40 * total) {
            // Little or no selectable text: a scan. Read the first pages as pictures instead.
            const pics: Item[] = [];
            for (let p = 1; p <= Math.min(total, SCANNED_PAGES); p++) pics.push({ name: `${f.name} p${p}`, kind: "image", data: await pdfPageImage(doc, p, 1500) });
            setItems((x) => [...x, ...pics]);
            if (total > SCANNED_PAGES) toast.info(`${f.name} is a scan, so its first ${SCANNED_PAGES} pages are read as pictures.`);
          } else {
            setItems((x) => [...x, { name: f.name, kind: "text", data: text, note: `${total} ${total === 1 ? "page" : "pages"}` }]);
          }
        } else if (isText && (kinds.includes("pdf") || kinds.includes("text"))) {
          const data = await f.text();
          if (!data.trim()) {
            errors.push(`${f.name} is empty. Upload a file containing ${toolId === LINKEDIN_APP ? "your profile text" : "some text"}.`);
            continue;
          }
          setItems((x) => [...x, { name: f.name, kind: "text", data }]);
        } else {
          errors.push(`${f.name} isn't supported here. Please upload ${formats}.`);
        }
      } catch (e) {
        errors.push(`We couldn't add ${f.name}: ${errorText(e)}`);
      } finally {
        setReading(null);
      }
    }
    setUploadErrors(errors);
  };

  const textItems = items.filter((i) => i.kind === "text");
  // The profile as text (pasted, or read from PDFs / .txt files): what the keyword match and the checker read.
  const profileSourceText = [pasted.trim(), ...textItems.map((i) => i.data)].filter(Boolean).join("\n\n");
  // LinkedIn Profile Makeover: what a job keyword is checked against (profile, numbers answers, target role), the same
  // evidence as the server's prompt lists and the report's Original %.
  const liEvidence = LI
    ? evidenceText(
        profileSourceText,
        ["built", "scale", "result"].map((k) => (typeof values[k] === "string" ? (values[k] as string) : "")).filter((x) => x.trim()).join("\n"),
        typeof values.target === "string" ? values.target : "",
      )
    : profileSourceText;
  // LinkedIn Profile Makeover: text that can't be a profile (too short, a recipe, random text) is never "added" and
  // never sent. Photos or a recording may be the profile, so with any of those the text isn't judged here.
  const hasMedia = items.some((i) => i.kind !== "text");
  const profileProblem = LI && profileSourceText.trim() && !hasMedia ? (profileInputProblem(profileSourceText)?.message ?? null) : null;
  useEffect(() => {
    setThinWarn(false);
    setThinOk(false);
  }, [profileSourceText]);
  const context = () => {
    const parts = [...textItems.map((i) => `### ${i.name}\n${i.data}`), pasted.trim() ? `### Pasted text\n${pasted.trim()}` : ""].filter(Boolean);
    if (!parts.length) return undefined;
    const per = Math.floor(TEXT_BUDGET / parts.length);
    return parts.map((p) => p.slice(0, per)).join("\n\n");
  };
  const totalText = textItems.reduce((n, i) => n + i.data.length, 0) + pasted.length;
  const hasInput = items.some((i) => i.data) || pasted.trim().length > 0;

  const isTax = toolId === TAX_APP;
  // Optional fields with their own block before the button (e.g. LinkedIn's impact questions); the rest stay in the main grid.
  const blockKeys = new Set(def.optionalBlock?.keys ?? []);
  const mainFields = def.fields.filter((f) => !blockKeys.has(f.key));
  const blockFields = def.fields.filter((f) => blockKeys.has(f.key));
  const badAmounts = moneyErrors(def.fields, values);
  const hasBadAmounts = Object.keys(badAmounts).length > 0;

  /** LinkedIn Profile Makeover: what the profile checker found in the text being sent (for the quick wins). No score:
   *  the server works the score out itself, with the same checker as "Check again", and writes it into the report. No
   *  keyword list either: the server sends the model one list of job-post keywords they can claim and one they can't
   *  (jobPostKeywordFacts), from the same evidence as the score. Nothing is sent without text. */
  const linkedinChecker = (): Record<string, string> => {
    if (toolId !== LINKEDIN_APP || !profileSourceText.trim()) return {};
    const target = typeof values.target === "string" ? values.target : "";
    const s = scoreProfile(partsFromText(profileSourceText), keywordMatch(jobPosts, liEvidence), { target });
    return { "Profile checker findings": s.areas.map((x) => `${x.label}: ${x.notes.join("; ")}`).join(" | ") };
  };

  const run = async (instruction?: string, thinConfirmed = false) => {
    if (hasBadAmounts) {
      goToMissing();
      return toast.error("Fix the amounts marked in red first.");
    }
    // Everything missing in one message ("Please add: Your LinkedIn profile, Goal"), not one at a time.
    const miss = [...(def.upload.required && !hasInput ? [def.upload.label] : []), ...missingFields(def.fields, values).map((f) => f.label)];
    if (miss.length) {
      goToMissing();
      return toast.error(`Please add: ${miss.join(", ")}`);
    }
    // LinkedIn Profile Makeover: not a profile → nothing is sent (and nothing charged); the reason shows under the paste box.
    if (LI && !instruction && profileProblem) {
      setFlagged(true);
      setPasteTouched(true);
      steps.reveal(0);
      return;
    }
    // LinkedIn Profile Makeover: a profile with no About and no experience gets a warning before any credits are spent.
    if (toolId === LINKEDIN_APP && !instruction && !thinOk && !thinConfirmed && profileSourceText.trim() && profileDetail(profileSourceText).thin) {
      setThinWarn(true);
      return;
    }
    setThinWarn(false);
    setFailNote("");
    setBusy(instruction ? "refine" : "final");
    try {
      // The tax planner also sends the engine's own reading of the form; the server cross-checks it.
      const taxInput = isTax ? await import("../../../supabase/functions/_shared/taxEngine").then((m) => m.taxInputFromForm(m.readTaxForm(values as Record<string, unknown>).values)) : undefined;
      // Every generation is its own logged run (only while DEBUG_JOBMATCH is on); the server logs under the same runId.
      const jmId = toolId === LINKEDIN_APP ? jmRunStart(`browser generation${instruction ? " (revision)" : ""}`) : undefined;
      const jmT0 = Date.now();
      const { output: reply } = await runFlagship<string>(toolId, "final", {
        inputs: { ...inputsOf(def.fields, values), ...linkedinChecker() },
        ...(taxInput ? { tax_input: taxInput } : {}),
        context: context(),
        // The exact text and job posts the app scores with, so the server's report score equals "Check again".
        ...(toolId === LINKEDIN_APP ? { linkedin: { profile_text: profileSourceText, job_posts: jobPosts.filter((p) => p.trim()) } } : {}),
        images: items.filter((i) => i.kind === "image" && i.data).map((i) => i.data),
        audio: items.find((i) => i.kind === "audio")?.data,
        ...(instruction ? { previous: r.output, instruction } : {}),
        ...(jmId ? { debug_run_id: jmId } : {}),
      });
      if (toolId === LINKEDIN_APP) logRaw("STAGE generation-raw", "browser (the server's finished report as received, before the browser re-runs the checks; the model's own raw text is logged on the server)", reply, { serverRoundTripMs: Date.now() - jmT0 });
      const jmT1 = Date.now();
      // LinkedIn Profile Makeover: the same checks the server runs after the model answers, run here too on the same
      // inputs (no invented experience, skills verified, the checker's score). Running them twice changes nothing,
      // and this way they hold even while an older version of the server function is live.
      const output =
        toolId === LINKEDIN_APP && profileSourceText.trim()
          ? finalizeDeterministic(reply, {
              profileText: profileSourceText,
              impactAnswers: ["built", "scale", "result"].map((k) => (typeof values[k] === "string" ? (values[k] as string) : "")),
              jobPosts: jobPosts.filter((p) => p.trim()),
              today: new Date().toISOString().slice(0, 10),
              target: typeof values.target === "string" ? values.target : "",
            }).md
          : reply;
      if (toolId === LINKEDIN_APP) jmLog("STAGE timing", { ranIn: "browser", serverRoundTripMs: jmT1 - jmT0, browserChecksMs: Date.now() - jmT1, browserChecksChangedText: output !== reply });
      const fallbackTitle = (items[0]?.name ?? (Object.values(values).find((v) => typeof v === "string" && v.trim()) as string | undefined) ?? appName).replace(/\.[a-z0-9]+$/i, "");
      const isExample = LI && !items.length && !!def.upload.sample && pasted.trim() === def.upload.sample.trim();
      // LinkedIn makeovers are named after the person and goal ("Neha Kulkarni — Get hired"), not just the goal.
      const title = exampleTitle((toolId === LINKEDIN_APP && linkedinTitle(output, pasted.trim() || textItems[0]?.data, values)) || fallbackTitle, isExample);
      const saved: SavedInput = {
        ...(pasted.trim() ? { pasted: pasted.trim().slice(0, SAVED_PASTE_LIMIT) } : {}),
        ...(items.length ? { files: [...new Set(items.map((i) => i.name.replace(/ p\d+$/, "")))] } : {}),
        ...(jobPosts.some((p) => p.trim()) ? { jobPosts: jobPosts.map((p) => p.slice(0, 8000)) } : {}),
        ...(!textItems.length && pasted.trim().length <= SAVED_PASTE_LIMIT ? { complete: true } : {}),
        ...(isExample ? { example: true } : {}),
      };
      const savedInputs = { ...values, [SAVED_INPUT]: saved };
      // The same inputs as a saved result: this run replaces it (and moves to the top) rather than adding a duplicate.
      const id = (instruction && r.activeId) || (LI ? sameInputRun(r.history, savedInputs) : undefined) || r.newId();
      r.save(title, output, savedInputs, id);
      setMadeFrom({ id, text: profileSourceText, jobPosts: jobPosts.filter((p) => p.trim()) });
      setResultParam(id);
    } catch (e) {
      if (!(e instanceof NeedsCredits)) {
        toast.error(errorText(e));
        setFailNote(failureText(e));
      }
    } finally {
      setBusy(null);
    }
  };

  /** Reopens a Recent result with everything it was made from: the form, the pasted text, and a note
   *  to add any files again (files are never stored). */
  /** The exact text the open result was scored from on the server, when the app still has it: the text of a result
   *  made in this visit, or a saved result's pasted text when that was all of it. Otherwise "Check again" falls back
   *  to the numbers written in the report, rather than re-scoring different text. */
  const scoreSource = (): string | undefined => {
    if (madeFrom && madeFrom.id === r.activeId) return madeFrom.text;
    return savedInputOf(r.activeId)?.complete ? savedInputOf(r.activeId)?.pasted : undefined;
  };
  const savedInputOf = (id: string | null): SavedInput | undefined =>
    (r.history.find((h) => h.id === id)?.inputs as Record<string, unknown> | undefined)?.[SAVED_INPUT] as SavedInput | undefined;
  /** The job posts the open result's score was worked out with (undefined: not known). */
  const scoredPosts = (): string[] | undefined => {
    if (madeFrom && madeFrom.id === r.activeId) return madeFrom.jobPosts;
    const saved = savedInputOf(r.activeId);
    return saved ? (saved.jobPosts ?? []).filter((p) => p.trim()) : undefined;
  };
  /** The profile text the open result was made from, as the form would hold it again (undefined: no result open). */
  const activeMadeFrom = (): string | undefined => {
    if (!r.activeId) return undefined;
    if (madeFrom && madeFrom.id === r.activeId) return madeFrom.text;
    const saved = savedInputOf(r.activeId);
    return saved ? (saved.pasted ?? "") : undefined;
  };

  const runRef = useRef(run);
  runRef.current = run;

  const openSaved = (h: HistoryItem, quiet = false) => {
    r.open(h);
    if (!quiet) setResultParam(h.id);
    const { [SAVED_INPUT]: raw, ...inputs } = (h.inputs ?? {}) as Record<string, unknown>;
    const saved = raw as SavedInput | undefined;
    setValues({ ...emptyValues(def.fields), ...(inputs as FormValues) });
    setPasted(saved?.pasted ?? "");
    setExampleLoaded(false);
    setPasteTouched(false);
    setImportedProfile(false);
    setJobPosts(saved?.jobPosts ?? EMPTY_POSTS);
    setItems([]);
    setFlagged(false);
    steps.resume();
    if (saved?.files?.length && !quiet) toast.info(`To make a new version, add ${saved.files.join(", ")} again. Files are not stored.`);
  };

  // Reopen the result named in the address once the saved results have loaded (they can arrive after the first render).
  const restoreId = useRef(params.get("result"));
  useEffect(() => {
    const id = restoreId.current;
    const h = id ? r.history.find((x) => x.id === id) : undefined;
    if (!h) return;
    restoreId.current = null;
    openSaved(h, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r.history]);

  // Another app's result sent here ("Use in…"): fill this form from it (see ../lib/handoffPrefill.ts).
  useEffect(() => {
    const h = takeHandoff(toolId);
    if (!h) return;
    const p = prefillFrom(h, toolId, def.fields);
    if (Object.keys(p.values).length) setValues((v) => ({ ...v, ...p.values }));
    if (p.text) {
      if (kinds.includes("text")) setPasted(p.text);
      else setItems((x) => [...x, { name: `From ${h.fromName}`, kind: "text", data: p.text! }]);
    }
    setHandoff({ fromName: h.fromName, stillNeeded: p.stillNeeded });
    steps.resume();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toolId]);

  /** What the result on screen was made from, sent along with it to another app ("Use in…"). */
  const handoffInput = (): Handoff["input"] => {
    const saved = r.history.find((h) => h.id === r.activeId)?.inputs as (Record<string, unknown> & { [SAVED_INPUT]?: SavedInput }) | undefined;
    const source = saved ?? values;
    const vals: Record<string, string> = {};
    for (const f of def.fields) if (typeof source[f.key] === "string" && (source[f.key] as string).trim()) vals[f.key] = source[f.key] as string;
    const text = saved?.[SAVED_INPUT]?.pasted ?? (pasted.trim() || textItems.map((i) => i.data).join("\n\n").slice(0, 20_000));
    return { values: vals, text: text || undefined };
  };

  const clearAll = () => {
    setItems([]);
    setPasted("");
    setValues(emptyValues(def.fields));
    r.reset();
    setHandoff(null);
    setUploadErrors([]);
    setJobPosts(EMPTY_POSTS);
    setResultParam(null);
    steps.reset();
    setFlagged(false);
    setEditInputs(false);
    setExampleLoaded(false);
    setPasteTouched(false);
    setImportedProfile(false);
  };

  /** "Fill in an example": the goal, target and real numbers, and an example text in the paste box; every step is unlocked. */
  const fillExample = () => {
    if (def.sample) setValues((v) => ({ ...v, ...def.sample }));
    if (def.upload.sample && kinds.includes("text")) {
      setPasted(def.upload.sample);
      setImportedProfile(false);
    }
    if (LI) setExampleLoaded(!!def.sample);
    setFlagged(false);
    steps.unlockAll();
  };
  // The result's "Edit job posts" button asks for step 4 (where the posts are typed) to open and come into view.
  useEffect(() => {
    if (!LI) return;
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ toolId?: string; step?: StepKey }>).detail;
      if (d?.toolId !== toolId || !d.step) return;
      const step = d.step;
      setEditInputs(true);
      revealRef.current(Number(step.slice(1)) - 1);
      requestAnimationFrame(() => document.getElementById(`${toolId}-${step}`)?.scrollIntoView({ block: "start", behavior: "smooth" }));
    };
    window.addEventListener("ez:open-step", on);
    return () => window.removeEventListener("ez:open-step", on);
  }, [LI, toolId]);
  const fillRef = useRef(fillExample);
  fillRef.current = fillExample;
  // The "Use this example in the form" button further down the page asks for the same thing.
  useEffect(() => {
    if (!LI) return;
    const on = (e: Event) => {
      if ((e as CustomEvent<{ toolId?: string }>).detail?.toolId !== toolId) return;
      setEditInputs(true);
      fillRef.current();
      document.getElementById(`${toolId}-form`)?.scrollIntoView({ block: "start", behavior: "smooth" });
    };
    window.addEventListener("ez:fill-example", on);
    return () => window.removeEventListener("ez:fill-example", on);
  }, [LI, toolId]);

  const Icon = (k: Item["kind"]) => (k === "image" ? ImageIcon : k === "audio" ? FileAudio : FileText);

  // ───── pieces of the form shared by the classic layout and the LinkedIn Profile Makeover's stepped one ─────
  const hasProfile = hasInput && !profileProblem;
  const hasGoal = missingFields(def.fields, values).length === 0;
  const goal = typeof values.goal === "string" ? values.goal : "";
  const targetField = def.fields.find((f) => f.key === "target");
  const goalField = def.fields.find((f) => f.key === "goal");

  // ───── the steps: LinkedIn's five, or the files, the details, any extra block, and the format ─────
  const missingNow = missingFields(def.fields, values);
  const fieldStep = (id: string, fields: typeof def.fields) => ({
    id: `${toolId}-${id}`,
    ok: !fields.some((f) => missingNow.includes(f) || badAmounts[f.key]),
    filled: anyFilled(fields, values),
  });
  const offersFormats = formatsFor(toolId).length > 1;
  const steps = useSteps(
    LI
      ? [
          { id: `${toolId}-s1`, ok: hasProfile, filled: hasInput },
          { id: `${toolId}-s2`, ok: hasGoal, filled: anyFilled(mainFields, values) },
          { id: `${toolId}-s3`, ok: true, filled: anyFilled(blockFields, values) },
          { id: `${toolId}-s4`, ok: true, filled: jobPosts.some((p) => p.trim()) },
          { id: `${toolId}-s5`, ok: true, filled: false },
        ]
      : [
          { id: `${toolId}-files`, ok: !reading && (!def.upload.required || hasInput), filled: hasInput },
          ...(mainFields.length ? [fieldStep("details", mainFields)] : []),
          ...(blockFields.length ? [fieldStep("block", blockFields)] : []),
          ...(offersFormats ? [{ id: `${toolId}-format`, ok: true, filled: false }] : []),
        ],
  );
  const revealRef = useRef(steps.reveal);
  revealRef.current = steps.reveal;
  const stepFields = [[], ...(mainFields.length ? [mainFields] : []), ...(blockFields.length ? [blockFields] : [])];
  const fieldErrors: Record<string, string> = { ...(flagged ? Object.fromEntries(missingNow.map((f) => [f.key, "This is needed."])) : {}), ...badAmounts };
  /** Opens the first step (or looks only at step `only`) that still needs something, and says what. False: nothing does. */
  const goToMissing = (only?: number): boolean => {
    const inputMissing = (only ?? 0) === 0 && ((def.upload.required && !hasInput) || !!profileProblem);
    const i = inputMissing ? 0 : stepFields.findIndex((fields, k) => (only === undefined || only === k) && fields.some((f) => missingNow.includes(f) || badAmounts[f.key]));
    if (i < 0) return false;
    setFlagged(true);
    steps.reveal(i);
    const bad = inputMissing ? undefined : stepFields[i].find((f) => missingNow.includes(f) || badAmounts[f.key]);
    if (bad) showField(`${toolId}-${bad.key.replace(/\W+/g, "-")}`);
    else if (kinds.includes("text")) showField(`${toolId}-paste`);
    return true;
  };
  const advance = (i: number) => {
    if (i === 0 && reading) return;
    if (i === 0) setPasteTouched(true);
    if (goToMissing(i)) return;
    setFlagged(false);
    steps.next(i);
  };
  const enterKey = onEnterKey(() => !busy && steps.open >= 0 && steps.open < steps.count - 1 && advance(steps.open));
  const filesControls = kinds.some((k) => k !== "text") && (
    <>
      <input ref={fileRef} type="file" multiple accept={accept} className="hidden" onChange={(e) => { void addFiles(e.target.files); e.target.value = ""; }} />
      <AddFilesButton
        onClick={() => fileRef.current?.click()}
        hint={`${[kinds.includes("pdf") && "PDF or text", kinds.includes("photo") && "photos", kinds.includes("audio") && `a recording up to ${MAX_AUDIO_MB} MB`].filter(Boolean).join(", ")} · read in your browser`}
        onDropFiles={LI ? (f) => void addFiles(f) : undefined}
      />
      <UploadErrors messages={uploadErrors} onDismiss={() => setUploadErrors([])} />
    </>
  );
  const readingEl = reading && (
    <div className="mt-3 space-y-1">
      <p className="truncate text-xs">Reading {reading.name}…</p>
      <Progress value={reading.pct} className="h-1.5" />
    </div>
  );
  const chipsEl =
    items.length > 0 &&
    (LI ? (
      <ul className="mt-4 flex flex-wrap gap-3">
        {items.map((it, i) => (
          <li key={`${it.name}-${i}`} className="inline-flex max-w-full items-center gap-2 rounded-full bg-[#C6EA5F] py-1 pl-4 pr-1 text-[16px] font-bold text-[#111111]">
            {it.kind === "image" && it.data && <img src={it.data} alt="" className="h-7 w-7 rounded object-cover" />}
            <span className="min-w-0 truncate" title={it.name}>
              {it.name}
            </span>
            {!it.data ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-label="Reading" /> : it.note && <span className="shrink-0 font-medium text-[#2B2B2F]">{it.note}</span>}
            <button
              type="button"
              onClick={() => setItems((x) => x.filter((_, j) => j !== i))}
              aria-label={`Remove ${it.name}`}
              className="min-h-11 shrink-0 rounded-full border border-[#111111]/40 bg-white/60 px-4 text-[15px] font-semibold text-[#111111] hover:bg-white focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#F472D0]"
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
    ) : (
      <ul className="mt-3 space-y-1.5">
        {items.map((it, i) => {
          const I = Icon(it.kind);
          return (
            <FileChip
              key={`${it.name}-${i}`}
              name={it.name}
              icon={it.kind === "image" && it.data ? <img src={it.data} alt="" className="h-7 w-7 rounded object-cover" /> : <I className="h-4 w-4" aria-hidden />}
              note={it.note}
              loading={!it.data}
              onRemove={() => setItems((x) => x.filter((_, j) => j !== i))}
            />
          );
        })}
      </ul>
    ));
  const profileMissing = LI && flagged && !hasInput;
  const profileBad = LI && !!profileProblem && (pasteTouched || flagged);
  const pasteEl = kinds.includes("text") && (
    <div className={cn(LI ? "space-y-2" : "mt-3 space-y-1.5")}>
      <label htmlFor={`${toolId}-paste`} className={cn("font-semibold", LI ? "block text-[17px]" : "text-sm")}>
        {LI ? "Paste your profile text" : kinds.length > 1 ? "Or paste text" : "Paste the text"}
      </label>
      <Textarea
        id={`${toolId}-paste`}
        rows={LI ? 7 : 5}
        value={pasted}
        onChange={(e) => editPasted(e.target.value)}
        onPaste={() => setPasteTouched(true)}
        onBlur={() => setPasteTouched(true)}
        placeholder="Paste here…"
        aria-required={def.upload.required && !items.length ? true : undefined}
        aria-invalid={profileMissing || profileBad ? true : undefined}
        aria-describedby={profileBad ? `${toolId}-paste-problem` : undefined}
        className={cn(LI && "min-h-[170px] rounded-[14px] border-2 border-black/20 bg-white text-[17px] leading-relaxed dark:border-[#3A3A42] dark:bg-[#0E0E11]", (profileMissing || profileBad) && "border-[#FF8A5B] dark:border-[#FF8A5B]")}
      />
      {profileMissing && (
        <p role="alert" className="text-[17px] font-semibold text-[#B4350E] dark:text-[#FF9B7A]">
          Add your profile first: upload a file or paste the text.
        </p>
      )}
      {profileBad && (
        <p id={`${toolId}-paste-problem`} role="alert" className="text-[17px] font-semibold text-[#B4350E] dark:text-[#FF9B7A]">
          {profileProblem}
        </p>
      )}
    </div>
  );
  const urlImport = (LI || toolId === JOB_HUNT_APP) && kinds.includes("text");
  const profileImportEl = urlImport && (
    <ProfileUrlImport idPrefix={toolId} look={LI ? "soft" : "block"} imported={importedProfile && !!pasted.trim()} disabled={!!busy} onImported={profileImported} />
  );
  const longDocEl = totalText > TEXT_BUDGET && <p className="mt-2 rounded-lg border-2 border-ink bg-sun px-2 py-1 text-xs font-semibold text-ink">Long documents: about the first {Math.round(TEXT_BUDGET / 1000)}k characters are read.</p>;
  const thinWarnEl = thinWarn && (
    <div role="alert" className="mt-5 rounded-xl border-2 border-[#92400E] bg-[#FEF3C7] p-3 text-sm text-[#78350F]">
      <p className="font-bold">Your profile has very little detail.</p>
      <p className="mt-1">
        We found no About section and no work experience. The makeover only rewrites what you give it, so it won't write any experience for you
        and the result will be short. Paste your full profile (or your LinkedIn PDF) for a much better makeover.
      </p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            setThinWarn(false);
            // Step 1 may be closed: open it first, then go to the paste box once it is showing.
            steps.reveal(0);
            showField(`${toolId}-paste`);
          }}
        >
          Add more detail
        </Button>
        <Button
          type="button"
          size="sm"
          // Only a real (if short) profile can go ahead: text that isn't one never gets here, and never runs.
          disabled={!!busy || !!profileProblem}
          onClick={() => {
            setThinOk(true);
            setThinWarn(false);
            // Run with the choice already made (state updates land after this click).
            void runRef.current?.(undefined, true);
          }}
        >
          Continue anyway · {def.credits} credits
        </Button>
      </div>
    </div>
  );
  const resultEl = (
    <ResultView
      toolId={toolId}
      def={def}
      text={r.output}
      title={appName}
      fileName={`${def.fileName}-${slug(r.history.find((h) => h.id === r.activeId)?.title ?? appName)}`}
      onRefine={(i) => void run(i)}
      refining={busy === "refine"}
      onEdit={r.edit}
      handoffInput={handoffInput()}
      sourceText={LI ? handoffInput()?.text : undefined}
      scoreSource={LI ? scoreSource() : undefined}
      jobPosts={jobPosts}
      scoredPosts={LI ? scoredPosts() : undefined}
      onJobPostsChange={LI ? setJobPosts : undefined}
      resultId={r.activeId}
      pdfSubtitle={LI ? linkedinPdfSubtitle(r.history.find((h) => h.id === r.activeId)?.inputs ?? values) : undefined}
    />
  );
  const history = (
    <HistoryList
      limit={LI ? 3 : undefined}
      // Several runs for one person look alike: the target role and the exact time tell them apart.
      detail={LI ? (h) => ((h.inputs as Record<string, unknown> | undefined)?.target as string | undefined)?.trim() || undefined : undefined}
      items={r.history}
      activeId={r.activeId}
      onOpen={(h) => openSaved(h)}
      onDelete={(id) => {
        r.remove(id);
        if (id === r.activeId) setResultParam(null);
      }}
    />
  );

  // What the job posts match, for the line under step 4 (the boxes work out the same thing again for their own display):
  // read from the same evidence as the report's Original % (profile, numbers answers, target role).
  const postsMatch = useMemo(() => (LI && profileSourceText.trim() && jobPosts.some((p) => p.trim()) ? keywordMatch(jobPosts, liEvidence) : null), [LI, jobPosts, profileSourceText, liEvidence]);
  const fileNames = [...new Set(items.filter((i) => i.data).map((i) => i.name.replace(/ p\d+$/, "")))];
  const info = {
    s1: profileStep(fileNames, pasted.trim().length, profileProblem),
    s2: goalStep(goal, typeof values.target === "string" ? values.target : ""),
    s3: numbersStep(def.optionalBlock?.keys.map((k) => (typeof values[k] === "string" ? (values[k] as string) : "")) ?? []),
    s4: postsStep(jobPosts, postsMatch && !postsMatch.tooFew ? postsMatch.percent : null),
    s5: formatStep(FORMAT_TEXT[outputChoice].label),
  };
  const ready = readiness(hasProfile, hasGoal);
  // A finished report is on screen: the form folds away (the report is what they came for), unless they ask for it.
  const showResult = LI && !!r.output && busy !== "final";
  useEffect(() => setEditInputs(false), [r.activeId]);
  const shownScores = useMemo(() => (LI && r.output ? readShownScores(r.output) : null), [LI, r.output]);
  const scoreNow = shownScores?.before ? { now: shownScores.before.total, after: shownScores.after?.total } : undefined;
  // The profile text was changed for a new run: the open result's "66 now → 77 after" no longer belongs beside it.
  const scoreStale = LI && !!scoreNow && scoreIsStale(profileSourceText, activeMadeFrom());
  const summaryTitle = r.history.find((h) => h.id === r.activeId)?.title ?? appName;
  const summaryLine = [
    goal.trim(),
    typeof values.target === "string" ? values.target.trim() : "",
    info.s3.done ? `${info.s3.chip.replace(" added", "")} numbers` : "",
    info.s4.done ? `${info.s4.chip.replace(" added", "")} job post${jobPosts.filter((p) => p.trim()).length === 1 ? "" : "s"}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const submitLinkedIn = () => {
    if (!ready.ready) {
      // Show what is missing right here: its step opens and comes into view, the rows turn coral.
      goToMissing();
      return;
    }
    setFlagged(false);
    void run();
  };

  return (
    <AppShell toolId={toolId} intro={def.intro} steps={def.steps} related={def.related} syncState={r.store.syncState} wide makeoverHero={LI}>
      {LI ? (
        <>
          {showResult && <ResultSummary title={summaryTitle} line={summaryLine || "Made from the inputs you gave"} open={editInputs} onToggle={() => setEditInputs((e) => !e)} controls={`${toolId}-inputs`} />}
          <div id={`${toolId}-inputs`} hidden={showResult && !editInputs} className={showResult && !editInputs ? "hidden" : cn("flex flex-wrap items-start gap-8", showResult && "mt-4")}>
            <div className="min-w-0 flex-[999_1_560px] space-y-4">
              {handoff && <HandoffBanner fromName={handoff.fromName} stillNeeded={handoff.stillNeeded} onDismiss={() => setHandoff(null)} />}
              <form
                id={`${toolId}-form`}
                className="space-y-4"
                noValidate
                onKeyDown={enterKey}
                onSubmit={(e) => {
                  e.preventDefault();
                  submitLinkedIn();
                }}
              >
                {!showResult && <ExampleCard onFill={fillExample} disabled={!!busy} />}
                <StepProgress steps={steps} />

                <Step id={`${toolId}-s1`} step={steps.at(0)} onContinue={() => advance(0)} title="Your LinkedIn profile" info={info.s1}>
                  <p className="mb-4 text-[17px] text-black/75 dark:text-[#D4D4DC]">
                    On LinkedIn, open your profile and choose <strong className="font-bold text-[#111111] dark:text-[#F4F4F7]">More → Save to PDF</strong>, then add the file here. Or paste your profile text or screenshots.
                  </p>
                  {filesControls}
                  {readingEl}
                  {chipsEl}
                  <div className="my-6 flex items-center gap-4 text-[16px] text-black/70 dark:text-[#C9C9D2]" aria-hidden>
                    <span className="h-px flex-1 bg-black/15 dark:bg-[#2A2A31]" />
                    or import your LinkedIn link, or paste text
                    <span className="h-px flex-1 bg-black/15 dark:bg-[#2A2A31]" />
                  </div>
                  {profileImportEl && <div className="mb-5">{profileImportEl}</div>}
                  {pasteEl}
                  {longDocEl}
                </Step>

                <Step id={`${toolId}-s2`} step={steps.at(1)} onContinue={() => advance(1)} title="What you want from LinkedIn" info={info.s2}>
                  {goalField && <PillRadios label="Goal" options={goalField.options ?? []} value={goal} onChange={(g) => setValues((v) => ({ ...v, goal: g }))} disabled={!!busy} />}
                  {flagged && !hasGoal && (
                    <p role="alert" className="mt-3 text-[17px] font-semibold text-[#B4350E] dark:text-[#FF9B7A]">
                      Pick a goal so the rewrite speaks to the right reader.
                    </p>
                  )}
                  {targetField && (
                    <div className="mt-6">
                      <FieldInput
                        field={{ ...targetField, label: `${targetField.label} (optional)` }}
                        idPrefix={toolId}
                        value={values[targetField.key]}
                        onChange={(x) => setValues((v) => ({ ...v, [targetField.key]: x }))}
                        variant="soft"
                      />
                    </div>
                  )}
                </Step>

                <Step id={`${toolId}-s3`} step={steps.at(2)} title={def.optionalBlock?.title.replace(/\s*\(.*$/, "") ?? "Add real numbers"} info={info.s3}>
                  <p className="mb-5 text-[17px] text-black/75 dark:text-[#D4D4DC]">{def.optionalBlock?.hint}</p>
                  <div className="space-y-5">
                    {def.fields
                      .filter((f) => blockKeys.has(f.key))
                      .map((f) => (
                        <FieldInput key={f.key} field={f} idPrefix={toolId} value={values[f.key]} onChange={(x) => setValues((v) => ({ ...v, [f.key]: x }))} variant="soft" />
                      ))}
                  </div>
                </Step>

                <Step id={`${toolId}-s4`} step={steps.at(3)} title="Compare with target job posts" info={info.s4}>
                  <p className="mb-4 text-[17px] text-black/75 dark:text-[#D4D4DC]">Paste up to 3 job posts you are aiming for. This check is free and runs in your browser.</p>
                  <div className="mb-5">
                    <JobPostImport idPrefix={toolId} look="soft" slots={EMPTY_POSTS.length - jobPosts.filter((p) => p.trim()).length} disabled={!!busy} onJobs={jobsImported} />
                  </div>
                  <JobPostMatch bare posts={jobPosts} onChange={setJobPosts} profileText={profileSourceText} profileLabel="Your profile" />
                </Step>

                <Step id={`${toolId}-s5`} step={steps.at(4)} title="Open first as" info={info.s5}>
                  <FormatCards toolId={toolId} />
                </Step>
              </form>
              {history}
            </div>

            <aside data-preview-rail="" className="preview-pane flex min-w-0 flex-[1_1_360px] flex-col gap-4">
              <WhatYouGet items={def.youGet} working={busy === "final"} score={scoreStale ? undefined : scoreNow} stale={scoreStale} />
              <BeforeYouStart
                hasProfile={hasProfile}
                hasGoal={hasGoal}
                flagged={flagged}
                ctaLabel={`${def.cta} · ${def.credits} credits`}
                formId={`${toolId}-form`}
                ready={ready.ready}
                busy={!!busy || !!reading || hasBadAmounts}
                working={busy === "final"}
                onClear={clearAll}
                clearDisabled={!!busy}
                warning={thinWarnEl}
              />
            </aside>
          </div>
          {/* The finished report sits below, at full width: its Before | After view and tables need the room. */}
          <div id={`${toolId}-output`} className="mt-8 min-w-0 scroll-mt-[var(--tool-top,6rem)]">
            {failNote && !busy && <RunFailed className="mb-4" message={failNote} onRetry={() => void run()} />}
            {busy !== "final" && r.output ? resultEl : null}
          </div>
          {/* Folded form: the other results sit below the report instead of above it. */}
          {showResult && !editInputs && <div className="mt-6">{history}</div>}
        </>
      ) : (
      <div className={SPLIT} data-busy={busy === "final" || undefined}>
        <div className={EDIT_COL} data-pane="edit">
          {handoff && <HandoffBanner fromName={handoff.fromName} stillNeeded={handoff.stillNeeded} onDismiss={() => setHandoff(null)} />}
          <form id={`${toolId}-form`} noValidate className="scroll-mt-[var(--tool-top,6rem)] space-y-3" onSubmit={(e) => e.preventDefault()} onKeyDown={enterKey}>
            <FormHead>
              {def.sample && (
                <button type="button" className={EXAMPLE_BTN} disabled={!!busy} onClick={fillExample}>
                  Fill an example
                </button>
              )}
              <button type="button" className={TEXT_BTN} disabled={!!busy} onClick={clearAll}>
                Clear
              </button>
            </FormHead>
            <StepProgress steps={steps} />
            <FormSection
              id={`${toolId}-files`}
              step={steps.at(0)}
              title={def.upload.label}
              note={def.upload.required ? undefined : "Optional"}
              summary={joinSummary([fileNames[0], fileNames.length > 1 && `${fileNames.length - 1} more`, pasted.trim() && `${pasted.trim().length.toLocaleString("en-IN")} characters pasted`]) || "Nothing added"}
              onContinue={() => advance(0)}
              disabled={!!busy || !!reading}
            >
              <p className="mb-3 text-sm text-muted-foreground">{def.upload.hint}</p>
              {filesControls}
              {readingEl}
              {chipsEl}
              {urlImport && (
                <div className="mt-4 space-y-4">
                  {profileImportEl}
                  <JobPostImport idPrefix={toolId} look="block" slots={3} disabled={!!busy} onJobs={jobsImported} />
                </div>
              )}
              {pasteEl}
              {longDocEl}
              {flagged && def.upload.required && !hasInput && (
                <p role="alert" className="mt-2 text-xs font-semibold text-red-700 dark:text-red-300">
                  {kinds.length === 1 && kinds.includes("text") ? "Paste the text to go on." : `Add a file${kinds.includes("text") ? " or paste the text" : ""} to go on.`}
                </p>
              )}
              <p className="mt-3 text-xs text-muted-foreground">Files are read on your device and sent only to make this report. They are not stored. Pasted text is saved with the result in Recent, so you can reopen it.</p>
            </FormSection>
            {mainFields.length > 0 && (
              <FormSection id={`${toolId}-details`} step={steps.at(1)} title="Your details" summary={fieldsSummary(mainFields, values)} onContinue={() => advance(1)} disabled={!!busy}>
                {isTax ? (
                  <Suspense fallback={null}>
                    <TaxForm toolId={toolId} fields={def.fields} values={values} onChange={setValues} disabled={!!busy} errors={fieldErrors} />
                    {/* Below lg the preview sits here; at lg+ it is the sticky sidebar until a report exists. */}
                    <TaxLivePanel values={values} className={cn("mt-5", !r.output && "lg:hidden")} />
                  </Suspense>
                ) : (
                  <FieldGrid toolId={toolId} fields={mainFields} values={values} onChange={setValues} disabled={!!busy} errors={fieldErrors} />
                )}
              </FormSection>
            )}
            {blockFields.length > 0 && def.optionalBlock && (
              <FormSection id={`${toolId}-block`} step={steps.at(stepFields.length - 1)} title={def.optionalBlock.title} summary={fieldsSummary(blockFields, values)} onContinue={() => advance(stepFields.length - 1)} disabled={!!busy}>
                {def.optionalBlock.hint && <p className="mb-3 text-xs text-muted-foreground">{def.optionalBlock.hint}</p>}
                <FieldGrid toolId={toolId} fields={blockFields} values={values} onChange={setValues} disabled={!!busy} errors={fieldErrors} />
              </FormSection>
            )}
            {offersFormats && (
              <FormSection id={`${toolId}-format`} step={steps.at(steps.count - 1)} title="Result format" summary={FORMAT_TEXT[outputChoice].label}>
                <OutputChoice toolId={toolId} />
              </FormSection>
            )}
            {steps.atEnd && (
              <div className={cn("space-y-3", steps.count > 1 && "step-in")}>
                {isTax && (
                  <Suspense fallback={null}>
                    <TaxReportPitch credits={def.credits} />
                  </Suspense>
                )}
                <button type="button" onClick={() => void run()} className={MAIN_CTA} disabled={!!busy || !!reading}>
                  {busy === "final" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Sparkles className="h-4 w-4" aria-hidden />}
                  {def.cta} · {def.credits} credits
                </button>
              </div>
            )}
          </form>
          {history}
        </div>
        <div id={`${toolId}-output`} data-pane="preview" className={PREVIEW_COL}>
          {failNote && !busy && <RunFailed className="mb-4" message={failNote} onRetry={() => void run()} />}
          {busy === "final" || !r.output ? (
            <div className="space-y-4">
              {isTax && (
                <Suspense fallback={null}>
                  <TaxLivePanel values={values} className="hidden lg:block" />
                </Suspense>
              )}
              <YouGet items={def.youGet} working={busy === "final"} title={isTax ? `What the ${def.credits}-credit report adds` : undefined} />
            </div>
          ) : (
            resultEl
          )}
        </div>
      </div>
      )}
    </AppShell>
  );
}
