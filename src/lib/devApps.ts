import { supabase } from "@/integrations/supabase/client";
import { MAX_APP_BYTES, PART_UNITS, splitParts, utf8Bytes } from "@/lib/devUploadParts";
import type { AiSpec } from "@/apps/ai/specToDef";

/*
 * Developer apps: outside developers submit a single-file web app, test it in a sandboxed
 * preview, run the server checks and send it for review. An admin approves it with one click.
 * Database: supabase/migrations/20261020010000_developer_apps.sql (types not regenerated yet,
 * so these calls go through an untyped client, like the influencer admin page).
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await db.rpc(name, args);
  if (error) throw new Error(cleanError(error.message));
  return data as T;
}

/** Postgres errors arrive with their raise text; keep just the sentence people can act on. */
export function cleanError(message: string): string {
  if (/function .* does not exist|could not find the function|schema cache/i.test(message)) {
    return "The developer database is not set up yet. Ask the EzYourLife team to apply the developer-apps update.";
  }
  // Never show database internals (embeds, relationships, codes) to a developer.
  if (/could not embed|more than one relationship|PGRST\d+|violates|syntax error|relation .* does not exist/i.test(message)) {
    return "Something went wrong on our side. Please try again, and tell the EzYourLife team if it keeps happening.";
  }
  return message.replace(/^ERROR:\s*/i, "");
}

export type VersionStatus = "draft" | "submitted" | "changes_requested" | "approved" | "rejected" | "superseded";
export type AppStatus = "draft" | "live" | "unlisted";
export type CheckStatus = "pass" | "warn" | "fail";

export interface QaCheck {
  id: string;
  label: string;
  status: CheckStatus;
  detail: string;
}

export interface QaDuplicate {
  /** Missing for another developer's app that is still in review (its name is hidden from developers). */
  tool_id?: string;
  name: string;
  source: "store" | "developer";
  score: number;
  status?: "live" | "in review";
  short_description?: string;
  path?: string | null;
}

export interface QaReport {
  checks: QaCheck[];
  duplicates: QaDuplicate[];
  hosts: string[];
  bytes: number;
  passed: boolean;
  ran_at: string;
}

/**
 * One way the developer proposes to charge. "per_use" is a level of use ("Quick split", "Full report");
 * "money" is something they would sell for rupees. The team turns each one into credits at approval.
 * Apps cannot take money themselves: a rupee price is only the hint the team converts.
 */
export interface ChargeOption {
  label: string;
  kind: "per_use" | "money";
  inr?: number;
  note?: string;
  /** Set by the team at approval (dev_apps.charge_plan). */
  credits?: number;
}

/** What one credit earns at the worst case: the ₹999 kit sold at the 50% influencer commission cap. */
export const WORST_CASE_INR_PER_CREDIT = 0.108;
/** What one credit earns at the normal rate (docs/pricing.md), for comparison only. */
export const NORMAL_INR_PER_CREDIT = 0.376;
/** Credits needed so that a rupee price is earned back at the given rate, rounded up. */
export const creditsForInr = (inr: number, perCredit: number = WORST_CASE_INR_PER_CREDIT) =>
  inr > 0 ? Math.ceil(inr / perCredit - 1e-9) : 0;

/** The app's own page (/promo/<name>): written here, shown to the team at review, published on approval. */
export interface Promo {
  headline: string;
  tagline: string;
  audience?: string;
  highlights: { title: string; body: string }[];
  steps: { title: string; body: string }[];
  faq?: { q: string; a: string }[];
}

/** A screenshot of a version (the picture itself is read separately with imageData). */
export interface DevImage {
  id: string;
  position: number;
  caption: string | null;
  mime: string;
  bytes: number;
}

export type AppKind = "hosted" | "ai";

/** The full definition of an AI app: the screen (see AiSpec) and the AI instructions, which only the developer and admins can read. */
export type AiSpecFull = Omit<AiSpec, "ai"> & {
  ai: { system: string; task?: string; model: "flash" | "lite"; maxTokens: number; maxImages?: number; maxContext?: number };
};

