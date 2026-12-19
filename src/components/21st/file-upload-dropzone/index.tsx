// Adapted from 21st.dev: File Upload Dropzone — https://21st.dev/@emiralbayrak038/components/file-upload-dropzone
// Source code by its author on 21st.dev; imports and Tailwind classes adjusted for this app.
import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  Check,
  File as FileIcon,
  FileArchive,
  FileAudio,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo,
  UploadCloud,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";

export interface UploadItem {
  id: string;
  name: string;
  /** Size in bytes. */
  size: number;
  /** 0–100. */
  progress: number;
  status?: "uploading" | "done" | "error";
}

export interface FileUploadDropzoneProps {
  /** Files shown when the component mounts. */
  initialFiles?: UploadItem[];
  /** Max size per file in megabytes. */
  maxSizeMb?: number;
  /** Comma separated accept string passed to the native input. */
  accept?: string;
  /** Human-readable hint under the dropzone title. */
  hint?: string;
  /** Called whenever the list changes. */
  onFilesChange?: (files: UploadItem[]) => void;
  className?: string;
}

const DEFAULT_FILES: UploadItem[] = [
  { id: "brand", name: "brand-guidelines-v3.pdf", size: 2_480_000, progress: 100, status: "done" },
  { id: "hero", name: "hero-shot-final.png", size: 4_120_000, progress: 38, status: "uploading" },
];

type Kind = "image" | "video" | "audio" | "archive" | "sheet" | "doc" | "other";

