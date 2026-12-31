import { useState } from "react";
import { Clock, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { showPane } from "./panes";
import { MICRO, PANEL } from "./Workspace";
import { cn } from "@/lib/utils";

export interface HistoryItem {
  id: string;
  at: number;
  title: string;
  output: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  inputs?: any;
}

export const HISTORY_LIMIT = 15;

export function addHistory(list: HistoryItem[] | undefined, item: HistoryItem): HistoryItem[] {
  return [{ ...item, output: item.output.slice(0, 60_000) }, ...(list ?? []).filter((h) => h.id !== item.id)].slice(0, HISTORY_LIMIT);
}

const when = (t: number) => {
  const d = new Date(t);
  const today = new Date();
  return d.toDateString() === today.toDateString()
    ? d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })
    : d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};

/** Day and time together ("18 Dec, 8:13 pm"), so two runs from the same day never read the same. */
export const whenFull = (t: number) => {
  const d = new Date(t);
  return `${d.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}, ${d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}`;
};

/** The rows to show: the first `limit`, and always the open one, in their own order. */
export function visibleHistory<T extends { id: string }>(items: T[], limit: number | undefined, showAll: boolean, activeId?: string | null): T[] {
  if (!limit || showAll || items.length <= limit) return items;
  const head = items.slice(0, limit);
  const active = items.find((h) => h.id === activeId);
  return active && !head.includes(active) ? [...head.slice(0, limit - 1), active] : head;
}

/** Recent results for an app — open one again or delete it. `limit` shows that many first, with "Show more (N)" for the
 *  rest; `detail` adds a line of its own under a row (e.g. the target role), and the time is then given in full. */
export function HistoryList({
  items,
  activeId,
  onOpen,
  onDelete,
  limit,
  detail,
}: {
  items: HistoryItem[];
  activeId?: string | null;
  onOpen: (h: HistoryItem) => void;
  onDelete: (id: string) => void;
  limit?: number;
  detail?: (h: HistoryItem) => string | undefined;
}) {
  const [showAll, setShowAll] = useState(false);
  if (!items.length) return null;
  const shown = visibleHistory(items, limit, showAll, activeId);
  const hidden = items.length - shown.length;
  return (
    <div className={cn(PANEL, "p-3")}>
      <p className={cn("flex items-center gap-1.5 px-1", MICRO)}>
        <Clock className="h-3.5 w-3.5" /> Recent
      </p>
      <ul className="mt-2 space-y-0.5">
        {shown.map((h) => (
          <li key={h.id} className="group flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                onOpen(h);
                showPane("preview");
              }}
              className={`min-w-0 flex-1 rounded-lg px-2 py-1.5 text-left text-sm transition-colors hover:bg-muted ${activeId === h.id ? "bg-muted font-medium" : ""}`}
            >
              <span className="block truncate">{h.title}</span>
              <span className="block truncate text-[11px] text-muted-foreground">
                {[detail?.(h), detail ? whenFull(h.at) : when(h.at)].filter(Boolean).join(" · ")}
              </span>
            </button>
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7 opacity-60 group-hover:opacity-100"
              onClick={() => onDelete(h.id)}
              aria-label={`Delete ${h.title}`}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </li>
        ))}
      </ul>
      {limit !== undefined && items.length > limit && (
        <button
          type="button"
          onClick={() => setShowAll((a) => !a)}
          aria-expanded={showAll}
          className="mt-1 min-h-11 w-full rounded-lg px-2 text-left text-sm font-semibold text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#F472D0]"
        >
          {showAll ? "Show fewer" : `Show more (${hidden})`}
        </button>
      )}
    </div>
  );
}
