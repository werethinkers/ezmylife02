// Browser photo tools (Dec 22, 2026 retest: B002, B003, B012-B014, B019, B040, B043-B046).
import assert from "node:assert/strict";
import { aspectCrop, edgeBackgroundMask, fitRect, inpaint, mmToPx, photoProblem, pngDpi, pngWithDpi, sizeProblem, unsharpMask, type Pixels } from "./imageOps";

const img = (w: number, h: number, f: (x: number, y: number) => [number, number, number]): Pixels => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [r, g, b] = f(x, y);
    data.set([r, g, b, 255], (y * w + x) * 4);
  }
  return { data, width: w, height: h };
};

// Files: HEIC and PDF refused before any charge; normal photos accepted.
assert.match(photoProblem({ name: "IMG_1.HEIC", type: "image/heic" })!, /HEIC/);
assert.match(photoProblem({ name: "IMG_1.heic", type: "" })!, /HEIC/);
assert.ok(photoProblem({ name: "a.pdf", type: "application/pdf" }));
assert.equal(photoProblem({ name: "a.jpg", type: "image/jpeg" }), null);
assert.equal(photoProblem({ name: "a.webp", type: "image/webp" }), null);

// Sharpening: a soft edge (ramp) gets steeper; a flat area stays the same.
const ramp = img(20, 4, (x) => { const v = x < 8 ? 50 : x > 11 ? 200 : 50 + (x - 7) * 30; return [v, v, v]; });
const sharp = unsharpMask(ramp, 1.5, 2, 0);
const at = (p: Pixels, x: number) => p.data[(1 * p.width + x) * 4];
assert.ok(at(sharp, 8) < at(ramp, 8), "dark side of the edge darker");
assert.ok(at(sharp, 11) > at(ramp, 11), "light side of the edge lighter");
assert.equal(at(sharp, 1), at(ramp, 1), "flat area unchanged");
const flat = img(10, 10, () => [120, 130, 140]);
assert.deepEqual(unsharpMask(flat).data, flat.data);

// Object removal: a red square on a green field is filled with green.
const scene = img(30, 30, (x, y) => (x >= 10 && x < 20 && y >= 10 && y < 20 ? [255, 0, 0] : [30, 160, 40]));
const mask = new Uint8Array(30 * 30);
for (let y = 9; y < 21; y++) for (let x = 9; x < 21; x++) mask[y * 30 + x] = 1;
const filled = inpaint(scene, mask);
for (let y = 10; y < 20; y++) for (let x = 10; x < 20; x++) {
  const i = (y * 30 + x) * 4;
  assert.ok(filled.data[i] < 60 && filled.data[i + 1] > 120, `pixel ${x},${y} filled with the field`);
}
assert.equal(filled.data[0], 30, "outside the mask untouched");

// Background: white wall around a dark figure; the figure is kept, the wall found.
const portrait = img(40, 50, (x, y) => (x > 12 && x < 28 && y > 8 ? [60, 40, 30] : [245, 245, 240]));
const bg = edgeBackgroundMask(portrait, 40);
assert.equal(bg[0], 1);
assert.equal(bg[20 * 40 + 20], 0, "figure is not background");
assert.equal(bg[5 * 40 + 20], 1, "wall above the head is background");

// Fit without crop (Instagram 4:5 from a landscape photo) and cover (square DP).
assert.deepEqual(fitRect(1920, 1080, 1080, 1350, "contain"), { x: 0, y: 371, width: 1080, height: 608 });
assert.deepEqual(fitRect(1200, 1600, 640, 640, "cover"), { x: 0, y: -106, width: 640, height: 853 });

// Passport sizes at 300 DPI.
assert.equal(mmToPx(35), 413);
assert.equal(mmToPx(45), 531);
assert.equal(mmToPx(50.8), 600);

// Resize sizes: 0, negative and huge refused.
assert.ok(sizeProblem(0, 0));
assert.ok(sizeProblem(-5, 100));
assert.ok(sizeProblem(20000, 100));
assert.equal(sizeProblem(960, 1280), null);

// DPI written into a PNG (1x1 PNG).
const png1 = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"));
assert.equal(pngDpi(png1), null);
const withDpi = pngWithDpi(png1, 300);
assert.equal(pngDpi(withDpi), 300);
assert.equal(pngDpi(pngWithDpi(withDpi, 600)), 600, "old value replaced");
assert.equal(withDpi.length, png1.length + 21);
console.log("imageOps tests ok");

// Shape kept: a square picture for a 4:5 request is trimmed to 4:5; one already right is left alone.
assert.deepEqual(aspectCrop(1024, 1024, "4:5"), { x: 103, y: 0, width: 819, height: 1024 });
assert.deepEqual(aspectCrop(1024, 1024, "16:9"), { x: 0, y: 224, width: 1024, height: 576 });
assert.equal(aspectCrop(1080, 1350, "4:5"), null);
assert.equal(aspectCrop(1024, 1024, "1:1"), null);
assert.equal(aspectCrop(1024, 1024, undefined), null);
console.log("aspect crop tests ok");
