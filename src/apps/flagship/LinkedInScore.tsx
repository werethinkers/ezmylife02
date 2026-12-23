import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronDown, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { parseScore, scoreBand } from "../output/score";
import { LINKEDIN_APP } from "./linkedin";
import { keywordMatch } from "./keywordMatch";
import { areaTip, partsFromText, partsText, scoreDraft, scoreOriginal, scoreProfile, type ProfileScore } from "./profileScore";
import { readShownScores } from "../../../supabase/functions/_shared/linkedin/finalize.ts";

/** lime, sun and coral stay light in both themes, so text on them is always ink. */
const fillFor = (ratio: number) => (ratio >= 0.8 ? "bg-lime" : ratio >= 0.6 ? "bg-sun" : "bg-coral");

interface Part {
  label: string;
  value: number;
  max: number;
  /** One line: why it scored this, and the change worth the most points (see areaTip). */
  tip?: string;
}

function Bars({ parts, before }: { parts: Part[]; before?: Part[] }) {
  return (
    <ul className="grid gap-x-5 gap-y-2.5 sm:grid-cols-2">
      {parts.map((p, i) => {
        const was = before?.[i]?.value;
        const d = was === undefined ? 0 : p.value - was;
        return (
          <li key={p.label}>
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="font-semibold">{p.label}</span>
              <span className="font-bold tabular-nums">
                {was !== undefined && was !== p.value && <span className="mr-1 font-medium text-muted-foreground">{was} →</span>}
                {p.value} / {p.max}
                {d !== 0 && <span className="ml-1 text-xs">({d > 0 ? `+${d}` : d})</span>}
              </span>
            </div>
            <div className="mt-1 h-2.5 overflow-hidden rounded-full border-2 border-ink bg-zinc-200 dark:border-zinc-600 dark:bg-zinc-800" aria-hidden>
              <div className={cn("h-full", p.value / p.max >= 0.8 ? "bg-[#C6EA5F]" : p.value / p.max >= 0.6 ? "bg-[#FBD524]" : "bg-[#FF8A5B]")} style={{ width: `${Math.round((p.value / p.max) * 100)}%` }} />
            </div>
            {p.tip && <p className="mt-1 text-xs leading-snug text-muted-foreground">{p.tip}</p>}
          </li>
        );
      })}
    </ul>
  );
}

interface Checked {
  label: string;
  total: number;
  parts: Part[];
  wins: { text: string; points: number }[];
  /** Taken from the report, not re-scored here. */
  fromReport?: boolean;
}

const toParts = (s: ProfileScore): Part[] => s.areas.map((a) => ({ label: a.label, value: a.value, max: a.max, tip: areaTip(a) }));
/** Numbers read from the report, with the scorer's Why / Fix line where the scorer gives the same value (never a tip
 *  that explains a different number). */
const withTips = (parts: Part[], s: ProfileScore | null): Part[] =>
  parts.map((p) => {
    const a = s?.areas.find((x) => x.label === p.label && x.value === p.value);
    return a ? { ...p, tip: areaTip(a) } : p;
  });

/**
 * LinkedIn Profile Makeover's one Overall Profile Score, with the breakdown one tap away and "Check again":
 * re-score the rewritten draft (one click) or a freshly pasted, updated profile, in the browser with the
 * same checker that scored the original (./profileScore.ts): 0 credits, instant, before → after.
 */
