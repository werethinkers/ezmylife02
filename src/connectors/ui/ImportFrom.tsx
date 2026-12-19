// "Bring in from your apps": one sheet that brings photos or files from Google Photos, Google Drive, Dropbox,
// Instagram or Shopify, or from this device. Every source hands back ordinary File objects.
import { useMemo, useState, type ReactNode } from "react";
import { CloudDownload, Smartphone } from "lucide-react";
import { Drawer, DrawerContent, DrawerTrigger } from "@/components/21st/drawer";
import { RadioCard, RadioCardItem } from "@/components/21st/radio-card";
import { FileDropzone } from "@/components/21st/file-dropzone";
import { ProgressBar } from "@/components/21st/progress-bar";
import { LoaderSpinner } from "@/components/21st/spinner-loader";
import { AlertBanner } from "@/components/21st/alert-banner";
import { StatusDot } from "@/components/21st/status-dot";
import Safe from "@/components/21st/_ui/Safe";
import { cn } from "@/lib/utils";
import { importFrom } from "../actions";
import { ConnectorError } from "../google";
import { useConnectors } from "../useConnectors";
import { useConnectFlow } from "./useConnectFlow";
import { ConnectorMark } from "./ConnectorMark";

type Props = {
  /** "photos" lists the photo sources; "files" lists document sources too. */
  kind?: "photos" | "files";
  max?: number;
  accept?: string;
  onFiles: (files: File[]) => void | Promise<void>;
  label?: string;
  className?: string;
  trigger?: ReactNode;
  disabled?: boolean;
};

export function ImportFrom({ kind = "photos", max = 1, accept, onFiles, label = "From your apps", className, trigger, disabled }: Props) {
  const { list } = useConnectors();
  const { connect, hint } = useConnectFlow();
  const [open, setOpen] = useState(false);
  const [source, setSource] = useState("device");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const sources = useMemo(
    () => list.filter((c) => c.state !== "soon" && (c.capabilities.includes("import-photos") && kind === "photos" || kind === "files" && (c.capabilities.includes("import-files") || c.capabilities.includes("import-photos")))),
    [list, kind],
  );

  const bring = async () => {
    setErr("");
    const c = sources.find((s) => s.id === source);
    if (!c) return;
    if (c.state !== "connected" && c.auth !== "google") {
      const ok = await connect(c.id);
      if (!ok) return;
    }
    setBusy(true);
    try {
      const files = await importFrom(c.id, { images: kind === "photos", max, hint });
      if (files.length) { await onFiles(files); setOpen(false); }
    } catch (e) {
      if (!(e instanceof ConnectorError && e.code === "cancelled")) setErr(e instanceof Error ? e.message : "Couldn't bring that in.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>
        {trigger ?? (
          <button type="button" disabled={disabled} className={cn("inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-sm font-semibold hover:bg-muted disabled:opacity-50", className)}>
            <CloudDownload className="h-4 w-4" /> {label}
          </button>
        )}
      </DrawerTrigger>
      <DrawerContent title={kind === "photos" ? "Bring in photos" : "Bring in a file"} description="Pick where it comes from. Only what you pick is used.">
        <div className="ez-modern grid gap-4 pb-4">
          <Safe>
            <RadioCard value={source} onValueChange={(v: string) => setSource(v)} className="grid gap-2">
              <RadioCardItem value="device" icon={<Smartphone className="size-5" />} label="This phone or computer" description="Choose from your files or camera roll" />
              {sources.map((c) => (
                <RadioCardItem
                  key={c.id}
                  value={c.id}
                  icon={<ConnectorMark id={c.id} size={28} />}
                  label={c.name}
                  description={c.blurb}
                  addon={<StatusDot tone={c.state === "connected" ? "active" : "neutral"} label={c.state === "connected" ? "Connected" : "Connect"} showLabel />}
                />
              ))}
            </RadioCard>
          </Safe>
          {source === "device" ? (
            <Safe>
              <FileDropzone accept={accept ?? (kind === "photos" ? "image/*" : undefined)} multiple={max > 1} maxFiles={max} onFiles={async (f: File[]) => { if (f.length) { await onFiles(f.slice(0, max)); setOpen(false); } }} label={kind === "photos" ? "Drop photos here" : "Drop a file here"} />
            </Safe>
          ) : (
            <button type="button" onClick={bring} disabled={busy} className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-60">
              {busy ? <LoaderSpinner size={16} color="currentColor" borderWidth={2} /> : null}
              {busy ? "Bringing it in…" : `Open ${sources.find((s) => s.id === source)?.name ?? "app"}`}
            </button>
          )}
          {busy && <Safe><ProgressBar value={null} label="Waiting for your pick" /></Safe>}
          {err && <Safe><AlertBanner title="That didn't work" description={err} onDismiss={() => setErr("")} /></Safe>}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
export default ImportFrom;
