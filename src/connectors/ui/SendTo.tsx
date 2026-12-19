// "Send to your apps": puts a finished result where the person works — Gmail drafts, Drive, Dropbox, OneDrive,
// Notion, a calendar reminder, WhatsApp, a LinkedIn / Facebook / Instagram post, or a lead in HubSpot / Zoho.
import { useMemo, useState } from "react";
import { ExternalLink, Send } from "lucide-react";
import { toast } from "sonner";
import { SegmentedControl } from "@/components/21st/segmented-control";
import { CopyButton } from "@/components/21st/copy-button-2";
import { QuickDatePicker } from "@/components/21st/date-picker-preset";
import { AnimatedStatusBadge } from "@/components/21st/animated-status-badge";
import { TooltipProvider, TooltipRich } from "@/components/21st/tooltip-4";
import { Badge } from "@/components/21st/badge-2";
import { Loader } from "@/components/21st/loader";
import { PhoneInput } from "@/components/21st/phone-input";
import Safe from "@/components/21st/_ui/Safe";
import { cn } from "@/lib/utils";
import { sendTo, type SendPayload } from "../actions";
import { ConnectorError } from "../google";
import { useConnectors, type ConnectorView } from "../useConnectors";
import { useConnectFlow } from "./useConnectFlow";
import { ConnectorMark } from "./ConnectorMark";
import { ContactPicker } from "./ContactPicker";

type Mode = "save" | "send" | "post" | "remind" | "crm";
const MODES: { value: Mode; label: string; caps: string[] }[] = [
  { value: "send", label: "Send", caps: ["message", "email-draft"] },
  { value: "save", label: "Save", caps: ["save-file"] },
  { value: "post", label: "Post", caps: ["post"] },
  { value: "remind", label: "Remind", caps: ["calendar"] },
  { value: "crm", label: "CRM", caps: ["crm"] },
];

export function SendTo({ payload, modes, className }: { payload: () => Promise<SendPayload> | SendPayload; modes?: Mode[]; className?: string }) {
  const { list, refresh } = useConnectors();
  const { connect, hint } = useConnectFlow(refresh);
  const shown = MODES.filter((m) => !modes || modes.includes(m.value));
  const [mode, setMode] = useState<Mode>(shown[0]?.value ?? "send");
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<{ id: string; url?: string } | null>(null);
  const [date, setDate] = useState<Date | undefined>(undefined);
  const [phone, setPhone] = useState("");
  const [to, setTo] = useState<SendPayload["to"]>();

  const targets = useMemo(() => {
    const caps = MODES.find((m) => m.value === mode)?.caps ?? [];
    return list.filter((c) => c.capabilities.some((x) => caps.includes(x)));
  }, [list, mode]);

  const go = async (c: ConnectorView) => {
    if (c.state === "soon") return;
    if (c.state !== "connected" && c.auth !== "google" && c.auth !== "link") {
      const ok = await connect(c.id);
      if (!ok) return;
    }
    setBusy(c.id);
    setDone(null);
    try {
      const p = await payload();
      const url = await sendTo(c.id, { ...p, hint, to: { ...p.to, ...to, ...(phone ? { phone } : {}) }, date: date ? date.toISOString().slice(0, 10) : p.date });
      setDone({ id: c.id, url });
      toast.success(c.id === "gmail" ? "It's in your Gmail drafts" : c.id === "whatsapp" ? "WhatsApp is open with your message" : `Done: ${c.name}`);
    } catch (e) {
      if (!(e instanceof ConnectorError && e.code === "cancelled")) toast.error(e instanceof Error ? e.message : "That didn't work.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <TooltipProvider>
      <div className={cn("ez-modern grid gap-3 rounded-2xl border border-border bg-card p-4", className)}>
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-bold">Send to your apps</p>
          <Safe><Badge variant="info">{list.filter((c) => c.state === "connected").length} connected</Badge></Safe>
        </div>
        <Safe>
          <SegmentedControl label="What do you want to do?" options={shown.map(({ value, label }) => ({ value, label }))} value={mode} onValueChange={(v: string) => setMode(v as Mode)} />
        </Safe>
        {(mode === "send" || mode === "crm") && (
          <div className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
            <Safe><PhoneInput value={phone} onChange={(v: string) => setPhone(v)} defaultCountry="IN" placeholder="Customer's WhatsApp (optional)" /></Safe>
            <ContactPicker onPick={(c) => { setTo({ name: c.name, email: c.email, phone: c.phone, company: c.company }); if (c.phone) setPhone(c.phone); toast.success(`${c.name} added`); }} />
          </div>
        )}
        {mode === "remind" && (
          <Safe><QuickDatePicker value={date} onChange={(d: Date) => setDate(d)} placeholder="Pick the reminder date" /></Safe>
        )}
        <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
          {targets.map((c) => {
            const btn = (
              <button key={c.id} type="button" disabled={c.state === "soon" || !!busy} onClick={() => go(c)}
                className={cn("flex min-w-[132px] shrink-0 flex-col items-start gap-2 rounded-xl border border-border p-3 text-left transition hover:border-primary disabled:opacity-50", done?.id === c.id && "border-emerald-500")}>
                <ConnectorMark id={c.id} size={32} />
                <span className="text-sm font-semibold">{c.name}</span>
                <span className="text-[11px] text-muted-foreground">{c.state === "connected" ? "Ready" : c.state === "ready" ? "Tap to connect" : "Switching on soon"}</span>
                {busy === c.id && <Safe><Loader variant="typing" size="sm" /></Safe>}
              </button>
            );
            return c.state === "soon" ? (
              <Safe key={c.id} fallback={btn}><TooltipRich title={`${c.name} is being switched on`} description="We're finishing the app approval with this company.">{btn}</TooltipRich></Safe>
            ) : btn;
          })}
        </div>
        {done && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Safe><AnimatedStatusBadge trigger /></Safe>
            {done.url && (
              <>
                <a href={done.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-primary underline-offset-4 hover:underline">Open it <ExternalLink className="h-3.5 w-3.5" /></a>
                <Safe><CopyButton value={done.url} label="Copy link" /></Safe>
              </>
            )}
          </div>
        )}
        <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground"><Send className="h-3 w-3" /> Nothing is sent or posted until you tap an app. Manage apps at <a className="underline" href="/connections">Connected apps</a>.</p>
      </div>
    </TooltipProvider>
  );
}
export default SendTo;
