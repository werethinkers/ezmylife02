import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, Loader2, Lock, MessageSquareText } from "lucide-react";
import { PageSeo } from "@/components/seo/PageSeo";
import { NoteBody } from "@/apps/pitchdeck/NoteBody";
import { ScaledSlide, ensureThemeFonts } from "@/apps/pitchdeck/SlideCard";
import { logPitchEvent, openPitch, type OpenResult } from "@/apps/pitchdeck/shareApi";
import { toDeckSlide, toTheme } from "@/apps/pitchdeck/shareSnapshot";
import type { PitchSnapshot } from "../../supabase/functions/_shared/pitchShare";

/*
 * /pitch/:shareId: a founder's pitch deck as a clean, view-only page for an investor. No account, no app chrome.
 * Opens through the `pitch-share` function (passcode checked there), and tells it which slides were reached so the
 * founder can see views and where people stopped. Those calls are fire-and-forget: they never slow the page down.
 */

const TOKEN_KEY = (id: string) => `ez.pitch.token.${id}`;
const newViewId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : "00000000-0000-4000-8000-" + Math.random().toString(16).slice(2, 14).padEnd(12, "0"));

type State = { kind: "loading" } | { kind: "locked"; error?: string } | { kind: "missing" } | { kind: "error" } | { kind: "ready"; snap: PitchSnapshot };

