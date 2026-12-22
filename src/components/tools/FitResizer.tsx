import { useEffect, useRef, useState } from "react";
import { Download, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { fitRect } from "@/lib/imageOps";
import { PhotoDrop, download } from "./photoTools";

/*
 * Instagram Resize (No Crop) and WhatsApp DP Resize (retest B040, B046): both used to open the free
 * width/height resizer, which stretched the photo and offered no Instagram or WhatsApp sizes. Now each
 * has its own sizes; the whole photo is fitted in with coloured bands (no crop, no stretch), and the DP
 * can also fill the square (centred crop) so it looks right in WhatsApp's circle.
 */

interface Preset { label: string; w: number; h: number }

const INSTAGRAM: Preset[] = [
  { label: "Square post 1:1", w: 1080, h: 1080 },
  { label: "Portrait post 4:5", w: 1080, h: 1350 },
  { label: "Story / Reel 9:16", w: 1080, h: 1920 },
  { label: "Landscape post 1.91:1", w: 1080, h: 566 },
];
const WHATSAPP: Preset[] = [{ label: "WhatsApp DP (square)", w: 640, h: 640 }];

function FitResizer({ kind }: { kind: "instagram" | "whatsapp" }) {
  const presets = kind === "instagram" ? INSTAGRAM : WHATSAPP;
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [name, setName] = useState("photo");
  const [preset, setPreset] = useState(presets[0]);
  const [mode, setMode] = useState<"contain" | "cover">("contain");
  const [band, setBand] = useState("#ffffff");
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = canvas.current;
    if (!c || !img) return;
    c.width = preset.w;
    c.height = preset.h;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = band;
    ctx.fillRect(0, 0, c.width, c.height);
    const r = fitRect(img.naturalWidth, img.naturalHeight, preset.w, preset.h, mode);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, r.x, r.y, r.width, r.height);
  }, [img, preset, mode, band]);

  return (
    <div className="px-4 py-6 md:py-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-extrabold md:text-3xl">{kind === "instagram" ? "Instagram Resize (No Crop)" : "WhatsApp DP Resize"}</h1>
          <p className="text-muted-foreground">
            {kind === "instagram"
              ? "Fit your whole photo into an Instagram size, with bands in the colour you pick. Nothing is cut off or stretched."
              : "A square 640 x 640 profile photo. Fit the whole photo with bands, or fill the square so it looks right in the circle."}
          </p>
        </div>

        {!img ? (
          <PhotoDrop
            onPhoto={(i, n) => {
              setImg(i);
              setName(n);
            }}
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-[1fr_280px]">
            <Card className="flex items-center justify-center bg-muted p-4">
              <canvas
                ref={canvas}
                className={kind === "whatsapp" && mode === "cover" ? "max-h-[60vh] max-w-full rounded-full" : "max-h-[60vh] max-w-full shadow"}
                style={{ width: "auto", height: "auto", maxWidth: "100%" }}
              />
            </Card>
            <Card className="space-y-4 p-4">
              {presets.length > 1 && (
                <div className="space-y-2">
                  <Label>Size</Label>
                  {presets.map((p) => (
                    <Button key={p.label} type="button" size="sm" className="w-full justify-between" variant={preset === p ? "default" : "outline"} onClick={() => setPreset(p)}>
                      <span>{p.label}</span>
                      <span className="text-xs opacity-70">{p.w} x {p.h}</span>
                    </Button>
                  ))}
                </div>
              )}
              {kind === "whatsapp" && (
                <div className="space-y-2">
                  <Label>How it fits</Label>
                  <div className="flex gap-2">
                    <Button type="button" size="sm" variant={mode === "contain" ? "default" : "outline"} onClick={() => setMode("contain")}>Whole photo</Button>
                    <Button type="button" size="sm" variant={mode === "cover" ? "default" : "outline"} onClick={() => setMode("cover")}>Fill the square</Button>
                  </div>
                </div>
              )}
              {mode === "contain" && (
                <div className="space-y-2">
                  <Label htmlFor="band">Band colour</Label>
                  <input id="band" type="color" value={band} onChange={(e) => setBand(e.target.value)} className="h-9 w-full cursor-pointer rounded border" />
                </div>
              )}
              <Button
                className="w-full"
                onClick={() => {
                  if (!canvas.current) return;
                  download(canvas.current, `${name}-${preset.w}x${preset.h}`, "image/jpeg");
                  toast.success(`Saved at ${preset.w} x ${preset.h}`);
                }}
              >
                <Download className="mr-2 h-4 w-4" /> Download {preset.w} x {preset.h}
              </Button>
              <Button variant="outline" className="w-full" onClick={() => setImg(null)}>
                <RotateCcw className="mr-2 h-4 w-4" /> New photo
              </Button>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}

export const InstagramResize = () => <FitResizer kind="instagram" />;
export const WhatsappDp = () => <FitResizer kind="whatsapp" />;
