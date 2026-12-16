// A small MCP client for connecting to app makers' own servers ("connected apps", Route 2).
//
// It covers what the connected-apps function needs and nothing more:
//   - discover(): how a server signs people in (open, OAuth with a client ID document, OAuth with
//     dynamic registration, OAuth that needs a developer account, or a pasted key)
//   - the OAuth 2.1 pieces MCP uses: PKCE (S256), RFC 8707 `resource`, dynamic client registration
//     (RFC 7591), code exchange, refresh and revocation
//   - a Streamable HTTP session: initialize, tools/list, tools/call (JSON or SSE answers)
//
// Only web-standard APIs (fetch, crypto.subtle, TextEncoder), no remote imports, so the same file
// runs in Supabase's Deno and in Node for the tests in scripts/test-mcp-client.mjs.
// Spec: https://modelcontextprotocol.io/specification/2025-06-18/basic/authorization

export const PROTOCOL_VERSION = "2025-06-18";
export const CLIENT_INFO = { name: "Ezyourlife", version: "1.0.0" };

// deno-lint-ignore no-explicit-any
type Json = any;
export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

export type AuthKind =
  | "open"                     // works with no sign-in
  | "oauth_cimd"               // OAuth; the server accepts our client ID document, no setup
  | "oauth_dcr"                // OAuth; we register ourselves on first use, no setup
  | "oauth_needs_registration" // OAuth; Ezyourlife needs a developer account / app at this maker first
  | "token"                    // the customer pastes an API key or token from the app
  | "claude_only"              // runs on Claude's own hosting; not for outside apps
  | "unreachable"
  | "error";

export interface AuthServerMeta {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  registration_endpoint?: string;
  revocation_endpoint?: string;
  scopes_supported?: string[];
  code_challenge_methods_supported?: string[];
  token_endpoint_auth_methods_supported?: string[];
  client_id_metadata_document_supported?: boolean;
}

export interface Discovery {
  kind: AuthKind;
  serverUrl: string;
  resource: string;
  authServer?: AuthServerMeta;
  scopes: string[];
  serverName?: string;
  detail?: string;
}

const TIMEOUT_MS = 12_000;

async function timed(fetcher: Fetch, url: string, init: RequestInit = {}, ms = TIMEOUT_MS): Promise<Response> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetcher(url, { redirect: "follow", ...init, signal: ctl.signal });
  } finally {
    clearTimeout(t);
  }
}

/** Only plain https addresses on public hosts. Stops a directory entry or a server's metadata from
 * sending us to an internal address. */
export function safeUrl(raw: string): URL | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return null;
    const h = u.hostname.toLowerCase();
    if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") || h.endsWith(".localhost")) return null;
    if (/^\d+\.\d+\.\d+\.\d+$/.test(h) || h.includes(":") || h.startsWith("[")) return null; // bare IPs
    return u;
  } catch {
    return null;
  }
}

export function isClaudeHosted(serverUrl: string): boolean {
  const h = safeUrl(serverUrl)?.hostname ?? "";
  return h === "claude.com" || h.endsWith(".claude.com") || h.endsWith(".claude.ai") || h.endsWith(".anthropic.com");
}

// ---------- JSON-RPC over Streamable HTTP ----------

/** Reads a JSON-RPC answer that came back either as JSON or as a text/event-stream. */
export async function readRpc(r: Response, id: number | string | null): Promise<Json> {
  const type = (r.headers.get("content-type") ?? "").toLowerCase();
  if (type.includes("text/event-stream")) {
    const text = await readSse(r, id);
    return text;
  }
  const body = await r.text();
  if (!body.trim()) return null;
  const parsed = JSON.parse(body);
  if (Array.isArray(parsed)) return parsed.find((m) => m && m.id === id) ?? parsed[0];
  return parsed;
}

