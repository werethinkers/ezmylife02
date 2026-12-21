/** Largest logo file accepted, before it is shrunk. */
export const MAX_LOGO_BYTES = 3 * 1024 * 1024;
const OK = /^image\/(png|jpe?g|svg\+xml|webp)$/;

/**
 * Reads a logo the person chose (PNG, JPG, SVG or WebP), shrinks it to at most 480 px and returns it as a PNG
 * data: URL. One small PNG works in the slide preview, the PDF and the PowerPoint file alike, and an SVG's
 * transparency is kept. Nothing is uploaded anywhere: it stays in this browser.
 */
export async function processLogo(file: File): Promise<string> {
  if (!OK.test(file.type)) throw new Error("Please choose a PNG, JPG, SVG or WebP image.");
  if (file.size > MAX_LOGO_BYTES) throw new Error("That image is over 3 MB. Please choose a smaller one.");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("That image could not be read. Try a PNG or JPG."));
      el.src = url;
    });
    // An SVG with no width and height reports 0 (or a small default): give it room.
    const nw = img.naturalWidth || 300;
    const nh = img.naturalHeight || 300;
    const k = Math.min(1, 480 / Math.max(nw, nh));
    const scale = file.type === "image/svg+xml" ? Math.max(k, Math.min(4, 480 / Math.max(nw, nh))) : k;
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(nw * scale));
    c.height = Math.max(1, Math.round(nh * scale));
    const ctx = c.getContext("2d");
    if (!ctx) throw new Error("This browser cannot process images.");
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}
