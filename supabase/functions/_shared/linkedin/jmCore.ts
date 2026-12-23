/*
 * The switch and the one-line logger for LinkedIn Profile Makeover's TEMPORARY job-match diagnostics, with no imports
 * of its own so any shared file (score.ts, finalize.ts) can log without an import cycle. The heavier helpers are in
 * ./jobmatchDebug.ts. Logging only: console (browser console, or the edge function's own log), never sent anywhere.
 */

// Off by default: turn on only for an investigation, and never ship it on to main.
export const DEBUG_JOBMATCH = false;

type Where = "browser" | "server" | "node";
const g = globalThis as unknown as { Deno?: unknown; window?: unknown; JOBMATCH_DEBUG_NODE?: boolean };
export const WHERE: Where = g.Deno ? "server" : g.window ? "browser" : "node";
/** Under Node (the unit tests) only when a script asks for it, so the test output stays readable. */
const on = () => DEBUG_JOBMATCH && (WHERE !== "node" || !!g.JOBMATCH_DEBUG_NODE);
export const jmEnabled = on;

/** The generation (or result view) the lines belong to. Module-wide: on the server, two requests at the same moment
 *  may share it (logging only). */
let run: { id: string; label: string; started: number } | null = null;

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

/**
 * Starts a run: every line after it carries its runId and the time. Prints "DEBUG_JOBMATCH on, runId=…" first, so a
 * console with no lines for a generation means the build has logging off (or the page reloaded into one that does),
 * never that a stage was skipped. Pass the browser's runId on the server to tie both sides' lines together. Returns the
 * runId (undefined when logging is off).
 */
export function jmRunStart(label: string, id?: string): string | undefined {
  if (!on()) return undefined;
  run = { id: id?.trim() ? id.trim().slice(0, 40) : newId(), label, started: Date.now() };
  console.log(`[JOBMATCH-DEBUG] DEBUG_JOBMATCH on, runId=${run.id} (${WHERE}) ${label} at ${new Date(run.started).toISOString()}`);
  return run.id;
}

/** The current run's id, starting one if none is open (a result opened from history, a re-check). */
export function jmRunId(label = "result view"): string | undefined {
  if (!on()) return undefined;
  return run?.id ?? jmRunStart(label);
}

/** One line: [JOBMATCH-DEBUG] <stage> (<where>) runId=<id> at=<ISO time> <JSON>. */
export function jmLog(stage: string, data: unknown): void {
  if (!on()) return;
  const id = run?.id ?? jmRunStart("no run started: lines logged outside a generation");
  const head = `[JOBMATCH-DEBUG] ${stage} (${WHERE}) runId=${id} at=${new Date().toISOString()}`;
  try {
    console.log(`${head} ${typeof data === "string" ? data : JSON.stringify(data, null, 2)}`);
  } catch (e) {
    console.log(`${head} <could not log: ${String(e)}>`);
  }
}

/** Runs a logging block only when logging is on; never throws. */
export function jmTry(stage: string, fn: () => void): void {
  if (!on()) return;
  try {
    fn();
  } catch (e) {
    jmLog(stage, { loggingError: String(e) });
  }
}