/**
 * The AI step of a file app (engine "api"): the page keeps its own screens and calls window.ezyourlife.ai(inputs);
 * the store runs these instructions on the server. Only the developer and admins can read this.
 */
export interface AiStepSpec {
  engine: "api";
  inputs?: { key: string; label: string }[];
  fallback?: string;
  ai: { system: string; task?: string; model: "flash" | "lite"; maxTokens: number; json?: boolean };
}
export type AnySpec = AiSpecFull | AiStepSpec;
export const isStepSpec = (s: AnySpec | null | undefined): s is AiStepSpec => !!s && s.engine === "api";
export const isScreenSpec = (s: AnySpec | null | undefined): s is AiSpecFull => !!s && s.engine !== "api";

export interface DevApp {
  id: string;
  developer_id: string;
  tool_id: string;
  /** hosted = one HTML file in a sandbox; ai = a definition run on EzYourLife's own screens and AI. */
  kind: AppKind;
  status: AppStatus;
  live_version_id: string | null;
  credits: number | null;
  share_pct: number | null;
  charge_plan?: ChargeOption[] | null;
  created_at: string;
  updated_at: string;
}

/** How a version's app file arrived (reported by the uploader; shown to admins). */
export interface FileSource {
  kind?: "inline" | "upload" | "github" | "url" | "definition";
  via?: string;
  repo?: string;
  path?: string;
  ref?: string;
  commit?: string;
  url?: string;
  file_name?: string;
  bytes?: number;
  at?: string;
}

export interface DevVersion {
  id: string;
  app_id: string;
  version_no: number;
  status: VersionStatus;
  source: FileSource | null;
  /** AI apps: the definition (screen + instructions). The developer's own copy; the public reader removes the instructions. */
  spec: AnySpec | null;
  /** Why this app is different from a similar one already in the store. */
  similar_note: string | null;
  name: string;
  short_description: string;
  description: string;
  category: string | null;
  tool_types: string[];
  support_email: string | null;
  release_notes: string | null;
  charge_options: ChargeOption[];
  promo: Promo | null;
  qa: QaReport | null;
  qa_passed: boolean;
  qa_at: string | null;
  submitted_at: string | null;
  reviewed_at: string | null;
  review_notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface Listing {
  /** How this app is different from the similar apps the checks found (1 to 2 sentences). */
  similar_note?: string;
  name?: string;
  short_description?: string;
  description?: string;
  category?: string;
  tool_types?: string[];
  support_email?: string;
  release_notes?: string;
  charge_options?: ChargeOption[];
  promo?: Promo;
}

const VERSION_COLUMNS =
  "id, app_id, version_no, status, source, spec, similar_note, name, short_description, description, category, tool_types, support_email, release_notes, charge_options, promo, qa, qa_passed, qa_at, submitted_at, reviewed_at, review_notes, created_at, updated_at";

export const MAX_HTML_BYTES = MAX_APP_BYTES;

/** Plain words for each version state, for developers and admins alike. */
export const VERSION_TEXT: Record<VersionStatus, { label: string; tone: string }> = {
  draft: { label: "Draft", tone: "bg-muted" },
  submitted: { label: "Waiting for review", tone: "bg-sun" },
  changes_requested: { label: "Changes asked", tone: "bg-coral" },
  approved: { label: "Live", tone: "bg-teal" },
  rejected: { label: "Not accepted", tone: "bg-coral" },
  superseded: { label: "Earlier version", tone: "bg-muted" },
};

export const CHECK_TEXT: Record<CheckStatus, { label: string; tone: string }> = {
  pass: { label: "OK", tone: "bg-teal" },
  warn: { label: "Look", tone: "bg-sun" },
  fail: { label: "Must fix", tone: "bg-coral" },
};

// ----- developer -----

export async function listMyApps(): Promise<{ app: DevApp; latest: DevVersion | null; live: DevVersion | null }[]> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return [];
  const { data: apps, error } = await db.from("dev_apps").select("*").eq("developer_id", u.user.id).order("updated_at", { ascending: false });
  if (error) throw new Error(cleanError(error.message));
  if (!apps?.length) return [];
  const { data: versions, error: vErr } = await db
    .from("dev_app_versions")
    .select(VERSION_COLUMNS)
    .in("app_id", (apps as DevApp[]).map((a) => a.id))
    .order("version_no", { ascending: false });
  if (vErr) throw new Error(cleanError(vErr.message));
  return (apps as DevApp[]).map((app) => {
    const mine = (versions as DevVersion[]).filter((v) => v.app_id === app.id);
    return { app, latest: mine[0] ?? null, live: mine.find((v) => v.id === app.live_version_id) ?? null };
  });
}

