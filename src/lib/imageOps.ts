/*
 * Picture work done in the browser on raw pixels (no AI, no upload), shared by the photo tools:
 * which files they can open, sharpening, filling a painted-over area, finding a plain background,
 * fitting a photo into a size without cropping, and writing a print size (DPI) into a PNG.
 * Pure functions on RGBA pixel arrays, so they are tested in Node (imageOps.test.ts).
 */

export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/** What the photo tools can open. The file picker and the paid-use gate both read this list, so an
 *  iPhone HEIC photo or a PDF is turned away before anything is charged. */
export const PHOTO_ACCEPT = "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp";

/** Why a file can't be opened, or null when it can. */
export function photoProblem(file: { name: string; type: string }): string | null {
  const name = file.name.toLowerCase();
  const type = (file.type || "").toLowerCase();
  if (/\.(heic|heif)$/.test(name) || type === "image/heic" || type === "image/heif") {
    return "This is an iPhone HEIC photo. Turn it into JPG first (on iPhone: Settings > Camera > Formats > Most Compatible), then add it again.";
  }
  if (["image/jpeg", "image/png", "image/webp"].includes(type) || /\.(jpe?g|png|webp)$/.test(name)) return null;
  return "Add a photo in JPG, PNG or WebP.";
}

/** Box blur of one channel set, radius r, separable (horizontal then vertical). Alpha is kept. */
function boxBlur(src: Pixels, r: number): Float32Array {
  const { data, width: w, height: h } = src;
  const tmp = new Float32Array(w * h * 3);
  const out = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) {
    for (let c = 0; c < 3; c++) {
      let acc = 0;
      for (let x = -r; x <= r; x++) acc += data[(y * w + Math.min(w - 1, Math.max(0, x))) * 4 + c];
      for (let x = 0; x < w; x++) {
        tmp[(y * w + x) * 3 + c] = acc / (2 * r + 1);
        const add = Math.min(w - 1, x + r + 1);
        const sub = Math.max(0, x - r);
        acc += data[(y * w + add) * 4 + c] - data[(y * w + sub) * 4 + c];
      }
    }
  }
  for (let x = 0; x < w; x++) {
    for (let c = 0; c < 3; c++) {
      let acc = 0;
      for (let y = -r; y <= r; y++) acc += tmp[(Math.min(h - 1, Math.max(0, y)) * w + x) * 3 + c];
      for (let y = 0; y < h; y++) {
        out[(y * w + x) * 3 + c] = acc / (2 * r + 1);
        const add = Math.min(h - 1, y + r + 1);
        const sub = Math.max(0, y - r);
        acc += tmp[(add * w + x) * 3 + c] - tmp[(sub * w + x) * 3 + c];
      }
    }
  }
  return out;
}

/**
 * Unsharp mask: adds back the difference between the photo and a blurred copy, which brings out
 * edges that a slight blur softened. amount 0..3 (1 = normal), radius in pixels, threshold skips
 * tiny differences so flat areas (skin, sky) don't get grainy.
 */
export function unsharpMask(src: Pixels, amount = 1, radius = 2, threshold = 3): Pixels {
  const blur = boxBlur(src, Math.max(1, Math.round(radius)));
  const out = new Uint8ClampedArray(src.data.length);
  for (let i = 0, j = 0; i < src.data.length; i += 4, j += 3) {
    for (let c = 0; c < 3; c++) {
      const v = src.data[i + c];
      const d = v - blur[j + c];
      out[i + c] = Math.abs(d) < threshold ? v : v + amount * d;
    }
    out[i + 3] = src.data[i + 3];
  }
  return { data: out, width: src.width, height: src.height };
}

/**
 * Fills the pixels marked in `mask` (1 = remove) from the pixels around them, ring by ring from the
 * edge inwards, then smooths the filled area so it blends in. Good for small objects on a plain or
 * gently changing background (a bin on a lawn, a wire across the sky, a date stamp).
 */
