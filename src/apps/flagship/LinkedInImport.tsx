// "Import from LinkedIn URL" (above the profile paste box) and "Import job posts" (LinkedIn Profile
// Makeover's step 4, and Job Hunt Command Centre's paste box). Both go through the mindcase-proxy edge
// function; nothing here holds a key. Manual paste and upload keep working exactly as before: these
// only fill the same boxes.
import { useId, useState, type KeyboardEvent, type ReactNode } from "react";
import { Check, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  findLinkedInJobs,
  importLinkedInProfile,
  JOB_INPUT_HELP,
  linkedinJobUrl,
  linkedinProfileUrl,
  PROFILE_URL_HELP,
  type ImportedJob,
  type ProfileImport,
} from "@/lib/mindcase";
import { CONTROL, HINT, LABEL } from "./softInputs";
import { FOCUS } from "./intakeStyles";

/** "soft": LinkedIn Profile Makeover's stepped form. "block": the classic app form. */
type Look = "soft" | "block";

const ERROR_TEXT = "text-[15px] font-semibold text-[#B4350E] dark:text-[#FF9B7A]";
const SOFT_BUTTON =
  "inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-full border-2 border-[#F472D0] bg-transparent px-6 text-[16px] font-bold text-[#B21F85] transition-colors hover:bg-[#F472D0]/10 disabled:opacity-50 dark:text-[#F472D0]";

/** Enter in the box runs the import, never the form around it (that would start the paid report). */
const enterRuns = (run: () => void) => (e: KeyboardEvent<HTMLInputElement>) => {
  if (e.key !== "Enter") return;
  e.preventDefault();
  run();
};

function ImportedBadge({ look, children }: { look: Look; children: ReactNode }) {
  return (
    <span
      role="status"
      className={cn(
        "inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-[14px] px-3 py-1 text-[14px] font-bold",
        look === "soft" ? "bg-[#C6EA5F] text-[#111111]" : "border-2 border-ink bg-lime text-ink",
      )}
    >
      {children}
    </span>
  );
}

function ImportButton({ look, busy, disabled, onClick, label, busyLabel }: { look: Look; busy: boolean; disabled?: boolean; onClick: () => void; label: string; busyLabel: string }) {
  const content = (
    <>
      {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
      {busy ? busyLabel : label}
    </>
  );
  return look === "soft" ? (
    <button type="button" onClick={onClick} disabled={disabled || busy} className={cn(SOFT_BUTTON, FOCUS)}>
      {content}
    </button>
  ) : (
    <Button type="button" variant="outline" onClick={onClick} disabled={disabled || busy} className="gap-2">
      {content}
    </Button>
  );
}

/**
 * Optional "Import from LinkedIn URL": checks the link is a linkedin.com/in/… profile before any call,
 * then hands the profile (as text, laid out like LinkedIn's PDF export) to `onImported`.
 */
export function ProfileUrlImport({
  idPrefix,
  look,
  imported,
  disabled,
  onImported,
}: {
  idPrefix: string;
  look: Look;
  /** The paste box holds an imported profile: shows "Imported from LinkedIn ✓". */
  imported: boolean;
  disabled?: boolean;
  onImported: (result: ProfileImport) => void;
}) {
  const id = `${idPrefix}-linkedin-url`;
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    if (busy) return;
    const clean = linkedinProfileUrl(url);
    if (!clean) {
      setError(url.trim() ? PROFILE_URL_HELP : "Paste your LinkedIn profile link first.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      onImported(await importLinkedInProfile(clean));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't fetch that URL—paste your profile text below instead.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <label htmlFor={id} className={look === "soft" ? "block text-[17px] font-semibold" : "text-sm font-semibold"}>
        Import from LinkedIn URL (optional)
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <Input
          id={id}
          type="url"
          inputMode="url"
          autoComplete="url"
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            if (error) setError(null);
          }}
          onKeyDown={enterRuns(() => void run())}
          placeholder="e.g. https://linkedin.com/in/username"
          disabled={disabled || busy}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : `${id}-hint`}
          className={cn("min-w-0 flex-1 basis-64", look === "soft" && cn(CONTROL, "h-12 text-[17px]"))}
        />
        <ImportButton look={look} busy={busy} disabled={disabled} onClick={() => void run()} label="Import" busyLabel="Importing…" />
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className={ERROR_TEXT}>
          {error}
        </p>
      ) : (
        <p id={`${id}-hint`} className={look === "soft" ? cn(HINT, "text-[14px]") : "text-xs text-muted-foreground"}>
          Public profiles only. Free. It fills the box below, which you can still edit.
        </p>
      )}
      {imported && !error && (
        <ImportedBadge look={look}>
          Imported from LinkedIn <Check className="h-4 w-4" aria-hidden />
        </ImportedBadge>
      )}
    </div>
  );
}