async function readSse(r: Response, id: number | string | null): Promise<Json> {
  if (!r.body) return null;
  const reader = r.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  let data: string[] = [];
  const flush = (): Json => {
    if (!data.length) return undefined;
    const raw = data.join("\n");
    data = [];
    try {
      const msg = JSON.parse(raw);
      if (msg && (msg.id === id || id === null) && ("result" in msg || "error" in msg)) return msg;
    } catch { /* not JSON, ignore */ }
    return undefined;
  };
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let nl: number;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl).replace(/\r$/, "");
        buf = buf.slice(nl + 1);
        if (line === "") {
          const hit = flush();
          if (hit !== undefined) return hit;
        } else if (line.startsWith("data:")) {
          data.push(line.slice(5).replace(/^ /, ""));
        }
      }
    }
    return flush() ?? null;
  } finally {
    try { await reader.cancel(); } catch { /* already closed */ }
  }
}

export class McpError extends Error {
  status: number;
  code: string;
  wwwAuthenticate: string;
  constructor(message: string, status = 0, code = "mcp_error", wwwAuthenticate = "") {
    super(message);
    this.status = status;
    this.code = code;
    this.wwwAuthenticate = wwwAuthenticate;
  }
}

/** One conversation with an MCP server. Call initialize() first. */
export class McpSession {
  private sessionId = "";
  private nextId = 1;
  private negotiated = PROTOCOL_VERSION;
  serverInfo: Json = null;
  private url: string;
  private token: string | null;
  private fetcher: Fetch;

  constructor(url: string, token: string | null, fetcher: Fetch = fetch) {
    this.url = url;
    this.token = token;
    this.fetcher = fetcher;
  }

  private headers(): Record<string, string> {
    const h: Record<string, string> = {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
    };
    if (this.token) h.authorization = `Bearer ${this.token}`;
    if (this.sessionId) h["mcp-session-id"] = this.sessionId;
    if (this.serverInfo) h["mcp-protocol-version"] = this.negotiated;
    return h;
  }

  async request(method: string, params: Json = {}, ms = TIMEOUT_MS * 2): Promise<Json> {
    const id = this.nextId++;
    const r = await timed(this.fetcher, this.url, { method: "POST", headers: this.headers(), body: JSON.stringify({ jsonrpc: "2.0", id, method, params }) }, ms);
    const sid = r.headers.get("mcp-session-id");
    if (sid) this.sessionId = sid;
    if (r.status === 401 || r.status === 403) {
      throw new McpError(`The app said ${r.status}`, r.status, r.status === 401 ? "unauthorized" : "forbidden", r.headers.get("www-authenticate") ?? "");
    }
    if (!r.ok) {
      const text = (await r.text().catch(() => "")).slice(0, 300);
      throw new McpError(`The app said ${r.status}${text ? `: ${text}` : ""}`, r.status, "http_error");
    }
    const msg = await readRpc(r, id);
    if (!msg) throw new McpError("The app sent an empty answer", r.status, "empty");
    if (msg.error) throw new McpError(String(msg.error.message ?? "The app returned an error"), r.status, "rpc_error");
    return msg.result;
  }

  async notify(method: string, params: Json = {}): Promise<void> {
    const r = await timed(this.fetcher, this.url, { method: "POST", headers: this.headers(), body: JSON.stringify({ jsonrpc: "2.0", method, params }) });
    await r.body?.cancel().catch(() => {});
  }

  async initialize(): Promise<Json> {
    const res = await this.request("initialize", { protocolVersion: PROTOCOL_VERSION, capabilities: {}, clientInfo: CLIENT_INFO });
    this.negotiated = String(res?.protocolVersion ?? PROTOCOL_VERSION);
    this.serverInfo = res?.serverInfo ?? {};
    await this.notify("notifications/initialized").catch(() => {});
    return res;
  }

  async listTools(): Promise<Json[]> {
    const tools: Json[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 10; page++) {
      const res = await this.request("tools/list", cursor ? { cursor } : {});
      tools.push(...(res?.tools ?? []));
      cursor = res?.nextCursor;
      if (!cursor) break;
    }
    return tools;
  }

  callTool(name: string, args: Json = {}): Promise<Json> {
    return this.request("tools/call", { name, arguments: args }, 60_000);
  }