export async function getApp(appId: string): Promise<{ app: DevApp; versions: DevVersion[] }> {
  const { data: app, error } = await db.from("dev_apps").select("*").eq("id", appId).maybeSingle();
  if (error) throw new Error(cleanError(error.message));
  if (!app) throw new Error("App not found.");
  const { data: versions, error: vErr } = await db
    .from("dev_app_versions")
    .select(VERSION_COLUMNS)
    .eq("app_id", appId)
    .order("version_no", { ascending: false });
  if (vErr) throw new Error(cleanError(vErr.message));
  return { app: app as DevApp, versions: (versions ?? []) as DevVersion[] };
}

/** One version for the preview page: the app file (file apps) or the definition (AI apps). Readable by its developer and by admins only. */
export async function getVersionHtml(versionId: string): Promise<{
  html: string;
  name: string;
  version_no: number;
  app_id: string;
  status: VersionStatus;
  category: string | null;
  spec: AnySpec | null;
  kind: AppKind;
  tool_id: string;
}> {
  const { data, error } = await db
    .from("dev_app_versions")
    .select("html, name, version_no, app_id, status, category, spec")
    .eq("id", versionId)
    .maybeSingle();
  if (error) throw new Error(cleanError(error.message));
  if (!data) throw new Error("Preview not found, or you are not signed in as its developer or an admin.");
  // A separate lookup, not an embedded join: dev_apps and dev_app_versions point at each other twice
  // (app_id and live_version_id), so PostgREST cannot pick the relationship for an embed.
  const { data: app, error: appError } = await db.from("dev_apps").select("kind, tool_id").eq("id", data.app_id).maybeSingle();
  if (appError) throw new Error(cleanError(appError.message));
  return { ...data, kind: (app?.kind ?? "hosted") as AppKind, tool_id: app?.tool_id ?? "" };
}

/** The developer's test runs left today (null for admins, who are not limited). */
export const runsLeft = () => rpc<{ left: number | null; limit: number | null; allowed: boolean }>("dev_ai_runs_left");

export const createApp = (slug: string, name: string) =>
  rpc<{ app_id: string; tool_id: string; version_id: string; version_no: number }>("dev_create_app", { _slug: slug, _name: name });

export const saveDraft = (appId: string, html: string | null, listing: Listing | null) =>
  rpc<{ version_id: string; version_no: number }>("dev_save_draft", { _app_id: appId, _html: html, _listing: listing });

/**
 * Sends an app file of any size up to 10 MB. Small pasted HTML is saved directly; files go
 * through an upload session in parts of under 1 MB, joined and size-checked on the server.
 */
export async function uploadHtml(
  appId: string,
  html: string,
  opts: { fileName?: string; onProgress?: (done: number, total: number) => void } = {},
): Promise<{ version_id: string; version_no: number }> {
  const bytes = utf8Bytes(html);
  if (bytes > MAX_APP_BYTES) throw new Error(`The file is ${Math.ceil(bytes / 1e5) / 10} MB, over the 10 MB limit.`);
  if (!opts.fileName && html.length <= PART_UNITS) return saveDraft(appId, html, null);
  const parts = splitParts(html);
  const begin = await rpc<{ upload_id: string }>("dev_begin_upload", {
    _app_id: appId,
    _source: { kind: opts.fileName ? "upload" : "inline", via: "web", file_name: opts.fileName },
    _with_key: false,
  });
  for (let n = 0; n < parts.length; n++) {
    opts.onProgress?.(n, parts.length);
    await rpc("dev_upload_part", { _upload_id: begin.upload_id, _part_no: n + 1, _data: parts[n] });
  }
  opts.onProgress?.(parts.length, parts.length);
  return rpc("dev_finish_upload", { _upload_id: begin.upload_id, _bytes: bytes, _parts: parts.length });
}

