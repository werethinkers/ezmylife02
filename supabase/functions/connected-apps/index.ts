// Connected apps (Route 2): customers connect their own accounts in other apps straight to each app
// maker's MCP server, and Ezyourlife calls that server for them. See docs/connected-apps.md.
//
// GET  ?code=…&state=…      the app maker's sign-in page sends the person back here
// GET  /client.json         Ezyourlife's OAuth client ID document (servers that accept one need no setup)
// POST { action }           directory | mine | connect | save_token | disconnect | tools | call | plan | activity
//                           probe / seed / selftest (directory check and live test, need the Vault probe token)
//
// Workflows and other edge functions: sign in as the person (their access token), or call from
// another edge function with the service-role key plus { user_id } to act for that person.
// plan { slug, request, context? } turns a request in words into one tool call for the app;
// the caller shows it and runs it with call (a tool that changes things should be confirmed).
//
// Nothing here charges credits. Tokens are sealed with AES-GCM; the key lives in Vault.
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";
import { corsHeaders, json } from "../_shared/http.ts";
import { chat, parseJson } from "../_shared/llm.ts";
import {
  authorizeUrl, type AuthServerMeta, type ClientReg, discover, discoverFromChallenge, type Discovery, exchangeCode, McpError, McpSession,
  pkce, randomToken, refreshTokens, registerClient, revokeToken,
} from "../_shared/mcpClient.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const SITE = Deno.env.get("SITE_URL") ?? "https://ezyourlife.com";
const FN_URL = `${SUPABASE_URL}/functions/v1/connected-apps`;
const REDIRECT_URI = Deno.env.get("CONNECTED_APPS_REDIRECT_URI") ?? FN_URL;
// Where our client ID document is served. Can move to https://ezyourlife.com/oauth/client.json later;
// the document's client_id must equal this address exactly.
const CLIENT_ID_URL = Deno.env.get("CONNECTED_APPS_CLIENT_ID_URL") ?? `${FN_URL}/client.json`;
const BACK = `${SITE}/connected-apps`;
const FLOW_MS = 15 * 60_000;

const db = createClient(SUPABASE_URL, SERVICE_ROLE, { auth: { persistSession: false } });
// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;
const fail = (status: number, error: string, message = error, extra: Row = {}) => json({ error, message, ...extra }, status);

/** The signed-in person behind a request (same check as _shared/billing.ts, without its imports). */
async function identify(req: Request): Promise<{ userId: string } | null> {
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!token || token === SERVICE_ROLE) return null;
  try {
    const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { authorization: `Bearer ${token}`, apikey: SERVICE_ROLE } });
    if (!r.ok) return null;
    const u = await r.json();
    return u?.id ? { userId: String(u.id) } : null;
  } catch {
    return null;
  }
}

interface App { slug: string; name: string; server_url: string }
/** An app from the directory table. Only these server addresses can ever be connected. */
async function appFor(slug: string): Promise<App | null> {
  if (!/^[a-z0-9][a-z0-9._-]{0,120}$/i.test(slug)) return null;
  const { data } = await db.from("connector_status").select("slug,name,server_url").eq("slug", slug).maybeSingle();
  return data ?? null;
}

function clientDocument() {
  return {
    client_id: CLIENT_ID_URL,
    client_name: "Ezyourlife",
    client_uri: SITE,
    logo_uri: `${SITE}/favicon.png`,
    policy_uri: `${SITE}/privacy`,
    tos_uri: `${SITE}/terms`,
    redirect_uris: [REDIRECT_URI],
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    token_endpoint_auth_method: "none",
  };
}

// ---------- sealing (AES-256-GCM, key from Vault) ----------
let keyPromise: Promise<CryptoKey> | null = null;
function aesKey(): Promise<CryptoKey> {
  keyPromise ??= (async () => {
    const env = Deno.env.get("CONNECTED_APPS_TOKEN_KEY");
    let hexKey = env ?? "";
    if (!hexKey) {
      const { data, error } = await db.rpc("connected_apps_token_key");
      if (error) throw new Error(`Token key unavailable: ${error.message}`);
      hexKey = String(data ?? "");
    }
    if (!/^[0-9a-f]{64}$/i.test(hexKey)) throw new Error("connected_apps_token_key is missing");
    const raw = new Uint8Array(hexKey.match(/../g)!.map((x) => parseInt(x, 16)));
    return await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
  })();
  keyPromise.catch(() => { keyPromise = null; });
  return keyPromise;
}
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function seal(text: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const enc = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(), new TextEncoder().encode(text)));
  return `${b64(iv)}.${b64(enc)}`;
}
async function unseal(blob: string | null | undefined): Promise<string | null> {
  if (!blob) return null;
  const [iv, enc] = blob.split(".");
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, await aesKey(), unb64(enc)));
}

