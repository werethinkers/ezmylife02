// "Find my business on Google Maps" (business name + city): searches Google Maps through mindcase-proxy,
// shows up to 5 matches to pick from, then fetches the chosen one's top reviews and hands both to `onFound`.
// Manual entry always stays available: every failure says to fill the details in by hand.
import { useState, type KeyboardEvent } from "react";
import { Check, Loader2, MapPin, Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BTN_OUTLINE, BTN_PRIMARY } from "@/components/modern/styles";
import { findPlaces, placeReviews, PLACES_HELP, type ImportedPlace, type ImportedReview } from "@/lib/mindcase";

/** "modern": the modern-look pages (Google Business). "block": the block-look builder. */
type Look = "modern" | "block";

export function FindBusinessOnMaps({
  idPrefix,
  look,
  defaultCity = "",
  disabled,
  onFound,
  onManual,
  className,
}: {
  idPrefix: string;
  look: Look;
  defaultCity?: string;
  disabled?: boolean;
  onFound: (place: ImportedPlace, reviews: ImportedReview[]) => void;
  /** Shown as "fill in by hand" when given (e.g. switches a tab); otherwise the hint just says so. */
  onManual?: () => void;
  className?: string;
}) {
  const [name, setName] = useState("");
  const [city, setCity] = useState(defaultCity);
  const [busy, setBusy] = useState<"search" | "pick" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [places, setPlaces] = useState<ImportedPlace[]>([]);
  const [picked, setPicked] = useState<ImportedPlace | null>(null);
  const modern = look === "modern";

  const search = async () => {
    if (busy) return;
    if (name.trim().length < 2 || city.trim().length < 2) {
      setError(PLACES_HELP);
      return;
    }
    setBusy("search");
    setError(null);
    setPlaces([]);
    setPicked(null);
    try {
      const { places: found } = await findPlaces(name.trim(), city.trim(), 5);
      setPlaces(found);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't search Google Maps for that—fill in your details by hand instead.");
    } finally {
      setBusy(null);
    }
  };

  const pick = async (place: ImportedPlace) => {
    if (busy) return;
    setBusy("pick");
    setError(null);
    // Reviews are a bonus: without them, everything else still fills in.
    let reviews: ImportedReview[] = [];
    try {
      reviews = (await placeReviews(place)).reviews;
    } catch {
      reviews = [];
    }
    onFound(place, reviews);
    setPicked(place);
    setPlaces([]);
    setBusy(null);
  };

  const enter = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    void search();
  };

  const label = modern ? "text-sm font-semibold text-zinc-800 dark:text-zinc-200" : "text-sm font-semibold";
  const muted = modern ? "text-sm text-zinc-600 dark:text-zinc-400" : "text-sm text-muted-foreground";
  const manual = onManual ? (
    <button type="button" onClick={onManual} className="font-bold underline underline-offset-2">
      fill in your details by hand
    </button>
  ) : (
    "fill in your details by hand below"
  );

  return (
    <section aria-labelledby={`${idPrefix}-maps-title`} className={cn("flex flex-col gap-3", className)}>
      <div>
        <h2 id={`${idPrefix}-maps-title`} className={modern ? "font-display text-lg font-bold" : "font-bold"}>
          Find my business on Google Maps
        </h2>
        <p className={cn("mt-1", muted)}>Fills in your name, address, category, hours, rating and what customers say. Free. Not listed yet? Just {manual}.</p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="flex min-w-0 flex-[2] flex-col gap-1">
          <label htmlFor={`${idPrefix}-maps-name`} className={label}>
            Business name
          </label>
          <Input id={`${idPrefix}-maps-name`} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={enter} placeholder="e.g. Sharma Sweets" disabled={disabled || !!busy} />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <label htmlFor={`${idPrefix}-maps-city`} className={label}>
            City
          </label>
          <Input id={`${idPrefix}-maps-city`} value={city} onChange={(e) => setCity(e.target.value)} onKeyDown={enter} placeholder="e.g. Indore" disabled={disabled || !!busy} />
        </div>
        {modern ? (
          <button type="button" onClick={() => void search()} disabled={disabled || !!busy} className={cn(BTN_PRIMARY, "h-10 shrink-0 gap-2 px-5 disabled:opacity-60")}>
            {busy === "search" && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            {busy === "search" ? "Searching…" : "Find my business"}
          </button>
        ) : (
          <Button type="button" onClick={() => void search()} disabled={disabled || !!busy} className="h-10 shrink-0 gap-2">
            {busy === "search" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <MapPin className="h-4 w-4" aria-hidden />}
            {busy === "search" ? "Searching…" : "Find my business"}
          </Button>
        )}
      </div>

      {error && (
        <p role="alert" className={cn("rounded-xl border p-3 text-sm", modern ? "border-orange-200 bg-orange-50 text-zinc-800 dark:border-orange-900 dark:bg-orange-950/40 dark:text-zinc-200" : "border-2 border-ink bg-coral/30")}>
          {error} Nothing was charged.
        </p>
      )}

      {places.length > 0 && (
        <div role="group" aria-label="Businesses found on Google Maps" className="flex flex-col gap-2">
          <p className={muted}>Pick yours:</p>
          <ul className="flex flex-col gap-2">
            {places.map((p) => (
              <li key={p.placeId} className={cn("flex flex-wrap items-center gap-3 rounded-xl p-3", modern ? "border border-zinc-200 dark:border-zinc-800" : "border-2 border-ink bg-card")}>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{p.name}</p>
                  <p className={cn("truncate", muted)}>{[p.category, p.address].filter(Boolean).join(" · ")}</p>
                  {p.rating != null && (
                    <p className={cn("flex items-center gap-1", muted)}>
                      <Star className="h-3.5 w-3.5" aria-hidden /> {p.rating} ({p.reviewCount ?? 0} reviews)
                    </p>
                  )}
                </div>
                {modern ? (
                  <button type="button" onClick={() => void pick(p)} disabled={!!busy} className={cn(BTN_OUTLINE, "h-9 shrink-0 gap-2 px-4 disabled:opacity-60")}>
                    {busy === "pick" && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                    This is mine
                  </button>
                ) : (
                  <Button type="button" variant="outline" size="sm" onClick={() => void pick(p)} disabled={!!busy} className="shrink-0 gap-2">
                    {busy === "pick" && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                    This is mine
                  </Button>
                )}
              </li>
            ))}
          </ul>
          <p className={muted}>None of these? Check the spelling, or {manual}.</p>
        </div>
      )}

      {picked && !error && (
        <p role="status" className={cn("flex items-center gap-2 text-sm font-semibold", modern ? "text-emerald-700 dark:text-emerald-400" : "")}>
          <Check className="h-4 w-4 shrink-0" aria-hidden /> Filled in from Google Maps: {picked.name}. Check the details before you continue.
        </p>
      )}
    </section>
  );
}