/** One line saying where a version's file came from. */
export function sourceText(s: FileSource | null | undefined): string {
  if (!s) return "";
  if (s.kind === "github") return `GitHub ${s.repo ?? ""}${s.path ? ` · ${s.path}` : ""}${s.commit ? ` @ ${s.commit.slice(0, 7)}` : s.ref ? ` @ ${s.ref}` : ""}`;
  if (s.kind === "url") return `Link ${s.url ?? ""}`;
  if (s.kind === "definition") return s.via === "connector" ? "Definition sent by Claude" : "App definition";
  if (s.kind === "upload") return `Uploaded${s.file_name ? ` ${s.file_name}` : ""}${s.via === "upload-link" ? " (upload link)" : s.via === "web" ? " (web)" : ""}`;
  return s.via === "connector" ? "Sent by Claude" : "Pasted";
}

export const runChecks = (versionId: string) => rpc<QaReport>("dev_run_qa", { _version_id: versionId });

export const submitVersion = (versionId: string) => rpc<{ ok: boolean }>("dev_submit", { _version_id: versionId });

export const withdrawVersion = (versionId: string) => rpc<{ ok: boolean }>("dev_withdraw", { _version_id: versionId });

// ----- screenshots -----

export const MAX_IMAGES = 6;

export async function listImages(versionId: string): Promise<DevImage[]> {
  const { data, error } = await db.from("dev_app_images").select("id, position, caption, mime, bytes").eq("version_id", versionId).order("position");
  if (error) throw new Error(cleanError(error.message));
  return (data ?? []) as DevImage[];
}

/** One screenshot as a data address an <img> can show. Readable by its developer and by admins only. */
export async function imageData(imageId: string): Promise<string> {
  const { data, error } = await db.from("dev_app_images").select("mime, data").eq("id", imageId).maybeSingle();
  if (error || !data) throw new Error(error ? cleanError(error.message) : "Screenshot not found.");
  return `data:${data.mime};base64,${data.data}`;
}

export const addImage = (appId: string, mime: string, base64: string, caption: string | null) =>
  rpc<{ image_id: string; position: number; version_id: string; count: number }>("dev_add_image", { _app_id: appId, _mime: mime, _data: base64, _caption: caption });

export const removeImage = (imageId: string) => rpc<{ ok: boolean }>("dev_remove_image", { _image_id: imageId });

/** Shrinks a picture in the browser to at most 1100 px wide as webp, under 390 KB, ready for addImage. */
export async function shrinkImage(file: File): Promise<{ mime: string; base64: string }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1100 / bitmap.width);
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot resize pictures.");
  ctx.drawImage(bitmap, 0, 0, w, h);
  for (const q of [0.85, 0.7, 0.55, 0.4]) {
    const blob: Blob | null = await new Promise((res) => canvas.toBlob(res, "image/webp", q));
    if (blob && blob.size <= 390 * 1024) {
      const buf = new Uint8Array(await blob.arrayBuffer());
      let bin = "";
      for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      return { mime: "image/webp", base64: btoa(bin) };
    }
  }
  throw new Error("That picture is too detailed to shrink under 400 KB. Try a smaller screenshot.");
}

/** "Title: text" per line → items, and back. */
export const parseTitled = (t: string): { title: string; body: string }[] =>
  t.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    const i = l.indexOf(":");
    return i > 0 ? { title: l.slice(0, i).trim(), body: l.slice(i + 1).trim() } : { title: l, body: "" };
  });
