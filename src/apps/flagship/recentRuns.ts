/*
 * Recent, without repeats: a new run made from exactly the same inputs as a saved one (the same profile text, files,
 * job posts, goal, target and answers) replaces that one and moves it to the top, instead of piling up ten identical
 * "Neha Kulkarni — Get hired" rows. Runs from "Fill in an example" are tagged, so they read as the example.
 */
import type { HistoryItem } from "../shell/HistoryList";

/** The same value always gives the same text: object keys in sorted order, blank strings and empty lists left out. */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (v && typeof v === "object") {
    const entries = Object.entries(v as Record<string, unknown>)
      .filter(([, x]) => x !== undefined && x !== null && !(typeof x === "string" && !x.trim()) && !(Array.isArray(x) && !x.some((y) => typeof y !== "string" || y.trim())))
      .sort(([a], [b]) => a.localeCompare(b));
    return `{${entries.map(([k, x]) => `${JSON.stringify(k)}:${stable(x)}`).join(",")}}`;
  }
  return JSON.stringify(typeof v === "string" ? v.trim() : v);
}

/** A key for a run's inputs: equal for two runs made from the same inputs. */
export const inputKey = (inputs: unknown): string => stable(inputs ?? {});

/** The saved result made from exactly these inputs, to be replaced by the new run (undefined: none). */
export function sameInputRun(history: HistoryItem[] | undefined, inputs: unknown): string | undefined {
  const key = inputKey(inputs);
  return (history ?? []).find((h) => inputKey(h.inputs) === key)?.id;
}

export const EXAMPLE_TAG = "Example";

/** "Neha Kulkarni — Get hired" → "Neha Kulkarni — Get hired · Example" for a run made from the example (once). */
export function exampleTitle(title: string, isExample: boolean): string {
  if (!isExample || title.endsWith(` · ${EXAMPLE_TAG}`)) return title;
  return `${title.slice(0, 60 - EXAMPLE_TAG.length - 3)} · ${EXAMPLE_TAG}`;
}
