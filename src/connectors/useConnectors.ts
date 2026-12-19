import { useCallback, useEffect, useState } from "react";
import { CONNECTORS, isConfigured, type ConnectorDef } from "./catalog";
import { browserAccount, browserConnected, forgetToken, serverStatus, type ServerStatus } from "./providers";

export type ConnState = "connected" | "ready" | "soon";
export interface ConnectorView extends ConnectorDef { state: ConnState; account?: string }

/** Google connectors: remembered in this browser once the person has used one (Google keeps the real permission). */
const GOOGLE_KEY = "ez.connect.google.v1";
export function markGoogleUsed(id: string, account?: string) {
  try { const v = JSON.parse(localStorage.getItem(GOOGLE_KEY) || "{}"); v[id] = account || "Your Google account"; localStorage.setItem(GOOGLE_KEY, JSON.stringify(v)); } catch { /* ignore */ }
  window.dispatchEvent(new Event("ez-connectors"));
}
export function forgetGoogle(id: string) {
  try { const v = JSON.parse(localStorage.getItem(GOOGLE_KEY) || "{}"); delete v[id]; localStorage.setItem(GOOGLE_KEY, JSON.stringify(v)); } catch { /* ignore */ }
  window.dispatchEvent(new Event("ez-connectors"));
}
const googleUsed = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(GOOGLE_KEY) || "{}"); } catch { return {}; } };

/** Every connector with its current state for this person. */
export function useConnectors() {
  const [server, setServer] = useState<ServerStatus[] | null>(null);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => {
    setTick((t) => t + 1);
    serverStatus().then(setServer).catch(() => setServer([]));
  }, []);
  useEffect(() => {
    refresh();
    const on = () => setTick((t) => t + 1);
    window.addEventListener("ez-connectors", on);
    return () => window.removeEventListener("ez-connectors", on);
  }, [refresh]);

  const g = googleUsed();
  const list: ConnectorView[] = CONNECTORS.map((c) => {
    if (c.auth === "server") {
      const s = server?.find((x) => x.id === c.id);
      return { ...c, state: s?.connected ? "connected" : s?.enabled ? "ready" : "soon", account: s?.account };
    }
    if (!isConfigured(c)) return { ...c, state: "soon" };
    if (c.auth === "link") return { ...c, state: "connected", account: "Opens on your phone" };
    if (c.auth === "google") return { ...c, state: g[c.id] ? "connected" : "ready", account: g[c.id] };
    return { ...c, state: browserConnected(c.id) ? "connected" : "ready", account: browserAccount(c.id) };
  });
  void tick;
  return { list, loading: server === null, refresh };
}

export function forgetBrowser(id: string) {
  forgetToken(id);
  window.dispatchEvent(new Event("ez-connectors"));
}