export const showTitled = (a: { title: string; body: string }[] | undefined) => (a ?? []).map((x) => (x.body ? `${x.title}: ${x.body}` : x.title)).join("\n");
/** "Question? | Answer" per line. */
export const parseFaq = (t: string): { q: string; a: string }[] =>
  t.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    const i = l.indexOf("|");
    return i > 0 ? { q: l.slice(0, i).trim(), a: l.slice(i + 1).trim() } : { q: l, a: "" };
  }).filter((x) => x.q && x.a);
export const showFaq = (a: { q: string; a: string }[] | undefined) => (a ?? []).map((x) => `${x.q} | ${x.a}`).join("\n");

// ----- store categories (for the listing form) -----

export async function listCategories(): Promise<string[]> {
  const { data } = await db.from("catalog_categories").select("name").order("name");
  return ((data ?? []) as { name: string }[]).map((c) => c.name);
}

// ----- admin -----

/** What one run costs EzYourLife (a planning estimate). Admins only: developers never receive it. */
export interface CostEstimate {
  bytes: number;
  egress_inr: number;
  overhead_inr: number;
  per_run_inr: number;
  margin: number;
  worst_case_inr_per_credit: number;
  min_credits: number;
  ai_hosts?: string[];
  paid_hosts?: string[];
  outside_hosts?: string[];
  notes: string[];
}

export interface LiveSummary {
  version_no: number;
  name: string;
  short_description: string;
  description: string;
  category: string | null;
  tool_types: string[];
  charge_options: ChargeOption[] | null;
  promo: Promo | null;
  bytes: number;
  html_sha256: string | null;
  hosts: string[];
  image_count: number;
}

/** What the AI of one AI app costs per run, and the price that follows from it. Admins only. */
export interface AiCostEstimate {
  model: "flash" | "lite";
  max_tokens: number;
  prompt_tokens: number;
  typical_in_tokens: number;
  typical_out_tokens: number;
  typical_inr: number;
  ceiling_inr: number;
  runs_measured: number;
  measured_avg_inr: number | null;
  rate_inr_per_credit: number;
  margin: number;
  suggested_credits: number;
  ceiling_credits: number;
  notes: string[];
}

export interface AiSample {
  inputs: Record<string, unknown> | null;
  output: string;
  at: string;
}

export interface QueueItem {
  version_id: string;
  kind?: AppKind;
  spec?: AnySpec | null;
  live_spec?: AnySpec | null;
  /** A file app that also has an AI step. */
  has_ai_step?: boolean;
  ai_cost?: AiCostEstimate | null;
  samples?: AiSample[];
  /** The developer's note on how this app differs from the similar ones. */
  similar_note?: string | null;
  /** Similar apps right now, with other developers' unreleased apps named (admins only). */
  similar_apps?: QaDuplicate[];
  version_no: number;
  name: string;
  short_description: string;
  description: string;
  category: string | null;
  tool_types: string[];
  support_email: string | null;
  release_notes: string | null;
  source: FileSource | null;
  charge_options: ChargeOption[] | null;
  promo?: Promo | null;
  images?: DevImage[];
  /** The live version this one would replace (null for a first version). */
  live?: LiveSummary | null;
  cost_estimate?: CostEstimate | null;
  qa: QaReport | null;
  qa_passed: boolean;
  qa_at: string | null;
  submitted_at: string;
  bytes: number;
  html_sha256: string | null;
  app_id: string;
  tool_id: string;
  app_status: AppStatus;
  credits: number | null;
  share_pct: number | null;
  live_version_no: number | null;
  developer_email: string | null;
}

export interface AdminAppRow {
  app_id: string;
  tool_id: string;
  status: AppStatus;
  credits: number | null;
  share_pct: number | null;
  updated_at: string;
  live_version_no: number | null;
  latest_version_no: number | null;
  latest_status: VersionStatus | null;
  name: string | null;
  developer_email: string | null;
}