  /** Ends the session on the server, where it keeps one. */
  async close(): Promise<void> {
    if (!this.sessionId) return;
    try {
      const r = await timed(this.fetcher, this.url, { method: "DELETE", headers: this.headers() }, 5_000);
      await r.body?.cancel().catch(() => {});
    } catch { /* fine */ }
  }
}

// ---------- discovery ----------

/** `Bearer resource_metadata="…", scope="…"` → { resource_metadata, scope, … } */
export function parseWwwAuthenticate(h: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([a-zA-Z_]+)\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^\s,]+))/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(h))) out[m[1].toLowerCase()] = m[2] ?? m[3];
  return out;
}

async function getJson(fetcher: Fetch, url: string): Promise<Json | null> {
  if (!safeUrl(url)) return null;
  try {
    const r = await timed(fetcher, url, { headers: { accept: "application/json", "mcp-protocol-version": PROTOCOL_VERSION } });
    if (!r.ok) { await r.body?.cancel().catch(() => {}); return null; }
    const j = await r.json();
    return j && typeof j === "object" ? j : null;
  } catch {
    return null;
  }
}

function trimSlash(p: string): string {
  return p.replace(/\/+$/, "");
}

/** RFC 9728: where a server's protected-resource metadata may live. */
export function prmCandidates(serverUrl: string): string[] {
  const u = new URL(serverUrl);
  const path = trimSlash(u.pathname);
  const list = [];
  if (path) list.push(`${u.origin}/.well-known/oauth-protected-resource${path}`);
  list.push(`${u.origin}/.well-known/oauth-protected-resource`);
  return list;
}

/** RFC 8414 + OpenID: where a sign-in server's metadata may live, in the order MCP asks for. */
export function asCandidates(issuer: string): string[] {
  const u = new URL(issuer);
  const path = trimSlash(u.pathname);
  if (!path) return [`${u.origin}/.well-known/oauth-authorization-server`, `${u.origin}/.well-known/openid-configuration`];
  return [
    `${u.origin}/.well-known/oauth-authorization-server${path}`,
    `${u.origin}/.well-known/openid-configuration${path}`,
    `${u.origin}${path}/.well-known/openid-configuration`,
  ];
}

export async function fetchAuthServer(fetcher: Fetch, issuer: string): Promise<AuthServerMeta | null> {
  for (const url of asCandidates(issuer)) {
    const j = await getJson(fetcher, url);
    if (j?.authorization_endpoint && j?.token_endpoint) return j as AuthServerMeta;
  }
  return null;
}

/** The canonical resource identifier for a server (RFC 8707 / MCP): no fragment, lower-case host. */
export function canonicalResource(serverUrl: string): string {
  const u = new URL(serverUrl);
  u.hash = "";
  return u.toString();
}

/**
 * Finds out how a server signs people in. Sends one unsigned `initialize`; reads the 401 it gets back,
 * the protected-resource metadata and the sign-in server's metadata. Read-only: registers nothing.
 */
export async function discover(serverUrl: string, fetcher: Fetch = fetch): Promise<Discovery> {
  const base: Discovery = { kind: "error", serverUrl, resource: serverUrl, scopes: [] };
  if (!safeUrl(serverUrl)) return { ...base, detail: "Not a public https address" };
  base.resource = canonicalResource(serverUrl);
  if (isClaudeHosted(serverUrl)) return { ...base, kind: "claude_only", detail: "Hosted by Claude for Claude only" };

  let www = "";
  let status = 0;
  const s = new McpSession(serverUrl, null, fetcher);
  try {
    const res = await s.initialize();
    // Some servers answer initialize without a sign-in but want one for tools; check tools/list too.
    let tools: Json[] | null = null;
    try {
      tools = await s.listTools();
      await s.close();
    } catch (e) {
      if (e instanceof McpError && (e.status === 401 || e.status === 403)) { www = e.wwwAuthenticate; status = e.status; }
      else await s.close();
    }
    if (!status) {
      // Some servers list their tools to anyone but ask for the person's sign-in when a tool runs
      // (Google's do). They say so by publishing protected-resource metadata.
      const signIn = await fromChallenge(base, serverUrl, 0, "", fetcher, true);
      const listed = tools ? `${tools.length} tools listed without sign-in` : "Answered without sign-in";
      if (signIn) return { ...signIn, serverName: res?.serverInfo?.name, detail: `${listed}; asks for sign-in to use them` };
      return { ...base, kind: "open", serverName: res?.serverInfo?.name, detail: tools ? `${tools.length} tools without sign-in` : undefined };
    }
  } catch (e) {
    if (e instanceof McpError) { status = e.status; www = e.wwwAuthenticate; }
    else {
      const msg = e instanceof Error ? e.message : String(e);
      return { ...base, kind: "unreachable", detail: msg.slice(0, 200) };
    }
  }

  return (await fromChallenge(base, serverUrl, status, www, fetcher, false))!;
}

