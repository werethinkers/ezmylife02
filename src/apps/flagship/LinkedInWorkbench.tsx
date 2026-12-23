import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { Check, ClipboardCheck, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { copyTextToClipboard } from "../lib/clipboard";
import { LIMITS, charCount, draftSkills, matchRoles, parseOriginalProfile, parseProjects, parseRewritten, placeholders, postIdeas } from "./linkedinSections";
import { normalise } from "./keywordMatch";
import { items as listItems, section } from "./linkedin";
import { readSkillLines, verifySkills } from "../../../supabase/functions/_shared/linkedin/finalize.ts";
import { readAdvice, readIssues, readProjects } from "../../../supabase/functions/_shared/linkedin/fresher.ts";
import { checklistSteps } from "./linkedinChecklist";

/*
 * LinkedIn Profile Makeover's paste-ready view: Headline, About and each Experience role as
 * Before | After (side by side on desktop, a Before / After toggle on phones), each rewrite with a
 * Copy button and LinkedIn's character limit; and the "Apply to LinkedIn" checklist, ticked off per result.
 */

const CARD = "rounded-2xl border-2 border-ink bg-card p-4 shadow-block sm:p-5";

/** Copy with "Copied!" feedback, through the shared safe copy helper. */
function CopyButton({ text, what }: { text: string; what: string }) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => setDone(false), 1600);
    return () => clearTimeout(t);
  }, [done]);
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      // Explicit colours in both states: the outline variant's hover turns the fill yellow under white text.
      className={cn(
        "h-8 shrink-0 gap-1.5 px-2.5",
        done
          ? "border-emerald-600 bg-emerald-700 text-white hover:bg-emerald-700"
          : "bg-white text-[#111111] hover:bg-black/[0.06] dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800",
      )}
      onClick={async () => {
        if (await copyTextToClipboard(text)) {
          setDone(true);
          // A gap such as [add number] pasted into LinkedIn would go live as it is.
          const gaps = placeholders(text);
          if (gaps > 0) toast.warning(`Copied. Replace the ${gaps === 1 ? "[add …] gap" : `${gaps} [add …] gaps`} before pasting into LinkedIn.`, { duration: 6000 });
        } else toast.error("Copy failed. Select the text and copy it yourself.");
      }}
      aria-label={done ? `${what} copied` : `Copy ${what}`}
    >
      {done ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
      <span aria-live="polite">{done ? "Copied!" : "Copy"}</span>
    </Button>
  );
}

/** "182 / 220 chars", amber near LinkedIn's limit and red over it. Fixed light chips: readable in both themes. */
function CharCount({ text, limit }: { text: string; limit: number }) {
  const n = charCount(text);
  const over = n > limit;
  const near = !over && n >= limit * 0.9;
  return (
    <span
      className={cn(
        "rounded-md border px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
        over ? "border-[#991B1B] bg-[#FEE2E2] text-[#991B1B]" : near ? "border-[#92400E] bg-[#FEF3C7] text-[#92400E]" : "border-ink/20 bg-sand text-zinc-800",
      )}
    >
      {n.toLocaleString("en-IN")} / {limit.toLocaleString("en-IN")} chars{over ? " · too long for LinkedIn" : ""}
    </span>
  );
}

/** A rewritten part: the text, its count against LinkedIn's limit, gaps still to fill, and Copy. `unverified`:
 *  suggested skills it names that the original profile doesn't have, flagged so they are taken out before pasting. */