/** Plain-language list of what an update changes compared with the live version. */
export function changesSinceLive(item: QueueItem): string[] {
  const l = item.live;
  if (!l) return [];
  const out: string[] = [];
  if (item.html_sha256 !== l.html_sha256) {
    const d = item.bytes - l.bytes;
    out.push(`App code changed (${kb(l.bytes)} → ${kb(item.bytes)}${d === 0 ? ", same size" : d > 0 ? `, ${kb(d)} bigger` : `, ${kb(-d)} smaller`}). Try the preview.`);
  } else out.push("App code is unchanged.");
  if (item.name !== l.name) out.push(`Name: “${l.name}” → “${item.name}”`);
  if (item.short_description !== l.short_description) out.push("One-line description changed");
  if (item.description !== l.description) out.push("Full description changed");
  if (item.category !== l.category) out.push(`Category: ${l.category ?? "none"} → ${item.category ?? "none"}`);
  if (JSON.stringify(item.charge_options ?? []) !== JSON.stringify((l.charge_options ?? []).map(({ credits: _c, ...o }) => o))) out.push("Charge options changed (the team prices them again)");
  if (JSON.stringify(item.promo ?? null) !== JSON.stringify(l.promo ?? null)) out.push("Promo page text changed");
  const imgs = item.images?.length ?? 0;
  if (imgs !== l.image_count) out.push(`Screenshots: ${l.image_count} → ${imgs}`);
  const newHosts = (item.qa?.hosts ?? []).filter((h) => !(l.hosts ?? []).includes(h));
  if (newHosts.length) out.push(`New outside addresses: ${newHosts.join(", ")}`);
  return out;
}

/** Plain-language list of what a new AI definition changes compared with the live one. */
export function aiChangesSinceLive(item: QueueItem): string[] {
  const n = item.spec;
  const o = item.live_spec;
  if (!n && !o) return [];
  if (!n) return ["The AI step was removed."];
  if (!o) return item.kind === "hosted" ? ["This version adds an AI step."] : [];
  const out: string[] = [];
  const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  if (isStepSpec(n) || isStepSpec(o)) {
    if (isStepSpec(n) !== isStepSpec(o)) return ["The AI step was added or removed."];
    const a = n as AiStepSpec;
    const b = o as AiStepSpec;
    if (a.ai.system !== b.ai.system) out.push("AI instructions (system) changed. Read them below.");
    if ((a.ai.task ?? "") !== (b.ai.task ?? "")) out.push("AI task (what to produce) changed. Read it below.");
    if (a.ai.model !== b.ai.model) out.push(`AI model: ${b.ai.model} → ${a.ai.model}`);
    if (a.ai.maxTokens !== b.ai.maxTokens) out.push(`Longest answer: ${b.ai.maxTokens} → ${a.ai.maxTokens} tokens`);
    if (!same(a.inputs, b.inputs)) out.push("The inputs the page sends to the AI changed");
    return out.length ? out : ["The AI step is unchanged."];
  }
  if (n.engine !== o.engine) out.push(`Type of screen: ${o.engine} → ${n.engine}`);
  if (n.ai.system !== o.ai.system) out.push("AI instructions (system) changed. Read them below.");
  if ((n.ai.task ?? "") !== (o.ai.task ?? "")) out.push("AI task (what to produce) changed. Read it below.");
  if (n.ai.model !== o.ai.model) out.push(`AI model: ${o.ai.model} → ${n.ai.model}`);
  if (n.ai.maxTokens !== o.ai.maxTokens) out.push(`Longest answer: ${o.ai.maxTokens} → ${n.ai.maxTokens} tokens`);
  if (!same(n.fields, o.fields)) out.push(`Form fields changed (${o.fields?.length ?? 0} → ${n.fields?.length ?? 0})`);
  if (n.intro !== o.intro || !same(n.steps, o.steps) || n.cta !== o.cta) out.push("Wording on the app screen changed");
  if (!out.length) out.push("The AI app definition is unchanged.");
  return out;
}