async function logEvent(userId: string, slug: string, event: string, ok = true, extra: { tool?: string; detail?: string } = {}) {
  await db.from("connected_app_events").insert({ user_id: userId, slug, event, ok, tool: extra.tool ?? null, detail: extra.detail?.slice(0, 300) ?? null });
}

// ---------- the directory ----------
async function directory() {
  const { data, error } = await db.from("connector_status")
    .select("slug,name,categories,one_liner,popular_rank,auth_kind,tools_count")
    .order("popular_rank", { ascending: true, nullsFirst: false }).order("name");
  if (error) return fail(500, "directory_failed", error.message);
  return json({ apps: data ?? [] });
}

async function mine(uid: string) {
  const { data } = await db.from("connected_apps").select("id,slug,status,auth_kind,scopes,consented_at,connected_at,last_used_at,last_error").eq("user_id", uid).order("connected_at", { ascending: false });
  return json({ connections: data ?? [] });
}

async function activity(uid: string) {
  const { data } = await db.from("connected_app_events").select("slug,event,tool,ok,detail,at").eq("user_id", uid).order("at", { ascending: false }).limit(100);
  return json({ events: data ?? [] });
}

// ---------- OAuth clients ----------
async function clientFor(as: AuthServerMeta, kind: string): Promise<ClientReg & { method: string }> {
  const { data: have } = await db.from("connector_clients").select("*").eq("auth_server", as.issuer).maybeSingle();
  if (have && have.redirect_uri === REDIRECT_URI) {
    return { method: have.method, client_id: have.client_id, client_secret: await unseal(have.client_secret), token_auth_method: have.token_auth_method };
  }
  if (kind === "oauth_cimd") {
    const reg = { method: "cimd", client_id: CLIENT_ID_URL, client_secret: null, token_auth_method: "none" };
    await db.from("connector_clients").upsert({ auth_server: as.issuer, method: "cimd", client_id: CLIENT_ID_URL, token_auth_method: "none", redirect_uri: REDIRECT_URI });
    return reg;
  }
  if (kind === "oauth_dcr") {
    const doc = clientDocument();
    const reg = await registerClient(fetch, as, {
      client_name: doc.client_name, client_uri: doc.client_uri, logo_uri: doc.logo_uri, policy_uri: doc.policy_uri, tos_uri: doc.tos_uri, redirect_uris: doc.redirect_uris,
    });
    await db.from("connector_clients").upsert({
      auth_server: as.issuer, method: "dcr", client_id: reg.client_id, client_secret: reg.client_secret ? await seal(reg.client_secret) : null,
      token_auth_method: reg.token_auth_method, redirect_uri: REDIRECT_URI,
    });
    return { method: "dcr", ...reg };
  }
  throw Object.assign(new Error("needs_registration"), { code: "needs_registration" });
}

async function storedClient(authServer: string | null): Promise<ClientReg | null> {
  if (!authServer) return null;
  const { data } = await db.from("connector_clients").select("*").eq("auth_server", authServer).maybeSingle();
  if (!data) return null;
  return { client_id: data.client_id, client_secret: await unseal(data.client_secret), token_auth_method: data.token_auth_method };
}

// ---------- connect ----------
async function saveStatus(slug: string, d: Discovery, toolsCount: number | null = null) {
  await db.from("connector_status").update({
    auth_kind: d.kind, auth_server: d.authServer?.issuer ?? null, scopes: d.scopes ?? [],
    server_name: d.serverName ?? null, tools_count: toolsCount, detail: d.detail ?? null, checked_at: new Date().toISOString(),
  }).eq("slug", slug);
}