/**
 * How to sign in to a server that asked for it (status and WWW-Authenticate from its answer), e.g.
 * when an app that looked open refuses a tool call. Read-only.
 */
export async function discoverFromChallenge(serverUrl: string, status: number, www: string, fetcher: Fetch = fetch): Promise<Discovery> {
  const base: Discovery = { kind: "error", serverUrl, resource: canonicalResource(serverUrl), scopes: [] };
  return (await fromChallenge(base, serverUrl, status, www, fetcher, false))!;
}

/** Reads the protected-resource and sign-in server metadata. With onlyIfListed, returns null when the server publishes none. */
async function fromChallenge(base: Discovery, serverUrl: string, status: number, www: string, fetcher: Fetch, onlyIfListed: boolean): Promise<Discovery | null> {
  const challenge = parseWwwAuthenticate(www);
  // Protected-resource metadata: from the header, else the well-known places.
  let prm: Json = null;
  const prmUrls = challenge.resource_metadata ? [challenge.resource_metadata, ...prmCandidates(serverUrl)] : prmCandidates(serverUrl);
  for (const url of prmUrls) {
    prm = await getJson(fetcher, url);
    if (prm) break;
  }
  if (onlyIfListed && !(Array.isArray(prm?.authorization_servers) && prm.authorization_servers.length)) return null;
  const issuer: string = prm?.authorization_servers?.[0] ?? new URL(serverUrl).origin;
  const as = await fetchAuthServer(fetcher, issuer);
  const scopes = challenge.scope ? challenge.scope.split(/\s+/).filter(Boolean) : (prm?.scopes_supported ?? []);
  const resource = typeof prm?.resource === "string" && safeUrl(prm.resource) ? prm.resource : base.resource;

  if (!as) {
    if (onlyIfListed) return null;
    if (status === 401 || status === 403) {
      return { ...base, kind: "token", resource, scopes, detail: `Answered ${status} with no OAuth metadata; likely an API key or token` };
    }
    return { ...base, kind: "error", detail: `Answered ${status || "with an error"} and no sign-in details` };
  }
  const kind: AuthKind = as.client_id_metadata_document_supported ? "oauth_cimd" : as.registration_endpoint ? "oauth_dcr" : "oauth_needs_registration";
  const noS256 = as.code_challenge_methods_supported && !as.code_challenge_methods_supported.includes("S256");
  return {
    ...base, kind, resource, authServer: as, scopes,
    detail: noS256 ? "Sign-in server does not list S256 PKCE" : undefined,
  };
}

// ---------- OAuth ----------

function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function randomToken(bytes = 32): string {
  return b64url(crypto.getRandomValues(new Uint8Array(bytes)));
}

export async function pkce(): Promise<{ verifier: string; challenge: string }> {
  const verifier = randomToken(48); // 64 characters
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  return { verifier, challenge: b64url(digest) };
}

export interface ClientReg {
  client_id: string;
  client_secret?: string | null;
  token_auth_method: string; // none | client_secret_post | client_secret_basic
}

export interface ClientMetadata {
  client_name: string;
  client_uri: string;
  logo_uri?: string;
  redirect_uris: string[];
  policy_uri?: string;
  tos_uri?: string;
}