export function inpaint(src: Pixels, mask: Uint8Array): Pixels {
  const { width: w, height: h } = src;
  const data = new Uint8ClampedArray(src.data);
  const known = new Uint8Array(w * h);
  let left = 0;
  for (let i = 0; i < w * h; i++) {
    known[i] = mask[i] ? 0 : 1;
    if (mask[i]) left++;
  }
  const nb = [-1, 0, 1];
  // Only the box around the painted area is visited, so a big photo with a small mark stays quick.
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let i = 0; i < w * h; i++) if (mask[i]) {
    const x = i % w, y = (i / w) | 0;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  while (left > 0) {
    const fill: Array<[number, number, number, number]> = [];
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = y * w + x;
        if (known[i]) continue;
        let r = 0, g = 0, b = 0, n = 0;
        for (const dy of nb) for (const dx of nb) {
          if (!dx && !dy) continue;
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const k = yy * w + xx;
          if (!known[k]) continue;
          const wt = dx && dy ? 0.7 : 1;
          r += data[k * 4] * wt; g += data[k * 4 + 1] * wt; b += data[k * 4 + 2] * wt; n += wt;
        }
        if (n) fill.push([i, r / n, g / n, b / n]);
      }
    }
    if (!fill.length) break; // whole picture masked: nothing to copy from
    for (const [i, r, g, b] of fill) {
      data[i * 4] = r; data[i * 4 + 1] = g; data[i * 4 + 2] = b; data[i * 4 + 3] = 255;
      known[i] = 1;
      left--;
    }
  }
  // A few smoothing passes over the filled area only, so the ring pattern doesn't show.
  for (let pass = 0; pass < 4; pass++) {
    const copy = new Uint8ClampedArray(data);
    for (let y = Math.max(1, y0); y <= Math.min(h - 2, y1); y++) {
      for (let x = Math.max(1, x0); x <= Math.min(w - 2, x1); x++) {
        const i = y * w + x;
        if (!mask[i]) continue;
        for (let c = 0; c < 3; c++) {
          let s = 0;
          for (const dy of nb) for (const dx of nb) s += copy[((y + dy) * w + x + dx) * 4 + c];
          data[i * 4 + c] = s / 9;
        }
      }
    }
  }
  return { data, width: w, height: h };
}

/**
 * The plain background around a person or object: every pixel joined to the picture's edge
 * through pixels of a similar colour (flood fill from the border). 1 = background.
 * tolerance is a colour distance (0..441); 40 suits a wall or a sheet behind someone.
 */
export function edgeBackgroundMask(src: Pixels, tolerance = 40): Uint8Array {
  const { data, width: w, height: h } = src;
  const mask = new Uint8Array(w * h);
  const stack: number[] = [];
  const seedColor = new Map<number, number>();
  const push = (i: number, seed: number) => {
    if (mask[i]) return;
    mask[i] = 1;
    seedColor.set(i, seed);
    stack.push(i);
  };
  const close = (a: number, b: number) => {
    const dr = data[a * 4] - data[b * 4], dg = data[a * 4 + 1] - data[b * 4 + 1], db = data[a * 4 + 2] - data[b * 4 + 2];
    return dr * dr + dg * dg + db * db <= tolerance * tolerance;
  };
  // Start only from edge pixels that look like the top corners (the wall behind someone), so a
  // person whose shoulders reach the bottom edge is not taken for background.
  const corners = [0, w - 1];
  const seeds: number[] = [];
  for (let x = 0; x < w; x++) seeds.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) seeds.push(y * w, y * w + w - 1);
  for (const i of seeds) if (corners.some((c) => close(i, c))) push(i, i);
  while (stack.length) {
    const i = stack.pop()!;
    const seed = seedColor.get(i)!;
    const x = i % w, y = (i / w) | 0;
    const next = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1];
    for (const k of next) {
      // Compared with the step before and with the edge colour it started from, so a slow fade
      // into the person's hair or clothes doesn't leak in.
      if (k >= 0 && !mask[k] && close(k, i) && close(k, seed)) push(k, seed);
    }
  }
  seedColor.clear();
  return mask;
}

/** Where to draw a srcW x srcH picture inside dstW x dstH: "contain" fits it whole (no crop, bands
 *  around it), "cover" fills the frame and crops the overflow. Whole pixels, centred. */