const REFUSALS: Record<string, string> = {
  claude_only: "This app only works inside Claude, so it can't be connected here.",
  unreachable: "We couldn't reach this app's server just now. Try again in a little while.",
  error: "This app's server didn't answer the way we expected, so it can't be connected yet.",
  oauth_needs_registration: "This app needs Ezyourlife to be registered with its maker first. We're on it.",
};

async function connect(uid: string, body: Row) {
  const slug = String(body.slug ?? "");
  const app = await appFor(slug);
  if (!app) return fail(404, "unknown_app", "We don't know that app.");
  if (body.consent !== true) return fail(400, "consent_required", "Please agree to connect first.");
  const d = await discover(app.server_url);
  await saveStatus(slug, d);
  if (REFUSALS[d.kind]) return fail(409, d.kind, REFUSALS[d.kind]);
  const consentedAt = new Date().toISOString();
  await logEvent(uid, slug, "consent", true, { detail: d.kind });

  if (d.kind === "open") {
    await db.from("connected_apps").upsert({ user_id: uid, slug, server_url: app.server_url, status: "connected", auth_kind: "open", consented_at: consentedAt, connected_at: consentedAt, last_error: null }, { onConflict: "user_id,slug" });
    await logEvent(uid, slug, "connected");
    return json({ ok: true, connected: true });
  }
  if (d.kind === "token") return json({ ok: true, needs: "token", message: `Paste the API key or access token from your ${app.name} account.` });

  const as = d.authServer!;
  let client: ClientReg & { method: string };
  try {
    client = await clientFor(as, d.kind);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await logEvent(uid, slug, "connect_failed", false, { detail: msg });
    if (msg === "needs_registration") return fail(409, "oauth_needs_registration", REFUSALS.oauth_needs_registration);
    return fail(502, "registration_failed", `${app.name} didn't accept Ezyourlife's sign-in request (${msg}).`);
  }
  const { verifier, challenge } = await pkce();
  const state = randomToken(24);
  const { error } = await db.from("connected_app_flows").insert({
    state, user_id: uid, slug, code_verifier: await seal(verifier), auth_server: as.issuer, token_endpoint: as.token_endpoint,
    revocation_endpoint: as.revocation_endpoint ?? null, client_id: client.client_id, redirect_uri: REDIRECT_URI, resource: d.resource,
    scopes: d.scopes ?? [], consented_at: consentedAt,
  });
  if (error) return fail(500, "save_failed", error.message);
  return json({ ok: true, url: authorizeUrl(as, { clientId: client.client_id, redirectUri: REDIRECT_URI, state, challenge, resource: d.resource, scopes: d.scopes ?? [] }) });
}

/** The app maker sends the person back here after they agree (or say no). */
async function callback(url: URL): Promise<Response> {
  const back = (q: Record<string, string>) => Response.redirect(`${BACK}?${new URLSearchParams(q)}`, 302);
  const state = url.searchParams.get("state") ?? "";
  if (!state) return back({ error: "expired" });
  const { data: flow } = await db.from("connected_app_flows").select("*").eq("state", state).maybeSingle();
  if (!flow) return back({ error: "expired" });
  await db.from("connected_app_flows").delete().eq("state", state);
  const slug = flow.slug as string;
  if (Date.now() - new Date(flow.created_at).getTime() > FLOW_MS) return back({ error: "expired", app: slug });
  const code = url.searchParams.get("code");
  if (!code) {
    await logEvent(flow.user_id, slug, "connect_failed", false, { detail: url.searchParams.get("error") ?? "no code" });
    return back({ error: "denied", app: slug });
  }
  try {
    const client = (await storedClient(flow.auth_server)) ?? { client_id: flow.client_id, client_secret: null, token_auth_method: "none" };
    const tok = await exchangeCode(fetch, flow.token_endpoint, client, { code, redirectUri: flow.redirect_uri, verifier: (await unseal(flow.code_verifier))!, resource: flow.resource });
    const app = await appFor(slug);
    if (!app) throw new Error("app no longer listed");
    const { data: conn, error } = await db.from("connected_apps").upsert({
      user_id: flow.user_id, slug, server_url: app.server_url, status: "connected", auth_kind: "oauth", scopes: tok.scope ? tok.scope.split(/\s+/) : flow.scopes,
      consented_at: flow.consented_at, connected_at: new Date().toISOString(), last_error: null,
    }, { onConflict: "user_id,slug" }).select("id").single();
    if (error || !conn) throw new Error(error?.message ?? "save failed");
    await db.from("connected_app_tokens").upsert({
      connection_id: conn.id, access_token: await seal(tok.access_token), refresh_token: tok.refresh_token ? await seal(tok.refresh_token) : null,
      expires_at: tok.expires_in ? Date.now() + Number(tok.expires_in) * 1000 : null, auth_server: flow.auth_server, token_endpoint: flow.token_endpoint,
      revocation_endpoint: flow.revocation_endpoint, client_id: client.client_id, resource: flow.resource,
    });
    await logEvent(flow.user_id, slug, "connected");
    return back({ connected: slug });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("connected-apps callback", slug, msg);
    await logEvent(flow.user_id, slug, "connect_failed", false, { detail: msg });
    return back({ error: "failed", app: slug });
  }
}

