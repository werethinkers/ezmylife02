import { aspectCrop } from "./imageOps";

/** A picture (data: URL) trimmed to the asked shape, centred; the same URL when it already has that shape
 *  or can't be read. PNG out, so nothing is lost to recompression. */
export async function cropToAspect(url: string, aspect: string | undefined): Promise<string> {
  if (!aspect || !url.startsWith("data:image/")) return url;
  try {
    const img = await new Promise<HTMLImageElement>((ok, fail) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = fail;
      i.src = url;
    });
    const box = aspectCrop(img.naturalWidth, img.naturalHeight, aspect);
    if (!box) return url;
    const c = document.createElement("canvas");
    c.width = box.width;
    c.height = box.height;
    c.getContext("2d")!.drawImage(img, box.x, box.y, box.width, box.height, 0, 0, box.width, box.height);
    return c.toDataURL("image/png");
  } catch {
    return url;
  }
}
