import type { DeckChart, FundsChart, MarketChart, TractionChart, UnitChart } from "./charts";
import { mix, onColor, type ResolvedTheme } from "./themes";

/*
 * The four deck charts as plain SVG: crisp at any size, drawn from the same numbers the PowerPoint file's native
 * charts use, and photographed cleanly into the PDF. Each chart draws in a 520 x 420 box.
 */

export const CHART_W = 520;
export const CHART_H = 420;

const short = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).replace(/\s+\S*$/, "") || s.slice(0, n - 1)}…`);
const compact = (n: number) => (n >= 10000 ? `${Math.round(n / 100) / 10}k` : n >= 1000 ? n.toLocaleString("en-US") : String(n));

/** The fill of each market ring, outermost first (also the legend's swatches). */
export const marketFills = (t: ResolvedTheme, n: number) => (n === 3 ? [mix(t.accent, t.bg, 0.78), mix(t.accent, t.bg, 0.45), t.accent] : [mix(t.accent, t.bg, 0.7), t.accent]);

/** The colour that matches each legend row of a chart. */
export function legendColors(c: DeckChart, t: ResolvedTheme): string[] {
  return c.kind === "market" ? marketFills(t, c.rings.length) : c.kind === "funds" ? c.slices.map((_, i) => t.chart[i % t.chart.length]) : [];
}

function Market({ c, t }: { c: MarketChart; t: ResolvedTheme }) {
  const n = c.rings.length;
  const radii = n === 3 ? [200, 135, 78] : [200, 125];
  const fills = marketFills(t, n);
  return (
    <g>
      {c.rings.map((r, i) => {
        const cy = 410 - radii[i];
        const fill = fills[i];
        const ink = onColor(fill);
        const innermost = i === n - 1;
        const labelY = innermost ? cy - 6 : cy - radii[i] + 46;
        return (
          <g key={r.label}>
            <circle cx={260} cy={cy} r={radii[i]} fill={fill} stroke={t.bg} strokeWidth={3} />
            <text x={260} y={labelY} textAnchor="middle" fontSize={20} fontWeight={700} letterSpacing={2} fill={ink} opacity={0.85}>
              {r.label}
            </text>
            <text x={260} y={labelY + 34} textAnchor="middle" fontSize={r.value.length > 12 ? (innermost ? 20 : 26) : innermost ? 26 : 32} fontWeight={800} fill={ink} fontFamily={t.headingFont}>
              {short(r.value, 18)}
            </text>
            {/* What each ring counts is written out in full in the legend beside the chart, not squeezed in here. */}
          </g>
        );
      })}
    </g>
  );
}

function Traction({ c, t }: { c: TractionChart; t: ResolvedTheme }) {
  const n = c.points.length;
  const left = 24;
  const right = 500;
  const top = 56;
  const base = 366;
  const gap = n > 8 ? 6 : 12;
  const bw = (right - left - gap * (n - 1)) / n;
  const max = Math.max(...c.points.map((p) => p.value), 1);
  const xs = c.points.map((_, i) => left + i * (bw + gap) + bw / 2);
  const ys = c.points.map((p) => base - (p.value / max) * (base - top - 24));
  return (
    <g>
      <line x1={left} x2={right} y1={base} y2={base} stroke={t.muted} strokeWidth={1.5} opacity={0.5} />
      {c.points.map((p, i) => (
        <g key={p.label}>
          <rect x={xs[i] - bw / 2} y={ys[i]} width={bw} height={base - ys[i]} rx={5} fill={i === n - 1 ? t.accent : mix(t.accent, t.bg, 0.35)} />
          <text x={xs[i]} y={ys[i] - 10} textAnchor="middle" fontSize={n > 8 ? 13 : 16} fontWeight={700} fill={t.text}>
            {compact(p.value)}
          </text>
          <text x={xs[i]} y={base + 26} textAnchor="middle" fontSize={14} fill={t.muted}>
            {p.label}
          </text>
        </g>
      ))}
      <polyline points={xs.map((x, i) => `${x},${ys[i] - 2}`).join(" ")} fill="none" stroke={t.accent2} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
      {xs.map((x, i) => (
        <circle key={i} cx={x} cy={ys[i] - 2} r={5.5} fill={t.accent2} stroke={t.bg} strokeWidth={2} />
      ))}
      <text x={left} y={30} fontSize={17} fontWeight={700} fill={t.text}>
        {c.unit === "index" ? "Growth index" : `${c.unit.charAt(0).toUpperCase()}${c.unit.slice(1)} per month`}
      </text>
    </g>
  );
}

function Unit({ c, t }: { c: UnitChart; t: ResolvedTheme }) {
  let x = 0;
  const W = 520;
  return (
    <g>
      <text x={0} y={70} fontSize={46} fontWeight={800} fill={t.text} fontFamily={t.headingFont}>
        {short(c.total, 22)}
      </text>
      <text x={0} y={104} fontSize={18} fill={t.muted}>
        Each sale splits into
      </text>
      {c.segments.map((s, i) => {
        const w = s.share * W;
        const fill = t.chart[i % t.chart.length];
        const el = (
          <g key={s.label}>
            <rect x={x} y={140} width={Math.max(w, 2)} height={84} fill={fill} rx={i === 0 ? 14 : 0} />
            {i > 0 && <rect x={x} y={140} width={14} height={84} fill={fill} />}
            {i === 0 && <rect x={x + Math.max(w, 2) - 14} y={140} width={14} height={84} fill={fill} />}
            {w > 70 && (
              <text x={x + w / 2} y={192} textAnchor="middle" fontSize={32} fontWeight={800} fill={onColor(fill)}>
                {Math.round(s.share * 100)}%
              </text>
            )}
          </g>
        );
        x += w;
        return el;
      })}
      {c.segments.map((s, i) => (
        <g key={`l-${s.label}`}>
          <rect x={0} y={262 + i * 54} width={22} height={22} rx={5} fill={t.chart[i % t.chart.length]} />
          <text x={36} y={280 + i * 54} fontSize={22} fontWeight={700} fill={t.text}>
            {short(s.label, 22)}
          </text>
          <text x={W} y={280 + i * 54} textAnchor="end" fontSize={22} fontWeight={800} fill={t.text}>
            {s.display}
          </text>
        </g>
      ))}
    </g>
  );
}

function Funds({ c, t }: { c: FundsChart; t: ResolvedTheme }) {
  const r = 128;
  const w = 74;
  const C = 2 * Math.PI * r;
  const total = c.slices.reduce((a, s) => a + s.pct, 0) || 100;
  let offset = 0;
  let angle = 0;
  return (
    <g>
      <g transform="translate(260 210) rotate(-90)">
        <circle r={r} fill="none" stroke={t.surface} strokeWidth={w} />
        {c.slices.map((s, i) => {
          const len = (s.pct / total) * C;
          const el = <circle key={s.label} r={r} fill="none" stroke={t.chart[i % t.chart.length]} strokeWidth={w} strokeDasharray={`${Math.max(len - 2, 0)} ${C - Math.max(len - 2, 0)}`} strokeDashoffset={-offset} />;
          offset += len;
          return el;
        })}
      </g>
      {c.slices.map((s, i) => {
        const sweep = (s.pct / total) * 2 * Math.PI;
        const mid = angle + sweep / 2 - Math.PI / 2;
        angle += sweep;
        if (s.pct < 7) return null;
        return (
          <text key={`p-${s.label}`} x={260 + r * Math.cos(mid)} y={210 + r * Math.sin(mid) + 8} textAnchor="middle" fontSize={22} fontWeight={800} fill={onColor(t.chart[i % t.chart.length])}>
            {Math.round(s.pct)}%
          </text>
        );
      })}
      <text x={260} y={208} textAnchor="middle" fontSize={c.total && c.total.length > 9 ? 24 : 30} fontWeight={800} fill={t.text} fontFamily={t.headingFont}>
        {c.total ?? "100%"}
      </text>
      <text x={260} y={234} textAnchor="middle" fontSize={16} fill={t.muted}>
        {c.total ? "to raise" : "of funds"}
      </text>
    </g>
  );
}

/** One chart, as an SVG that scales to its box. `fontFamily` follows the deck theme. */
export function DeckChartView({ chart, theme, className }: { chart: DeckChart; theme: ResolvedTheme; className?: string }) {
  return (
    <svg viewBox={`0 0 ${CHART_W} ${CHART_H}`} className={className} style={{ width: "100%", height: "100%", fontFamily: theme.bodyFont }} role="img" aria-label={chartLabel(chart)}>
      {chart.kind === "market" && <Market c={chart} t={theme} />}
      {chart.kind === "traction" && <Traction c={chart} t={theme} />}
      {chart.kind === "unit" && <Unit c={chart} t={theme} />}
      {chart.kind === "funds" && <Funds c={chart} t={theme} />}
    </svg>
  );
}

/** Words for screen readers and for the alt text. */
export function chartLabel(c: DeckChart): string {
  switch (c.kind) {
    case "market":
      return `Market size: ${c.rings.map((r) => `${r.label} ${r.value}`).join(", ")}`;
    case "traction":
      return `Monthly growth: ${c.points.map((p) => `${p.label} ${p.value}`).join(", ")}`;
    case "unit":
      return `Where each ${c.total} sale goes: ${c.segments.map((s) => `${s.label} ${s.display}`).join(", ")}`;
    case "funds":
      return `Use of funds: ${c.slices.map((s) => `${s.label} ${Math.round(s.pct)} percent`).join(", ")}`;
  }
}