/** For apps that sign in with a key or token the customer copies from their account. */
async function saveToken(uid: string, body: Row) {
  const slug = String(body.slug ?? "");
  const app = await appFor(slug);
  const token = String(body.token ?? "").trim();
  if (!app) return fail(404, "unknown_app", "We don't know that app.");
  if (body.consent !== true) return fail(400, "consent_required", "Please agree to connect first.");
  if (token.length < 8 || token.length > 4000) return fail(400, "bad_token", "That key doesn't look right.");
  const s = new McpSession(app.server_url, token);
  try {
    await s.initialize();
    await s.listTools();
  } catch (e) {
    const msg = e instanceof McpError && (e.status === 401 || e.status === 403) ? `${app.name} didn't accept that key.` : `We couldn't check that key with ${app.name}.`;
    await logEvent(uid, slug, "connect_failed", false, { detail: e instanceof Error ? e.message : String(e) });
    return fail(400, "token_rejected", msg);
  } finally {
    await s.close();
  }
  const now = new Date().toISOString();
  const { data: conn, error } = await db.from("connected_apps").upsert({ user_id: uid, slug, server_url: app.server_url, status: "connected", auth_kind: "token", consented_at: now, connected_at: now, last_error: null }, { onConflict: "user_id,slug" }).select("id").single();
  if (error || !conn) return fail(500, "save_failed", error?.message ?? "save failed");
  await db.from("connected_app_tokens").upsert({ connection_id: conn.id, access_token: await seal(token), refresh_token: null, expires_at: null });
  await logEvent(uid, slug, "consent", true, { detail: "token" });
  await logEvent(uid, slug, "connected");
  return json({ ok: true, connected: true });
}

async function disconnect(uid: string, body: Row) {
  const slug = String(body.slug ?? "");
  const { data: conn } = await db.from("connected_apps").select("id").eq("user_id", uid).eq("slug", slug).maybeSingle();
  if (!conn) return json({ ok: true });
  const { data: t } = await db.from("connected_app_tokens").select("*").eq("connection_id", conn.id).maybeSingle();
  let revoked = false;
  if (t?.revocation_endpoint) {
    const client = (await storedClient(t.auth_server)) ?? { client_id: t.client_id, client_secret: null, token_auth_method: "none" };
    const refresh = await unseal(t.refresh_token).catch(() => null);
    const access = await unseal(t.access_token).catch(() => null);
    if (refresh) revoked = await revokeToken(fetch, t.revocation_endpoint, client, refresh, "refresh_token");
    if (access) revoked = (await revokeToken(fetch, t.revocation_endpoint, client, access, "access_token")) || revoked;
  }
  await db.from("connected_apps").delete().eq("id", conn.id); // tokens go with it (on delete cascade)
  await logEvent(uid, slug, "disconnected", true, { detail: revoked ? "keys deleted and revoked at the app" : "keys deleted" });
  return json({ ok: true, revoked });
}

