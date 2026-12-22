import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { BarChart3, Copy, ExternalLink, Link2, Loader2, Lock, MessageCircle, RefreshCw, Unlink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/contexts/AuthContext";
import { copyTextToClipboard } from "../lib/clipboard";
import { cn } from "@/lib/utils";
import type { DeckSlide } from "./deck";
import { dropOff, fetchStats, pitchUrl, revokeShare, saveShare, shareStatus, type PitchStats, type ShareStatus } from "./shareApi";
import { buildSnapshot } from "./shareSnapshot";
import { logoForShare } from "./logo";
import { MAX_LOGO_CHARS } from "../../../supabase/functions/_shared/pitchShare";
import type { ResolvedTheme } from "./themes";

/*
 * "Share Pitch Link": saves a read-only copy of the deck at /pitch/:shareId (theme, logo, charts and slides; speaker notes
 * only if you choose), with an optional passcode, Copy Link, WhatsApp, and the viewer numbers (views and where people stop).
 */

const SEEN_KEY = (ref: string) => `ez.pitch.shared.${ref}`;
const hashOf = (s: string) => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return String(h);
};

export function SharePitch({ open, onOpenChange, deckRef, title, slides, theme, name }: { open: boolean; onOpenChange: (o: boolean) => void; deckRef?: string; title: string; slides: DeckSlide[]; theme: ResolvedTheme; name: string }) {
  const { user } = useAuth();
  const [share, setShare] = useState<ShareStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState(false);
  const [usePass, setUsePass] = useState(false);
  const [passcode, setPasscode] = useState("");
  const [stats, setStats] = useState<PitchStats | null>(null);
  const [statsErr, setStatsErr] = useState(false);
  const [error, setError] = useState("");

  // The shared link keeps a logo only up to MAX_LOGO_CHARS: a bigger one (a photo logo) is redrawn smaller
  // first, so viewers see it too. Until that is done the logo is the original (the server would drop it).
  const [shareLogo, setShareLogo] = useState<string | undefined>(theme.logo);
  useEffect(() => {
    let live = true;
    if (!theme.logo) { setShareLogo(undefined); return; }
    void logoForShare(theme.logo, MAX_LOGO_CHARS).then((l) => { if (live) setShareLogo(l); });
    return () => { live = false; };
  }, [theme.logo]);
  const shareTheme = useMemo(() => ({ ...theme, logo: shareLogo }), [theme, shareLogo]);
  const snapshot = useMemo(() => buildSnapshot(slides, shareTheme, name, notes), [slides, shareTheme, name, notes]);
  const snapshotHash = useMemo(() => hashOf(JSON.stringify(snapshot)), [snapshot]);
  const [savedHash, setSavedHash] = useState<string | null>(null);
  const stale = !!share && !!savedHash && savedHash !== snapshotHash;

  const loadStats = useCallback(async (shareId: string) => {
    setStatsErr(false);
    try {
      setStats(await fetchStats(shareId));
    } catch {
      setStatsErr(true);
    }
  }, []);

  // When opened: find out whether this deck already has a link.
  useEffect(() => {
    if (!open || !user || !deckRef) return;
    let live = true;
    setLoading(true);
    setError("");
    shareStatus(deckRef)
      .then((s) => {
        if (!live) return;
        setShare(s);
        if (s) {
          setNotes(s.includeNotes);
          setUsePass(s.protected);
          try {
            setSavedHash(localStorage.getItem(SEEN_KEY(deckRef)));
          } catch {
            setSavedHash(null);
          }
          if (s.active) void loadStats(s.shareId);
        }
      })
      .catch(() => live && setError("We could not check your link. Please try again."))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [open, user, deckRef, loadStats]);

  const publish = async () => {
    if (!deckRef) return;
    const p = passcode.trim();
    if (usePass && !p && !share?.protected) return setError("Type a passcode (4 to 32 characters), or turn the passcode off.");
    if (usePass && p && (p.length < 4 || p.length > 32)) return setError("A passcode needs 4 to 32 characters.");
    setBusy(true);
    setError("");
    try {
      const next = await saveShare({
        deckRef,
        title,
        snapshot,
        includeNotes: notes,
        // typed: set it; turned off: remove it; left alone (already protected): keep it
        passcode: !usePass ? null : p ? p : undefined,
      });
      setShare(next);
      setPasscode("");
      try {
        localStorage.setItem(SEEN_KEY(deckRef), snapshotHash);
      } catch {
        /* fine */
      }
      setSavedHash(snapshotHash);
      toast.success(share ? "Your link now shows the latest deck." : "Your pitch link is ready.");
      void loadStats(next.shareId);
    } catch (e) {
      setError(e instanceof Error && e.message === "sign_in_required" ? "Please sign in to share your pitch." : "We could not save your link. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const turnOff = async () => {
    if (!deckRef) return;
    setBusy(true);
    try {
      setShare(await revokeShare(deckRef));
      toast.success("Link turned off. Nobody can open it now.");
    } catch {
      setError("We could not turn the link off. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const url = share ? pitchUrl(share.shareId) : "";
  const live = !!share?.active;
  const waText = `Here is our pitch deck: ${url}${share?.protected ? "\n(I will send you the passcode separately.)" : ""}`;
  const rows = stats ? dropOff(stats, slides.map((s) => s.n)) : [];
  const peak = Math.max(stats?.views ?? 0, ...rows.map((r) => r.viewers), 1);

  const body = !user ? (
    <p className="text-sm">
      Sign in to share a pitch link. <Link to="/auth" className="font-semibold underline">Sign in</Link>
    </p>
  ) : !deckRef ? (
    <p className="text-sm">Make or open a saved deck first, then you can share it.</p>
  ) : loading ? (
    <p className="flex items-center gap-2 text-sm" role="status">
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Checking your link…
    </p>
  ) : (
    <div className="space-y-4">
      <fieldset className="space-y-2.5">
        <legend className="sr-only">Sharing options</legend>
        <label className="flex cursor-pointer items-start gap-2.5 text-sm">
          <input type="checkbox" checked={notes} onChange={(e) => setNotes(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#111111]" />
          <span>
            <b>Include my speaker notes</b>
            <span className="block text-xs text-muted-foreground">Off by default. Notes are private unless you turn this on.</span>
          </span>
        </label>
        <label className="flex cursor-pointer items-start gap-2.5 text-sm">
          <input type="checkbox" checked={usePass} onChange={(e) => setUsePass(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#111111]" />
          <span>
            <b className="inline-flex items-center gap-1">
              <Lock className="h-3.5 w-3.5" aria-hidden /> Protect with a passcode
            </b>
            <span className="block text-xs text-muted-foreground">Viewers must type it before they see anything.</span>
          </span>
        </label>
        {usePass && (
          <div className="pl-[26px]">
            <label htmlFor="pitch-pass" className="text-xs font-semibold">
              {share?.protected ? "New passcode (leave empty to keep the current one)" : "Passcode (4 to 32 characters)"}
            </label>
            <input id="pitch-pass" type="text" autoComplete="off" spellCheck={false} maxLength={32} value={passcode} onChange={(e) => setPasscode(e.target.value)} className="mt-1 h-10 w-full rounded-lg border-2 border-ink bg-background px-3 text-sm" />
          </div>
        )}
      </fieldset>

      {error && (
        <p role="alert" className="rounded-lg border-2 border-red-600/60 bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={() => void publish()} disabled={busy} className="min-h-[44px] gap-1.5">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : share ? <RefreshCw className="h-4 w-4" aria-hidden /> : <Link2 className="h-4 w-4" aria-hidden />}
          {share ? (live ? "Update link with this deck" : "Turn the link back on") : "Create share link"}
        </Button>
        {live && (
          <Button type="button" variant="outline" onClick={() => void turnOff()} disabled={busy} className="min-h-[44px] gap-1.5">
            <Unlink className="h-4 w-4" aria-hidden /> Turn off
          </Button>
        )}
      </div>

      {live && (
        <section aria-label="Your link" className="space-y-2.5 rounded-xl border-2 border-ink/20 bg-muted/40 p-3">
          {stale && <p className="text-xs font-semibold text-amber-800" role="status">Your deck has changed since you shared it. Choose "Update link with this deck" to show the latest.</p>}
          <div className="flex items-center gap-2">
            <input readOnly value={url} aria-label="Pitch link" onFocus={(e) => e.currentTarget.select()} className="h-10 min-w-0 flex-1 rounded-lg border-2 border-ink/30 bg-background px-3 text-sm" />
            <Button
              type="button"
              size="sm"
              className="min-h-[40px] gap-1.5"
              onClick={async () => ((await copyTextToClipboard(url)) ? toast.success("Link copied.") : toast.error("Copy failed. Select the link and copy it."))}
            >
              <Copy className="h-3.5 w-3.5" aria-hidden /> Copy link
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" className="min-h-[40px] gap-1.5 bg-[#25D366] text-[#111111] hover:bg-[#1ebe5b]" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(waText)}`, "_blank", "noopener,noreferrer")}>
              <MessageCircle className="h-3.5 w-3.5" aria-hidden /> Share link on WhatsApp
            </Button>
            <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-2 text-sm font-semibold underline underline-offset-2">
              <ExternalLink className="h-3.5 w-3.5" aria-hidden /> Open as a viewer
            </a>
          </div>
          {share?.protected && <p className="text-xs text-muted-foreground">Send the passcode separately. It is not in the link.</p>}
        </section>
      )}

      {share && (
        <section aria-label="Viewer analytics" className="space-y-2 rounded-xl border-2 border-ink/20 p-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-sm font-bold">
              <BarChart3 className="h-4 w-4" aria-hidden /> Who looked
            </h3>
            <Button type="button" size="sm" variant="ghost" className="min-h-[36px] gap-1.5" onClick={() => void loadStats(share.shareId)} aria-label="Refresh viewer numbers">
              <RefreshCw className="h-3.5 w-3.5" aria-hidden /> Refresh
            </Button>
          </div>
          {statsErr ? (
            <p className="text-xs text-muted-foreground">We could not load the numbers. Try Refresh.</p>
          ) : !stats ? (
            <p className="text-xs text-muted-foreground" role="status">Loading…</p>
          ) : stats.views === 0 ? (
            <p className="text-sm text-muted-foreground">No views yet. They appear here as investors open your link.</p>
          ) : (
            <>
              <p className="text-sm">
                <b className="text-2xl font-extrabold">{stats.views}</b> {stats.views === 1 ? "view" : "views"}
                {stats.lastAt && <span className="text-xs text-muted-foreground"> · last opened {new Date(stats.lastAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span>}
              </p>
              <ol className="space-y-1" aria-label="Viewers per slide">
                {rows.map((r) => (
                  <li key={r.n} className="grid grid-cols-[5.5rem_1fr_auto] items-center gap-2 text-xs">
                    <span className="truncate font-semibold">
                      {r.n}. {slides.find((x) => x.n === r.n)?.kicker}
                    </span>
                    <span className="h-3 overflow-hidden rounded-full bg-ink/10" aria-hidden>
                      <span className="block h-full rounded-full bg-ink" style={{ width: `${(r.viewers / peak) * 100}%` }} />
                    </span>
                    <span className={cn("tabular-nums", r.lost > 0 && r.kept !== null && r.kept < 0.7 ? "font-bold text-red-700" : "text-muted-foreground")}>
                      {r.viewers}
                      {r.lost > 0 ? ` · −${r.lost}` : ""}
                    </span>
                  </li>
                ))}
              </ol>
              <p className="text-[11px] text-muted-foreground">Each number is viewers who reached that slide. "−n" is how many had not reached it (someone who jumps ahead skips the slides between). Counted once per visit.</p>
            </>
          )}
        </section>
      )}
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Share Pitch Link</DialogTitle>
          <DialogDescription>A view-only page for investors: your slides, charts, theme and logo. No account needed to view.</DialogDescription>
        </DialogHeader>
        {body}
      </DialogContent>
    </Dialog>
  );
}
