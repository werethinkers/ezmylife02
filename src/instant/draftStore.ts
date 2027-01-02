// Builder drafts live on this device. Text goes to localStorage; when photos make a draft too big
// for it (about 5 MB), the full draft goes to IndexedDB and localStorage keeps a photo-less copy
// with a marker, so nothing is lost on reload or on the sign-in round trip before publishing.
//
// Drafts are kept per person (the signed-in account, or "guest"), so a second account on the same
// browser neither sees nor overwrites the first one's draft. A guest's draft is taken over by the
// account that signs in from it (the sign-in round trip before publishing).
import type { Content } from "./types";

/** ownerId: who was signed in when it was saved (none for a guest). reached: the last step the person had got to. */
export interface Draft { variantId: string; content: Content; pageId?: string; idb?: boolean; ownerId?: string; reached?: number }

const GUEST = "guest";
const key = (id: string, owner?: string) => `ip-draft:${owner ?? GUEST}:${id}`;
const idbKey = (id: string, owner?: string) => `${owner ?? GUEST}:${id}`;
// Drafts saved before they were kept per person: one per product, with ownerId inside.
const legacyKey = (id: string) => `ip-draft:${id}`;
const DB = "ip-drafts", STORE = "drafts";

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const req = fn(d.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result as T);
    req.onerror = () => reject(req.error);
  });
}

const stripPhotos = (v: unknown): unknown => {
  if (typeof v === "string") return v.startsWith("data:image/") ? "" : v;
  if (Array.isArray(v)) return v.map(stripPhotos);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, stripPhotos(x)]));
  return v;
};

const readAt = (k: string): Draft | null => {
  try { const s = localStorage.getItem(k); return s ? JSON.parse(s) : null; } catch { return null; }
};
/** A pre-per-person draft counts for this person only if they or a guest saved it. */
const legacyFor = (id: string, owner?: string): Draft | null => {
  const d = readAt(legacyKey(id));
  return d && (!d.ownerId || d.ownerId === owner) ? d : null;
};

/** Where this person's draft is: their own, else (signed in) a guest's they take over, else an old-style one. */
type Source = { ls: string; idb: string; draft: Draft };
function sourceOf(id: string, owner?: string): Source | null {
  const own = readAt(key(id, owner));
  if (own) return { ls: key(id, owner), idb: idbKey(id, owner), draft: own };
  if (owner) {
    const guest = readAt(key(id));
    if (guest) return { ls: key(id), idb: idbKey(id), draft: guest };
  }
  const legacy = legacyFor(id, owner);
  return legacy ? { ls: legacyKey(id), idb: id, draft: legacy } : null;
}

export function readDraft(id: string, owner?: string): Draft | null {
  return sourceOf(id, owner)?.draft ?? null;
}

/** The full draft, photos included, when the localStorage copy says it lives in IndexedDB. */
export async function readFullDraft(id: string, owner?: string): Promise<Draft | null> {
  const src = sourceOf(id, owner);
  if (!src) return null;
  try { return (await idb<Draft | undefined>("readonly", (s) => s.get(src.idb))) ?? null; } catch { return null; }
}

/** Remove the copies this person has taken over (a guest's, an old-style one), never another account's. */
function dropTakenOver(id: string, owner?: string) {
  const others: [string, string][] = [];
  if (owner) others.push([key(id), idbKey(id)]);
  if (legacyFor(id, owner)) others.push([legacyKey(id), id]);
  for (const [ls, ik] of others) {
    try { localStorage.removeItem(ls); } catch { /* ignore */ }
    idb("readwrite", (s) => s.delete(ik)).catch(() => undefined);
  }
}

export async function writeDraft(id: string, d: Draft): Promise<boolean> {
  const owner = d.ownerId;
  dropTakenOver(id, owner);
  try {
    localStorage.setItem(key(id, owner), JSON.stringify({ ...d, idb: false }));
    idb("readwrite", (s) => s.delete(idbKey(id, owner))).catch(() => undefined);
    return true;
  } catch { /* too big for localStorage: fall through to IndexedDB */ }
  try {
    await idb("readwrite", (s) => s.put(d, idbKey(id, owner)));
    try { localStorage.setItem(key(id, owner), JSON.stringify({ ...d, content: stripPhotos(d.content), idb: true })); } catch { /* text-only copy is best effort */ }
    return true;
  } catch { return false; }
}

export function clearDraft(id: string, owner?: string) {
  dropTakenOver(id, owner);
  try { localStorage.removeItem(key(id, owner)); } catch { /* ignore */ }
  idb("readwrite", (s) => s.delete(idbKey(id, owner))).catch(() => undefined);
}

/*
 * A payment started for this page from this device. If the answer is lost (network drop) and the
 * person presses Publish again, the page is already live and paid for: the builder must not start
 * a new page and charge a second time.
 */
const payingKey = (pageId: string) => `ip-paying:${pageId}`;
export function markPaying(pageId: string) { try { localStorage.setItem(payingKey(pageId), String(Date.now())); } catch { /* ignore */ } }
export function wasPaying(pageId: string): boolean { try { return localStorage.getItem(payingKey(pageId)) !== null; } catch { return false; } }
export function clearPaying(pageId: string) { try { localStorage.removeItem(payingKey(pageId)); } catch { /* ignore */ } }