// ---------- calling the app ----------
async function accessToken(conn: Row, force = false): Promise<string | null> {
  if (conn.auth_kind === "open") return null;
  const { data: t } = await db.from("connected_app_tokens").select("*").eq("connection_id", conn.id).maybeSingle();
  if (!t) throw new McpError("reconnect", 401, "reconnect");
  if (conn.auth_kind === "token") return await unseal(t.access_token);
  const fresh = t.expires_at == null || Number(t.expires_at) > Date.now() + 60_000;
  if (fresh && !force) return await unseal(t.access_token);
  const refresh = await unseal(t.refresh_token);
  if (!refresh) {
    if (fresh) return await unseal(t.access_token);
    throw new McpError("reconnect", 401, "reconnect");
  }
  const client = (await storedClient(t.auth_server)) ?? { client_id: t.client_id, client_secret: null, token_auth_method: "none" };
  try {
    const tok = await refreshTokens(fetch, t.token_endpoint, client, refresh, t.resource);
    await db.from("connected_app_tokens").update({
      access_token: await seal(tok.access_token), refresh_token: tok.refresh_token ? await seal(tok.refresh_token) : t.refresh_token,
      expires_at: tok.expires_in ? Date.now() + Number(tok.expires_in) * 1000 : null,
    }).eq("connection_id", conn.id);
    return tok.access_token;
  } catch (e) {
    console.error("connected-apps refresh", conn.slug, e instanceof Error ? e.message : e);
    throw new McpError("reconnect", 401, "reconnect");
  }
}

async function withSession<T>(uid: string, slug: string, use: (s: McpSession) => Promise<T>): Promise<Response | T> {
  const { data: conn } = await db.from("connected_apps").select("*").eq("user_id", uid).eq("slug", slug).maybeSingle();
  if (!conn) return fail(404, "not_connected", "Connect this app first.");
  const run = async (force: boolean) => {
    const s = new McpSession(conn.server_url, await accessToken(conn, force));
    try {
      await s.initialize();
      return await use(s);
    } finally {
      await s.close();
    }
  };
  try {
    let out: T;
    try {
      out = await run(false);
    } catch (e) {
      if (e instanceof McpError && e.status === 401 && conn.auth_kind === "oauth" && e.code !== "reconnect") out = await run(true);
      else throw e;
    }
    await db.from("connected_apps").update({ last_used_at: new Date().toISOString(), last_error: null, status: "connected" }).eq("id", conn.id);
    return out;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (e instanceof McpError && (e.status === 401 || e.status === 403) && conn.auth_kind === "open") {
      // It looked open but wants the person's sign-in to run tools: learn how, and ask them to connect again.
      const d = await discoverFromChallenge(conn.server_url, e.status, e.wwwAuthenticate).catch(() => null);
      if (d) await saveStatus(slug, { ...d, detail: `Tools need sign-in (${d.kind})` });
      await db.from("connected_apps").delete().eq("id", conn.id);
      await logEvent(uid, slug, "reconnect_needed", false, { detail: "app asked for a sign-in" });
      return fail(409, "reconnect", "This app wants you to sign in before it does anything. Connect it again to sign in.");
    }
    if (e instanceof McpError && e.status === 401) {
      await db.from("connected_apps").update({ status: "needs_reconnect", last_error: "Sign-in expired" }).eq("id", conn.id);
      await logEvent(uid, slug, "reconnect_needed", false);
      return fail(409, "reconnect", "Your sign-in to this app has expired. Connect it again.");
    }
    await db.from("connected_apps").update({ last_error: msg.slice(0, 300) }).eq("id", conn.id);
    return fail(502, "app_error", msg.slice(0, 300));
  }
}

async function tools(uid: string, body: Row) {
  const slug = String(body.slug ?? "");
  const out = await withSession(uid, slug, (s) => s.listTools());
  if (out instanceof Response) return out;
  const list = (out as Row[]).map((t) => ({
    name: t.name, title: t.title ?? t.annotations?.title ?? null, description: String(t.description ?? "").slice(0, 600),
    input: t.inputSchema ?? { type: "object" }, readOnly: t.annotations?.readOnlyHint === true, destructive: t.annotations?.destructiveHint === true,
  }));
  await db.from("connector_status").update({ tools_count: list.length }).eq("slug", slug);
  return json({ ok: true, tools: list });
}

