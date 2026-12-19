// Dropbox, OneDrive, the server connectors and WhatsApp: one place for every non-Google connector call.
import { supabase } from "@/integrations/supabase/client";
import { ConnectorError } from "./google";
import { pkceToken, savedToken, setAccountLabel, forgetToken } from "./pkce";

const env = (k: string) => String((import.meta.env as Record<string, string | undefined>)[k] ?? "").trim();

// ---------- Dropbox (PKCE, no secret) ----------
const DROPBOX = () => ({
  id: "dropbox",
  authorizeUrl: "https://www.dropbox.com/oauth2/authorize",
  tokenUrl: "https://api.dropboxapi.com/oauth2/token",
  clientId: env("VITE_DROPBOX_APP_KEY"),
  scope: "files.content.write files.content.read account_info.read",
  extraAuth: { token_access_type: "offline" },
});

export async function dropboxSave(blob: Blob, name: string): Promise<string> {
  const token = await pkceToken(DROPBOX());
  const res = await fetch("https://content.dropboxapi.com/2/files/upload", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/octet-stream", "Dropbox-API-Arg": JSON.stringify({ path: `/Ezyourlife/${name}`, mode: "add", autorename: true }) },
    body: blob,
  });
  if (!res.ok) throw new ConnectorError("Dropbox didn't save the file. Please try again.");
  const j = await res.json();
  return `https://www.dropbox.com/home/Ezyourlife?preview=${encodeURIComponent(j.name ?? name)}`;
}

let dropinPromise: Promise<void> | null = null;
function loadDropins(): Promise<void> {
  if (dropinPromise) return dropinPromise;
  dropinPromise = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://www.dropbox.com/static/api/2/dropins.js";
    s.id = "dropboxjs";
    s.dataset.appKey = env("VITE_DROPBOX_APP_KEY");
    s.onload = () => resolve();
    s.onerror = () => { dropinPromise = null; reject(new ConnectorError("Couldn't load Dropbox.")); };
    document.head.appendChild(s);
  });
  return dropinPromise;
}

/** Dropbox's own chooser window; returns the picked files as File objects. */
export async function dropboxPick(opts: { images?: boolean; extensions?: string[]; max?: number }): Promise<File[]> {
  if (!env("VITE_DROPBOX_APP_KEY")) throw new ConnectorError("Dropbox isn't switched on for this site yet.", "setup");
  await loadDropins();
  const picked = await new Promise<{ link: string; name: string }[]>((resolve, reject) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).Dropbox.choose({
      linkType: "direct",
      multiselect: (opts.max ?? 1) > 1,
      extensions: opts.extensions ?? (opts.images ? ["images"] : undefined),
      success: resolve,
      cancel: () => reject(new ConnectorError("Nothing was picked.", "cancelled")),
    });
  });
  return Promise.all(picked.slice(0, opts.max ?? 1).map(async (f) => new File([await (await fetch(f.link)).blob()], f.name)));
}

// ---------- OneDrive (Microsoft identity, PKCE) ----------
const MS = () => ({
  id: "onedrive",
  authorizeUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
  tokenUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
  clientId: env("VITE_MICROSOFT_CLIENT_ID"),
  scope: "offline_access Files.ReadWrite User.Read",
});

export async function onedriveSave(blob: Blob, name: string): Promise<string> {
  const token = await pkceToken(MS());
  const res = await fetch(`https://graph.microsoft.com/v1.0/me/drive/root:/Ezyourlife/${encodeURIComponent(name)}:/content?@microsoft.graph.conflictBehavior=rename`, {
    method: "PUT", headers: { Authorization: `Bearer ${token}` }, body: blob,
  });
  if (!res.ok) throw new ConnectorError("OneDrive didn't save the file. Please try again.");
  return (await res.json()).webUrl as string;
}

/** Recent images or documents from OneDrive, for a simple in-app picker. */
export async function onedriveList(kind: "images" | "docs"): Promise<{ id: string; name: string; thumb?: string; download: string }[]> {
  const token = await pkceToken(MS());
  const q = kind === "images" ? "jpg" : "pdf";
  const res = await fetch(`https://graph.microsoft.com/v1.0/me/drive/root/search(q='${q}')?$top=60&$expand=thumbnails&select=id,name,file,@microsoft.graph.downloadUrl`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new ConnectorError("Couldn't read your OneDrive.");
  const j = await res.json();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (j.value ?? []).filter((x: any) => x.file && x["@microsoft.graph.downloadUrl"]).map((x: any) => ({ id: x.id, name: x.name, thumb: x.thumbnails?.[0]?.medium?.url, download: x["@microsoft.graph.downloadUrl"] }));
}

export async function urlToFile(url: string, name: string): Promise<File> {
  const r = await fetch(url);
  if (!r.ok) throw new ConnectorError(`Couldn't download ${name}.`);
  return new File([await r.blob()], name);
}

export const browserConnected = (id: string) => !!savedToken(id);
export const browserAccount = (id: string) => savedToken(id)?.account;
export { forgetToken, setAccountLabel };

// ---------- Server connectors (Notion, Meta, LinkedIn, Zoho, HubSpot, Shopify, WhatsApp Business) ----------

export interface ServerStatus { id: string; enabled: boolean; connected: boolean; account?: string }

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke("connectors", { body });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    let msg = "The connection didn't answer. Please try again.";
    try { const j = await ctx?.json(); if (j?.error) msg = j.error; } catch { /* keep default */ }
    throw new ConnectorError(msg, ctx?.status === 401 ? "auth" : "network");
  }
  return data as T;
}

/** Which server connectors are switched on (secrets set) and which ones this person has connected. */
export const serverStatus = () => call<{ connectors: ServerStatus[] }>({ op: "status" }).then((r) => r.connectors);

/** Opens the app's sign-in in a popup; resolves when the edge function has stored the token. */
export async function connectServer(id: string, extra?: Record<string, string>): Promise<void> {
  const { url } = await call<{ url: string }>({ op: "start", provider: id, origin: window.location.origin, ...extra });
  if (!url) return; // providers configured with a pasted key (WhatsApp Business) finish here
  const popup = window.open(url, "ezconnect", "width=620,height=720");
  if (!popup) throw new ConnectorError("Your browser blocked the sign-in window. Allow pop-ups for ezyourlife.com and try again.", "auth");
  await new Promise<void>((resolve, reject) => {
    const onMsg = (e: MessageEvent) => {
      if (e.data?.type !== "ez-connect-server" || e.data.provider !== id) return;
      cleanup();
      return e.data.ok ? resolve() : reject(new ConnectorError(e.data.error || "Connecting didn't finish.", "auth"));
    };
    const t = setInterval(() => { if (popup.closed) { cleanup(); resolve(); } }, 800);
    const cleanup = () => { window.removeEventListener("message", onMsg); clearInterval(t); };
    window.addEventListener("message", onMsg);
  });
}

export const disconnectServer = (id: string) => call({ op: "disconnect", provider: id });

/** One action on a connected app. The edge function checks the person is signed in and owns the connection. */
export const serverAction = <T = { ok: boolean; url?: string }>(provider: string, action: string, args: Record<string, unknown>) =>
  call<T>({ op: "action", provider, action, args });

// ---------- WhatsApp (nothing to connect) ----------
export function whatsappShare(text: string, phone?: string) {
  const p = (phone ?? "").replace(/\D/g, "");
  window.open(`https://wa.me/${p}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
}
