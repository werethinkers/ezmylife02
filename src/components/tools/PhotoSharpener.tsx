import { useEffect, useRef, useState } from "react";
import { Download, Loader2, RotateCcw, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { unsharpMask, type Pixels } from "@/lib/imageOps";
import { PhotoDrop, canvasOf, download, nextFrame, pixelsOf } from "./photoTools";

/*
 * Unblur Image, Unblur Face, AI Photo Enhancer, Super Resolution and Upscale Image (retest B012, B013,
 * B019, B045): these pages used to show a brightness/contrast editor (Unblur, Enhancer, Super Resolution)
 * or a plain stretch (Upscale), so nothing got sharper or larger. Now the photo is sharpened for real
 * (unsharp mask on the pixels), and the size tools also make it 2x or 4x larger with smooth scaling
 * before sharpening. All in the browser: the photo is not uploaded.
 */

type Mode = "sharpen" | "face" | "enhance" | "upscale";

const COPY: Record<Mode, { title: string; sub: string; file: string }> = {
  sharpen: { title: "Unblur Image", sub: "Sharpen a slightly blurry photo. Move the slider until the details look crisp.", file: "sharpened" },
  face: { title: "Unblur Face", sub: "Bring back detail in a soft face photo: eyes, hair and edges get crisper.", file: "face-sharpened" },
  enhance: { title: "Photo Enhancer", sub: "Sharper detail with a gentle lift in contrast and colour.", file: "enhanced" },
  upscale: { title: "Upscale Image", sub: "Make a photo 2x or 4x larger and sharpen it so it doesn't look soft.", file: "upscaled" },
};

/** Biggest side the result may have: keeps the browser responsive and the file a sensible size. */
const MAX_SIDE = 8000;

function PhotoSharpener({ mode }: { mode: Mode }) {
  const copy = COPY[mode];
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [name, setName] = useState("photo");
  const [amount, setAmount] = useState(mode === "face" ? 1.2 : 1);
  const [scale, setScale] = useState<2 | 4>(2);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<HTMLCanvasElement | null>(null);
  const preview = useRef<HTMLDivElement>(null);

  const maxScale = img ? Math.max(1, Math.floor(MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight))) : 4;
  const effScale = mode === "upscale" ? (Math.min(scale, maxScale) as number) : 1;

  const make = async () => {
    if (!img) return;
    setBusy(true);
    await nextFrame();
    try {
      const w = img.naturalWidth * effScale;
      const h = img.naturalHeight * effScale;
      let px: Pixels = pixelsOf(img, w, h);
      // Upscaled pictures are softer, so they take a wider radius; faces a finer one so skin stays smooth.
      const radius = mode === "upscale" ? 1 + effScale / 2 : mode === "face" ? 1.5 : 2;
      px = unsharpMask(px, amount, radius, mode === "face" ? 6 : 3);
      const canvas = canvasOf(px);
      if (mode === "enhance") {
        const c2 = document.createElement("canvas");
        c2.width = canvas.width;
        c2.height = canvas.height;
        const ctx = c2.getContext("2d")!;
        ctx.filter = "contrast(1.06) saturate(1.08)";
        ctx.drawImage(canvas, 0, 0);
        setResult(c2);
      } else setResult(canvas);
    } catch {
      toast.error("This photo is too large to work on here. Try a smaller one.");
    } finally {
      setBusy(false);
    }
  };

  // Redo automatically when the strength or size changes, once a first result exists.
  useEffect(() => {
    if (result) void make();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [amount, scale]);

  useEffect(() => {
    const box = preview.current;
    if (!box) return;
    box.innerHTML = "";
    if (result) {
      result.className = "max-h-full max-w-full object-contain";
      result.style.maxHeight = "100%";
      result.style.maxWidth = "100%";
      box.appendChild(result);
    }
  }, [result]);

  return (
    <div className="px-4 py-6 md:py-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-extrabold md:text-3xl">{copy.title}</h1>
          <p className="text-muted-foreground">{copy.sub}</p>
        </div>

        {!img ? (
          <PhotoDrop
            onPhoto={(i, n) => {
              setImg(i);
              setName(n);
              setResult(null);
            }}
          />
        ) : (
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <Card className="p-4">
                <h3 className="mb-3 font-semibold">Before · {img.naturalWidth} x {img.naturalHeight}</h3>
                <div className="flex aspect-square items-center justify-center overflow-hidden rounded-lg bg-muted">
                  <img src={img.src} alt="Original" className="max-h-full max-w-full object-contain" />
                </div>
              </Card>
              <Card className="p-4">
                <h3 className="mb-3 font-semibold">After{result ? ` · ${result.width} x ${result.height}` : ""}</h3>
                <div ref={preview} className="flex aspect-square items-center justify-center overflow-hidden rounded-lg bg-muted">
                  {!result && <p className="text-muted-foreground">Press the button to make it</p>}
                </div>
              </Card>
            </div>

            <Card className="space-y-4 p-4">
              <div>
                <Label>Sharpness: {amount.toFixed(1)}</Label>
                <Slider className="mt-2" min={0.3} max={3} step={0.1} value={[amount]} onValueChange={([v]) => setAmount(v)} />
              </div>
              {mode === "upscale" && (
                <div className="flex flex-wrap items-center gap-2">
                  <Label className="mr-2">Make it</Label>
                  {([2, 4] as const).map((s) => (
                    <Button key={s} type="button" size="sm" variant={scale === s ? "default" : "outline"} disabled={s > maxScale} onClick={() => setScale(s)}>
                      {s}x larger
                    </Button>
                  ))}
                  {maxScale < 4 && <span className="text-xs text-muted-foreground">Results are kept to {MAX_SIDE.toLocaleString("en-IN")} pixels a side.</span>}
                </div>
              )}
            </Card>

            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void make()} disabled={busy} className="min-w-[200px] flex-1">
                {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Wand2 className="mr-2 h-4 w-4" />}
                {mode === "upscale" ? `Make it ${effScale}x larger` : "Sharpen photo"}
              </Button>
              {result && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    download(result, `${name}-${copy.file}`);
                    toast.success("Photo downloaded");
                  }}
                >
                  <Download className="mr-2 h-4 w-4" /> Download
                </Button>
              )}
              <Button
                variant="outline"
                onClick={() => {
                  setImg(null);
                  setResult(null);
                }}
              >
                <RotateCcw className="mr-2 h-4 w-4" /> New photo
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export const UnblurImage = () => <PhotoSharpener mode="sharpen" />;
export const UnblurFace = () => <PhotoSharpener mode="face" />;
export const PhotoEnhancer = () => <PhotoSharpener mode="enhance" />;
export const ImageUpscaler = () => <PhotoSharpener mode="upscale" />;
