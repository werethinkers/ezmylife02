// Adapted from 21st.dev: Command Palette — https://21st.dev/@sarmaasis/components/command-palette
// Source code by its author on 21st.dev; imports and Tailwind classes adjusted for this app.
import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";

type IconName = "search" | "file" | "plus" | "user" | "moon" | "card" | "bell" | "key" | "folder" | "link";

const paths: Record<IconName, string[]> = {
  search: ["m21 21-4.3-4.3"],
  file: ["M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z", "M14 2v4a2 2 0 0 0 2 2h4", "M16 13H8", "M16 17H8"],
  plus: ["M5 12h14", "M12 5v14"],
  user: ["M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"],
  moon: ["M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"],
  card: ["M2 10h20"],
  bell: ["M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9", "M10.3 21a1.94 1.94 0 0 0 3.4 0"],
  key: ["m21 2-9.6 9.6", "m15.5 7.5 3 3L22 7l-3-3"],
  folder: ["M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"],
  link: ["M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71", "M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"],
};

export { CommandPalette as Component };
function Icon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn("size-4 shrink-0", className)} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {name === "search" ? <circle cx="11" cy="11" r="8" /> : null}
      {name === "user" ? <circle cx="12" cy="7" r="4" /> : null}
      {name === "card" ? <rect x="2" y="5" width="20" height="14" rx="2" /> : null}
      {name === "key" ? <circle cx="7.5" cy="15.5" r="5.5" /> : null}
      {paths[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

const commands: { group: string; icon: IconName; label: string; hint?: string }[] = [
  { group: "Suggestions", icon: "plus", label: "Create new project", hint: "N" },
  { group: "Suggestions", icon: "file", label: "Search documentation", hint: "D" },
  { group: "Suggestions", icon: "link", label: "Copy share link", hint: "L" },
  { group: "Workspace", icon: "folder", label: "Open recent files", hint: "R" },
  { group: "Workspace", icon: "user", label: "Invite teammates", hint: "I" },
  { group: "Workspace", icon: "card", label: "Billing and invoices" },
  { group: "Settings", icon: "moon", label: "Switch theme", hint: "T" },
  { group: "Settings", icon: "bell", label: "Notification preferences" },
  { group: "Settings", icon: "key", label: "Manage API keys" },
];

const ROW = 44;
const HEAD = 32;

export function CommandPalette() {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [ran, setRan] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return commands.filter((c) => !q || c.label.toLowerCase().includes(q) || c.group.toLowerCase().includes(q));
  }, [query]);

  // Layout is fixed-height, so the highlight can be placed by arithmetic and slide between rows.
  const layout = useMemo(() => {
    let y = 0;
    let last = "";
    return results.map((c) => {
      if (c.group !== last) {
        last = c.group;
        y += HEAD;
      }
      const top = y;
      y += ROW;
      return { ...c, top, header: top - HEAD };
    });
  }, [results]);

  const total = layout.length ? layout[layout.length - 1].top + ROW : 0;
  const safe = Math.min(active, Math.max(0, results.length - 1));
  const current = layout[safe];

  useEffect(() => () => clearTimeout(timer.current), []);

  function run(label: string) {
    setRan(label);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setRan(null), 1800);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (!results.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((safe + 1) % results.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((safe - 1 + results.length) % results.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      run(results[safe].label);
    }
  }

  return (
    <section className="relative isolate flex min-h-[620px] w-full items-center justify-center overflow-hidden bg-background px-4 py-16 text-foreground">
      {/* A blurred app behind the palette, so the glass has something to blur. */}
      <div aria-hidden="true" className="absolute inset-0 -z-10 select-none p-6 opacity-70 blur-[3px]">
        <div className="mx-auto grid max-w-4xl grid-cols-3 gap-3">
          {Array.from({ length: 9 }, (_, i) => (
            <div key={i} className="rounded-xl border bg-card p-4">
              <div className="h-2.5 w-1/2 rounded bg-muted-foreground/25" />
              <div className="mt-3 h-2 w-full rounded bg-muted" />
              <div className="mt-2 h-2 w-4/5 rounded bg-muted" />
              <div className="mt-6 h-16 rounded-lg bg-muted/70" />
            </div>
          ))}
        </div>
      </div>
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-b from-background/40 via-background/70 to-background" />

      <div className="w-full max-w-xl">
        <h2 className="mb-6 text-center text-3xl font-semibold tracking-tight sm:text-4xl">
          Find anything. <span className="text-muted-foreground">Do it from the keyboard.</span>
        </h2>

        <div className="overflow-hidden rounded-2xl border border-foreground/10 bg-popover/80 shadow-2xl shadow-foreground/10 ring-1 ring-foreground/5 backdrop-blur-xl">
          <div className="flex items-center gap-3 border-b px-4">
            <Icon name="search" className="size-[18px] text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={onKeyDown}
              placeholder="Type a command or search"
              aria-label="Search commands"
              role="combobox"
              aria-expanded="true"
              aria-controls="cmd-list"
              aria-activedescendant={current ? `cmd-${safe}` : undefined}
              className="h-14 w-full bg-transparent text-[15px] outline-none placeholder:text-muted-foreground"
            />
            <kbd className="rounded-md border bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">esc</kbd>
          </div>

          <div id="cmd-list" role="listbox" aria-label="Commands" className="relative max-h-[330px] overflow-y-auto p-2">
            {results.length === 0 ? (
              <div className="px-4 py-12 text-center text-sm text-muted-foreground">
                No commands match <span className="font-medium text-foreground">"{query}"</span>
              </div>
            ) : (
              <div className="relative" style={{ height: total }}>
                {current ? (
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-0 rounded-lg bg-foreground/[0.07] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                    style={{ height: ROW - 4, transform: `translateY(${current.top + 2}px)` }}
                  />
                ) : null}
                {layout.map((c, i) => (
                  <div key={c.label}>
                    {i === 0 || layout[i - 1].group !== c.group ? (
                      <div className="absolute inset-x-3 flex items-end pb-1 text-xs font-medium text-muted-foreground" style={{ top: c.header, height: HEAD }}>
                        {c.group}
                      </div>
                    ) : null}
                    <div
                      id={`cmd-${i}`}
                      role="option"
                      aria-selected={i === safe}
                      onMouseMove={() => setActive(i)}
                      onClick={() => run(c.label)}
                      className="absolute inset-x-0 flex cursor-pointer items-center gap-3 rounded-lg px-3 text-sm"
                      style={{ top: c.top, height: ROW }}
                    >
                      <span className={cn("grid size-7 place-items-center rounded-md border bg-background transition-colors", i === safe ? "text-foreground" : "text-muted-foreground")}>
                        <Icon name={c.icon} />
                      </span>
                      <span className="flex-1 truncate">{c.label}</span>
                      {c.hint ? <kbd className="rounded border bg-background px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">{c.hint}</kbd> : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between border-t bg-muted/40 px-4 py-2.5 text-xs text-muted-foreground">
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1.5">
                <kbd className="rounded border bg-background px-1 font-mono">&uarr;</kbd>
                <kbd className="rounded border bg-background px-1 font-mono">&darr;</kbd> navigate
              </span>
              <span className="flex items-center gap-1.5">
                <kbd className="rounded border bg-background px-1 font-mono">&crarr;</kbd> run
              </span>
            </div>
            <span role="status" className={cn("truncate font-medium text-emerald-600 transition-opacity duration-300 dark:text-emerald-400", ran ? "opacity-100" : "opacity-0")}>
              {ran ? `Ran: ${ran}` : ""}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