/**
 * Optional "Import job posts": a LinkedIn job link, or a job title (and location) that finds up to
 * `slots` matching jobs (never more than 3). Each job reaches `onJobs` as ready-to-paste text.
 */
export function JobPostImport({
  idPrefix,
  look,
  slots,
  disabled,
  onJobs,
}: {
  idPrefix: string;
  look: Look;
  /** How many posts there is room for (0: none, the import is off). */
  slots: number;
  disabled?: boolean;
  onJobs: (jobs: ImportedJob[]) => void;
}) {
  const uid = useId();
  const id = `${idPrefix}-job-import${uid.replace(/:/g, "")}`;
  const [query, setQuery] = useState("");
  const [location, setLocation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<ImportedJob[]>([]);
  const room = Math.max(0, Math.min(3, slots));
  const looksLikeLink = /linkedin\.|^https?:\/\//i.test(query.trim());

  const run = async () => {
    if (busy || !room) return;
    const q = query.trim();
    if (looksLikeLink && !linkedinJobUrl(q)) {
      setError("Enter a LinkedIn job link like https://www.linkedin.com/jobs/view/…, or type the job title.");
      return;
    }
    if (!looksLikeLink && q.length < 2) {
      setError(JOB_INPUT_HELP);
      return;
    }
    setBusy(true);
    setError(null);
    setAdded([]);
    try {
      const { jobs } = await findLinkedInJobs(looksLikeLink ? { url: q } : { query: q, location: location.trim() || undefined, limit: room });
      const take = jobs.slice(0, room);
      onJobs(take);
      setAdded(take);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't fetch those jobs—paste the job post text instead.");
    } finally {
      setBusy(false);
    }
  };

  const soft = look === "soft";
  const labelCls = soft ? cn(LABEL, "text-[16px]") : "text-sm font-semibold";
  const inputCls = soft ? cn(CONTROL, "h-12 text-[17px]") : undefined;
  return (
    <fieldset className={cn("space-y-3", soft ? "rounded-[14px] border border-dashed border-black/25 p-4 dark:border-[#3A3A42]" : "rounded-xl border-2 border-dashed border-foreground/30 p-3")}>
      <legend className={cn("px-1", soft ? "text-[17px] font-semibold" : "text-sm font-bold")}>Import job posts (optional)</legend>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-[2_1_16rem] space-y-1">
          <label htmlFor={`${id}-q`} className={labelCls}>
            Job title or LinkedIn job link
          </label>
          <Input
            id={`${id}-q`}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (error) setError(null);
            }}
            onKeyDown={enterRuns(() => void run())}
            placeholder="e.g. Senior product manager"
            disabled={disabled || busy || !room}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            className={inputCls}
          />
        </div>
        {!looksLikeLink && (
          <div className="min-w-0 flex-[1_1_10rem] space-y-1">
            <label htmlFor={`${id}-loc`} className={labelCls}>
              Location (optional)
            </label>
            <Input
              id={`${id}-loc`}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              onKeyDown={enterRuns(() => void run())}
              placeholder="e.g. Bengaluru"
              disabled={disabled || busy || !room}
              className={inputCls}
            />
          </div>
        )}
        <ImportButton
          look={look}
          busy={busy}
          disabled={disabled || !room}
          onClick={() => void run()}
          label={looksLikeLink ? "Import job" : `Find ${room > 1 ? `up to ${room} jobs` : "1 job"}`}
          busyLabel="Finding…"
        />
      </div>
      {!room ? (
        <p className={soft ? cn(HINT, "text-[14px]") : "text-xs text-muted-foreground"}>All job post boxes are full. Remove one to import another.</p>
      ) : error ? (
        <p id={`${id}-error`} role="alert" className={ERROR_TEXT}>
          {error}
        </p>
      ) : added.length ? (
        <ImportedBadge look={look}>
          Imported from LinkedIn: {added.map((j) => [j.title, j.company].filter(Boolean).join(" — ")).join("; ")} <Check className="h-4 w-4 shrink-0" aria-hidden />
        </ImportedBadge>
      ) : (
        <p className={soft ? cn(HINT, "text-[14px]") : "text-xs text-muted-foreground"}>Free. Fills the job post boxes with the full description, which you can still edit.</p>
      )}
    </fieldset>
  );
}