function Rewrite({ text, limit, what, unverified = [], label }: { text: string; limit?: number; what: string; unverified?: string[]; label?: string }) {
  const gaps = placeholders(text);
  return (
    <div className="rounded-lg border-2 border-ink bg-white p-3 text-zinc-900">
      {/* The option's angle ("Recruiter Search"): shown, never copied. */}
      {label && <p className="mb-1.5 inline-block rounded-md bg-[#EEF7C9] px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-[#3F4D0A]">{label}</p>}
      <p className="whitespace-pre-wrap text-sm leading-relaxed [overflow-wrap:anywhere]">{text}</p>
      {unverified.length > 0 && (
        <p className="mt-2 rounded-md border border-[#991B1B] bg-[#FEE2E2] px-2 py-1 text-xs font-semibold text-[#991B1B]">
          Mentions {unverified.join(", ")}, which {unverified.length === 1 ? "isn't" : "aren't"} in your original profile. Take {unverified.length === 1 ? "it" : "them"} out before pasting, unless you really have {unverified.length === 1 ? "it" : "them"}.
        </p>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {limit !== undefined && <CharCount text={text} limit={limit} />}
        {gaps > 0 && (
          <span className="rounded-md border border-[#92400E] bg-[#FEF3C7] px-1.5 py-0.5 text-[11px] font-semibold text-[#92400E]">
            {gaps} [add …] to fill before pasting
          </span>
        )}
        <span className="ml-auto" />
        <CopyButton text={text} what={what} />
      </div>
    </div>
  );
}

/** A list of ideas (Featured section ideas, the first 10 posts): one card each, with its own Copy. Long lists show the
 *  first few and open on request. */
function IdeaList({ title, intro, items, what, show = 4, badges }: { title: string; intro: string; items: string[]; what: string; show?: number; badges?: (string | undefined)[] }) {
  const [all, setAll] = useState(false);
  const id = useId();
  const shown = all ? items : items.slice(0, show);
  return (
    <section aria-labelledby={`${id}-t`} className="min-w-0 border-t-2 border-ink/10 pt-4">
      <h4 id={`${id}-t`} className="text-[15px] font-bold">
        {title} <span className="text-xs font-medium text-muted-foreground">({items.length})</span>
      </h4>
      <p className="mt-0.5 text-xs text-muted-foreground">{intro}</p>
      <ol className="mt-3 space-y-2">
        {shown.map((t, i) => (
          <li key={`${i}-${t.slice(0, 24)}`} className="flex items-start gap-3 rounded-lg border-2 border-ink bg-white p-3 text-zinc-900">
            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#C6EA5F] text-xs font-bold text-[#111111]" aria-hidden>
              {i + 1}
            </span>
            <div className="min-w-0 flex-1">
              {badges?.[i] && <p className="mb-1 inline-block rounded-md bg-[#FCE7F6] px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-[#831843]">{badges[i]}</p>}
              <p className="whitespace-pre-wrap text-sm leading-relaxed [overflow-wrap:anywhere]">{t}</p>
            </div>
            <CopyButton text={t} what={`${what} ${i + 1}`} />
          </li>
        ))}
      </ol>
      {items.length > show && (
        <button type="button" onClick={() => setAll((a) => !a)} aria-expanded={all} className="mt-2 min-h-11 text-sm font-semibold underline underline-offset-4">
          {all ? "Show fewer" : `Show all ${items.length}`}
        </button>
      )}
    </section>
  );
}

/** Before | After for one part. Phones show one side at a time (After first); wider screens show both. */
function Compare({ title, before, missing, children }: { title: string; before?: string; missing: string; children: ReactNode }) {
  const [view, setView] = useState<"before" | "after">("after");
  const id = useId();
  const tab = (v: "before" | "after", label: string) => (
    <button
      type="button"
      aria-pressed={view === v}
      onClick={() => setView(v)}
      className={cn("rounded-md px-3 py-1 text-xs font-bold", view === v ? "bg-lime text-ink" : "text-muted-foreground hover:text-foreground")}
    >
      {label}
    </button>
  );
  return (
    <section aria-labelledby={`${id}-t`} className="min-w-0 border-t-2 border-ink/10 pt-4 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 id={`${id}-t`} className="min-w-0 text-[15px] font-bold [overflow-wrap:anywhere]">
          {title}
        </h4>
        <div className="inline-flex rounded-lg border-2 border-foreground/25 p-0.5 sm:hidden" role="group" aria-label={`Show ${title} before or after`}>
          {tab("before", "Before")}
          {tab("after", "After")}
        </div>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className={cn("min-w-0", view === "before" ? "block" : "hidden", "sm:block")}>
          <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground">Before · Original</p>
          {before ? (
            <p className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-lg bg-sand p-3 text-sm leading-relaxed text-zinc-800 [overflow-wrap:anywhere]">{before}</p>
          ) : (
            <p className="rounded-lg border-2 border-dashed border-ink/30 p-3 text-sm italic text-muted-foreground">{missing}</p>
          )}
        </div>
        <div className={cn("min-w-0", view === "after" ? "block" : "hidden", "sm:block")}>
          <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground">After · Rewritten</p>
          <div className="space-y-2">{children}</div>
        </div>
      </div>
    </section>
  );
}

/** A short list from the report (how to get experience, what to fix on LinkedIn): plain lines, nothing to copy. */
function NoteList({ title, intro, items }: { title: string; intro: string; items: string[] }) {
  const id = useId();
  return (
    <section aria-labelledby={`${id}-t`} className="min-w-0 border-t-2 border-ink/10 pt-4 first:border-t-0 first:pt-0">
      <h4 id={`${id}-t`} className="text-[15px] font-bold">
        {title}
      </h4>
      <p className="mt-0.5 text-xs text-muted-foreground">{intro}</p>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed [overflow-wrap:anywhere]">
        {items.map((t, i) => (
          <li key={`${i}-${t.slice(0, 24)}`}>{t}</li>
        ))}
      </ul>
    </section>
  );
}

/** Headline, About and each Experience role, Before | After, with Copy and LinkedIn's character limits. */
export function LinkedInWorkbench({ text, sourceText, verifySource }: { text: string; sourceText?: string; verifySource?: string }) {
  const after = useMemo(() => parseRewritten(text), [text]);
  const before = useMemo(() => parseOriginalProfile(sourceText), [sourceText]);
  const matched = useMemo(() => matchRoles(after.roles, before?.roles ?? []), [after.roles, before]);
  // Skills as the server verified them; checked again here against the complete source when the app has it, so a
  // report made before the server check (or edited since) still never offers an unverified skill for copying.
  const skills = useMemo(() => {
    if (!verifySource?.trim()) return draftSkills(text);
    const v = verifySkills(readSkillLines(text), verifySource);
    return { verified: v.verified, suggested: v.suggested.map((x) => x.name) };
  }, [text, verifySource]);
  // Suggested skills a rewrite names that the original doesn't: the model was told never to, this catches it if it does.
  const unverifiedIn = useMemo(() => {
    const orig = normalise(sourceText ?? "");
    const terms = skills.suggested.map((x) => ({ name: x, n: normalise(x).trim() })).filter((t) => t.n);
    return (part: string) => {
      const p = normalise(part);
      return terms.filter((t) => p.includes(` ${t.n} `) && !orig.includes(` ${t.n} `)).map((t) => t.name);
    };
  }, [skills.suggested, sourceText]);
  const featured = useMemo(() => listItems(section(text, "Featured section ideas")), [text]);
  // Projects, rewritten from their own facts (the whole story for a profile with no work experience), each next to the
  // project as their profile has it; how to get experience; and what to fix on LinkedIn itself.
  const projects = useMemo(() => readProjects(text), [text]);
  const projectsBefore = useMemo(() => parseProjects(sourceText ?? ""), [sourceText]);
  const projectPairs = useMemo(
    () => matchRoles(projects.map((p) => ({ heading: p.name, text: p.bullets.join("\n") })), projectsBefore.map((p) => ({ heading: p.name, text: p.text }))),
    [projects, projectsBefore],
  );
  const advice = useMemo(() => readAdvice(text), [text]);
  const issues = useMemo(() => readIssues(text), [text]);
  // Each post idea: its format as a badge, then the hook and its outline (the part that is copied).
  const posts = useMemo(() => postIdeas(section(text, "First 10 posts")), [text]);
  if (!after.headlines.length && !after.about && !after.roles.length) return null;
  // Uploaded files are not kept, so a reopened result may have no original to compare with.
  const missing = before ? "Not included in original profile" : "Your original isn't saved with this result (uploaded files aren't stored). Add your profile again to compare.";
  return (
    <div className={CARD}>
      <p className="flex items-center gap-2 text-[15px] font-bold">
        <ClipboardCheck className="h-4 w-4" aria-hidden /> Paste-ready for LinkedIn
      </p>
      <p className="mt-0.5 text-xs text-muted-foreground">Your original next to the rewrite. Copy each part straight into LinkedIn; counts use LinkedIn's own limits.</p>
      <div className="mt-4 space-y-4">
        {after.headlines.length > 0 && (
          <Compare title="Headline" before={before?.headline} missing={missing}>
            {after.headlines.map((h, i) => (
              <Rewrite key={i} text={h} label={after.angles[i]} limit={LIMITS.headline} what={`${after.angles[i] ?? "headline"} option ${i + 1}`} unverified={unverifiedIn(h)} />
            ))}
          </Compare>
        )}
        {after.about && (
          <Compare title="About" before={before?.about} missing={missing}>
            <Rewrite text={after.about} limit={LIMITS.about} what="About section" unverified={unverifiedIn(after.about)} />
          </Compare>
        )}
        {!after.roles.length && /Add your work experience/i.test(section(text, "Experience rewrites")) && (
          <section className="border-t-2 border-ink/10 pt-4 first:border-t-0 first:pt-0">
            <h4 className="text-[15px] font-bold">Experience</h4>
            <p className="mt-1 text-sm text-muted-foreground">Add your work experience to get this section.</p>
          </section>
        )}
        {after.roles.map((r, i) => (
          <Compare key={`${r.heading}-${i}`} title={`Experience · ${r.heading}`} before={matched[i] >= 0 ? before?.roles[matched[i]].text : undefined} missing={missing}>
            <Rewrite text={r.text} limit={LIMITS.role} what={`description for ${r.heading}`} unverified={unverifiedIn(r.text)} />
          </Compare>
        ))}
        {projects.map((p, i) => {
          const copy = [...p.bullets.map((b) => `• ${b}`), ...(p.stack.length ? [`Tech Stack: ${p.stack.join(", ")}`] : [])].join("\n");
          return (
            <Compare key={`${p.name}-${i}`} title={`Project · ${p.name}`} before={projectPairs[i] >= 0 ? projectsBefore[projectPairs[i]].text : undefined} missing={missing}>
              <Rewrite text={copy} limit={LIMITS.role} what={`description for ${p.name}`} unverified={unverifiedIn(copy)} />
            </Compare>
          );
        })}
        {advice.length > 0 && <NoteList title="Build experience" intro="No work experience in your profile yet. Ways to get some:" items={advice} />}
        {issues.length > 0 && <NoteList title="Fix on LinkedIn" intro="Things to put right on your profile itself (also in the checklist below)." items={issues} />}
        {(skills.verified.length > 0 || skills.suggested.length > 0) && (
          <Compare title="Skills" before={before?.skills.length ? before.skills.join(", ") : undefined} missing={missing}>
            {skills.verified.length > 0 && <Rewrite text={skills.verified.join(", ")} what="verified skills" />}
            {skills.suggested.length > 0 && (
              <div className="rounded-lg border-2 border-dashed border-ink/40 bg-sand p-3 text-sm text-zinc-900">
                <p className="font-bold">Learn, or add only if true: not copied</p>
                <p className="mt-0.5 text-xs text-zinc-700">Learn these or add them to LinkedIn only if they're really true for you.</p>
                <p className="mt-1.5 [overflow-wrap:anywhere]">{skills.suggested.join(", ")}</p>
              </div>
            )}
          </Compare>
        )}
        {featured.length > 0 && <IdeaList title="Featured section ideas" intro="Things worth pinning to your Featured section. Fill any [add link] before you use one." items={featured} what="featured idea" />}
        {posts.length > 0 && (
          <IdeaList
            title="First 10 posts to write"
            intro="Each with a ready-to-use hook and what to cover. Copy one as your starting point."
            items={posts.map((p) => [p.hook, ...p.outline.map((o) => `• ${o}`)].filter(Boolean).join("\n"))}
            badges={posts.map((p) => p.format)}
            what="post idea"
            show={3}
          />
        )}
      </div>
    </div>
  );
}

/** Where each part goes on LinkedIn, click by click, ticked off and kept per result on this device. */
export function LinkedInChecklist({ text, resultId, sourceText }: { text: string; resultId?: string | null; sourceText?: string }) {
  // Headline, About, each role (or, with no work experience, each project), skills and the URL; then a "Fix on
  // LinkedIn" block with every typo, claim with no proof and missing basic the report found.
  const steps = useMemo(() => checklistSteps(text, sourceText), [text, sourceText]);
  const key = `ez.liChecklist.${resultId ?? "current"}`;
  const [done, setDone] = useState<Record<string, boolean>>({});
  useEffect(() => {
    try {
      setDone(JSON.parse(localStorage.getItem(key) ?? "{}") as Record<string, boolean>);
    } catch {
      setDone({});
    }
  }, [key]);
  const toggle = (id: string) =>
    setDone((d) => {
      const next = { ...d, [id]: !d[id] };
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        /* storage full or blocked: the ticks still work for this visit */
      }
      return next;
    });
  const count = steps.filter((s) => done[s.id]).length;
  const id = useId();
  return (
    <section aria-labelledby={`${id}-t`} className={CARD}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={`${id}-t`} className="text-[15px] font-bold">
          Apply to LinkedIn Checklist
        </h3>
        <span className="text-sm font-bold tabular-nums">
          {count} of {steps.length} updated
        </span>
      </div>
      <div
        className="mt-2 h-2.5 overflow-hidden rounded-full border-2 border-ink bg-zinc-200 dark:border-zinc-600 dark:bg-zinc-800"
        role="progressbar"
        aria-label="LinkedIn updates done"
        aria-valuemin={0}
        aria-valuemax={steps.length}
        aria-valuenow={count}
      >
        <div className="h-full bg-[#C6EA5F] transition-[width]" style={{ width: `${(count / steps.length) * 100}%` }} />
      </div>
      <ul className="mt-4 space-y-3">
        {steps.map((s, i) => (
          <li key={s.id} className="flex flex-wrap items-start gap-3">
            {s.group === "fix" && steps[i - 1]?.group !== "fix" && <p className="w-full border-t-2 border-ink/10 pt-3 text-xs font-bold uppercase tracking-wide text-muted-foreground">Fix on LinkedIn</p>}
            <input
              id={`${id}-${s.id}`}
              type="checkbox"
              checked={!!done[s.id]}
              onChange={() => toggle(s.id)}
              className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-[#65A30D]"
            />
            <label htmlFor={`${id}-${s.id}`} className="min-w-0 flex-1 cursor-pointer">
              {/* One line, cut by the layout (never by the text) with the full title on hover. */}
              <span title={s.title} className={cn("block min-w-0 truncate text-sm font-semibold", done[s.id] && "text-muted-foreground line-through")}>
                {s.title}
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground [overflow-wrap:anywhere]">{s.path.join(" → ")}</span>
            </label>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-muted-foreground">Ticks are saved on this device for this result.</p>
    </section>
  );
}