const KIND_STYLES: Record<Kind, { icon: typeof FileIcon; tile: string }> = {
  image: { icon: FileImage, tile: "bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-400" },
  video: { icon: FileVideo, tile: "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400" },
  audio: { icon: FileAudio, tile: "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400" },
  archive: { icon: FileArchive, tile: "bg-orange-50 text-orange-600 dark:bg-orange-500/10 dark:text-orange-400" },
  sheet: { icon: FileSpreadsheet, tile: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400" },
  doc: { icon: FileText, tile: "bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-400" },
  other: { icon: FileIcon, tile: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300" },
};

function kindOf(name: string): Kind {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (["png", "jpg", "jpeg", "gif", "webp", "svg", "avif", "heic"].includes(ext)) return "image";
  if (["mp4", "mov", "webm", "mkv", "avi"].includes(ext)) return "video";
  if (["mp3", "wav", "m4a", "flac", "ogg"].includes(ext)) return "audio";
  if (["zip", "rar", "7z", "tar", "gz"].includes(ext)) return "archive";
  if (["csv", "xls", "xlsx", "numbers"].includes(ext)) return "sheet";
  if (["pdf", "doc", "docx", "txt", "md", "rtf", "pages"].includes(ext)) return "doc";
  return "other";
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

let uidCounter = 0;
const nextId = () => `f-${Date.now().toString(36)}-${(uidCounter++).toString(36)}`;

export function FileUploadDropzone({
  initialFiles = DEFAULT_FILES,
  maxSizeMb = 25,
  accept,
  hint = "PNG, JPG, PDF or ZIP · up to 25 MB each",
  onFilesChange,
  className,
}: FileUploadDropzoneProps) {
  const [files, setFiles] = useState<UploadItem[]>(initialFiles);
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const hintId = `${inputId}-hint`;

  useEffect(() => {
    onFilesChange?.(files);
  }, [files, onFilesChange]);

  const uploading = files.some((f) => f.status === "uploading");

  useEffect(() => {
    if (!uploading) return;
    const t = window.setInterval(() => {
      setFiles((prev) =>
        prev.map((f) => {
          if (f.status !== "uploading") return f;
          const step = Math.max(2, Math.round(14_000_000 / Math.max(f.size, 400_000))) * (0.5 + Math.random());
          const progress = Math.min(100, f.progress + step);
          return { ...f, progress, status: progress >= 100 ? "done" : "uploading" };
        }),
      );
    }, 220);
    return () => window.clearInterval(t);
  }, [uploading]);

  const addFiles = (list: FileList | null) => {
    if (!list?.length) return;
    const limit = maxSizeMb * 1024 * 1024;
    const items: UploadItem[] = Array.from(list).map((f) => ({
      id: nextId(),
      name: f.name,
      size: f.size,
      progress: 0,
      status: f.size > limit ? "error" : "uploading",
    }));
    setFiles((prev) => [...items, ...prev]);
  };

  const remove = (id: string) => setFiles((prev) => prev.filter((f) => f.id !== id));

  const doneCount = files.filter((f) => f.status === "done").length;
  const totalSize = files.reduce((acc, f) => acc + f.size, 0);

  return (
    <div
      className={cn(
        "w-full max-w-sm rounded-3xl border border-zinc-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_12px_32px_-12px_rgba(0,0,0,0.12)]",
        "dark:border-zinc-800 dark:bg-zinc-900 dark:shadow-black/40",
        className,
      )}
    >
      <div className="flex items-start justify-between">
        <div>
          <h3 className="text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">Upload files</h3>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">Attach assets to the Q4 campaign brief.</p>
        </div>
        <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-[11px] font-medium tabular-nums text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
          {doneCount}/{files.length} done
        </span>
      </div>

      <motion.label
        htmlFor={inputId}
        onDragEnter={(e) => {
          e.preventDefault();
          dragDepth.current += 1;
          setDragging(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          dragDepth.current = Math.max(0, dragDepth.current - 1);
          if (dragDepth.current === 0) setDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          dragDepth.current = 0;
          setDragging(false);
          addFiles(e.dataTransfer.files);
        }}
        animate={{ scale: dragging ? 1.015 : 1 }}
        transition={{ type: "spring", stiffness: 400, damping: 28 }}
        className={cn(
          "group relative mt-4 flex cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed px-4 py-5 text-center transition-colors",
          "focus-within:ring-2 focus-within:ring-zinc-400/50 focus-within:ring-offset-2 focus-within:ring-offset-white dark:focus-within:ring-offset-zinc-900",
          dragging
            ? "border-violet-400 bg-violet-50/70 dark:border-violet-500/60 dark:bg-violet-500/10"
            : "border-zinc-200 bg-zinc-50/60 hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800/30 dark:hover:border-zinc-600 dark:hover:bg-zinc-800/50",
        )}
      >
        <AnimatePresence>
          {dragging && (
            <motion.span
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(139,92,246,0.14),transparent_65%)]"
            />
          )}
        </AnimatePresence>
        <motion.span
          animate={dragging ? { y: [-2, -7, -2] } : { y: 0 }}
          transition={dragging ? { duration: 1, repeat: Infinity, ease: "easeInOut" } : { duration: 0.2 }}
          className={cn(
            "relative grid h-11 w-11 place-items-center rounded-xl border bg-white shadow-sm transition-colors",
            dragging
              ? "border-violet-200 text-violet-600 dark:border-violet-500/40 dark:bg-zinc-900 dark:text-violet-400"
              : "border-zinc-200 text-zinc-600 group-hover:text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400 dark:group-hover:text-zinc-200",
          )}
        >
          <UploadCloud className="h-5 w-5" />
        </motion.span>
        <span className="relative mt-3 text-sm font-medium text-zinc-800 dark:text-zinc-100">
          {dragging ? (
            "Release to upload"
          ) : (
            <>
              Drop files here or <span className="text-violet-600 underline-offset-2 group-hover:underline dark:text-violet-400">browse</span>
            </>
          )}
        </span>
        <span id={hintId} className="relative mt-1 text-xs text-zinc-400 dark:text-zinc-500">
          {hint}
        </span>
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          multiple
          accept={accept}
          aria-describedby={hintId}
          className="sr-only"
          onChange={(e) => {
            addFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </motion.label>

      <ul className="mt-4 max-h-[188px] space-y-2 overflow-y-auto pr-0.5 [scrollbar-width:thin]" aria-label="Uploaded files">
        <AnimatePresence initial={false}>
          {files.map((f) => {
            const { icon: Icon, tile } = KIND_STYLES[kindOf(f.name)];
            const status = f.status ?? (f.progress >= 100 ? "done" : "uploading");
            const pct = Math.round(f.progress);
            return (
              <motion.li
                key={f.id}
                layout
                initial={{ opacity: 0, y: -8, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, x: 24, transition: { duration: 0.18 } }}
                transition={{ type: "spring", stiffness: 380, damping: 30 }}
                className={cn(
                  "flex items-center gap-3 rounded-2xl border p-2.5 pr-2",
                  status === "error"
                    ? "border-rose-200 bg-rose-50/50 dark:border-rose-500/30 dark:bg-rose-500/5"
                    : "border-zinc-200/80 bg-white dark:border-zinc-800 dark:bg-zinc-900",
                )}
              >
                <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl", tile)}>
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-medium text-zinc-800 dark:text-zinc-100" title={f.name}>
                      {f.name}
                    </p>
                    <span
                      className={cn(
                        "shrink-0 text-[11px] tabular-nums",
                        status === "error" ? "text-rose-500 dark:text-rose-400" : "text-zinc-400 dark:text-zinc-500",
                      )}
                    >
                      {status === "error" ? "Too large" : status === "done" ? formatSize(f.size) : `${pct}%`}
                    </span>
                  </div>
                  {status === "uploading" ? (
                    <div
                      className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800"
                      role="progressbar"
                      aria-label={`Uploading ${f.name}`}
                      aria-valuenow={pct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <motion.div
                        className="relative h-full overflow-hidden rounded-full bg-gradient-to-r from-violet-400 to-violet-500"
                        initial={false}
                        animate={{ width: `${pct}%` }}
                        transition={{ type: "spring", stiffness: 90, damping: 20 }}
                      >
                        <motion.span
                          className="absolute inset-y-0 w-8 bg-gradient-to-r from-transparent via-white/50 to-transparent"
                          animate={{ x: ["-2rem", "14rem"] }}
                          transition={{ duration: 1.3, repeat: Infinity, ease: "linear" }}
                        />
                      </motion.div>
                    </div>
                  ) : (
                    <p
                      className={cn(
                        "mt-0.5 text-xs",
                        status === "error" ? "text-rose-500/80 dark:text-rose-400/80" : "text-zinc-400 dark:text-zinc-500",
                      )}
                    >
                      {status === "error" ? `${formatSize(f.size)} · limit is ${maxSizeMb} MB` : "Uploaded · just now"}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <AnimatePresence mode="popLayout" initial={false}>
                    {status === "done" && (
                      <motion.span
                        key="done"
                        initial={{ scale: 0, rotate: -90 }}
                        animate={{ scale: 1, rotate: 0 }}
                        exit={{ scale: 0 }}
                        transition={{ type: "spring", stiffness: 500, damping: 22 }}
                        className="grid h-5 w-5 place-items-center rounded-full bg-emerald-500"
                        aria-label="Upload complete"
                      >
                        <Check className="h-3 w-3 text-white" strokeWidth={3} />
                      </motion.span>
                    )}
                    {status === "error" && (
                      <motion.span
                        key="error"
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        exit={{ scale: 0 }}
                        aria-label="Upload failed"
                        className="grid h-5 w-5 place-items-center rounded-full bg-rose-500"
                      >
                        <AlertCircle className="h-3 w-3 text-white" strokeWidth={3} />
                      </motion.span>
                    )}
                  </AnimatePresence>
                  <button
                    type="button"
                    onClick={() => remove(f.id)}
                    aria-label={status === "uploading" ? `Cancel upload of ${f.name}` : `Remove ${f.name}`}
                    className="grid h-7 w-7 place-items-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400/60 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </motion.li>
            );
          })}
        </AnimatePresence>
        {files.length === 0 && (
          <li className="py-4 text-center text-xs text-zinc-400 dark:text-zinc-500">No files yet. Your uploads will show up here.</li>
        )}
      </ul>

      <div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-3 dark:border-zinc-800">
        <span className="text-xs text-zinc-400 dark:text-zinc-500">
          {files.length} {files.length === 1 ? "file" : "files"} · {formatSize(totalSize)}
        </span>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400/60 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          Add more
        </button>
      </div>
    </div>
  );
}

export default FileUploadDropzone;
