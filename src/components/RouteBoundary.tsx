import { Component, useEffect, useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";

/** Shown while a page's code loads. Waits a moment first, so quick loads don't flash. */
export function PageLoading() {
  const [show, setShow] = useState(false);
  useEffect(() => { const t = window.setTimeout(() => setShow(true), 350); return () => window.clearTimeout(t); }, []);
  if (!show) return null;
  return (
    <div className="flex min-h-[60vh] items-center justify-center gap-2 text-sm text-muted-foreground" role="status">
      <Loader2 className="h-4 w-4 animate-spin" />Loading…
    </div>
  );
}

/** If a page crashes, show a way out instead of an empty screen. */
export class RouteBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: unknown) { console.error("[page crashed]", e); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-4 px-6 text-center">
        <h1 className="font-display text-2xl font-bold">This page did not load</h1>
        <p className="text-sm text-muted-foreground">Something went wrong while opening it. Try again, or go back to the start.</p>
        <div className="flex gap-2">
          <button type="button" onClick={() => window.location.reload()} className="rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground">Reload</button>
          <a href="/" className="rounded-full border border-border px-5 py-2 text-sm font-semibold">Home</a>
        </div>
      </div>
    );
  }
}
