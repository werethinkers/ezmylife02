// Connected apps (Route 2): the person's own accounts in other apps, reached through each app
// maker's MCP server by the `connected-apps` edge function. Any page, app or workflow step can
// use these helpers; nothing here charges credits. See docs/connected-apps.md.
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type AuthKind =
  | "open" | "oauth_cimd" | "oauth_dcr" | "oauth_needs_registration" | "token"
  | "claude_only" | "unreachable" | "error" | "unchecked";

export interface DirectoryApp {
  slug: string;
  name: string;
  categories: string[] | null;
  one_liner: string | null;
  popular_rank: number | null;
  auth_kind: AuthKind;
  tools_count: number | null;
}

export interface Connection {
  id: string;
  slug: string;
  status: "connected" | "needs_reconnect";
  auth_kind: "open" | "oauth" | "token";
  scopes: string[] | null;
  consented_at: string;
  connected_at: string;
  last_used_at: string | null;
  last_error: string | null;
}

export interface AppTool {
  name: string;
  title: string | null;
  description: string;
  input: { type?: string; properties?: Record<string, { type?: string; description?: string; enum?: unknown[] }>; required?: string[] };
  readOnly: boolean;
  destructive: boolean;
}

export interface ToolPlan {
  tool: string;
  arguments: Record<string, unknown>;
  missing: string[];
  summary: string;
  readOnly: boolean;
  destructive: boolean;
}

export interface ToolResult {
  content?: { type: string; text?: string; [k: string]: unknown }[];
  structuredContent?: unknown;
  isError?: boolean;
}

export interface ActivityEvent { slug: string; event: string; tool: string | null; ok: boolean; detail: string | null; at: string }

/** An error the function returned, with its code (e.g. "reconnect", "consent_required"). */
export class ConnectedAppError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

async function invoke<T>(action: string, body: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke("connected-apps", { body: { action, ...body } });
  if (error) {
    // supabase-js puts the response on error.context for non-2xx answers.
    let code = "error";
    let message = error.message;
    try {
      const res = (error as { context?: Response }).context;
      const j = res ? await res.json() : null;
      if (j?.error) code = j.error;
      if (j?.message) message = j.message;
    } catch {
      /* keep the generic message */
    }
    throw new ConnectedAppError(code, message);
  }
  if (data?.error) throw new ConnectedAppError(data.error, data.message ?? data.error);
  return data as T;
}

/** Which apps can be connected and how each one signs people in. Public. */
export const listDirectory = () => invoke<{ apps: DirectoryApp[] }>("directory").then((r) => r.apps);
/** The signed-in person's connections. */
export const listConnections = () => invoke<{ connections: Connection[] }>("mine").then((r) => r.connections);
export const listActivity = () => invoke<{ events: ActivityEvent[] }>("activity").then((r) => r.events);

/**
 * Starts connecting an app once the person has agreed. Returns a sign-in page to open,
 * `needs: "token"` when the app takes a pasted key, or `connected` when it needs no sign-in.
 */
export const connectApp = (slug: string) =>
  invoke<{ ok: true; url?: string; connected?: boolean; needs?: "token"; message?: string }>("connect", { slug, consent: true });
export const saveAppToken = (slug: string, token: string) => invoke<{ ok: true; connected: true }>("save_token", { slug, token, consent: true });
export const disconnectApp = (slug: string) => invoke<{ ok: true; revoked?: boolean }>("disconnect", { slug });

export const listAppTools = (slug: string) => invoke<{ tools: AppTool[] }>("tools", { slug }).then((r) => r.tools);
/** Runs one tool. Show the person what will happen first when the tool isn't read-only. */
export const callAppTool = (slug: string, tool: string, args: Record<string, unknown> = {}) =>
  invoke<{ result: ToolResult }>("call", { slug, tool, arguments: args }).then((r) => r.result);
/** Turns a request in words (plus data from the workflow) into one tool call. Runs nothing. */
export const planAppStep = (slug: string, request: string, context?: unknown) =>
  invoke<{ plan: ToolPlan | null; reason?: string }>("plan", { slug, request, context });

/** The readable text of a tool's answer. */
export function resultText(r: ToolResult | null | undefined): string {
  if (!r) return "";
  const parts = (r.content ?? []).map((c) => (c.type === "text" ? c.text ?? "" : c.type === "resource_link" ? String(c.uri ?? c.name ?? "") : `[${c.type}]`));
  const text = parts.filter(Boolean).join("\n\n").trim();
  if (text) return text;
  return r.structuredContent ? JSON.stringify(r.structuredContent, null, 2) : "";
}

/** Apps that can be connected without any setup on Ezyourlife's side. */
export const CONNECTABLE: AuthKind[] = ["open", "oauth_cimd", "oauth_dcr", "token"];

export const AUTH_LABEL: Record<AuthKind, string> = {
  open: "No sign-in needed",
  oauth_cimd: "Sign in with the app",
  oauth_dcr: "Sign in with the app",
  token: "Paste an API key",
  oauth_needs_registration: "Coming soon",
  claude_only: "Not available here",
  unreachable: "Not reachable right now",
  error: "Not available yet",
  unchecked: "Checking",
};

let directoryCache: Promise<DirectoryApp[]> | null = null;
/** App names for the person's connections (the directory is public and rarely changes). */
export function useAppNames() {
  const [apps, setApps] = useState<DirectoryApp[]>([]);
  useEffect(() => {
    directoryCache ??= listDirectory().catch(() => {
      directoryCache = null;
      return [];
    });
    void directoryCache.then(setApps);
  }, []);
  return useMemo(() => new Map(apps.map((a) => [a.slug, a.name])), [apps]);
}

