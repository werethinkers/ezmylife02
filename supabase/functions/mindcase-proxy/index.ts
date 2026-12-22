// Server-side gateway to the Mindcase Web Data API (https://api.mindcase.co/v1), used for
// - "Import from LinkedIn URL" / "Import job posts" (linkedin/profiles, linkedin/jobs): LinkedIn Profile
//   Makeover and Job Hunt Command Centre;
// - "Find my business on Google Maps" (google-maps/places, google-maps/reviews): Google Business setup and
//   the business-website builder (/create/<id>, reached from /make/<id>);
// - "Fetch live competitor / market data" ("market": india-funding/companies + india-funding/rounds +
//   similarweb/traffic): Startup Analyser, Market Sizing Lab and Pitch Deck Builder.
//
// - The key is read here only, from MINDCASE_API_KEY, and never sent to the browser.
// - Signed-in people only. Free to them (no credits), so each person has a daily cap (DAILY_LIMIT).
// - Not an open proxy: the browser names one of PROXY_REQUESTS and gives a URL, a search or a sector; the
//   params sent to Mindcase are built in _shared/mindcase.ts, checked against the live schema, and capped
//   (1 profile, 3 jobs, 1–5 places, 5 reviews, 5 companies, 5 rounds, 3 websites).
// - Answers are cached for 24 hours (public.mindcase_cache), so importing the same profile or search
//   again costs nothing, and the person's cap is not used.
// - Each run carries an Idempotency-Key derived from the person, their click and the params, so a
//   retried request never starts (or pays for) a second run.
// Tables and the cap function: supabase/migrations/20261222120000_mindcase_proxy.sql.
import { corsHeaders, json } from "../_shared/http.ts";
import { identify } from "../_shared/billing.ts";
import { cacheKey } from "../_shared/answerCache.ts";
import {
  failure,
  failureFromHttp,
  failureFromJob,
  PENDING_STATUSES,
  planKey,
  planRun,
  schemaProblem,
  shapeRows,
  trafficPlan,
  type FundedCompany,
  type FundingRound,
  type MarketData,
  type MarketPlan,
  type MindcaseEndpoint,
  type ProxyFailure,
  type ProxyRequest,
  type RunPlan,
  type SiteTraffic,
} from "../_shared/mindcase.ts";

const MINDCASE_BASE = "https://api.mindcase.co/v1";
/** Live fetches per person per 24 hours, across every endpoint (one button press is one fetch, even when it needs
 *  several runs). Answers served from the cache don't count. */
export const DAILY_LIMIT = 15;
const CACHE_HOURS = 24;
/** A run that outlasted the wait is looked up again (not started again) for this long. */
const PENDING_MINUTES = 15;
const WAIT_SECONDS = 50;
const SCHEMA_HOURS = 6;

