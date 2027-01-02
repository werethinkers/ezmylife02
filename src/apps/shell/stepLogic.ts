import type { Field, FormValues } from "../types";

/*
 * The rules of a form shown one step at a time (the screen parts are in steps.tsx). Pure, so they are tested apart
 * from the layout: npm run test:steps.
 */

export interface StepStatus {
  /** The id of the step's card on the page. */
  id: string;
  /** Everything this step needs is filled in and valid. An optional step is always ok. */
  ok: boolean;
  /** It holds something given by the person or brought in for them, beyond what a blank form starts with. */
  filled: boolean;
  /** Whether someone coming back can be taken past this step. Left out: the same as `ok`. */
  settled?: boolean;
}

/** `open`: the step showing its fields (-1: none). `reached`: the last step that is on the page at all. */
export interface StepPlace {
  open: number;
  reached: number;
}

export const FIRST_STEP: StepPlace = { open: 0, reached: 0 };

/**
 * Where a form opens once values were put in it for the person (an example, a draft, a Recent result, another app).
 * Every step holding something is unlocked, and the first one that still needs something is open, or the last one
 * when nothing does. `all` (an example) unlocks every step. Nothing was brought in: null, the form stays as it is.
 */
export function placeFor(steps: StepStatus[], all = false): StepPlace | null {
  if (!steps.length || (!all && !steps.some((s) => s.filled))) return null;
  const last = steps.length - 1;
  const unfinished = steps.findIndex((s) => !(all ? s.ok : s.settled ?? s.ok));
  if (unfinished === -1) return { open: last, reached: last };
  let lastFilled = 0;
  steps.forEach((s, i) => {
    if (s.filled) lastFilled = i;
  });
  return { open: unfinished, reached: all ? last : Math.max(unfinished, lastFilled) };
}

/** A step gets its tick once it was passed and still has what it needs; the last step, once something is in it. */
export const isDone = (steps: StepStatus[], reached: number, i: number): boolean => {
  const s = steps[i];
  if (!s?.ok) return false;
  return i < reached || (i === steps.length - 1 && reached === i && s.filled);
};

const text = (v: FormValues[string] | undefined) => (typeof v === "string" ? v.trim() : "");
const filledRows = (v: FormValues[string] | undefined) => (Array.isArray(v) ? v.filter((r) => Object.values(r).some((x) => String(x ?? "").trim())) : []);

/** Whether any of these fields holds something other than what the blank form starts with. */
export const anyFilled = (fields: Field[], v: FormValues): boolean =>
  fields.some((f) => {
    if (f.type === "rows") return filledRows(v[f.key]).length > 0 && JSON.stringify(v[f.key]) !== JSON.stringify(f.defaultRows ?? []);
    return !!text(v[f.key]) && text(v[f.key]) !== (f.default ?? "").trim();
  });

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** Joins what a finished step holds into its one line: "Riverside Cafe · 2 items". */
export const summaryLine = (parts: (string | false | null | undefined)[]): string =>
  parts
    .map((p) => (p || "").replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .slice(0, 3)
    .map((p) => clip(p, 36))
    .join(" · ");

/** The one line for a step made of plain fields; "Nothing added" when an optional step was passed empty. */
export function fieldsSummary(fields: Field[], v: FormValues): string {
  const parts = fields.map((f) => {
    if (f.type === "rows") {
      const n = filledRows(v[f.key]).length;
      return n ? `${n} ${n === 1 ? "item" : "items"}` : "";
    }
    const t = text(v[f.key]);
    if (!t) return "";
    if (f.type === "chips") return t.split("|").join(", ");
    if (f.type === "money") return `₹${Number(t.replace(/[\s,₹]/g, "")).toLocaleString("en-IN")}`;
    return t;
  });
  return summaryLine(parts) || "Nothing added";
}
