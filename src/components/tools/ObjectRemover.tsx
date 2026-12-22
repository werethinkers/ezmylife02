import { useEffect, useRef, useState } from "react";
import { Brush, Download, Eraser, Loader2, RotateCcw, Undo2, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { inpaint, type Pixels } from "@/lib/imageOps";
import { PhotoDrop, canvasOf, download, nextFrame, pixelsOf } from "./photoTools";

/*
 * Remove Object from Photo (retest B003): this page used to open the Background Remover, so there was
 * no way to pick an object. Now you paint over the thing to remove and it is filled in from what is
 * around it. Works on the photo in the browser (nothing is uploaded); best for small objects on a plain
 * or gently changing background.
 */

/** Work size: big enough for detail, small enough to stay quick on a phone. */
const MAX_SIDE = 2400;

export function ObjectRemover() {
  const [pixels, setPixels] = useState<Pixels | null>(null);
  const [name, setName] = useState("photo");
  const [brush, setBrush] = useState(28);
  const [busy, setBusy] = useState(false);
  const [painted, setPainted] = useState(false);
  const [history, setHistory] = useState<Pixels[]>([]);
  const view = useRef<HTMLCanvasElement>(null);
  const mask = useRef<Uint8Array | null>(null);
  const drawing = useRef(false);

  const redraw = (p: Pixels | null = pixels) => {
    const c = view.current;
    if (!c || !p) return;
    c.width = p.width;
    c.height = p.height;
    const ctx = c.getContext("2d")!;
    ctx.putImageData(new ImageData(new Uint8ClampedArray(p.data), p.width, p.height), 0, 0);
    const m = mask.current;
    if (!m) return;
    const overlay = ctx.getImageData(0, 0, p.width, p.height);
    for (let i = 0; i < m.length; i++) {
      if (!m[i]) continue;
      overlay.data[i * 4] = Math.min(255, overlay.data[i * 4] * 0.4 + 255 * 0.6);
      overlay.data[i * 4 + 1] *= 0.4;
      overlay.data[i * 4 + 2] *= 0.4;
    }
    ctx.putImageData(overlay, 0, 0);
  };

  useEffect(() => redraw(), [pixels]); // eslint-disable-line react-hooks/exhaustive-deps

  const paintAt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = view.current;
    const p = pixels;
    const m = mask.current;
    if (!c || !p || !m) return;
    const rect = c.getBoundingClientRect();
    const k = p.width / rect.width;
    const cx = (e.clientX - rect.left) * k;
    const cy = (e.clientY - rect.top) * k;
    const r = (brush / 2) * k;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "rgba(255,40,40,0.55)";
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(p.height - 1, Math.ceil(cy + r)); y++) {
      for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(p.width - 1, Math.ceil(cx + r)); x++) {
        if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) m[y * p.width + x] = 1;
      }
    }
    setPainted(true);
  };

  const remove = async () => {
    if (!pixels || !mask.current || !painted) {
      toast.error("Paint over the object you want to remove first.");
      return;
    }
    setBusy(true);
    await nextFrame();
    try {
      const out = inpaint(pixels, mask.current);
      setHistory((h) => [...h, pixels]);
      mask.current = new Uint8Array(out.width * out.height);
      setPainted(false);
      setPixels(out);
      toast.success("Object removed. Paint more to remove something else.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="px-4 py-6 md:py-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-extrabold md:text-3xl">Remove Object from Photo</h1>
          <p className="text-muted-foreground">Paint over a person, wire, bin or date stamp, press Remove, and it's filled in from the area around it.</p>
        </div>

        {!pixels ? (
          <PhotoDrop
            hint="JPG, PNG or WebP. Works best for small objects on a plain or gently changing background."
            onPhoto={(img, n) => {
              const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
              const p = pixelsOf(img, Math.round(img.naturalWidth * k), Math.round(img.naturalHeight * k));
              mask.current = new Uint8Array(p.width * p.height);
              setHistory([]);
              setPainted(false);
              setName(n);
              setPixels(p);
            }}
          />
        ) : (
          <div className="space-y-4">
            <Card className="p-3">
              <canvas
                ref={view}
                className="mx-auto block max-h-[70vh] w-auto max-w-full cursor-crosshair touch-none rounded-lg"
                onPointerDown={(e) => {
                  drawing.current = true;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  paintAt(e);
                }}
                onPointerMove={(e) => drawing.current && paintAt(e)}
                onPointerUp={() => (drawing.current = false)}
                onPointerLeave={() => (drawing.current = false)}
              />
            </Card>
            <Card className="p-4">
              <Label className="flex items-center gap-2"><Brush className="h-4 w-4" /> Brush size: {brush}</Label>
              <Slider className="mt-2" min={6} max={120} step={2} value={[brush]} onValueChange={([v]) => setBrush(v)} />
            </Card>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void remove()} disabled={busy || !painted} className="min-w-[200px] flex-1">
                {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Wand2 className="mr-2 h-4 w-4" />}
                Remove painted object
              </Button>
              <Button
                variant="outline"
                disabled={!painted}
                onClick={() => {
                  mask.current = new Uint8Array(pixels.width * pixels.height);
                  setPainted(false);
                  redraw();
                }}
              >
                <Eraser className="mr-2 h-4 w-4" /> Clear paint
              </Button>
              <Button
                variant="outline"
                disabled={!history.length}
                onClick={() => {
                  const prev = history[history.length - 1];
                  setHistory((h) => h.slice(0, -1));
                  mask.current = new Uint8Array(prev.width * prev.height);
                  setPainted(false);
                  setPixels(prev);
                }}
              >
                <Undo2 className="mr-2 h-4 w-4" /> Undo
              </Button>
              <Button
                variant="secondary"
                disabled={!history.length}
                onClick={() => {
                  download(canvasOf(pixels), `${name}-object-removed`);
                  toast.success("Photo downloaded");
                }}
              >
                <Download className="mr-2 h-4 w-4" /> Download
              </Button>
              <Button variant="outline" onClick={() => setPixels(null)}>
                <RotateCcw className="mr-2 h-4 w-4" /> New photo
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
