// Server tests for tool-charge: it may finish only the runs it started itself.
// Run: npm run test:server
import { served } from "./denoShim";
import "../../supabase/functions/tool-charge/index.ts";

let failed = 0;
let passed = 0;
const check = (name: string, ok: boolean, detail?: unknown) => {
  if (ok) passed++;
  else failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `\n      ${JSON.stringify(detail)}`}`);
};

type Run = { id: string; user_id: string; tool_id: string; metadata: Record<string, unknown> };
const runs = new Map<string, Run>();
let completed: { _run_id: string; _success: boolean }[] = [];
let signedIn = true;
let balanceOk = true;
let markFails = false;

(globalThis as unknown as { __supabase: unknown }).__supabase = {
  auth: { getUser: async () => (signedIn ? { data: { user: { id: "user-1" } }, error: null } : { data: { user: null }, error: { message: "no" } }) },
  rpc: async (fn: string, args: Record<string, unknown>) => {
    if (fn === "start_tool_run") {
      if (!balanceOk) return { data: { ok: false, reason: "insufficient" }, error: null };
      const id = `run-${runs.size + 1}`;
      runs.set(id, { id, user_id: String(args._uid), tool_id: String(args._tool_id), metadata: {} });
      return { data: { ok: true, run_id: id, credits_required: 2 }, error: null };
    }
    completed.push({ _run_id: String(args._run_id), _success: Boolean(args._success) });
    const mine = runs.get(String(args._run_id))?.user_id === args._uid;
    return { data: mine ? { ok: true, charged: args._success ? 2 : 0 } : { ok: false, reason: "not_found" }, error: null };
  },
  from: (table: string) => {
    const where: Record<string, unknown> = {};
    let patch: Partial<Run> | null = null;
    const find = () => [...runs.values()].find((r) => Object.entries(where).every(([k, v]) => r[k as keyof Run] === v)) ?? null;
    const q = {
      select: () => q,
      update: (p: Partial<Run>) => ((patch = p), q),
      eq: (k: string, v: unknown) => ((where[k] = v), q),
      maybeSingle: async () => ({ data: table === "tool_runs" ? find() : { tool_id: where.tool_id }, error: null }),
      then: (done: (v: { error: { message: string } | null }) => unknown) => {
        if (patch && !markFails) Object.assign(find() ?? {}, patch);
        return Promise.resolve({ error: patch && markFails ? { message: "update failed" } : null }).then(done);
      },
    };
    return q;
  },
};
globalThis.fetch = (async () => new Response("{}", { status: 200, headers: { "content-type": "application/json" } })) as typeof fetch;

const call = async (body: unknown) => {
  completed = [];
  const res = await served.handler!(new Request("https://fn.test/tool-charge", { method: "POST", headers: { Authorization: "Bearer t" }, body: JSON.stringify(body) }));
  return { status: res.status, data: await res.json() };
};

async function main() {
  check("tool-charge handler loaded", typeof served.handler === "function");

  let r = await call({ action: "start", tool_id: "pdf-tool" });
  const mine = r.data.run_id as string;
  check("1 a run started here is marked as the browser's", runs.get(mine)?.metadata.settled_by === "client", runs.get(mine));
  r = await call({ action: "complete", run_id: mine, success: true });
  check("2 the browser finishes its own run and is charged", r.status === 200 && completed.length === 1 && completed[0]._success, r);
  r = await call({ action: "complete", run_id: mine, success: false });
  check("3 the browser can report its own run as failed", r.status === 200 && completed.length === 1 && !completed[0]._success, r);

  // A paid server run (flagship-app and the rest): billing.ts starts it, so it carries no mark.
  runs.set("server-run", { id: "server-run", user_id: "user-1", tool_id: "linkedin-profile-makeover", metadata: {} });
  r = await call({ action: "complete", run_id: "server-run", success: false });
  check("4 a server run can't be marked failed from the browser", r.status === 403 && completed.length === 0, r);
  r = await call({ action: "complete", run_id: "server-run", success: true });
  check("5 nor marked succeeded", r.status === 403 && completed.length === 0, r);

  runs.set("theirs", { id: "theirs", user_id: "user-2", tool_id: "pdf-tool", metadata: { settled_by: "client" } });
  r = await call({ action: "complete", run_id: "theirs", success: false });
  check("6 another person's run stays not_found", r.status === 200 && r.data.reason === "not_found", r);

  markFails = true;
  r = await call({ action: "start", tool_id: "pdf-tool" });
  check("7 if the mark can't be saved, no run is handed to the browser", r.status === 500 && !r.data.run_id, r);
  markFails = false;

  balanceOk = false;
  r = await call({ action: "start", tool_id: "pdf-tool" });
  check("8 not enough credits: answered as before", r.status === 200 && r.data.reason === "insufficient", r);
  balanceOk = true;

  signedIn = false;
  const before = runs.size;
  r = await call({ action: "complete", run_id: mine, success: false });
  check("9 signed out: nothing is started or finished", r.status !== 200 && completed.length === 0 && runs.size === before, r);

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
