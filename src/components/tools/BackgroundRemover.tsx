import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Upload, Download, Loader2, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { useReportInvalidInput } from "@/apps/shell/UsageGate";
import { callFunction } from "@/lib/credits";
import { handleCreditError } from "@/lib/creditPrompt";
import { PHOTO_ACCEPT, photoProblem } from "@/lib/imageOps";
import { uprightPhoto } from "@/lib/uprightPhoto";

/** Same limit as bulk mode. */
const MAX_MB = 15;

/** A link to show a file in the page, dropped again when the file changes or the app closes. */
function useObjectUrl(file: Blob | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) return;
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => {
      URL.revokeObjectURL(u);
      setUrl(null);
    };
  }, [file]);
  return url;
}

export const BackgroundRemover = () => {
  const [photo, setPhoto] = useState<File | null>(null);
  const [result, setResult] = useState<Blob | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [rejected, setRejected] = useState(false);
  // State updates a moment after a click, so a quick second click is stopped by this instead.
  const busy = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const photoUrl = useObjectUrl(photo);
  const resultUrl = useObjectUrl(result);
  // A photo that is turned away does not start a paid use.
  useReportInvalidInput(rejected);

  const addPhoto = (file: File | undefined) => {
    if (!file) return;
    // HEIC and PDF can't be opened here: turned away before the paid use starts (retest B002).
    const problem = photoProblem(file) ?? (file.size > MAX_MB * 1024 * 1024 ? `This photo is over ${MAX_MB} MB. Please use a smaller one.` : null);
    setRejected(!!problem);
    if (problem) {
      toast.error(problem);
      return;
    }
    setPhoto(file);
    setResult(null);
    setError(null);
  };

  const removeBackground = async () => {
    if (!photo || busy.current) return;
    busy.current = true;
    setIsProcessing(true);
    setError(null);
    setResult(null);
    try {
      // The full-size photo goes to the server, never the preview. One request per click.
      const png = await callFunction<unknown>("remove-background", await uprightPhoto(photo));
      if (!(png instanceof Blob) || !png.size) throw new Error("The background couldn't be removed from this photo. Please try again.");
      setResult(new Blob([png], { type: "image/png" }));
      toast.success("Background removed");
    } catch (e) {
      if (await handleCreditError(e)) return;
      const message = e instanceof Error ? e.message : "";
      // The shared messages say "You were not charged", but here the 30-minute use is already paid.
      setError(message.replace(/ You were not charged\.$/, "") || "The background couldn't be removed. Please try again.");
    } finally {
      busy.current = false;
      setIsProcessing(false);
    }
  };

  const downloadImage = () => {
    if (!resultUrl) return;
    const link = document.createElement("a");
    link.download = "background-removed.png";
    link.href = resultUrl;
    link.click();
    toast.success("Image downloaded!");
  };

  return (
    <div className="px-4 py-6 md:py-8">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-extrabold md:text-3xl">Background Remover</h1>
          <p className="text-muted-foreground">Remove backgrounds from images with one click</p>
          <div className="flex justify-center pt-2">
          </div>
        </div>

        {!photo ? (
          <Card
            className="rounded-2xl border-2 border-dashed border-ink/60 bg-sand/60 shadow-none p-12 text-center cursor-pointer transition-colors hover:border-ink hover:bg-sun/30"
            onDrop={(e) => {
              e.preventDefault();
              addPhoto(e.dataTransfer.files[0]);
            }}
            onDragOver={(e) => e.preventDefault()}
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              type="file"
              ref={fileInputRef}
              onChange={(e) => {
                addPhoto(e.target.files?.[0]);
                e.target.value = ""; // so the same file can be picked again
              }}
              accept={PHOTO_ACCEPT}
              className="hidden"
            />
            <Upload className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <p className="text-lg font-medium text-foreground">Tap here to add a photo, or drop it in</p>
            <p className="text-sm text-muted-foreground mt-2">JPG, PNG or WebP, up to {MAX_MB} MB. Works best when the subject stands out clearly</p>
          </Card>
        ) : (
          <div className="space-y-4">
            <div className="grid md:grid-cols-2 gap-4">
              <Card className="p-4">
                <h3 className="font-semibold mb-3">Before</h3>
                <div className="aspect-square bg-muted rounded-lg overflow-hidden flex items-center justify-center">
                  {photoUrl && <img src={photoUrl} alt="Original" className="max-w-full max-h-full object-contain" />}
                </div>
              </Card>

              <Card className="p-4">
                <h3 className="font-semibold mb-3">After</h3>
                <div
                  className="aspect-square rounded-lg overflow-hidden flex items-center justify-center"
                  style={{
                    background: resultUrl
                      ? "repeating-conic-gradient(#808080 0% 25%, transparent 0% 50%) 50% / 20px 20px"
                      : undefined,
                  }}
                >
                  {resultUrl ? (
                    <img src={resultUrl} alt="Processed" className="max-w-full max-h-full object-contain" />
                  ) : (
                    <div className="text-center text-muted-foreground bg-muted w-full h-full flex items-center justify-center p-4">
                      {error ? (
                        <p role="alert" className="font-medium text-destructive">{error}</p>
                      ) : (
                        <p>{isProcessing ? "Removing the background…" : 'Click "Remove Background" to process'}</p>
                      )}
                    </div>
                  )}
                </div>
              </Card>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                onClick={removeBackground}
                disabled={isProcessing || !!result}
                aria-busy={isProcessing}
                className="flex-1 min-w-[200px]"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Processing...
                  </>
                ) : (
                  <>
                    <Wand2 className="h-4 w-4 mr-2" />
                    Remove Background
                  </>
                )}
              </Button>

              {result && (
                <Button onClick={downloadImage} variant="secondary">
                  <Download className="h-4 w-4 mr-2" />
                  Download
                </Button>
              )}

              <Button
                variant="outline"
                disabled={isProcessing}
                onClick={() => {
                  setPhoto(null);
                  setResult(null);
                  setError(null);
                }}
              >
                New Image
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
