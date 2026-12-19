// Google connectors in the browser: Drive, Gmail, Calendar, Contacts (Photos lives in src/lib/googlePhotos.ts).
// One OAuth Web client (VITE_GOOGLE_PHOTOS_CLIENT_ID) asks for one scope per job, only when the person uses it.
// Tokens stay in memory. Docs: docs/connectors.md
import { googlePhotosClientId, loadGoogleSignIn } from "@/lib/googlePhotos";

export class ConnectorError extends Error {
  constructor(message: string, readonly code: "cancelled" | "auth" | "network" | "setup" = "network") {
    super(message);
  }
}

type TokenResponse = { access_token?: string; expires_in?: number | string; error?: string; error_description?: string };
const tokens = new Map<string, { token: string; until: number }>();
const SCOPES = {
  drive: "https://www.googleapis.com/auth/drive.file",
  gmail: "https://www.googleapis.com/auth/gmail.compose",
  calendar: "https://www.googleapis.com/auth/calendar.events",
  contacts: "https://www.googleapis.com/auth/contacts.readonly",
} as const;
export type GoogleJob = keyof typeof SCOPES;

const apiKey = () => String((import.meta.env as Record<string, string | undefined>).VITE_GOOGLE_API_KEY ?? "").trim();

/** An access token for one job. The first time Google asks the person to allow it; afterwards it is silent. */
export async function googleToken(job: GoogleJob, hint?: string): Promise<string> {
  const scope = SCOPES[job];
  const c = tokens.get(scope);
  if (c && c.until > Date.now() + 30_000) return c.token;
  if (!googlePhotosClientId()) throw new ConnectorError("Google isn't switched on for this site yet.", "setup");
  const google = (await loadGoogleSignIn()) as unknown as {
    accounts: { oauth2: { initTokenClient: (c: Record<string, unknown>) => { requestAccessToken: (o?: { prompt?: string }) => void } } };
  };
  return new Promise<string>((resolve, reject) => {
    const client = google.accounts.oauth2.initTokenClient({
      client_id: googlePhotosClientId(),
      scope,
      ...(hint ? { login_hint: hint } : {}),
      callback: (r: TokenResponse) => {
        if (!r.access_token) return reject(new ConnectorError(r.error === "access_denied" ? "Access was not allowed." : r.error_description || "Google sign-in failed.", r.error === "access_denied" ? "cancelled" : "auth"));
        tokens.set(scope, { token: r.access_token, until: Date.now() + Number(r.expires_in ?? 3000) * 1000 });
        resolve(r.access_token);
      },
      error_callback: (e: { type?: string; message?: string }) =>
        reject(new ConnectorError(e.type === "popup_closed" ? "Sign-in was closed." : e.message || "Google sign-in failed.", e.type === "popup_closed" ? "cancelled" : "auth")),
    });
    client.requestAccessToken({ prompt: c ? "" : "consent" });
  });
}

async function gfetch<T>(token: string, url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, headers: { Authorization: `Bearer ${token}`, ...(init?.headers ?? {}) } });
  } catch {
    throw new ConnectorError("Couldn't reach Google. Check your connection and try again.");
  }
  if (res.status === 401 || res.status === 403) {
    tokens.clear();
    throw new ConnectorError("Google didn't accept the request. Please connect again.", "auth");
  }
  if (!res.ok) throw new ConnectorError(`Google returned an error (${res.status}).`);
  return (res.status === 204 ? ({} as T) : await res.json()) as T;
}

// ---------- Drive ----------

/** Saves a file into the person's Drive (in an "Ezyourlife" folder) and returns its web link. */
export async function saveToDrive(blob: Blob, name: string, hint?: string): Promise<string> {
  const token = await googleToken("drive", hint);
  const folder = await ensureDriveFolder(token);
  const meta = { name, parents: [folder] };
  const body = new FormData();
  body.append("metadata", new Blob([JSON.stringify(meta)], { type: "application/json" }));
  body.append("file", blob, name);
  const r = await gfetch<{ id: string; webViewLink?: string }>(token, "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink", { method: "POST", body });
  return r.webViewLink ?? `https://drive.google.com/file/d/${r.id}/view`;
}

async function ensureDriveFolder(token: string): Promise<string> {
  const q = encodeURIComponent("name='Ezyourlife' and mimeType='application/vnd.google-apps.folder' and trashed=false");
  const found = await gfetch<{ files: { id: string }[] }>(token, `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)&spaces=drive`);
  if (found.files?.[0]) return found.files[0].id;
  const made = await gfetch<{ id: string }>(token, "https://www.googleapis.com/drive/v3/files?fields=id", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Ezyourlife", mimeType: "application/vnd.google-apps.folder" }),
  });
  return made.id;
}

let pickerPromise: Promise<void> | null = null;
function loadPicker(): Promise<void> {
  if (pickerPromise) return pickerPromise;
  pickerPromise = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://apis.google.com/js/api.js";
    s.async = true;
    s.onload = () => (window as unknown as { gapi: { load: (n: string, cb: () => void) => void } }).gapi.load("picker", () => resolve());
    s.onerror = () => { pickerPromise = null; reject(new ConnectorError("Couldn't load Google Drive's file picker.")); };
    document.head.appendChild(s);
  });
  return pickerPromise;
}

