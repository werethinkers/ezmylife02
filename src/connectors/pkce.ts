// Browser-only OAuth with PKCE for apps that allow it without a client secret (Dropbox, Microsoft).
// A popup opens the app's sign-in, comes back to /connect/callback, which posts the code to this window.
// Tokens are kept in this browser (localStorage) so the person doesn't sign in every time.
import { ConnectorError } from "./google";

export interface PkceProvider {
  id: string;
  authorizeUrl: string;
  tokenUrl: string;
  clientId: string;
  scope: string;
  extraAuth?: Record<string, string>;
}

const STORE = "ez.connect.tokens.v1";
type Saved = { access: string; refresh?: string; until: number; account?: string };

function readAll(): Record<string, Saved> {
  try { return JSON.parse(localStorage.getItem(STORE) || "{}"); } catch { return {}; }
}
function writeAll(v: Record<string, Saved>) {
  try { localStorage.setItem(STORE, JSON.stringify(v)); } catch { /* private mode: keep in memory only */ }
}
export const savedToken = (id: string): Saved | undefined => readAll()[id];
export function forgetToken(id: string) { const all = readAll(); delete all[id]; writeAll(all); }
export function setAccountLabel(id: string, account: string) { const all = readAll(); if (all[id]) { all[id].account = account; writeAll(all); } }

const redirectUri = () => `${window.location.origin}/connect/callback`;
const rand = (n = 48) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-._~"[b % 66]).join("");
async function challenge(verifier: string) {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  return btoa(String.fromCharCode(...d)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Signs in with a popup and returns an access token (refreshing a saved one when it can). */
export async function pkceToken(p: PkceProvider): Promise<string> {
  if (!p.clientId) throw new ConnectorError("This connection isn't switched on for this site yet.", "setup");
  const s = savedToken(p.id);
  if (s && s.until > Date.now() + 60_000) return s.access;
  if (s?.refresh) {
    try { return await exchange(p, { grant_type: "refresh_token", refresh_token: s.refresh }); } catch { /* fall through to a fresh sign-in */ }
  }
  const verifier = rand();
  const state = rand(16);
  const url = new URL(p.authorizeUrl);
  Object.entries({ client_id: p.clientId, response_type: "code", redirect_uri: redirectUri(), scope: p.scope, state, code_challenge: await challenge(verifier), code_challenge_method: "S256", ...(p.extraAuth ?? {}) })
    .forEach(([k, v]) => v && url.searchParams.set(k, v));
  const w = Math.min(620, screen.width - 40), h = Math.min(720, screen.height - 60);
  const popup = window.open(url.toString(), "ezconnect", `width=${w},height=${h},left=${(screen.width - w) / 2},top=${(screen.height - h) / 2}`);
  if (!popup) throw new ConnectorError("Your browser blocked the sign-in window. Allow pop-ups for ezyourlife.com and try again.", "auth");
  const code = await new Promise<string>((resolve, reject) => {
    const done = (fn: () => void) => { window.removeEventListener("message", onMsg); clearInterval(t); fn(); };
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.data?.type !== "ez-connect") return;
      if (e.data.state !== state) return done(() => reject(new ConnectorError("Sign-in didn't match. Please try again.", "auth")));
      if (e.data.error) return done(() => reject(new ConnectorError(e.data.error === "access_denied" ? "Access was not allowed." : "Sign-in failed.", e.data.error === "access_denied" ? "cancelled" : "auth")));
      done(() => resolve(e.data.code));
    };
    window.addEventListener("message", onMsg);
    const t = setInterval(() => { if (popup.closed) done(() => reject(new ConnectorError("Sign-in was closed.", "cancelled"))); }, 600);
  });
  return exchange(p, { grant_type: "authorization_code", code, code_verifier: verifier, redirect_uri: redirectUri() });
}

async function exchange(p: PkceProvider, body: Record<string, string>): Promise<string> {
  const res = await fetch(p.tokenUrl, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: p.clientId, ...body }) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.access_token) throw new ConnectorError("Sign-in couldn't be finished. Please try again.", "auth");
  const all = readAll();
  all[p.id] = { access: j.access_token, refresh: j.refresh_token ?? all[p.id]?.refresh, until: Date.now() + Number(j.expires_in ?? 3600) * 1000, account: all[p.id]?.account };
  writeAll(all);
  return j.access_token;
}
