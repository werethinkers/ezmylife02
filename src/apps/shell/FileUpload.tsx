import { useState, type ReactNode } from "react";
import { Loader2, Paperclip, X } from "lucide-react";
import { cn } from "@/lib/utils";

/*
 * The shared upload pieces of the app screens (Analyse and Chat engines): the "Add files" box and one
 * chip per added file. Both sit on sand, which stays light in dark mode too, so every colour here is a
 * fixed dark one: the theme's own text colours (near-white in dark mode) made them unreadable there.
 */

/** The dashed "Add files" box. `hint` says what it takes, e.g. "PDF or text, photos · read in your browser".
 *  With `onDropFiles`, files can also be dragged onto it. */
export function AddFilesButton({
  onClick,
  hint,
  label = "Add files",
  className,
  onDropFiles,
}: {
  onClick: () => void;
  hint?: ReactNode;
  label?: string;
  className?: string;
  onDropFiles?: (files: FileList) => void;
}) {
  const [over, setOver] = useState(false);
  return (
    <button
      type="button"
      onClick={onClick}
      {...(onDropFiles
        ? {
            onDragOver: (e: React.DragEvent) => {
              e.preventDefault();
              setOver(true);
            },
            onDragLeave: () => setOver(false),
            onDrop: (e: React.DragEvent) => {
              e.preventDefault();
              setOver(false);
              if (e.dataTransfer.files?.length) onDropFiles(e.dataTransfer.files);
            },
          }
        : {})}
      className={cn(
        "flex w-full flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-ink/60 bg-sand px-4 py-6 text-sm font-semibold text-zinc-900 transition-colors hover:border-ink hover:bg-sun focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2",
        over && "border-ink bg-sun",
        className,
      )}
    >
      <Paperclip className="h-5 w-5" aria-hidden /> {label}
      {hint && <span className="text-xs font-medium text-zinc-700">{hint}</span>}
    </button>
  );
}

/** One added file: icon or thumbnail, name, an optional note (e.g. "12 pages"), and a remove button. */
export function FileChip({ name, icon, note, loading, onRemove }: { name: string; icon?: ReactNode; note?: ReactNode; loading?: boolean; onRemove: () => void }) {
  return (
    <li className="flex items-center gap-2 rounded-lg border-2 border-ink/50 bg-sand py-1 pl-2 pr-1 text-xs font-medium text-zinc-900">
      {icon && <span className="flex shrink-0 items-center text-zinc-900">{icon}</span>}
      <span className="min-w-0 flex-1 truncate" title={name}>
        {name}
      </span>
      {loading && <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-label="Reading" />}
      {note && <span className="shrink-0 text-zinc-700">{note}</span>}
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${name}`}
        title={`Remove ${name}`}
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-zinc-700 transition-colors hover:bg-red-100 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
    </li>
  );
}

/** Why a file was not added, shown right under the upload box. Fixed light-red panel: readable in both themes. */
export function UploadErrors({ messages, onDismiss }: { messages: string[]; onDismiss: () => void }) {
  if (!messages.length) return null;
  return (
    <div role="alert" className="mt-3 flex items-start gap-2 rounded-lg border-2 border-red-700 bg-red-50 px-3 py-2 text-sm text-red-900">
      <ul className="min-w-0 flex-1 space-y-1">
        {messages.map((m, i) => (
          <li key={i}>{m}</li>
        ))}
      </ul>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss"
        className="-my-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-red-900 hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}