const env = (k: string) => Deno.env.get(k)?.trim() ?? "";
const db = () => {
  const key = env("SUPABASE_SERVICE_ROLE_KEY");
  return { url: env("SUPABASE_URL"), headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" } };
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function fail(f: ProxyFailure): Response {
  if (f.log) console.error(f.log);
  const { log: _log, ...body } = f;
  return json(body, f.status, f.retry_after ? { "Retry-After": String(f.retry_after) } : {});
}

// ───── 24-hour cache (service role only) ─────

interface CacheRow {
  status: "done" | "running";
  data: unknown;
  job_id: string | null;
  created_at: string;
}

async function readCache(key: string): Promise<CacheRow | null> {
  const { url, headers } = db();
  if (!url) return null;
  try {
    const since = new Date(Date.now() - CACHE_HOURS * 3_600_000).toISOString();
    const r = await fetch(`${url}/rest/v1/mindcase_cache?key=eq.${key}&created_at=gte.${encodeURIComponent(since)}&select=status,data,job_id,created_at`, { headers });
    if (!r.ok) return null;
    const [row] = (await r.json()) as CacheRow[];
    if (!row) return null;
    // A run that never finished is not worth waiting on after a while: start a fresh one.
    if (row.status === "running" && Date.now() - Date.parse(row.created_at) > PENDING_MINUTES * 60_000) return null;
    return row;
  } catch {
    return null;
  }
}

async function writeCache(key: string, endpoint: MindcaseEndpoint, userId: string, row: { status: "done" | "running"; data?: unknown; job_id?: string }) {
  const { url, headers } = db();
  if (!url) return;
  try {
    await fetch(`${url}/rest/v1/mindcase_cache?on_conflict=key`, {
      method: "POST",
      headers: { ...headers, Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ key, endpoint, status: row.status, data: row.data ?? null, job_id: row.job_id ?? null, created_by: userId, created_at: new Date().toISOString() }),
    });
  } catch {
    /* caching is best effort */
  }
}

async function dropCache(key: string) {
  const { url, headers } = db();
  if (!url) return;
  try {
    await fetch(`${url}/rest/v1/mindcase_cache?key=eq.${key}`, { method: "DELETE", headers });
  } catch {
    /* best effort: a stale "running" row expires after PENDING_MINUTES anyway */
  }
}

/** Takes one of the person's paid runs for today: true when allowed, false at the cap, null when the check itself failed. */
async function takeRun(userId: string, endpoint: MindcaseEndpoint): Promise<boolean | null> {
  const { url, headers } = db();
  if (!url) return null;
  try {
    const r = await fetch(`${url}/rest/v1/rpc/mindcase_take_call`, {
      method: "POST",
      headers,
      body: JSON.stringify({ _user_id: userId, _endpoint: endpoint, _max: DAILY_LIMIT }),
    });
    if (!r.ok) {
      console.error(`mindcase_take_call failed (${r.status}): ${(await r.text()).slice(0, 200)}`);
      return null;
    }
    return (await r.json()) === true;
  } catch (e) {
    console.error("mindcase_take_call failed", e);
    return null;
  }
}

// ───── live schema check (free, no key; kept per instance for a few hours) ─────

const schemas = new Map<MindcaseEndpoint, { at: number; schema: unknown }>();

/** Why the plan's params don't fit the endpoint's live schema, or null. A schema that can't be read doesn't block the run. */
async function liveSchemaProblem(plan: RunPlan): Promise<string | null> {
  let hit = schemas.get(plan.endpoint);
  if (!hit || Date.now() - hit.at > SCHEMA_HOURS * 3_600_000) {
    try {
      const r = await fetch(`${MINDCASE_BASE}/data/${plan.endpoint}`, { signal: AbortSignal.timeout(5000) });
      if (!r.ok) return null;
      hit = { at: Date.now(), schema: await r.json() };
      schemas.set(plan.endpoint, hit);
    } catch {
      return null;
    }
  }
  return schemaProblem(plan, hit.schema);
}

// ───── Mindcase calls ─────

type Outcome = { kind: "done"; data: unknown } | { kind: "pending"; jobId: string } | { kind: "fail"; failure: ProxyFailure };

async function readBody(r: Response): Promise<unknown> {
  try {
    return await r.json();
  } catch {
    return null;
  }
}

const retryAfterOf = (r: Response) => {
  const n = Number(r.headers.get("retry-after"));
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

/** A finished job's body (run with ?wait=true, or the job results) as an outcome. */
function settle(plan: RunPlan, body: unknown): Outcome {
  const job = (body && typeof body === "object" ? body : {}) as { status?: string; job_id?: string; data?: unknown };
  if (job.status && PENDING_STATUSES.has(job.status)) {
    return job.job_id ? { kind: "pending", jobId: job.job_id } : { kind: "fail", failure: failure("busy", plan.endpoint, { log: "mindcase: running job without job_id" }) };
  }
  if (job.status && job.status !== "completed") return { kind: "fail", failure: failureFromJob(plan.endpoint, body) };
  const data = shapeRows(plan, job.data);
  return data ? { kind: "done", data } : { kind: "fail", failure: failure("not_found", plan.endpoint) };
}

async function startRun(plan: RunPlan, apiKey: string, idempotencyKey: string): Promise<Outcome> {
  // One retry, with the same Idempotency-Key, when Mindcase says a retry is safe and soon.
  for (let attempt = 0; ; attempt++) {
    let r: Response;
    try {
      r = await fetch(`${MINDCASE_BASE}/data/${plan.endpoint}/run?wait=true&wait_timeout=${WAIT_SECONDS}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
        body: JSON.stringify({ params: plan.params }),
        signal: AbortSignal.timeout((WAIT_SECONDS + 10) * 1000),
      });
    } catch (e) {
      if (attempt === 0) continue;
      return { kind: "fail", failure: failure("busy", plan.endpoint, { log: `mindcase ${plan.endpoint} fetch failed: ${e instanceof Error ? e.message : e}` }) };
    }
    const body = await readBody(r);
    if (r.ok) return settle(plan, body);
    const f = failureFromHttp(plan.endpoint, r.status, body, retryAfterOf(r));
    const retryable = (body as { error?: { retryable?: boolean } } | null)?.error?.retryable === true || r.status >= 500;
    if (attempt === 0 && retryable && f.error !== "not_configured" && f.error !== "unavailable" && (f.retry_after ?? 1) <= 3) {
      await sleep((f.retry_after ?? 1) * 1000);
      continue;
    }
    return { kind: "fail", failure: f };
  }
}

/** A run that was still going: its results if it has finished. */
async function jobResults(plan: RunPlan, apiKey: string, jobId: string): Promise<Outcome> {
  try {
    const r = await fetch(`${MINDCASE_BASE}/jobs/${encodeURIComponent(jobId)}/results`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(15_000),
    });
    const body = await readBody(r);
    if (r.status === 409) return { kind: "pending", jobId }; // job_not_ready
    if (!r.ok) return { kind: "fail", failure: failureFromHttp(plan.endpoint, r.status, body, retryAfterOf(r)) };
    const b = (body ?? {}) as { status?: string; job_id?: string };
    return settle(plan, { ...b, job_id: b.job_id ?? jobId });
  } catch {
    return { kind: "pending", jobId };
  }
}

/** Waits a little longer for a run that outlasted ?wait=true (a few polls, about 2 seconds apart). */
async function waitFor(plan: RunPlan, apiKey: string, jobId: string, polls: number): Promise<Outcome> {
  let out: Outcome = { kind: "pending", jobId };
  for (let i = 0; i < polls && out.kind === "pending"; i++) {
    await sleep(2000);
    out = await jobResults(plan, apiKey, jobId);
  }
  return out;
}

async function idempotencyKeyFor(userId: string, requestId: unknown, cacheKeyHex: string): Promise<string> {
  const click = typeof requestId === "string" && /^[\w.-]{8,64}$/.test(requestId) ? requestId : crypto.randomUUID();
  return `ez-${(await cacheKey("mindcase-run", userId, click, cacheKeyHex)).slice(0, 48)}`;
}

type Result = { ok: true; data: Record<string, unknown>; cached: boolean } | { ok: false; failure: ProxyFailure };

interface RunContext {
  userId: string;
  apiKey: string;
  requestId: unknown;
  /** Takes the request's one slot of the daily cap (at most once per request, however many runs it needs). */
  slot: () => Promise<ProxyFailure | null>;
  endpoint: ProxyRequest;
}

/** One Mindcase run, answered from the 24-hour cache when it can be; otherwise checked, counted and paid for once. */
async function execute(plan: RunPlan, ctx: RunContext): Promise<Result> {
  const key = await cacheKey("mindcase", planKey(plan));
  const cached = await readCache(key);
  if (cached?.status === "done" && cached.data) return { ok: true, data: cached.data as Record<string, unknown>, cached: true };

  let outcome: Outcome;
  let running = false;
  if (cached?.status === "running" && cached.job_id) {
    running = true;
    // Someone already started this run: look it up rather than pay for it again.
    outcome = await jobResults(plan, ctx.apiKey, cached.job_id);
  } else {
    const problem = await liveSchemaProblem(plan);
    if (problem) return { ok: false, failure: failure("unavailable", ctx.endpoint, { log: `mindcase schema changed: ${problem}` }) };
    const denied = await ctx.slot();
    if (denied) return { ok: false, failure: denied };
    outcome = await startRun(plan, ctx.apiKey, await idempotencyKeyFor(ctx.userId, ctx.requestId, key));
    if (outcome.kind === "pending") {
      running = true;
      await writeCache(key, plan.endpoint, ctx.userId, { status: "running", job_id: outcome.jobId });
      outcome = await waitFor(plan, ctx.apiKey, outcome.jobId, 5);
    }
  }

  if (outcome.kind === "done") {
    await writeCache(key, plan.endpoint, ctx.userId, { status: "done", data: outcome.data });
    return { ok: true, data: outcome.data as Record<string, unknown>, cached: false };
  }
  if (outcome.kind === "pending") return { ok: false, failure: failure("pending", ctx.endpoint) };
  // The run is over without a result: the next try starts afresh instead of reading this one again.
  if (running) await dropCache(key);
  return { ok: false, failure: outcome.failure };
}

/** How much a failure matters when the market bundle reports one: a reason to stop outranks "nothing found". */
const WEIGHT: Record<string, number> = { pending: 6, not_configured: 5, unavailable: 5, daily_limit: 4, rate_limited: 3, busy: 2, invalid: 1, not_found: 0 };

/**
 * "Fetch live competitor / market data": India Funding companies and rounds for the sector (free datasets, run
 * side by side), then web traffic for up to 3 competitor sites (the ones named, else the funded companies' own).
 * Whatever came back is returned; it fails only when nothing did.
 */
async function runMarket(m: MarketPlan, ctx: RunContext, now: Date): Promise<Response> {
  const [companies, rounds] = await Promise.all([execute(m.companies, ctx), execute(m.rounds, ctx)]);
  const comps = companies.ok ? ((companies.data.companies ?? []) as FundedCompany[]) : [];
  const domains = m.domains.length ? m.domains : comps.map((c) => c.website).filter(Boolean);
  const traffic = domains.length ? await execute(trafficPlan(domains), ctx) : null;
  const parts = [companies, rounds, traffic].filter((x): x is Result => !!x);

  const failures = parts.filter((p): p is { ok: false; failure: ProxyFailure } => !p.ok).map((p) => p.failure);
  const worst = failures.sort((a, b) => (WEIGHT[b.error] ?? 0) - (WEIGHT[a.error] ?? 0))[0];
  // Still running somewhere: ask the browser to come back (the finished parts are cached by then).
  if (worst?.error === "pending") return fail(worst);
  const market: MarketData = {
    sector: m.sector,
    fetchedAt: now.toISOString(),
    companies: comps,
    rounds: rounds.ok ? ((rounds.data.rounds ?? []) as FundingRound[]) : [],
    traffic: traffic?.ok ? ((traffic.data.traffic ?? []) as SiteTraffic[]) : [],
  };
  if (!market.companies.length && !market.rounds.length && !market.traffic.length) {
    return fail(worst && worst.error !== "not_found" ? worst : failure("not_found", "market"));
  }
  for (const f of failures) if (f.log) console.error(f.log);
  return json({ ok: true, endpoint: "market", cached: parts.every((p) => p.ok && p.cached), market });
}

export async function handleMindcase(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const caller = await identify(req);
  if (!caller?.userId) return json({ error: "sign_in_required", message: "Sign in to fetch live data." }, 401);
  const userId = caller.userId;

  let body: Record<string, unknown> | null = null;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    body = null;
  }
  const now = new Date();
  const planned = planRun(body, now);
  if ("error" in planned) return json(planned, planned.error === "unknown_endpoint" ? 400 : 422);
  const endpoint: ProxyRequest = "market" in planned ? "market" : (planned.plan.endpoint as ProxyRequest);

  const apiKey = env("MINDCASE_API_KEY");
  if (!apiKey) return fail(failure("not_configured", endpoint, { log: "MINDCASE_API_KEY is not set" }));

  let taken: Promise<ProxyFailure | null> | null = null;
  const ctx: RunContext = {
    userId,
    apiKey,
    requestId: body?.request_id,
    endpoint,
    slot: () =>
      (taken ??= takeRun(userId, endpoint).then((allowed) =>
        allowed === null
          ? failure("unavailable", endpoint, { log: "mindcase daily cap unavailable (is the mindcase_proxy migration applied?)" })
          : allowed
            ? null
            : failure("daily_limit", endpoint, { limit: DAILY_LIMIT }),
      )),
  };

  if ("market" in planned) return await runMarket(planned.market, ctx, now);
  const r = await execute(planned.plan, ctx);
  return r.ok ? json({ ok: true, endpoint, cached: r.cached, ...r.data }) : fail(r.failure);
}

Deno.serve(handleMindcase);
