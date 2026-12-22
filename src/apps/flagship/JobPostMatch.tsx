import { useId, useMemo, useState } from "react";
import { ChevronDown, Plus, Target, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { keywordMatch, type MatchOptions } from "./keywordMatch";
import { mentionedIn } from "./intakeSteps";

const MAX_POSTS = 3;
const MAX_POST_CHARS = 8000;

/**
 * "Compare with target job posts (up to 3)": paste 1–3 job descriptions and see, in the browser and for
 * free, the Keyword Match %, the keywords the profile already has and the ones it is missing (ranked by
 * how many posts ask for them). Used in the form (against the profile being added) and in the result
 * (against the rewritten draft, with the original as the baseline).
 */
export function JobPostMatch({
  posts,
  onChange,
  profileText,
  baselineText,
  baselineLabel = "Original profile",
  profileLabel,
  matchOptions,
  className,
  bare,
  resultOnly,
  onEditPosts,
}: {
  posts: string[];
  onChange: (posts: string[]) => void;
  /** The profile to check the posts against. */
  profileText?: string;
  /** Shown as "Original profile: 40% → Rewritten draft: 55%" when given. */
  baselineText?: string;
  baselineLabel?: string;
  profileLabel?: string;
  /** E.g. a rewritten draft: count a keyword only if the original has it too, never the suggested skills. */
  matchOptions?: MatchOptions;
  className?: string;
  /** Just the boxes and the match, always open, with no frame or heading of its own (for a panel that has them). */
  bare?: boolean;
  /** Only the match (the percentage, matched and missing keywords), with an "Edit job posts" button: no boxes for the posts,
   *  which stay in one place only (the form's own step). */
  resultOnly?: boolean;
  onEditPosts?: () => void;
}) {
  const id = useId();
  const filled = posts.filter((p) => p.trim()).length;
  const [openState, setOpen] = useState(filled > 0);
  const open = bare || openState;
  const [added, setAdded] = useState(1);
  // Boxes shown: at least every filled post (e.g. 3 restored from a saved result), or as many as were added.
  const lastFilled = posts.reduce((n, p, i) => (p.trim() ? i + 1 : n), 0);
  const shown = Math.min(MAX_POSTS, Math.max(added, lastFilled, 1));
  const match = useMemo(() => (profileText?.trim() ? keywordMatch(posts, profileText, matchOptions) : null), [posts, profileText, matchOptions]);
  const baseline = useMemo(() => (baselineText?.trim() ? keywordMatch(posts, baselineText) : null), [posts, baselineText]);
  const set = (i: number, v: string) => onChange(Array.from({ length: MAX_POSTS }, (_, j) => (j === i ? v : posts[j] ?? "")));
  const remove = (i: number) => {
    onChange([...posts.filter((_, j) => j !== i), ""].slice(0, MAX_POSTS));
    setAdded(Math.max(1, shown - 1));
  };

  const matchBody = (
    <>
          {filled > 0 && !profileText?.trim() && <p className="text-sm text-muted-foreground">Add your profile to see which of these keywords you already have.</p>}

          {match?.tooFew && (
            <div className="border-t-2 border-foreground/10 pt-3 text-sm" aria-live="polite">
              <p className="font-semibold">Add more detail to the job post to match keywords: paste the full description, with the skills and tools it asks for.</p>
              {match.unread.length > 0 && (
                <p className="mt-1.5 text-muted-foreground">Couldn't read as keywords: {match.unread.map((u) => `"${u.text}"`).join(", ")}.</p>
              )}
            </div>
          )}

          {match && !match.tooFew && match.percent !== null && (
            <div className="space-y-3 border-t-2 border-foreground/10 pt-3" aria-live="polite">
              <div>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-sm font-bold">
                    Keyword Match <span className="text-2xl tabular-nums">{match.percent}%</span>
                    <span className="ml-1.5 text-xs font-medium text-muted-foreground">
                      {profileLabel ? `${profileLabel} · ` : ""}across {match.posts} job post{match.posts === 1 ? "" : "s"}
                    </span>
                  </p>
                  {baseline && baseline.percent !== null && (
                    <p className="text-xs font-semibold">
                      {baselineLabel}: {baseline.percent}% → {profileLabel ?? "now"}: {match.percent}%
                    </p>
                  )}
                </div>
                <div className="mt-1.5 h-2.5 overflow-hidden rounded-full border-2 border-ink bg-zinc-200 dark:border-zinc-600 dark:bg-zinc-800" role="progressbar" aria-label="Keyword match" aria-valuemin={0} aria-valuemax={100} aria-valuenow={match.percent}>
                  <div className="h-full bg-[#C6EA5F]" style={{ width: `${match.percent}%` }} />
                </div>
                {/* Checked against their evidence (a rewritten draft): when nothing more can honestly be added, say so
                    rather than leave an equal before → after looking like a rewrite that didn't help. */}
                {match.addable?.length === 0 && match.missing.length + match.unverified.length > 0 && (
                  <p className="mt-2 text-sm">
                    Your profile already uses every job keyword it can support; the remaining {match.missing.length + match.unverified.length} need skills you'd have to confirm.
                  </p>
                )}
              </div>

              <div>
                <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground">Matched keywords ({match.matched.length})</p>
                {match.matched.length ? (
                  <ul className="flex flex-wrap gap-1.5">
                    {match.matched.map((k) => (
                      <li key={k.id} className="rounded-full border border-[#166534] bg-[#DCFCE7] px-2.5 py-0.5 text-xs font-semibold text-[#14532D]">
                        ✓ {k.name}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">None yet.</p>
                )}
              </div>

              <div>
                <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground">Missing keywords ({match.missing.length}) · most-asked first</p>
                {match.missing.length ? (
                  <ul className="flex flex-wrap gap-1.5">
                    {match.missing.map((k) => {
                      const seen = mentionedIn(k.posts, match.posts);
                      return (
                        <li key={k.id} className="rounded-full border border-ink/40 bg-sand px-2.5 py-0.5 text-xs font-semibold text-zinc-900">
                          {k.name}
                          {seen && <span className="ml-1 font-medium text-zinc-700">· {seen}</span>}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">Nothing missing: every keyword the posts ask for is already in the profile.</p>
                )}
                {match.missing.length > 0 && <p className="mt-2 text-sm font-bold">Add only the skills you genuinely have.</p>}
              </div>

              {match.unverified.length > 0 && (
                <div>
                  <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                    In your draft, not in your original profile ({match.unverified.length})
                  </p>
                  <ul className="flex flex-wrap gap-1.5">
                    {match.unverified.map((k) => (
                      <li key={k.id} className="rounded-full border border-dashed border-ink/50 px-2.5 py-0.5 text-xs font-semibold">
                        {k.name}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    The rewrite uses these, but nothing you wrote says you have them, so they don't count in the match. Keep them only if they're true, and add them to your own profile text.
                  </p>
                </div>
              )}

              {match.unread.length > 0 && (
                <div>
                  <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground">Couldn't read as keywords ({match.unread.length}): check these yourself</p>
                  <ul className="space-y-1 text-sm">
                    {match.unread.map((u) => (
                      <li key={u.text} className="rounded-md border border-dashed border-foreground/30 px-2 py-1 [overflow-wrap:anywhere]">
                        {u.text}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-1.5 text-xs text-muted-foreground">These count as not matched in the percentage above, so it never leaves them out.</p>
                </div>
              )}
            </div>
          )}
    </>
  );

  if (resultOnly) {
    return (
      <section aria-label="Job match" className={cn("rounded-xl border-2 border-foreground/25 p-4", className)}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Target className="h-4 w-4 shrink-0" aria-hidden />
            <div className="min-w-0">
              <h3 className="text-[15px] font-bold">Job match</h3>
              <p className="text-xs text-muted-foreground">
                {filled ? `${filled} job post${filled === 1 ? "" : "s"}${match && match.percent !== null ? ` · ${match.percent}% match` : ""}` : "No job posts added yet"}
              </p>
            </div>
          </div>
          <Button type="button" size="sm" variant="outline" className="h-8 px-3" onClick={onEditPosts}>
            {filled ? "Edit job posts" : "Add job posts"}
          </Button>
        </div>
        {filled > 0 && <div className="mt-3 space-y-3">{matchBody}</div>}
      </section>
    );
  }

  return (
    <div className={cn(!bare && "rounded-xl border-2 border-foreground/25", className)}>
      {!bare && (
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={`${id}-body`}
        className="flex w-full items-center gap-2 px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Target className="h-4 w-4 shrink-0" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-bold">Compare with target job posts (up to 3)</span>
          <span className="block text-xs text-muted-foreground">
            Optional · free · checked in your browser{filled ? ` · ${filled} added${match && match.percent !== null ? ` · ${match.percent}% match` : ""}` : ""}
          </span>
        </span>
        <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      )}

      {open && (
        <div id={`${id}-body`} className={cn("space-y-3", !bare && "border-t-2 border-foreground/10 px-4 pb-4 pt-3")}>
          {Array.from({ length: shown }, (_, i) => (
            <div key={i} className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor={`${id}-post-${i}`} className="text-sm font-semibold">
                  Job post {i + 1}
                </label>
                {shown > 1 && (
                  <button type="button" onClick={() => remove(i)} aria-label={`Remove job post ${i + 1}`} className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:text-foreground">
                    <X className="h-4 w-4" aria-hidden />
                  </button>
                )}
              </div>
              <Textarea
                id={`${id}-post-${i}`}
                rows={4}
                maxLength={MAX_POST_CHARS}
                value={posts[i] ?? ""}
                onChange={(e) => set(i, e.target.value)}
                placeholder="Paste the full job description: title, responsibilities and requirements."
              />
            </div>
          ))}
          {shown < MAX_POSTS && (
            <button type="button" onClick={() => setAdded(shown + 1)} className="inline-flex items-center gap-1.5 text-sm font-semibold underline-offset-4 hover:underline">
              <Plus className="h-4 w-4" aria-hidden /> Add another job post
            </button>
          )}

          {matchBody}
        </div>
      )}
    </div>
  );
}