async function call(uid: string, body: Row) {
  const slug = String(body.slug ?? "");
  const tool = String(body.tool ?? "");
  if (!tool) return fail(400, "no_tool", "Pick what to run.");
  const args = body.arguments && typeof body.arguments === "object" ? body.arguments : {};
  const out = await withSession(uid, slug, (s) => s.callTool(tool, args));
  if (out instanceof Response) {
    await logEvent(uid, slug, "tool_call", false, { tool });
    return out;
  }
  const res = out as Row;
  await logEvent(uid, slug, "tool_call", !res?.isError, { tool }); // what they sent and got back is not stored
  return json({ ok: true, result: res });
}


/** Asks the model for one tool and its arguments. */
async function pickTool(all: Row[], request: string, context: string): Promise<Row> {
  const brief = all.slice(0, 80).map((t) => ({
    name: t.name, description: String(t.description ?? "").slice(0, 300), input: t.inputSchema ?? { type: "object" },
  }));
  return parseJson<Row>(await chat([
    {
      role: "system",
      content: `Today is ${new Date().toISOString().slice(0, 10)} (UTC). You pick ONE tool of a connected app to do what the person asked, and fill its arguments. Use only values from the request and the context; never invent ids, emails, amounts or dates. For "current", "now" or "latest", prefer a tool that gives live data over one that needs a date. If a required value is missing, leave it out and list it in \"missing\". If no tool fits, return {\"tool\":null,\"reason\":\"...\"}. Answer JSON only: {\"tool\":\"name\",\"arguments\":{},\"missing\":[],\"summary\":\"one plain sentence saying what will happen\"}.`,
    },
    { role: "user", content: `Tools:\n${JSON.stringify(brief)}\n\nRequest:\n${request}${context ? `\n\nContext (data from the person's workflow):\n${context}` : ""}` },
  ], { model: "google/gemini-3-flash-preview", json: true, temperature: 0.1, maxTokens: 1500 }));
}

/** Turns a request in words (a workflow step, or the person typing) into one tool call. Runs nothing. */
async function plan(uid: string, body: Row) {
  const slug = String(body.slug ?? "");
  const request = String(body.request ?? "").slice(0, 2000).trim();
  if (!request) return fail(400, "no_request", "Say what you'd like the app to do.");
  const context = typeof body.context === "string" ? body.context.slice(0, 12000) : body.context ? JSON.stringify(body.context).slice(0, 12000) : "";
  const listed = await withSession(uid, slug, (s) => s.listTools());
  if (listed instanceof Response) return listed;
  const all = listed as Row[];
  let picked: Row;
  try {
    picked = await pickTool(all, request, context);
  } catch (e) {
    return fail(502, "plan_failed", `Couldn't work out the step (${e instanceof Error ? e.message : e}).`);
  }
  const tool = all.find((t) => t.name === picked?.tool);
  if (!tool) return json({ ok: true, plan: null, reason: String(picked?.reason ?? "No tool of this app fits that request.") });
  return json({
    ok: true,
    plan: {
      tool: tool.name, arguments: picked.arguments && typeof picked.arguments === "object" ? picked.arguments : {},
      missing: Array.isArray(picked.missing) ? picked.missing.map(String) : [], summary: String(picked.summary ?? ""),
      readOnly: tool.annotations?.readOnlyHint === true, destructive: tool.annotations?.destructiveHint === true,
    },
  });
}

// ---------- directory check and seed (probe token only) ----------
async function probe(body: Row) {
  const offset = Math.max(0, Number(body.offset ?? 0));
  const limit = Math.min(60, Math.max(1, Number(body.limit ?? 30)));
  let q = db.from("connector_status").select("slug,server_url").order("slug");
  if (Array.isArray(body.slugs)) q = q.in("slug", body.slugs.map(String));
  else q = q.range(offset, offset + limit - 1);
  const { data: rows, error } = await q;
  if (error) return fail(500, "probe_failed", error.message);
  const counts: Record<string, number> = {};
  for (let i = 0; i < (rows ?? []).length; i += 10) {
    await Promise.all(rows!.slice(i, i + 10).map(async ({ slug, server_url }: Row) => {
      let d: Discovery;
      try { d = await discover(server_url); } catch (e) { d = { kind: "error", serverUrl: server_url, resource: server_url, scopes: [], detail: String(e).slice(0, 200) }; }
      const m = d.kind === "open" ? d.detail?.match(/^(\d+) tools/) : null;
      await saveStatus(slug, d, m ? Number(m[1]) : null);
      counts[d.kind] = (counts[d.kind] ?? 0) + 1;
    }));
  }
  return json({ ok: true, checked: rows?.length ?? 0, counts });
}

/**
 * Live check of the whole path (list tools, plan, call) against an app that needs no sign-in.
 * Probe token only. Runs the planned tool only when the app marks it read-only; stores nothing.
 */
async function selftest(body: Row) {
  const app = await appFor(String(body.slug ?? ""));
  if (!app) return fail(404, "unknown_app");
  const request = String(body.request ?? "").slice(0, 500);
  const s = new McpSession(app.server_url, null);
  try {
    await s.initialize();
    const all = (await s.listTools()) as Row[];
    const picked = await pickTool(all, request, "");
    const tool = all.find((t) => t.name === picked?.tool);
    if (!tool) return json({ ok: true, tools: all.length, plan: null, reason: picked?.reason ?? null });
    const readOnly = tool.annotations?.readOnlyHint === true;
    const res = readOnly ? await s.callTool(tool.name, picked.arguments ?? {}) : null;
    const text = res ? (res.content ?? []).map((c: Row) => c.text ?? `[${c.type}]`).join("\n").slice(0, 600) : null;
    return json({ ok: true, tools: all.length, plan: { tool: tool.name, arguments: picked.arguments, summary: picked.summary, readOnly }, ran: !!res, isError: res?.isError ?? null, text });
  } catch (e) {
    return fail(502, "selftest_failed", e instanceof Error ? e.message : String(e));
  } finally {
    await s.close();
  }
}

/** Fills the directory from a gzip+base64 JSON array of [slug, name, server_url, categories, one_liner, rank]. */
async function seed(body: Row) {
  const bytes = Uint8Array.from(atob(String(body.blob ?? "")), (c) => c.charCodeAt(0));
  const text = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
  const rows = (JSON.parse(text) as Row[]).filter((r) => Array.isArray(r) && /^https:\/\//.test(String(r[2])));
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await db.from("connector_status").upsert(rows.slice(i, i + 200).map((r) => ({
      slug: String(r[0]), name: String(r[1]), server_url: String(r[2]), categories: (r[3] ?? []).map(String), one_liner: String(r[4] ?? ""), popular_rank: r[5] ?? null,
    })), { onConflict: "slug" });
    if (error) return fail(500, "seed_failed", error.message);
  }
  return json({ ok: true, seeded: rows.length });
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const url = new URL(req.url);
    if (req.method === "GET") {
      if (url.pathname.endsWith("/client.json")) {
        return new Response(JSON.stringify(clientDocument(), null, 2), { headers: { ...corsHeaders, "content-type": "application/json", "cache-control": "public, max-age=3600" } });
      }
      if (url.searchParams.has("state") || url.searchParams.has("code") || url.searchParams.has("error")) return await callback(url);
      return fail(404, "not_found");
    }
    const body = await req.json().catch(() => ({}));
    if (body.action === "directory") return await directory();
    if (body.action === "probe") {
      const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
      const { data: ok } = await db.rpc("connected_apps_probe_token_ok", { _token: token });
      if (ok !== true) return fail(401, "unauthorized");
      return body.seed ? await seed(body) : body.selftest ? await selftest(body) : await probe(body);
    }
    const bearer = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
    const asUser = bearer && SERVICE_ROLE && bearer === SERVICE_ROLE && /^[0-9a-f-]{36}$/i.test(String(body.user_id ?? ""));
    const caller = asUser ? { userId: String(body.user_id) } : await identify(req);
    if (!caller?.userId) return fail(401, "sign_in_required", "Please sign in to connect your apps.");
    switch (body.action) {
      case "mine": return await mine(caller.userId);
      case "activity": return await activity(caller.userId);
      case "connect": return await connect(caller.userId, body);
      case "save_token": return await saveToken(caller.userId, body);
      case "disconnect": return await disconnect(caller.userId, body);
      case "tools": return await tools(caller.userId, body);
      case "call": return await call(caller.userId, body);
      case "plan": return await plan(caller.userId, body);
      default: return fail(400, "unknown_action");
    }
  } catch (e) {
    console.error("connected-apps", e);
    return fail(500, "server_error", e instanceof Error ? e.message : String(e));
  }
});