export default function PitchView() {
  const { shareId = "" } = useParams<{ shareId: string }>();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [i, setI] = useState(0);
  const [notes, setNotes] = useState(false);
  const [busy, setBusy] = useState(false);
  const token = useRef<string | undefined>(undefined);
  const viewId = useRef(newViewId());
  const logged = useRef(new Set<number>());
  const stage = useRef<HTMLDivElement>(null);

  const apply = useCallback(
    (r: OpenResult) => {
      if (r.ok && r.snapshot) {
        if (r.token) {
          token.current = r.token;
          try {
            sessionStorage.setItem(TOKEN_KEY(shareId), r.token);
          } catch {
            /* fine */
          }
        }
        setState({ kind: "ready", snap: r.snapshot });
      } else if (r.reason === "not_found") setState({ kind: "missing" });
      else if (r.reason === "passcode_required") setState({ kind: "locked" });
      else if (r.reason === "wrong_passcode") setState({ kind: "locked", error: "That passcode is not right. Please try again." });
      else if (r.reason === "too_many_attempts") setState({ kind: "locked", error: "Too many attempts. Please wait a few minutes and try again." });
      else setState({ kind: "error" });
    },
    [shareId],
  );

  useEffect(() => {
    let live = true;
    setState({ kind: "loading" });
    logged.current = new Set();
    viewId.current = newViewId();
    let saved: string | undefined;
    try {
      saved = sessionStorage.getItem(TOKEN_KEY(shareId)) ?? undefined;
    } catch {
      /* fine */
    }
    token.current = saved;
    void openPitch(shareId, { token: saved }).then((r) => live && apply(r));
    return () => {
      live = false;
    };
  }, [shareId, apply]);

  const snap = state.kind === "ready" ? state.snap : null;
  const theme = useMemo(() => (snap ? toTheme(snap.theme) : null), [snap]);
  const slides = useMemo(() => (snap ? snap.slides.map(toDeckSlide) : []), [snap]);
  const last = slides.length - 1;
  const idx = Math.min(i, Math.max(last, 0));
  const slide = slides[idx];

  useEffect(() => {
    if (theme) void ensureThemeFonts(theme);
  }, [theme]);

  // Tell the founder: the pitch was opened (slide 0), and each slide as it is reached.
  useEffect(() => {
    if (!snap || !slide) return;
    if (!logged.current.has(0)) {
      logged.current.add(0);
      logPitchEvent(shareId, viewId.current, 0, token.current);
    }
    if (!logged.current.has(slide.n)) {
      logged.current.add(slide.n);
      logPitchEvent(shareId, viewId.current, slide.n, token.current);
    }
  }, [snap, slide, shareId]);

  const go = useCallback((to: number) => setI(Math.max(0, Math.min(last, to))), [last]);
  useEffect(() => {
    if (!snap) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName)) return;
      if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") go(idx + 1);
      else if (e.key === "ArrowLeft" || e.key === "PageUp") go(idx - 1);
      else if (e.key === "Home") go(0);
      else if (e.key === "End") go(last);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [snap, go, idx, last]);

  const unlock = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get("passcode") ?? "").trim();
    if (!code) return;
    setBusy(true);
    apply(await openPitch(shareId, { passcode: code }));
    setBusy(false);
  };

  const shell = "flex min-h-screen flex-col bg-[#0B0B0F] text-white";
  const seo = <PageSeo title="Pitch deck" description="A pitch deck shared with you." path={`/pitch/${shareId}`} noindex />;

  if (state.kind === "loading")
    return (
      <div className={shell} role="status" aria-label="Opening the pitch">
        {seo}
        <div className="flex flex-1 items-center justify-center">
          <Loader2 className="h-7 w-7 animate-spin text-white/70" aria-hidden />
        </div>
      </div>
    );

  if (state.kind === "locked")
    return (
      <main className={shell}>
        {seo}
        <div className="flex flex-1 items-center justify-center px-4">
          <form onSubmit={unlock} className="w-full max-w-sm rounded-2xl border border-white/15 bg-white/5 p-6">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10">
              <Lock className="h-5 w-5" aria-hidden />
            </span>
            <h1 className="mt-4 text-xl font-bold">This pitch is protected</h1>
            <p className="mt-1 text-sm text-white/70">Enter the passcode the founder gave you.</p>
            <label htmlFor="passcode" className="mt-5 block text-sm font-semibold">
              Passcode
            </label>
            <input
              id="passcode"
              name="passcode"
              type="password"
              autoComplete="off"
              autoFocus
              maxLength={64}
              aria-invalid={!!state.error}
              aria-describedby={state.error ? "passcode-error" : undefined}
              className="mt-1.5 h-11 w-full rounded-lg border border-white/25 bg-black/40 px-3 text-base text-white outline-none focus:border-white focus:ring-2 focus:ring-white/30"
            />
            {state.error && (
              <p id="passcode-error" role="alert" className="mt-2 text-sm text-red-300">
                {state.error}
              </p>
            )}
            <button type="submit" disabled={busy} className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-white text-sm font-bold text-[#0B0B0F] hover:bg-white/90 disabled:opacity-60">
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} Open pitch
            </button>
          </form>
        </div>
      </main>
    );

  if (state.kind === "missing" || state.kind === "error")
    return (
      <main className={shell}>
        {seo}
        <div className="flex flex-1 flex-col items-center justify-center px-4 text-center">
          <h1 className="text-2xl font-bold">{state.kind === "missing" ? "This pitch link is not available" : "We could not open this pitch"}</h1>
          <p className="mt-2 max-w-md text-white/70">{state.kind === "missing" ? "It may have been turned off by the founder, or the link is mistyped. Ask them to send it again." : "Please check your connection and reload the page."}</p>
        </div>
      </main>
    );

  if (!snap || !theme || !slide) return null;
  const notesText = slide.notes;
  return (
    <main className={shell}>
      {seo}
      <header className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <p className="min-w-0 truncate text-sm font-bold">{snap.name}</p>
        <p className="shrink-0 text-sm text-white/70" aria-live="polite">
          Slide {idx + 1} of {slides.length}
        </p>
      </header>

      <div className="mx-auto w-full max-w-[1100px] flex-1 px-3 sm:px-6">
        <div ref={stage} className="overflow-hidden rounded-xl border border-white/15 shadow-2xl" role="group" aria-roledescription="slide" aria-label={`Slide ${idx + 1} of ${slides.length}: ${slide.kicker}`}>
          <ScaledSlide slide={slide} theme={theme} name={snap.name} total={slides.length} position={idx + 1} />
        </div>

        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => go(idx - 1)} disabled={idx === 0} aria-label="Previous slide" className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#0B0B0F] hover:bg-white/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0B0F] disabled:opacity-30">
              <ChevronLeft className="h-5 w-5" aria-hidden />
            </button>
            <button type="button" onClick={() => go(idx + 1)} disabled={idx === last} aria-label="Next slide" className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#0B0B0F] hover:bg-white/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0B0F] disabled:opacity-30">
              <ChevronRight className="h-5 w-5" aria-hidden />
            </button>
          </div>
          <nav aria-label="Slides" className="flex max-w-full flex-1 flex-wrap items-center justify-center gap-1.5">
            {slides.map((s, k) => (
              <button key={s.n} type="button" onClick={() => go(k)} aria-label={`Go to slide ${k + 1}: ${s.kicker}`} aria-current={k === idx ? "true" : undefined} className="flex h-6 w-6 items-center justify-center">
                <span className={k === idx ? "h-2.5 w-6 rounded-full bg-white" : "h-2.5 w-2.5 rounded-full bg-white/35 hover:bg-white/60"} />
              </button>
            ))}
          </nav>
          {snap.slides.some((s) => s.notes) ? (
            <button type="button" onClick={() => setNotes((n) => !n)} aria-expanded={notes} className="flex h-11 items-center gap-1.5 rounded-full border border-white/30 px-3 text-sm font-semibold hover:bg-white/10">
              <MessageSquareText className="h-4 w-4" aria-hidden /> <span className="hidden sm:inline">Notes</span>
            </button>
          ) : (
            <span className="w-11" />
          )}
        </div>
        {notes && (
          <div className="mt-3 rounded-xl border border-white/15 bg-white/5 p-4 text-sm leading-relaxed">
            <p className="mb-1 text-xs font-bold uppercase tracking-wide text-white/60">Speaker notes · slide {idx + 1}</p>
            {notesText ? <NoteBody text={notesText} /> : <p>No notes for this slide.</p>}
          </div>
        )}
      </div>

      <footer className="px-4 py-5 text-center text-xs text-white/55">
        Made with{" "}
        <Link to="/tool/pitch-deck-builder" className="font-semibold text-white/80 underline underline-offset-2 hover:text-white">
          Pitch Deck Builder
        </Link>{" "}
        on ezyourlife.com
      </footer>
    </main>
  );
}
