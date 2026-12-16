// Tests supabase/functions/_shared/mcpClient.ts against a local fake app maker: an MCP server that
// wants a sign-in, its OAuth server with dynamic registration, and a token refresh.
// Run: node scripts/test-mcp-client.mjs   (Node 22.18+, which runs the .ts file directly)
import { createServer } from "node:http";
import assert from "node:assert/strict";

const mod = await import("../supabase/functions/_shared/mcpClient.ts");
const { discover, registerClient, pkce, authorizeUrl, exchangeCode, refreshTokens, revokeToken, McpSession, parseWwwAuthenticate, prmCandidates, asCandidates, safeUrl } = mod;

let base = "";
const issued = { codes: new Map(), access: new Set(), refresh: new Set(), clients: new Map(), revoked: [] };
const sha256 = async (s) => Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))).toString("base64url");
const readBody = (req) => new Promise((ok) => { let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => ok(b)); });

const server = createServer(async (req, res) => {
  const url = new URL(req.url, base);
  const send = (status, body, headers = {}) => { res.writeHead(status, { "content-type": "application/json", ...headers }); res.end(typeof body === "string" ? body : JSON.stringify(body)); };
  if (url.pathname === "/.well-known/oauth-protected-resource/listed") return send(200, { resource: `${base}/listed`, authorization_servers: [`${base}/auth`] });
  if (url.pathname === "/.well-known/oauth-protected-resource/mcp") return send(200, { resource: `${base}/mcp`, authorization_servers: [`${base}/auth`], scopes_supported: ["read", "write"] });
  if (url.pathname === "/.well-known/oauth-authorization-server/auth") {
    return send(200, { issuer: `${base}/auth`, authorization_endpoint: `${base}/auth/authorize`, token_endpoint: `${base}/auth/token`, registration_endpoint: `${base}/auth/register`, revocation_endpoint: `${base}/auth/revoke`, code_challenge_methods_supported: ["S256"] });
  }
  if (url.pathname === "/auth/register" && req.method === "POST") {
    const meta = JSON.parse(await readBody(req));
    const id = `client-${issued.clients.size + 1}`;
    issued.clients.set(id, meta);
    return send(201, { client_id: id, token_endpoint_auth_method: "none", ...meta });
  }
  if (url.pathname === "/auth/authorize") {
    // The person agrees straight away: send them back with a code tied to the PKCE challenge.
    const code = `code-${Math.random().toString(36).slice(2)}`;
    issued.codes.set(code, { challenge: url.searchParams.get("code_challenge"), client: url.searchParams.get("client_id"), resource: url.searchParams.get("resource"), redirect: url.searchParams.get("redirect_uri") });
    res.writeHead(302, { location: `${url.searchParams.get("redirect_uri")}?code=${code}&state=${url.searchParams.get("state")}` });
    return res.end();
  }
  if (url.pathname === "/auth/token" && req.method === "POST") {
    const f = new URLSearchParams(await readBody(req));
    if (f.get("grant_type") === "authorization_code") {
      const c = issued.codes.get(f.get("code"));
      if (!c || (await sha256(f.get("code_verifier"))) !== c.challenge || c.client !== f.get("client_id") || c.resource !== f.get("resource")) return send(400, { error: "invalid_grant" });
      issued.codes.delete(f.get("code"));
    } else if (f.get("grant_type") === "refresh_token") {
      if (!issued.refresh.has(f.get("refresh_token"))) return send(400, { error: "invalid_grant" });
      issued.refresh.delete(f.get("refresh_token"));
    } else return send(400, { error: "unsupported_grant_type" });
    const access = `at-${Math.random().toString(36).slice(2)}`, refresh = `rt-${Math.random().toString(36).slice(2)}`;
    issued.access.add(access); issued.refresh.add(refresh);
    return send(200, { access_token: access, refresh_token: refresh, expires_in: 3600, token_type: "Bearer", scope: "read write" });
  }
  if (url.pathname === "/auth/revoke") { issued.revoked.push(new URLSearchParams(await readBody(req)).get("token")); return send(200, {}); }
  if (url.pathname === "/mcp" || url.pathname === "/open" || url.pathname === "/listed") {
    const token = (req.headers.authorization ?? "").replace(/^Bearer /, "");
    if (url.pathname === "/mcp" && !issued.access.has(token)) {
      return send(401, { error: "unauthorized" }, { "www-authenticate": `Bearer resource_metadata="${base}/.well-known/oauth-protected-resource/mcp", scope="read write"` });
    }
    if (req.method === "DELETE") return send(200, {});
    const msg = JSON.parse(await readBody(req));
    if (!("id" in msg)) { res.writeHead(202); return res.end(); }
    const reply = (result) => ({ jsonrpc: "2.0", id: msg.id, result });
    if (msg.method === "initialize") return send(200, reply({ protocolVersion: "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "fake-app", version: "1" } }), { "mcp-session-id": "s-1" });
    assert.equal(req.headers["mcp-session-id"], "s-1");
    if (msg.method === "tools/list") return send(200, reply({ tools: [{ name: "find_invoice", description: "Find an invoice", inputSchema: { type: "object", properties: { number: { type: "string" } } }, annotations: { readOnlyHint: true } }] }));
    if (msg.method === "tools/call") {
      // Answer as a server-sent event stream, with a progress notice first.
      res.writeHead(200, { "content-type": "text/event-stream" });
      res.write(`event: message\ndata: ${JSON.stringify({ jsonrpc: "2.0", method: "notifications/progress", params: { progress: 1 } })}\n\n`);
      res.write(`event: message\ndata: ${JSON.stringify(reply({ content: [{ type: "text", text: `Invoice ${msg.params.arguments.number}: paid` }] }))}\n\n`);
      return res.end();
    }
    return send(200, { jsonrpc: "2.0", id: msg.id, error: { code: -32601, message: "no such method" } });
  }
  send(404, { error: "not found" });
});

await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
base = `http://127.0.0.1:${server.address().port}`;
// The real client only allows public https addresses, so the fake app maker is addressed as
// https://fake.test and every request is sent to the local server instead.
const local = base;
base = "https://fake.test";
const wrap = (input, init) => fetch(String(input).replace(/^https:\/\/fake\.test/, local), { ...init, redirect: "manual" });

let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log(`ok - ${name}`); };

await test("parses WWW-Authenticate", () => {
  const p = parseWwwAuthenticate('Bearer error="invalid_token", resource_metadata="https://a.b/.well-known/x", scope="a b"');
  assert.equal(p.resource_metadata, "https://a.b/.well-known/x");
  assert.equal(p.scope, "a b");
});
await test("well-known candidates", () => {
  assert.deepEqual(prmCandidates("https://x.com/v1/mcp/"), ["https://x.com/.well-known/oauth-protected-resource/v1/mcp", "https://x.com/.well-known/oauth-protected-resource"]);
  assert.equal(asCandidates("https://x.com")[0], "https://x.com/.well-known/oauth-authorization-server");
  assert.equal(asCandidates("https://x.com/tenant")[2], "https://x.com/tenant/.well-known/openid-configuration");
});
await test("refuses non-public addresses", () => {
  assert.equal(safeUrl("http://x.com"), null);
  assert.equal(safeUrl("https://localhost/mcp"), null);
  assert.equal(safeUrl("https://10.0.0.1/mcp"), null);
  assert.ok(safeUrl("https://mcp.notion.com/mcp"));
});
await test("Claude-hosted servers are marked claude_only", async () => {
  const d = await discover("https://hcls.mcp.claude.com/chembl/mcp", wrap);
  assert.equal(d.kind, "claude_only");
});

let d;
await test("discovers OAuth with dynamic registration", async () => {
  d = await discover("https://fake.test/mcp", wrap);
  assert.equal(d.kind, "oauth_dcr");
  assert.equal(d.resource, "https://fake.test/mcp");
  assert.deepEqual(d.scopes, ["read", "write"]);
  assert.equal(d.authServer.issuer, "https://fake.test/auth");
});
await test("discovers an open server", async () => {
  const o = await discover("https://fake.test/open", wrap);
  assert.equal(o.kind, "open");
  assert.match(o.detail, /^1 tools/);
});
await test("spots a server that lists tools openly but needs sign-in to use them", async () => {
  const l = await discover("https://fake.test/listed", wrap);
  assert.equal(l.kind, "oauth_dcr");
  assert.equal(l.resource, "https://fake.test/listed");
  assert.match(l.detail, /asks for sign-in/);
});

let client, tokens;
const redirect = "https://example.supabase.co/functions/v1/connected-apps";
await test("registers, signs in with PKCE and exchanges the code", async () => {
  client = await registerClient(wrap, d.authServer, { client_name: "Ezyourlife", client_uri: "https://ezyourlife.com", redirect_uris: [redirect] });
  assert.equal(client.client_id, "client-1");
  const { verifier, challenge } = await pkce();
  assert.equal(verifier.length, 64);
  const url = authorizeUrl(d.authServer, { clientId: client.client_id, redirectUri: redirect, state: "st", challenge, resource: d.resource, scopes: d.scopes });
  const r = await wrap(url, {});
  assert.equal(r.status, 302);
  const back = new URL(r.headers.get("location"));
  assert.equal(back.searchParams.get("state"), "st");
  tokens = await exchangeCode(wrap, d.authServer.token_endpoint, client, { code: back.searchParams.get("code"), redirectUri: redirect, verifier, resource: d.resource });
  assert.match(tokens.access_token, /^at-/);
});
await test("a wrong PKCE verifier is refused", async () => {
  const { challenge } = await pkce();
  const r = await wrap(authorizeUrl(d.authServer, { clientId: client.client_id, redirectUri: redirect, state: "x", challenge, resource: d.resource, scopes: [] }), {});
  const code = new URL(r.headers.get("location")).searchParams.get("code");
  await assert.rejects(exchangeCode(wrap, d.authServer.token_endpoint, client, { code, redirectUri: redirect, verifier: "wrong".repeat(10), resource: d.resource }), /invalid_grant/);
});
await test("lists and calls tools (JSON and SSE answers)", async () => {
  const s = new McpSession("https://fake.test/mcp", tokens.access_token, wrap);
  const init = await s.initialize();
  assert.equal(init.serverInfo.name, "fake-app");
  const tools = await s.listTools();
  assert.equal(tools[0].name, "find_invoice");
  const out = await s.callTool("find_invoice", { number: "INV-7" });
  assert.equal(out.content[0].text, "Invoice INV-7: paid");
  await s.close();
});
await test("a missing sign-in comes back as 401 with the challenge", async () => {
  const s = new McpSession("https://fake.test/mcp", "nope", wrap);
  await assert.rejects(s.initialize(), (e) => e.status === 401 && /resource_metadata/.test(e.wwwAuthenticate));
});
await test("refreshes and revokes", async () => {
  const next = await refreshTokens(wrap, d.authServer.token_endpoint, client, tokens.refresh_token, d.resource);
  assert.notEqual(next.access_token, tokens.access_token);
  await assert.rejects(refreshTokens(wrap, d.authServer.token_endpoint, client, tokens.refresh_token, d.resource), /invalid_grant/);
  assert.equal(await revokeToken(wrap, d.authServer.revocation_endpoint, client, next.refresh_token, "refresh_token"), true);
  assert.deepEqual(issued.revoked, [next.refresh_token]);
});

server.close();
console.log(`\n${passed} passed`);