export function LinkedInScore({
  text,
  originalText,
  jobPosts,
  scoredPosts,
  facts = "",
  target = "",
}: {
  text: string;
  originalText?: string;
  jobPosts: string[];
  /** The job posts the report's score was worked out with (see ResultView). */
  scoredPosts?: string[];
  facts?: string;
  /** The target role they typed: the headline is scored against it, here as on the server. */
  target?: string;
}) {
  const id = useId();
  const report = parseScore(LINKEDIN_APP, text);
  // "Check again" scores with the job posts the report was scored with: the same function on the same text with the
  // same posts gives the report's own numbers, never 77 in the report and 76 here. Posts changed since then count in a
  // new version (and in the job match below), not in this comparison.
  const posts = scoredPosts ?? jobPosts;
  const postsKey = posts.join("\u0001");
  const postsChanged = scoredPosts !== undefined && scoredPosts.filter((p) => p.trim()).join("\u0001") !== jobPosts.filter((p) => p.trim()).join("\u0001");
  // The original, scored now with the same checker (and the same job posts) as the re-check, so the delta is like for like.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const original = useMemo(() => (originalText?.trim() ? scoreOriginal(originalText, posts, target, facts) : null), [originalText, postsKey, target, facts]);
  const total = report?.total ?? original?.total;
  const parts: Part[] = report?.parts.length ? withTips(report.parts, original) : original ? toParts(original) : [];
  const [showParts, setShowParts] = useState(false);
  const [checking, setChecking] = useState(false);
  const [pasted, setPasted] = useState("");
  const [after, setAfter] = useState<Checked | null>(null);
  // After a check the comparison comes into view (it sits below the paste box) and is outlined for a moment.
  const resultRef = useRef<HTMLDivElement>(null);
  const [flash, setFlash] = useState(false);
  useEffect(() => {
    if (!after) return;
    const calm = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    resultRef.current?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "center" });
    setFlash(true);
    const t = window.setTimeout(() => setFlash(false), 2000);
    return () => window.clearTimeout(t);
  }, [after]);
  // The numbers the server wrote into the report (./finalize.ts): "now" and "after these changes".
  const shown = useMemo(() => readShownScores(text), [text]);
  if (total === undefined) return null;

  // The baseline is the original profile's score as the report states it, never re-scored here: scoring it again with job
  // posts added in step 4 changes its headline and skills points, and the "before" would drift away from the score card.
  // Only without those numbers (an older report) is it scored now.
  const before = shown.before ?? (original ? { total: original.total, parts: toParts(original) } : { total, parts });
  const checked = (label: string, s: ProfileScore): Checked => ({ label, total: s.total, parts: toParts(s), wins: s.wins });
  // A pasted, updated profile is the person's own: scored as written.
  const checkPasted = () => {
    const profile = partsFromText(pasted);
    setAfter(checked("Your updated profile", scoreProfile(profile, keywordMatch(posts, partsText(profile)), { target })));
  };
  // The rewritten draft: re-scored with the exact text the report was scored from, which gives the report's own
  // "after these changes" numbers. Without that text (an uploaded file, not kept), the report's numbers are shown
  // as they are rather than re-scoring different text.
  const checkDraft = () => {
    if (originalText?.trim() || !shown.after) setAfter(checked("Your rewritten draft", scoreDraft(text, posts, originalText, facts, target).score));
    else setAfter({ label: "Your rewritten draft", total: shown.after.total, parts: shown.after.parts, wins: [], fromReport: true });
  };
  const delta = after ? after.total - before.total : 0;

  return (
    <section aria-labelledby={`${id}-t`} className="rounded-2xl border-2 border-ink bg-card p-4 shadow-block sm:p-5">
      <div className="flex flex-wrap items-center gap-4">
        <div className={cn("flex shrink-0 flex-col rounded-xl border-2 border-ink px-5 py-3 text-ink shadow-block-sm", fillFor(total / 100))}>
          <p id={`${id}-t`} className="text-xs font-bold uppercase tracking-wide">
            Overall Profile Score
          </p>
          <p className="mt-1 font-display text-5xl font-bold leading-none tabular-nums">
            {total}
            <span className="text-xl font-bold"> / 100</span>
          </p>
          <p className="mt-1.5 text-sm font-bold">{scoreBand(total)}</p>
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          {shown.before && shown.after && (
            <p className="text-sm font-semibold">
              After these changes: <span className="font-bold tabular-nums">{shown.after.total} / 100</span>{" "}
              <span className="tabular-nums">
                ({shown.after.total - shown.before.total >= 0 ? "+" : ""}
                {shown.after.total - shown.before.total})
              </span>
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" className="gap-1.5" onClick={() => setChecking((c) => !c)} aria-expanded={checking} aria-controls={`${id}-check`}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden /> Check again
            </Button>
            <span className="text-xs font-semibold text-muted-foreground">Free · instant · 0 credits</span>
          </div>
          {parts.length > 0 && (
            <button
              type="button"
              onClick={() => setShowParts((s) => !s)}
              aria-expanded={showParts}
              aria-controls={`${id}-parts`}
              className="inline-flex items-center gap-1 text-sm font-semibold underline-offset-4 hover:underline"
            >
              {showParts ? "Hide" : "Show"} score breakdown
              <ChevronDown className={cn("h-4 w-4 transition-transform", showParts && "rotate-180")} aria-hidden />
            </button>
          )}
        </div>
      </div>

      {showParts && (
        <div id={`${id}-parts`} className="mt-4">
          <Bars parts={parts} />
          <p className="mt-3 text-xs text-muted-foreground">Scored only from the profile text you shared: headline, About, experience, and skills and keywords. Photo, banner and custom URL are not scored.</p>
        </div>
      )}

      {checking && (
        <div id={`${id}-check`} role="region" aria-label="Check again" className="mt-4 space-y-3 rounded-xl border-2 border-dashed border-foreground/30 p-4">
          <p className="text-sm font-bold">Check again: score a new version for free</p>
          <Button type="button" variant="outline" size="sm" onClick={checkDraft}>
            Score my rewritten draft
          </Button>
          <div className="space-y-1.5">
            <label htmlFor={`${id}-paste`} className="text-sm font-semibold">
              Or paste your updated LinkedIn profile
            </label>
            <Textarea id={`${id}-paste`} rows={4} value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder="Paste your profile after updating it on LinkedIn: name, headline, About, Experience, Skills." />
            <Button type="button" size="sm" variant="outline" disabled={!pasted.trim()} onClick={checkPasted}>
              Score it
            </Button>
          </div>

          {after && (
            <div ref={resultRef} aria-live="polite" tabIndex={-1} className={cn("scroll-mt-24 space-y-3 rounded-2xl p-1 outline-none transition-shadow duration-500", flash && "shadow-[0_0_0_4px_#F472D0]")}>
              <div className={cn("rounded-xl border-2 border-ink px-4 py-3 text-ink", delta > 0 ? "bg-lime" : delta < 0 ? "bg-coral" : "bg-sand")}>
                <p className="text-xs font-bold uppercase tracking-wide">
                  {shown.before || original ? "Original profile" : "Before"} → {after.label}
                </p>
                <p className="mt-0.5 font-display text-3xl font-bold tabular-nums">
                  {before.total} → {after.total}{" "}
                  <span className="text-lg">
                    ({delta > 0 ? "+" : ""}
                    {delta} point{Math.abs(delta) === 1 ? "" : "s"})
                  </span>
                </p>
                <p className="text-sm font-semibold">
                  {delta > 0 ? "Nice work: that's a stronger profile." : delta < 0 ? "This version scores lower. The quick wins below show where." : "Same score. The quick wins below will move it."}
                </p>
              </div>
              <Bars parts={after.parts} before={before.parts.length === after.parts.length ? before.parts : undefined} />
              {!after.fromReport && posts.some((p) => p.trim()) && <p className="text-xs text-muted-foreground">The job posts the report was made with count in the keyword score, as in the report.</p>}
              {!after.fromReport && postsChanged && (
                <p className="text-xs text-muted-foreground">You've changed the job posts since this report. Make a new version to score against them; the job match below already uses them.</p>
              )}
              {after.fromReport && <p className="text-xs text-muted-foreground">As scored when the report was made: uploaded files aren't kept, so the same text can't be checked again here.</p>}
              {after.wins.length > 0 && (
                <div>
                  <p className="mb-1 text-sm font-bold">Quick wins still open</p>
                  <ul className="space-y-1 text-sm">
                    {after.wins.slice(0, 4).map((w) => (
                      <li key={w.text} className="flex gap-2">
                        <span className="shrink-0 font-bold tabular-nums">+{w.points}</span>
                        <span>{w.text}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