export function fitRect(srcW: number, srcH: number, dstW: number, dstH: number, mode: "contain" | "cover") {
  const scale = mode === "contain" ? Math.min(dstW / srcW, dstH / srcH) : Math.max(dstW / srcW, dstH / srcH);
  const width = Math.round(srcW * scale);
  const height = Math.round(srcH * scale);
  return { x: Math.round((dstW - width) / 2), y: Math.round((dstH - height) / 2), width, height };
}

/** Pixels needed to print mm at dpi (35 mm at 300 dpi = 413 px). */
export const mmToPx = (mm: number, dpi = 300) => Math.round((mm / 25.4) * dpi);

/** Checks a size typed into a resize tool. null when fine. */
export function sizeProblem(width: number, height: number, max = 10000): string | null {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) return "Enter a width and height of at least 1 pixel.";
  if (width > max || height > max) return `Keep the width and height at ${max.toLocaleString("en-IN")} pixels or less.`;
  return null;
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * The same PNG with its print size set (a pHYs chunk), so 413 x 531 px prints as 35 x 45 mm at
 * 300 DPI instead of whatever the printer assumes. An existing pHYs chunk is replaced.
 */
export function pngWithDpi(png: Uint8Array, dpi: number): Uint8Array {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  if (png.length < 33 || sig.some((b, i) => png[i] !== b)) return png;
  const ppm = Math.round(dpi / 0.0254);
  const chunk = new Uint8Array(21);
  const dv = new DataView(chunk.buffer);
  dv.setUint32(0, 9);
  chunk.set([0x70, 0x48, 0x59, 0x73], 4); // "pHYs"
  dv.setUint32(8, ppm);
  dv.setUint32(12, ppm);
  chunk[16] = 1; // unit: metre
  dv.setUint32(17, crc32(chunk.subarray(4, 17)));
  // Copy chunk by chunk, dropping any old pHYs and putting the new one straight after IHDR.
  const parts: Uint8Array[] = [png.subarray(0, 8)];
  let p = 8;
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  while (p + 12 <= png.length) {
    const len = view.getUint32(p);
    const type = String.fromCharCode(png[p + 4], png[p + 5], png[p + 6], png[p + 7]);
    const end = p + 12 + len;
    if (end > png.length) return png;
    if (type !== "pHYs") parts.push(png.subarray(p, end));
    if (type === "IHDR") parts.push(chunk);
    p = end;
  }
  const out = new Uint8Array(parts.reduce((n, x) => n + x.length, 0));
  let o = 0;
  for (const x of parts) { out.set(x, o); o += x.length; }
  return out;
}

/** Reads the print size back from a PNG (for tests and checks). null when it has none. */
export function pngDpi(png: Uint8Array): number | null {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  let p = 8;
  while (p + 12 <= png.length) {
    const len = view.getUint32(p);
    const type = String.fromCharCode(png[p + 4], png[p + 5], png[p + 6], png[p + 7]);
    if (type === "pHYs") return Math.round(view.getUint32(p + 8) * 0.0254);
    p += 12 + len;
  }
  return null;
}

/** "4:5" → 0.8 (width ÷ height); null for anything else. */
export function ratioOf(aspect: string | undefined): number | null {
  const m = String(aspect ?? "").match(/^(\d+(?:\.\d+)?)\s*:\s*(\d+(?:\.\d+)?)$/);
  return m && +m[1] > 0 && +m[2] > 0 ? +m[1] / +m[2] : null;
}

/**
 * The centred part of a w x h picture that has the asked shape, or null when it already has it (within 2%).
 * The picture service doesn't always keep the asked shape (a 4:5 request came back square; retest B030, B038),
 * so the result is trimmed to the shape that was paid for.
 */
export function aspectCrop(w: number, h: number, aspect: string | undefined): { x: number; y: number; width: number; height: number } | null {
  const r = ratioOf(aspect);
  if (!r || !w || !h) return null;
  const now = w / h;
  if (Math.abs(now - r) / r <= 0.02) return null;
  if (now > r) {
    const width = Math.round(h * r);
    return { x: Math.round((w - width) / 2), y: 0, width, height: h };
  }
  const height = Math.round(w / r);
  return { x: 0, y: Math.round((h - height) / 2), width: w, height };
}
