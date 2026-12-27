import { useAuth } from "@/contexts/AuthContext";
import { useEffect, useRef } from "react";
import { useAppStore } from "./store";
import { useWorkspace, type WorkspaceProfile } from "./workspace";

/*
 * Shared context pipeline (Workspace Builder, phase 2): details entered once — the client,
 * the engagement, this month's numbers, the last invoice — flow into every tool in the
 * workspace, and tools write back what they produce (e.g. invoice totals → Tax Estimator).
 */

export interface WorkClient {
  name?: string;
  gstin?: string;
  address?: string;
  state?: string;
  email?: string;
  phone?: string;
}

export interface WorkContext {
  client?: WorkClient;
  engagement?: { service?: string; fee?: string; start?: string; end?: string };
  money?: { monthlyRevenue?: number; monthlyExpenses?: number; gstRate?: number };
  lastInvoice?: { number?: string; subtotal?: number; gst?: number; total?: number; items?: { description: string; quantity: number; rate: number }[] };
  /** Workspace session currently open (set from /workspace). */
  session?: { id: string; name: string; role: string; tools: string[]; done: string[] };
  /** Saved client list for professionals who serve several clients (e.g. accountants). */
  clients?: WorkClient[];
  savedAt?: number;
}

export function ctxValue(ctx: WorkContext, key: import("../types").CtxKey): string | undefined {
  switch (key) {
    // A client name is short; a long sentence saved there by mistake (an audience description) is not used.
    case "clientName": return ctx.client?.name && ctx.client.name.length <= 80 && !/\b(aged|years old|enthusiasts|professionals,|students)\b/i.test(ctx.client.name) ? ctx.client.name : undefined;
    case "clientGstin": return ctx.client?.gstin;
    case "clientAddress": return ctx.client?.address;
    case "service": return ctx.engagement?.service;
    case "fee": return ctx.engagement?.fee;
    case "invoiceNumber": return ctx.lastInvoice?.number;
    case "invoiceTotal": return ctx.lastInvoice?.total ? String(Math.round(ctx.lastInvoice.total * 100) / 100) : undefined;
  }
}

const nameKey = (n?: string) => (n ?? "").trim().toLowerCase().replace(/\s+/g, " ");

/** The same client, or their name typed out more fully ("Raj Traders" → "Raj Traders Pvt Ltd"). */
export function sameClient(before?: string, after?: string): boolean {
  const a = nameKey(before);
  const b = nameKey(after);
  return !a || !b || a === b || b.startsWith(`${a} `);
}

/**
 * The shared context after a tool writes `patch` to it. Another client's name starts a new client record:
 * the old one's GSTIN, address, contacts, work and last invoice don't carry over to them. They used to stay
 * under the new name (Contract Drafter, Customer Follow-up; dev-site bug report, Dec 27 2026, batch 4).
 */
export function mergeContext(prev: WorkContext, patch: Partial<WorkContext>): Partial<WorkContext> {
  const next: Partial<WorkContext> = { ...patch };
  const newClient = !!patch.client?.name && !sameClient(prev.client?.name, patch.client.name);
  for (const k of ["client", "engagement", "money", "lastInvoice"] as const) {
    const theirs = newClient && k !== "money";
    if (patch[k]) (next as Record<string, unknown>)[k] = { ...(theirs ? {} : prev[k] ?? {}), ...patch[k] };
    else if (theirs) next[k] = undefined;
  }
  return next;
}

/**
 * Fields a form may still hold from the client it was filled with, once another name is typed: those equal to
 * that client's saved value. The form clears them, so the new client isn't given the old one's details.
 */
export function staleClientFields(filled: WorkClient | null, name: string, now: Partial<Record<keyof WorkClient, string>>): (keyof WorkClient)[] {
  if (!filled?.name || !name.trim() || sameClient(filled.name, name)) return [];
  return (Object.keys(now) as (keyof WorkClient)[]).filter((k) => k !== "name" && !!now[k] && now[k] === filled[k]);
}

/** The client as a form holds it, for the shared context: the earlier client's details are left out. */
export function clientPatch(filled: WorkClient | null, client: WorkClient): WorkClient {
  const { name = "", ...rest } = client;
  return { ...client, ...Object.fromEntries(staleClientFields(filled, name, rest).map((k) => [k, ""])) };
}

export function useWorkContext() {
  const { data, update, syncState } = useAppStore<WorkContext>("_context", {});
  const merge = (patch: Partial<WorkContext>) =>
    update((prev) => mergeContext(prev, patch));
  return { ctx: data, merge, replace: update, syncState };
}

/**
 * Runs `apply` once, after the saved context and business profile have loaded, so a tool can
 * prefill its empty fields. Returns nothing; tools keep full control of their own state.
 */
export function usePrefill(apply: (ctx: WorkContext, profile: WorkspaceProfile) => void) {
  const { ctx, syncState } = useWorkContext();
  const ws = useWorkspace();
  const { loading: authLoading } = useAuth();
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    // Wait for sign-in to be known too: before that the stores read the signed-out copy, so a tool
    // filled from it stayed empty while the banner (which reads the signed-in copy later) said it
    // was filled (retest B055, Profit Calculator).
    const ready = !authLoading && syncState !== "syncing" && ws.syncState !== "syncing";
    const t = setTimeout(() => {
      if (done.current) return;
      done.current = true;
      apply(ctx, ws.profile);
    }, ready ? 0 : 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, syncState, ws.syncState]);
}

/** Writes a value back to the shared context after the user stops typing. */
export function useWriteBack<T>(value: T, toPatch: (v: T) => Partial<WorkContext> | null, delay = 800) {
  const { merge } = useWorkContext();
  const first = useRef(true);
  const key = JSON.stringify(value);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => {
      const p = toPatch(value);
      if (p) merge(p);
    }, delay);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}