/** Opens Google's Drive picker and returns the chosen files as ordinary File objects. */
export async function pickFromDrive(opts: { images?: boolean; mimeTypes?: string[]; max?: number; hint?: string }): Promise<File[]> {
  if (!apiKey()) throw new ConnectorError("Google Drive isn't switched on for this site yet.", "setup");
  const token = await googleToken("drive", opts.hint);
  await loadPicker();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const gp = (window as any).google.picker;
  const picked = await new Promise<{ id: string; name: string; mimeType: string }[]>((resolve, reject) => {
    const view = new gp.DocsView(opts.images ? gp.ViewId.DOCS_IMAGES : gp.ViewId.DOCS).setIncludeFolders(true);
    if (opts.mimeTypes?.length) view.setMimeTypes(opts.mimeTypes.join(","));
    const builder = new gp.PickerBuilder()
      .addView(view)
      .setOAuthToken(token)
      .setDeveloperKey(apiKey())
      .setOrigin(window.location.origin)
      .setCallback((d: { action: string; docs?: { id: string; name: string; mimeType: string }[] }) => {
        if (d.action === gp.Action.PICKED) resolve(d.docs ?? []);
        else if (d.action === gp.Action.CANCEL) reject(new ConnectorError("Nothing was picked.", "cancelled"));
      });
    if ((opts.max ?? 1) > 1) builder.enableFeature(gp.Feature.MULTISELECT_ENABLED).setMaxItems(opts.max);
    builder.build().setVisible(true);
  });
  return Promise.all(
    picked.map(async (f) => {
      const res = await fetch(`https://www.googleapis.com/drive/v3/files/${f.id}?alt=media`, { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) throw new ConnectorError(`Couldn't download ${f.name} from Drive.`);
      return new File([await res.blob()], f.name, { type: f.mimeType });
    }),
  );
}

// ---------- Gmail ----------

const b64url = (s: string) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function blobToB64(b: Blob): Promise<string> {
  const buf = new Uint8Array(await b.arrayBuffer());
  let s = "";
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Puts an email in the person's Gmail drafts (nothing is sent) and returns a link that opens Gmail's drafts. */
export async function createGmailDraft(d: { to?: string; subject: string; body: string; attachment?: { blob: Blob; name: string } }, hint?: string): Promise<string> {
  const token = await googleToken("gmail", hint);
  const boundary = "ez" + Math.random().toString(36).slice(2);
  const head = [d.to ? `To: ${d.to}` : "", `Subject: =?UTF-8?B?${btoa(unescape(encodeURIComponent(d.subject)))}?=`, "MIME-Version: 1.0"].filter(Boolean);
  let mime: string;
  if (d.attachment) {
    const data = (await blobToB64(d.attachment.blob)).replace(/.{76}/g, "$&\r\n");
    mime = [...head, `Content-Type: multipart/mixed; boundary="${boundary}"`, "", `--${boundary}`, "Content-Type: text/plain; charset=UTF-8", "", d.body, "",
      `--${boundary}`, `Content-Type: ${d.attachment.blob.type || "application/octet-stream"}; name="${d.attachment.name}"`, "Content-Transfer-Encoding: base64",
      `Content-Disposition: attachment; filename="${d.attachment.name}"`, "", data, `--${boundary}--`].join("\r\n");
  } else {
    mime = [...head, "Content-Type: text/plain; charset=UTF-8", "", d.body].join("\r\n");
  }
  await gfetch(token, "https://gmail.googleapis.com/gmail/v1/users/me/drafts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: { raw: b64url(mime) } }),
  });
  return "https://mail.google.com/mail/u/0/#drafts";
}

// ---------- Calendar ----------

/** Adds an all-day event (a due date or a reminder) and returns its link. */
export async function addCalendarEvent(e: { title: string; date: string; description?: string; time?: string }, hint?: string): Promise<string> {
  const token = await googleToken("calendar", hint);
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const when = e.time
    ? { start: { dateTime: `${e.date}T${e.time}:00`, timeZone: tz }, end: { dateTime: `${e.date}T${e.time}:00`, timeZone: tz } }
    : { start: { date: e.date }, end: { date: e.date } };
  const r = await gfetch<{ htmlLink: string }>(token, "https://www.googleapis.com/calendar/v3/calendars/primary/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ summary: e.title, description: e.description, ...when, reminders: { useDefault: true } }),
  });
  return r.htmlLink;
}

// ---------- Contacts ----------

export interface Contact { name: string; email?: string; phone?: string; company?: string; source: string }

/** Up to 1,000 contacts with a name and a phone or email. Read once, kept only in the page. */
export async function listGoogleContacts(hint?: string): Promise<Contact[]> {
  const token = await googleToken("contacts", hint);
  const out: Contact[] = [];
  let page = "";
  for (let i = 0; i < 1 && out.length < 1000; i++) {
    const r = await gfetch<{ connections?: { names?: { displayName?: string }[]; emailAddresses?: { value?: string }[]; phoneNumbers?: { value?: string }[]; organizations?: { name?: string }[] }[]; nextPageToken?: string }>(
      token,
      `https://people.googleapis.com/v1/people/me/connections?personFields=names,emailAddresses,phoneNumbers,organizations&pageSize=1000${page ? `&pageToken=${page}` : ""}`,
    );
    for (const p of r.connections ?? []) {
      const name = p.names?.[0]?.displayName?.trim();
      const email = p.emailAddresses?.[0]?.value;
      const phone = p.phoneNumbers?.[0]?.value;
      if (name && (email || phone)) out.push({ name, email, phone, company: p.organizations?.[0]?.name, source: "Google Contacts" });
    }
    if (!r.nextPageToken) break;
    page = r.nextPageToken;
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}
