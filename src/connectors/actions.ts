// One call per job, whichever app does it. The UI only knows "import photos from X" or "send this to Y".
import { getGooglePhotosToken, createPickerSession, waitForPicks, downloadPicks, deletePickerSession } from "@/lib/googlePhotos";
import { addCalendarEvent, createGmailDraft, listGoogleContacts, pickFromDrive, saveToDrive, type Contact } from "./google";
import { dropboxPick, dropboxSave, onedriveSave, serverAction, urlToFile, whatsappShare } from "./providers";
import { markGoogleUsed } from "./useConnectors";

export type { Contact };

export interface ImportOpts { images?: boolean; max?: number; hint?: string; accept?: string[] }

/** Photos or files from a connected app, as ordinary File objects (the same as a normal upload). */
export async function importFrom(source: string, o: ImportOpts): Promise<File[]> {
  const max = o.max ?? 1;
  switch (source) {
    case "google-photos": {
      const token = await getGooglePhotosToken(o.hint);
      const s = await createPickerSession(token, max);
      window.open(s.pickerUri + "/autoclose", "googlephotos", "width=1000,height=760");
      const ctl = new AbortController();
      try {
        await waitForPicks(token, s, ctl.signal);
        const files = await downloadPicks(token, s.id, max);
        markGoogleUsed(source, o.hint);
        return files;
      } finally {
        deletePickerSession(token, s.id).catch(() => undefined);
      }
    }
    case "google-drive": {
      const f = await pickFromDrive({ images: o.images, mimeTypes: o.accept, max, hint: o.hint });
      markGoogleUsed(source, o.hint);
      return f;
    }
    case "dropbox":
      return dropboxPick({ images: o.images, max });
    case "instagram": {
      const r = await serverAction<{ items: { id: string; url: string }[] }>("instagram", "photos", {});
      return Promise.all(r.items.slice(0, max).map((m, i) => urlToFile(m.url, `instagram-${i + 1}.jpg`)));
    }
    case "shopify": {
      const r = await serverAction<{ items: { title: string; image?: string }[] }>("shopify", "products", {});
      return Promise.all(r.items.filter((p) => p.image).slice(0, max).map((p) => urlToFile(p.image!, `${p.title}.jpg`)));
    }
  }
  throw new Error("This app can't bring files in yet.");
}

export interface SendPayload {
  title: string;
  text: string;
  /** A ready file (PDF/Word) when the app has one. */
  file?: { blob: Blob; name: string };
  to?: { email?: string; phone?: string; name?: string; company?: string };
  /** For calendar: yyyy-mm-dd (and optional hh:mm). */
  date?: string;
  time?: string;
  imageUrl?: string;
  hint?: string;
}

/** Sends a result to a connected app. Resolves with a link to open, when there is one. */
export async function sendTo(target: string, p: SendPayload): Promise<string | undefined> {
  const fileOrText = () => p.file ?? { blob: new Blob([p.text], { type: "text/plain" }), name: `${p.title.slice(0, 60) || "result"}.txt` };
  switch (target) {
    case "gmail": {
      const url = await createGmailDraft({ to: p.to?.email, subject: p.title, body: p.text, attachment: p.file }, p.hint);
      markGoogleUsed(target, p.hint);
      return url;
    }
    case "google-drive": { const f = fileOrText(); const u = await saveToDrive(f.blob, f.name, p.hint); markGoogleUsed(target, p.hint); return u; }
    case "google-calendar": {
      const u = await addCalendarEvent({ title: p.title, date: p.date ?? new Date().toISOString().slice(0, 10), time: p.time, description: p.text.slice(0, 4000) }, p.hint);
      markGoogleUsed(target, p.hint);
      return u;
    }
    case "dropbox": { const f = fileOrText(); return dropboxSave(f.blob, f.name); }
    case "onedrive": { const f = fileOrText(); return onedriveSave(f.blob, f.name); }
    case "notion": return (await serverAction("notion", "savePage", { title: p.title, text: p.text })).url;
    case "linkedin": return (await serverAction("linkedin", "post", { text: p.text })).url;
    case "facebook": return (await serverAction("facebook", "post", { text: p.text })).url;
    case "instagram": { await serverAction("instagram", "publish", { text: p.text, imageUrl: p.imageUrl }); return undefined; }
    case "whatsapp": whatsappShare(p.text, p.to?.phone); return undefined;
    case "whatsapp-business": { await serverAction("whatsapp-business", "send", { to: p.to?.phone, text: p.text }); return undefined; }
    case "hubspot": { await serverAction("hubspot", "addContact", { ...p.to }); return undefined; }
    case "zoho": { await serverAction("zoho", "addLead", { ...p.to, note: p.text }); return undefined; }
  }
  throw new Error("This app can't take results yet.");
}

/** Clients or contacts from Google Contacts, HubSpot or Zoho. */
export async function contactsFrom(source: string, hint?: string): Promise<Contact[]> {
  if (source === "google-contacts") { const c = await listGoogleContacts(hint); markGoogleUsed(source, hint); return c; }
  if (source === "hubspot" || source === "zoho") {
    const r = await serverAction<{ items: Omit<Contact, "source">[] }>(source, "contacts", {});
    return r.items.filter((c) => c.name).map((c) => ({ ...c, source: source === "hubspot" ? "HubSpot" : "Zoho CRM" }));
  }
  throw new Error("This app has no contacts.");
}

export interface Product { id: string; title: string; price?: string; image?: string; description?: string }
export const productsFrom = async (): Promise<Product[]> => (await serverAction<{ items: Product[] }>("shopify", "products", {})).items;