export const adminQueue = () => rpc<QueueItem[]>("admin_dev_queue");
export const adminApps = () => rpc<AdminAppRow[]>("admin_dev_apps");
export const adminApprove = (versionId: string, credits: number, sharePct: number, plan?: { credits: number }[]) =>
  rpc<{ ok: boolean; tool_id: string; path: string; version_no: number }>("admin_dev_approve", {
    _version_id: versionId,
    _credits: credits,
    _share_pct: sharePct,
    ...(plan && plan.length ? { _plan: plan } : {}),
  });
export const adminRequestChanges = (versionId: string, notes: string, reject = false) =>
  rpc<{ ok: boolean }>("admin_dev_request_changes", { _version_id: versionId, _notes: notes, _reject: reject });
export const adminSetListed = (appId: string, listed: boolean) =>
  rpc<{ ok: boolean; status: AppStatus }>("admin_dev_set_listed", { _app_id: appId, _listed: listed });

export async function isAdmin(): Promise<boolean> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return false;
  const { data } = await supabase.rpc("has_role", { _user_id: u.user.id, _role: "admin" });
  return data === true;
}

/** True when the user is admin OR has the tie_viewer role (read-only TiE access). */
export async function hasTieAccess(): Promise<"admin" | "viewer" | false> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return false;
  const { data: adm } = await supabase.rpc("has_role", { _user_id: u.user.id, _role: "admin" });
  if (adm === true) return "admin";
  const { data: tv } = await supabase.rpc("has_role", { _user_id: u.user.id, _role: "tie_viewer" });
  if (tv === true) return "viewer";
  return false;
}

/** Claim a TiE access code OR personal member token. Tries the member token first, falls back to shared code. */
export async function claimTieAccessCode(code: string): Promise<{ ok: boolean; error?: string }> {
  // Try as a personal member token first (TIE-XXXX format)
  const upper = code.trim().toUpperCase();
  if (/^TIE-[A-Z0-9]{4}$/.test(upper)) {
    const { data, error } = await supabase.rpc("tie_claim_member_token", { _token: upper });
    if (error) return { ok: false, error: error.message };
    if (data === "granted" || data === "already_admin") return { ok: true };
    if (data === "token_already_claimed") return { ok: false, error: "This ID has already been used by someone else" };
    // If invalid_token, fall through to shared code check
    if (data !== "invalid_token") return { ok: false, error: data as string };
  }
  // Try as a shared access code
  const { data, error } = await supabase.rpc("tie_claim_access", { _code: code });
  if (error) return { ok: false, error: error.message };
  if (data === "granted" || data === "already_has_role") return { ok: true };
  return { ok: false, error: data as string };
}

// ----- published apps -----

export async function getHostedApp(toolId: string): Promise<{ tool_id: string; name: string; html: string; version_no: number; has_ai?: boolean } | null> {
  const { data, error } = await db.rpc("get_hosted_app", { _tool_id: toolId });
  if (error) return null;
  return data ?? null;
}

/** Which kind a live developer app is (null when it is not live). */
export async function getDevAppKind(toolId: string): Promise<AppKind | null> {
  const { data, error } = await db.rpc("get_dev_app_kind", { _tool_id: toolId });
  if (error) return null;
  return (data as AppKind | null) ?? null;
}

/** The screen of a live AI app (the instructions are not included: they stay on the server). */
export async function getAiApp(toolId: string): Promise<{ tool_id: string; name: string; version_no: number; spec: AiSpec } | null> {
  const { data, error } = await db.rpc("get_ai_app", { _tool_id: toolId });
  if (error) return null;
  return data ?? null;
}

/** Developer apps have catalogue ids that start with "dev-". */
export const isDeveloperApp = (toolId: string | undefined) => !!toolId && toolId.startsWith("dev-");

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);

export const kb = (bytes: number) => `${Math.max(1, Math.ceil(bytes / 1024))} KB`;

export const when = (s: string | null) =>
  s ? new Date(s).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "";
