// For other edge functions (workflows, schedules, app back ends): act in one of a person's
// connected apps. Calls the `connected-apps` function with the service-role key and the person's
// id, so the same checks, token refresh and activity log apply. A step that changes something in
// the person's app should only run after they agreed to it (in the workflow's setup or on screen).
//
//   const plan = await planConnectedStep(userId, "notion", "Add this as a page in my Clients list", { invoice });
//   if (plan) await callConnectedApp(userId, "notion", plan.tool, plan.arguments);

const FN = `${Deno.env.get("SUPABASE_URL") ?? ""}/functions/v1/connected-apps`;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

// deno-lint-ignore no-explicit-any
type Json = any;

export class ConnectedAppError extends Error {
  constructor(public code: string, message: string, public status = 0) {
    super(message);
  }
}

async function post(userId: string, action: string, body: Record<string, unknown>): Promise<Json> {
  const r = await fetch(FN, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${KEY}` },
    body: JSON.stringify({ action, user_id: userId, ...body }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j?.error) throw new ConnectedAppError(j?.error ?? "error", j?.message ?? `connected-apps answered ${r.status}`, r.status);
  return j;
}

/** The person's connections ({ slug, status, ... }). */
export const connectedApps = async (userId: string) => (await post(userId, "mine", {})).connections as Json[];

/** The tools one connected app offers. */
export const connectedAppTools = async (userId: string, slug: string) => (await post(userId, "tools", { slug })).tools as Json[];

/** Runs one tool in the person's app. Returns the MCP result ({ content, structuredContent, isError }). */
export const callConnectedApp = async (userId: string, slug: string, tool: string, args: Record<string, unknown> = {}) =>
  (await post(userId, "call", { slug, tool, arguments: args })).result as Json;

/** Turns a request in words plus workflow data into one tool call, or null when none fits. Runs nothing. */
export async function planConnectedStep(userId: string, slug: string, request: string, context?: unknown) {
  const j = await post(userId, "plan", { slug, request, context });
  return (j.plan ?? null) as null | { tool: string; arguments: Record<string, unknown>; missing: string[]; summary: string; readOnly: boolean; destructive: boolean };
}

/** The readable text of a tool's answer. */
export function connectedResultText(r: Json): string {
  const text = (r?.content ?? []).map((c: Json) => (c.type === "text" ? c.text : "")).filter(Boolean).join("\n\n").trim();
  return text || (r?.structuredContent ? JSON.stringify(r.structuredContent) : "");
}