/** RFC 7591 dynamic client registration. Asks for a public client (PKCE, no secret) first. */
export async function registerClient(fetcher: Fetch, as: AuthServerMeta, meta: ClientMetadata): Promise<ClientReg> {
  if (!as.registration_endpoint || !safeUrl(as.registration_endpoint)) throw new Error("This app's sign-in server has no registration");
  const r = await timed(fetcher, as.registration_endpoint, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      ...meta,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
      application_type: "web",
    }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.client_id) throw new Error(`Registration refused (${r.status}${j.error ? `: ${j.error_description ?? j.error}` : ""})`);
  return { client_id: String(j.client_id), client_secret: j.client_secret ?? null, token_auth_method: j.token_endpoint_auth_method ?? (j.client_secret ? "client_secret_post" : "none") };
}

export function authorizeUrl(as: AuthServerMeta, p: { clientId: string; redirectUri: string; state: string; challenge: string; resource: string; scopes: string[] }): string {
  const u = new URL(as.authorization_endpoint);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("client_id", p.clientId);
  u.searchParams.set("redirect_uri", p.redirectUri);
  u.searchParams.set("state", p.state);
  u.searchParams.set("code_challenge", p.challenge);
  u.searchParams.set("code_challenge_method", "S256");
  u.searchParams.set("resource", p.resource);
  if (p.scopes.length) u.searchParams.set("scope", p.scopes.join(" "));
  return u.toString();
}

export interface TokenSet {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  token_type?: string;
  scope?: string;
}

async function tokenRequest(fetcher: Fetch, tokenEndpoint: string, form: Record<string, string>, client: ClientReg): Promise<TokenSet> {
  if (!safeUrl(tokenEndpoint)) throw new Error("Bad token address");
  const headers: Record<string, string> = { "content-type": "application/x-www-form-urlencoded", accept: "application/json" };
  const body = new URLSearchParams(form);
  if (client.client_secret && client.token_auth_method === "client_secret_basic") {
    headers.authorization = `Basic ${btoa(`${encodeURIComponent(client.client_id)}:${encodeURIComponent(client.client_secret)}`)}`;
  } else {
    body.set("client_id", client.client_id);
    if (client.client_secret) body.set("client_secret", client.client_secret);
  }
  const r = await timed(fetcher, tokenEndpoint, { method: "POST", headers, body });
  const text = await r.text();
  let j: Json = {};
  try { j = JSON.parse(text); } catch { j = Object.fromEntries(new URLSearchParams(text)); }
  if (!r.ok || !j.access_token) {
    const why = j.error_description ?? j.error ?? `HTTP ${r.status}`;
    const err = new Error(`Sign-in server refused: ${why}`);
    (err as Error & { oauthError?: string }).oauthError = j.error;
    throw err;
  }
  return j as TokenSet;
}

export function exchangeCode(fetcher: Fetch, tokenEndpoint: string, client: ClientReg, p: { code: string; redirectUri: string; verifier: string; resource: string }) {
  return tokenRequest(fetcher, tokenEndpoint, {
    grant_type: "authorization_code", code: p.code, redirect_uri: p.redirectUri, code_verifier: p.verifier, resource: p.resource,
  }, client);
}

export function refreshTokens(fetcher: Fetch, tokenEndpoint: string, client: ClientReg, refreshToken: string, resource: string) {
  return tokenRequest(fetcher, tokenEndpoint, { grant_type: "refresh_token", refresh_token: refreshToken, resource }, client);
}

/** RFC 7009. Best effort: a server without revocation just lets the key expire. */
export async function revokeToken(fetcher: Fetch, endpoint: string | null | undefined, client: ClientReg, token: string, hint: "access_token" | "refresh_token"): Promise<boolean> {
  if (!endpoint || !safeUrl(endpoint)) return false;
  try {
    const body = new URLSearchParams({ token, token_type_hint: hint, client_id: client.client_id });
    if (client.client_secret) body.set("client_secret", client.client_secret);
    const r = await timed(fetcher, endpoint, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body }, 8_000);
    await r.body?.cancel().catch(() => {});
    return r.ok;
  } catch {
    return false;
  }
}
