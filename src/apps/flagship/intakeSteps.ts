/*
 * LinkedIn Profile Makeover's form, step by step: what each accordion step says about itself (its status chip and
 * the live line under its title) and whether the required steps are done. Pure, so the wording and the rules are
 * tested apart from the layout (see LinkedInIntake.tsx for the pieces and AnalyseApp.tsx for the page).
 */

export type StepKey = "s1" | "s2" | "s3" | "s4" | "s5";
export type ChipKind = "required" | "done" | "optional" | "set";

export interface StepInfo {
  /** The step is complete: its badge turns green with a tick. */
  done: boolean;
  /** The status chip at the end of the header. */
  chip: string;
  kind: ChipKind;
  /** The live line under the title. */
  sub: string;
}

/** Which steps are open when the page first shows: the two required ones. */
export const FIRST_OPEN: Record<StepKey, boolean> = { s1: true, s2: true, s3: false, s4: false, s5: false };

const filled = (s: string | undefined) => !!s && s.trim().length > 0;
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/** Step 1: the profile, as files and/or pasted text. */
export function profileStep(fileNames: string[], pastedChars: number): StepInfo {
  const has = fileNames.length > 0 || pastedChars > 0;
  const names = fileNames.length > 1 ? `${fileNames[0]} + ${fileNames.length - 1} more` : (fileNames[0] ?? "");
  const sub = !has
    ? "Add a PDF, text or photos of your profile"
    : [names, pastedChars > 0 ? `${pastedChars.toLocaleString("en-IN")} characters pasted` : ""].filter(Boolean).join(" · ");
  return { done: has, chip: has ? "Done" : "Required", kind: has ? "done" : "required", sub };
}

/** Step 2: the goal (required) and who should find them (optional). */
export function goalStep(goal: string, target: string): StepInfo {
  const has = filled(goal);
  return {
    done: has,
    chip: has ? "Done" : "Required",
    kind: has ? "done" : "required",
    sub: has ? [goal.trim(), filled(target) ? target.trim() : ""].filter(Boolean).join(" · ") : "Choose a goal, and say who should find you",
  };
}

/** Step 3: the three real-number answers, all optional. */
export function numbersStep(answers: string[]): StepInfo {
  const n = answers.filter(filled).length;
  return {
    done: n > 0,
    chip: n > 0 ? `${n} of 3 added` : "Optional",
    kind: n > 0 ? "done" : "optional",
    sub: "Gets much stronger rewrites. Skip it if you like.",
  };
}

/** Step 4: up to three target job posts, all optional. */
export function postsStep(posts: string[], percent?: number | null): StepInfo {
  const n = posts.filter(filled).length;
  return {
    done: n > 0,
    chip: n > 0 ? `${n} added` : "Optional",
    kind: n > 0 ? "done" : "optional",
    sub: n > 0 && typeof percent === "number" ? `${plural(n, "post")} · ${percent}% keyword match` : "Up to 3 posts · free · checked in your browser",
  };
}

/** Step 5: which of the four formats opens first. Never "done": there is always a choice made. */
export function formatStep(label: string): StepInfo {
  return { done: false, chip: label, kind: "set", sub: "Pick which of the 4 formats opens first" };
}

export interface Readiness {
  hasProfile: boolean;
  hasGoal: boolean;
  /** Both required steps are done: the report can be made. */
  ready: boolean;
  /** The required steps still to do, in order, for opening them and for the message. */
  missing: StepKey[];
}

export function readiness(hasProfile: boolean, hasGoal: boolean): Readiness {
  return { hasProfile, hasGoal, ready: hasProfile && hasGoal, missing: [...(hasProfile ? [] : (["s1"] as StepKey[])), ...(hasGoal ? [] : (["s2"] as StepKey[]))] };
}

/** The open steps after a submit that found something missing: those steps open, the rest are left as they are. */
export function openMissing(open: Record<StepKey, boolean>, missing: StepKey[]): Record<StepKey, boolean> {
  const next = { ...open };
  for (const k of missing) next[k] = true;
  return next;
}

/** "Fill in an example" opens the steps its answers go in: the goal and the real numbers. */
export function openForExample(open: Record<StepKey, boolean>): Record<StepKey, boolean> {
  return { ...open, s2: true, s3: true };
}

/** The initials badge: "LinkedIn Profile Makeover" → "LP" (the first letters of the first two words). */
export function badgeInitials(name: string): string {
  return (
    name
      .replace(/[^A-Za-z0-9 ]/g, " ")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join("")
      .toUpperCase() || "AI"
  );
}
