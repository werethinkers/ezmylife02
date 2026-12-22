import { useCallback, useRef } from "react";
import { Upload } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { PHOTO_ACCEPT, photoProblem, type Pixels } from "@/lib/imageOps";

/*
 * Pieces shared by the browser photo tools (sharpen, upscale, remove object, Instagram / WhatsApp size):
 * the add-a-photo box, which turns away HEIC and PDF files before the paid-use gate sees them, and
 * canvas helpers to get pixels in and out.
 */

export function PhotoDrop({ onPhoto, hint }: { onPhoto: (img: HTMLImageElement, name: string) => void; hint?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const take = useCallback(
    (file: File | undefined) => {
      if (!file) return;
      const problem = photoProblem(file);
      if (problem) {
        toast.error(problem);
        return;
      }
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => onPhoto(img, file.name.replace(/\.[^.]+$/, ""));
      img.onerror = () => toast.error("This photo couldn't be opened. Try another JPG, PNG or WebP file.");
      img.src = url;
    },
    [onPhoto],
  );
  return (
    <Card
      className="cursor-pointer rounded-2xl border-2 border-dashed border-ink/60 bg-sand/60 p-12 text-center shadow-none transition-colors hover:border-ink hover:bg-sun/30"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        take(e.dataTransfer.files[0]);
      }}
      onClick={() => input.current?.click()}
    >
      <input
        ref={input}
        type="file"
        accept={PHOTO_ACCEPT}
        className="hidden"
        onChange={(e) => {
          take(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <Upload className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
      <p className="text-lg font-medium text-foreground">Tap here to add a photo, or drop it in</p>
      <p className="mt-2 text-sm text-muted-foreground">{hint ?? "JPG, PNG or WebP"}</p>
    </Card>
  );
}

/** The photo's pixels, optionally scaled to width x height with smooth (high quality) scaling. */
export function pixelsOf(img: HTMLImageElement, width = img.naturalWidth, height = img.naturalHeight): Pixels {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, width, height);
  const d = ctx.getImageData(0, 0, width, height);
  return { data: d.data, width, height };
}

export function canvasOf(p: Pixels): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = p.width;
  c.height = p.height;
  c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(p.data), p.width, p.height), 0, 0);
  return c;
}

export function download(canvas: HTMLCanvasElement, name: string, type: "image/png" | "image/jpeg" = "image/png") {
  const a = document.createElement("a");
  a.download = `${name}.${type === "image/png" ? "png" : "jpg"}`;
  a.href = canvas.toDataURL(type, 0.92);
  a.click();
}

/** Lets the browser paint (the "Working…" state) before a long pixel loop starts. */
export const nextFrame = () => new Promise<void>((r) => setTimeout(r, 30));
