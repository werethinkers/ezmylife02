// "Fetch live competitor / market data" (Startup Analyser, Market Sizing Lab, Pitch Deck Builder): funded
// Indian companies and recent rounds in a sector, plus website traffic for up to 3 competitors, fetched through
// mindcase-proxy. What comes back is shown here and sent with the report request, where the server marks it
// as live data (never as the model's estimates). Optional: the report works without it.
import { useId, useState, type KeyboardEvent } from "react";
import { Activity, Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { fetchMarketData, fetchedLabel, MARKET_HELP, monthLabel, type MarketData } from "@/lib/mindcase";

const SECTORS = ["Fintech", "AI", "Ecommerce", "Health Tech", "Edtech", "Agritech", "SaaS", "Consumer Services", "Clean Tech", "Logistics", "D2C", "Mobility", "Food Tech", "Real Estate", "Gaming"];

const usd = (n: number | null) => (n == null ? "undisclosed" : n >= 1e9 ? `$${(n / 1e9).toFixed(1)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `$${Math.round(n / 1e3)}K` : `$${n}`);
const visits = (n: number | null) => (n == null ? "–" : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(Math.round(n)));

export function LiveMarketData({
  value,
  onChange,
  defaultSector = "",
  disabled,
  className,
  title = "Fetch live competitor / market data",
}: {
  value: MarketData | null;
  onChange: (data: MarketData | null) => void;
  defaultSector?: string;
  disabled?: boolean;
  className?: string;
  title?: string;
}) {
  const id = useId().replace(/:/g, "");
  const [sector, setSector] = useState(defaultSector);
  const [sites, setSites] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    if (busy) return;
    if (sector.trim().length < 2) {
      setError(MARKET_HELP);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const competitors = sites
        .split(/[,\s]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 3);
      const { market } = await fetchMarketData(sector.trim(), competitors);
      onChange(market);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't fetch live data—carry on without it.");
    } finally {
      setBusy(false);
    }
  };
  const enter = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault(); // never submit the (paid) form around this
    void run();
  };

  const box = "h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-[15px] text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900/15 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100";
  return (
    <section aria-labelledby={`${id}-title`} className={cn("rounded-xl border border-dashed border-zinc-300 p-4 dark:border-zinc-700", className)}>
      <h3 id={`${id}-title`} className="flex items-center gap-2 text-[15px] font-bold text-zinc-900 dark:text-zinc-100">
        <Activity className="h-4 w-4 text-emerald-600" aria-hidden /> {title} <span className="font-normal text-zinc-500 dark:text-zinc-400">(optional, free)</span>
      </h3>
      <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
        Real funded Indian companies and recent rounds in your sector, and website traffic for up to 3 competitors. Your report uses them in its competition and market parts, marked as live data, not AI estimates.
      </p>

      {value ? (
        <div className="mt-3 space-y-2 text-sm text-zinc-800 dark:text-zinc-200">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p role="status" className="font-semibold text-emerald-700 dark:text-emerald-400">
              Live data added · {value.sector} · fetched {fetchedLabel(value.fetchedAt)} · India Funding and Similarweb via Mindcase
            </p>
            <button
              type="button"
              onClick={() => onChange(null)}
              disabled={disabled}
              className="inline-flex items-center gap-1 rounded-full border border-zinc-300 px-3 py-1 text-xs font-semibold hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
            >
              <X className="h-3.5 w-3.5" aria-hidden /> Don't use it
            </button>
          </div>
          {value.companies.length > 0 && (
            <div>
              <p className="font-semibold">Funded companies</p>
              <ul className="list-disc pl-5">
                {value.companies.map((c) => (
                  <li key={c.name}>
                    {c.name}
                    {c.subSector ? ` (${c.subSector})` : ""}: {usd(c.totalRaisedUsd)} raised{c.lastRoundStage ? `, last ${c.lastRoundStage}${c.lastRoundDate ? ` in ${monthLabel(c.lastRoundDate)}` : ""}` : ""}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {value.rounds.length > 0 && (
            <div>
              <p className="font-semibold">Latest rounds</p>
              <ul className="list-disc pl-5">
                {value.rounds.map((x) => (
                  <li key={`${x.company}-${x.date}-${x.stage}`}>
                    {monthLabel(x.date)}: {x.company}, {x.stage || "round"}, {usd(x.amountUsd)}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {value.traffic.length > 0 && (
            <div>
              <p className="font-semibold">Website traffic</p>
              <ul className="list-disc pl-5">
                {value.traffic.map((t) => (
                  <li key={t.domain}>
                    {t.domain}: {visits(t.monthlyVisits)} visits a month{t.month ? ` (${monthLabel(t.month)})` : ""}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <label htmlFor={`${id}-sector`} className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
              Sector
            </label>
            <input id={`${id}-sector`} list={`${id}-sectors`} value={sector} onChange={(e) => setSector(e.target.value)} onKeyDown={enter} placeholder="e.g. Agritech" disabled={disabled || busy} className={box} />
            <datalist id={`${id}-sectors`}>
              {SECTORS.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </div>
          <div className="flex min-w-0 flex-[1.4] flex-col gap-1">
            <label htmlFor={`${id}-sites`} className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
              Competitor websites (optional, up to 3)
            </label>
            <input id={`${id}-sites`} value={sites} onChange={(e) => setSites(e.target.value)} onKeyDown={enter} placeholder="e.g. dehaat.com, agrostar.in" disabled={disabled || busy} className={box} />
          </div>
          <button
            type="button"
            onClick={() => void run()}
            disabled={disabled || busy}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 text-sm font-bold text-white hover:bg-zinc-800 disabled:opacity-60 dark:bg-white dark:text-zinc-900"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            {busy ? "Fetching…" : "Fetch live data"}
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm font-semibold text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
    </section>
  );
}
