import { useState } from "react";
import { Loader2 } from "lucide-react";
import { claimTieAccessCode } from "@/lib/devApps";

export function TieAccessCodeGate({ onGranted }: { onGranted: () => void }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const submit = async () => {
    if (!code.trim()) return;
    setBusy(true); setErr("");
    const r = await claimTieAccessCode(code.trim());
    setBusy(false);
    if (r.ok) onGranted(); else setErr(r.error || "Invalid code");
  };
  return (
    <div className="mx-auto max-w-sm space-y-4 p-8">
      <h2 className="font-display text-lg font-bold">TiE Global Summit 2026</h2>
      <p className="text-sm text-muted-foreground">Enter your personal member ID (e.g. TIE-A3K9) or the shared access code to view attendee LinkedIn profiles.</p>
      <input value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()}
        placeholder="Member ID or access code" className="w-full rounded-lg border-2 border-ink bg-background px-3 py-2 text-sm" autoFocus />
      {err && <p className="text-sm font-semibold text-destructive">{err}</p>}
      <button type="button" onClick={submit} disabled={busy || !code.trim()}
        className="inline-flex items-center gap-2 rounded-full border-2 border-ink bg-sun px-5 py-2 font-bold shadow-block-sm disabled:opacity-50">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Access
      </button>
    </div>
  );
}
