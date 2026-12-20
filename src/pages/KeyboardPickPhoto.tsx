import { useCallback, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Check, ImageOff, Loader2 } from "lucide-react";
import { GooglePhotosButton } from "@/components/GooglePhotosPicker";
import { isGooglePhotosEnabled } from "@/lib/googlePhotos";
import { isIosApp } from "@/lib/nativeApp";
import { savePickedPhotoForKeyboard } from "@/lib/ezyKeyboard";

/*
 * Opened only by the EZYOURLIFE keyboard (ezyourlife://pick-photo?draft=<id>, handled in
 * SceneDelegate.swift), when someone taps "From Google Photos" on a design in the "/" Designs tab.
 * A keyboard extension can't host Google's sign-in and picker window itself, so it sends the person
 * here instead: the exact same Google Photos picker as the rest of the site (GooglePhotosPicker.tsx),
 * on one bare page. The chosen photo is shrunk to fit a design's page, handed to the keyboard through
 * the native bridge (EzyKeyboardPlugin.savePickedPhoto), and the person switches back to resume typing
 * — the keyboard picks it up and drops it straight into the design, exactly as left. Private: no SEO
 * entry, disallowed in robots.txt. See docs/ios-keyboard.md.
 */

type Phase = "idle" | "working" | "done" | "error";

/** Shrinks a photo to fit alongside a design's text in the 400,000-byte page limit (see the matching
 *  tiers in KeyboardViewController.swift's instantCardPhotoLink), trying larger sizes first. */
async function shrinkToDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const tiers: Array<[number, number]> = [
    [900, 0.7],
    [700, 0.65],
    [520, 0.6],
    [360, 0.55],
  ];
  const draw = (side: number, quality: number) => {
    const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";
    ctx.drawImage(bitmap, 0, 0, w, h);
    return canvas.toDataURL("image/jpeg", quality);
  };
  let last = "";
  for (const [side, quality] of tiers) {
    last = draw(side, quality);
    if (last.length <= 300_000) return last;
  }
  return last || draw(360, 0.5);
}

export default function KeyboardPickPhoto() {
  const [params] = useSearchParams();
  const draft = params.get("draft") ?? "";
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState("");

  const handleFiles = useCallback(
    async (files: File[]) => {
      const file = files[0];
      if (!file) return;
      setPhase("working");
      setError("");
      try {
        const dataUrl = await shrinkToDataUrl(file);
        await savePickedPhotoForKeyboard(draft, dataUrl);
        setPhase("done");
      } catch {
        setError("Couldn't use that photo. Try again, or pick another one.");
        setPhase("error");
      }
    },
    [draft],
  );

  if (!isIosApp()) {
    return (
      <Centered>
        <p className="text-muted-foreground">This page only works inside the EZYOURLIFE app, opened from the keyboard.</p>
      </Centered>
    );
  }

  if (!draft) {
    return (
      <Centered>
        <ImageOff className="h-8 w-8 text-muted-foreground" />
        <p className="text-muted-foreground">No design to add a photo to. Go back to the keyboard and tap Photo again.</p>
      </Centered>
    );
  }

  if (phase === "done") {
    return (
      <Centered>
        <Check className="h-10 w-10 text-primary" />
        <h1 className="font-display text-xl font-bold">Photo added</h1>
        <p className="text-muted-foreground">Switch back to where you were typing — your design is just as you left it, with the photo in.</p>
      </Centered>
    );
  }

  if (phase === "working") {
    return (
      <Centered>
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        <p className="text-muted-foreground">Getting your photo ready…</p>
      </Centered>
    );
  }

  if (!isGooglePhotosEnabled()) {
    return (
      <Centered>
        <p className="text-muted-foreground">Google Photos isn't set up yet. Go back to the keyboard and use a copied photo instead.</p>
      </Centered>
    );
  }

  return (
    <Centered>
      <h1 className="font-display text-xl font-bold">Choose a photo</h1>
      <p className="text-sm text-muted-foreground">Pick one photo from Google Photos for your design.</p>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <GooglePhotosButton max={1} onFiles={handleFiles} label="Choose from Google Photos" size="lg" className="h-12 px-6" />
    </Centered>
  );
}

const Centered = ({ children }: { children: React.ReactNode }) => (
  <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-6 text-center">{children}</div>
);
