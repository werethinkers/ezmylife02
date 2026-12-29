// Background removal: one segmentation model (BiRefNet, run by fal.ai) for single photos
// (remove-background) and for bulk jobs (bulk-run), so the same photo gives the same cut-out in both.
//
// The model returns a soft matte: every pixel keeps its own transparency from 0 to 255, and the PNG
// is passed on exactly as it came. There is no second method behind this one. If the model gives no
// usable result, the caller gets a CutoutError and shows it.
//
// Needs the FAL_KEY secret. No remote imports, so it type-checks offline.

const ENDPOINT = "https://fal.run/fal-ai/birefnet/v2";

/** The model settings, the same for every photo. */
export const CUTOUT_SETTINGS = {
  model: "General Use (Light)", // the standard BiRefNet weights, not the "lite" ones, despite fal's name
  operating_resolution: "1024x1024", // the size the model looks at; the result keeps the photo's own size
  refine_foreground: true, // takes the old background colour out of hair and other soft edges
  output_format: "png",
  sync_mode: true, // the result comes back in the answer and is not kept in fal's request history
};

/** The platform stops a function at 150 s, so give up in time to answer with a clear message. */
const TIMEOUT_MS = 110_000;
export const MAX_PHOTO_BYTES = 20 * 1024 * 1024;

export class CutoutError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export interface PhotoInfo {
  mime: "image/jpeg" | "image/png" | "image/webp";
  width: number;
  height: number;
  /** PNG only: the file has a transparency channel. */
  alpha?: boolean;
}

const ascii = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));

/** The type and size of a JPG, PNG or WebP, read from the file itself. Null for anything else. */
export function photoInfo(b: Uint8Array): PhotoInfo | null {
  if (b.length < 30) return null;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (v.getUint32(0) === 0x89504e47 && ascii(b, 12, 4) === "IHDR") {
    return { mime: "image/png", width: v.getUint32(16), height: v.getUint32(20), alpha: b[25] === 6 || b[25] === 4 };
  }
  if (ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") {
    const kind = ascii(b, 12, 4);
    if (kind === "VP8X") {
      return { mime: "image/webp", width: 1 + v.getUint16(24, true) + (b[26] << 16), height: 1 + v.getUint16(27, true) + (b[29] << 16) };
    }
    if (kind === "VP8 ") return { mime: "image/webp", width: v.getUint16(26, true) & 0x3fff, height: v.getUint16(28, true) & 0x3fff };
    if (kind === "VP8L") {
      const n = v.getUint32(21, true);
      return { mime: "image/webp", width: (n & 0x3fff) + 1, height: ((n >>> 14) & 0x3fff) + 1 };
    }
    return null;
  }
  if (b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i + 9 < b.length; ) {
      if (b[i] !== 0xff) return null;
      const marker = b[i + 1];
      if (marker === 0xff) {
        i++; // padding
        continue;
      }
      // The frame header (SOF0-SOF15; C4, C8 and CC are other tables) holds the size.
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { mime: "image/jpeg", height: v.getUint16(i + 5), width: v.getUint16(i + 7) };
      }
      i += 2 + v.getUint16(i + 2);
    }
  }
  return null;
}

function toDataUrl(b: Uint8Array, mime: string): string {
  let bin = "";
  for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return `data:${mime};base64,${btoa(bin)}`;
}

function fromDataUrl(url: string): Uint8Array {
  const bin = atob(url.slice(url.indexOf(",") + 1));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const failed = () => new CutoutError(502, "cutout_failed", "The background couldn't be removed from this photo. Please try again.");
const timedOut = () => new CutoutError(504, "timeout", "Removing the background took too long and was stopped. Please try again.");

/** What a refusal from fal means for the person waiting. The details go to the log, never to them. */
function refusal(status: number, detail: string): CutoutError {
  // Our side: a wrong key, or no money left in the fal.ai account.
  if (status === 401 || status === 402 || status === 403) {
    return new CutoutError(503, "unavailable", "Background removal isn't available right now. Please try again later.");
  }
  if (status === 429) return new CutoutError(429, "busy", "Background removal is busy right now. Please try again in a minute.");
  if (status === 408 || status === 504) return timedOut();
  if (status === 413 || /image_too_large/.test(detail)) {
    return new CutoutError(413, "too_large", "This photo is too large. Please use a smaller one.");
  }
  if (status === 400 || status === 422) {
    return new CutoutError(422, "bad_photo", "This photo couldn't be read. Please try another photo, or save it again as JPG or PNG.");
  }
  return failed();
}

/** Cuts the subject out of a photo: a PNG of the same width and height with a soft transparent edge. */
export async function cutout(photo: Uint8Array): Promise<Uint8Array> {
  const input = photoInfo(photo);
  if (!input || !input.width || !input.height) throw new CutoutError(415, "bad_type", "Add a photo in JPG, PNG or WebP.");
  if (photo.length > MAX_PHOTO_BYTES) throw new CutoutError(413, "too_large", "This photo is too large. Please use a smaller one.");
  const key = Deno.env.get("FAL_KEY");
  if (!key) {
    console.error("cutout: the FAL_KEY secret is not set");
    throw new CutoutError(503, "not_configured", "Background removal isn't switched on yet. Please try again later.");
  }

  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), TIMEOUT_MS);
  try {
    // One request per photo and no automatic retry: each one is paid for.
    const r = await fetch(ENDPOINT, {
      method: "POST",
      headers: { Authorization: `Key ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ image_url: toDataUrl(photo, input.mime), ...CUTOUT_SETTINGS }),
      signal: stop.signal,
    });
    if (!r.ok) {
      const detail = (await r.text().catch(() => "")).slice(0, 300);
      console.error("cutout: fal answered", r.status, detail);
      throw refusal(r.status, detail);
    }
    const url = ((await r.json()) as { image?: { url?: string } })?.image?.url ?? "";
    let png: Uint8Array;
    if (url.startsWith("data:")) png = fromDataUrl(url);
    else if (url.startsWith("https://")) {
      const file = await fetch(url, { signal: stop.signal });
      if (!file.ok) throw new Error(`result download failed (${file.status})`);
      png = new Uint8Array(await file.arrayBuffer());
    } else throw new Error("no image in the answer");

    const out = photoInfo(png);
    if (out?.mime !== "image/png" || !out.alpha) throw new Error("the result is not a transparent PNG");
    if (out.width !== input.width || out.height !== input.height) {
      throw new Error(`the result is ${out.width}x${out.height}, the photo ${input.width}x${input.height}`);
    }
    return png;
  } catch (e) {
    if (e instanceof CutoutError) throw e;
    if (stop.signal.aborted) throw timedOut();
    console.error("cutout failed:", e instanceof Error ? e.message.slice(0, 300) : "unknown error");
    throw failed();
  } finally {
    clearTimeout(timer);
  }
}
