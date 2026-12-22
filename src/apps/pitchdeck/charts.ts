/*
 * Chart data for the deck, worked out deterministically from the person's own Step 2 answers and the numbers
 * the deck itself states. Nothing here calls an AI and nothing is made up: a chart appears only when the
 * numbers for it exist, and a modelled curve or default split says so in its caption.
 * Plain TypeScript (no DOM, no React), shared by the on-screen slides, the slide PDF and the PowerPoint file.
 */

export interface MarketChart {
  kind: "market";
  /** Outermost first. */
  rings: { label: "TAM" | "SAM" | "SOM"; value: string; note: string }[];
  caption: string;
}
export interface TractionChart {
  kind: "traction";
  /** What the bars count ("tests"), or "index". */
  unit: string;
  points: { label: string; value: number }[];
  caption: string;
}
export interface UnitChart {
  kind: "unit";
  /** "₹150 per test" */
  total: string;
  segments: { label: string; value: number; display: string; share: number }[];
  caption: string;
}
export interface FundsChart {
  kind: "funds";
  slices: { label: string; pct: number; amount?: string }[];
  /** Total raised, when the ask states it. */
  total?: string;
  caption: string;
  illustrative: boolean;
}
export type DeckChart = MarketChart | TractionChart | UnitChart | FundsChart;

const UNIT: Record<string, number> = { crore: 1e7, cr: 1e7, lakh: 1e5, lac: 1e5, thousand: 1e3, k: 1e3, million: 1e6, mn: 1e6, billion: 1e9, bn: 1e9 };
const AMOUNT = /(₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d+)?)\s*(crore|cr|lakh|lac|thousand|million|mn|billion|bn|k)?\b/i;

/** "₹9.3 lakh" → 930000. Null when there is no number. */
export function amountOf(s: string): number | null {
  // The first figure with a ₹ or a unit wins; a bare number is used only if there is none, and never a
  // year ("Raising in 2027 ₹2 crore" is ₹2 crore, not 2027).
  const all = [...s.matchAll(new RegExp(AMOUNT.source, "gi"))];
  const m = all.find((x) => x[1] || x[3]) ?? all.find((x) => !/^(19|20)\d\d$/.test(x[2]));
  if (!m) return null;
  const n = parseFloat(m[2].replace(/,/g, ""));
  if (!Number.isFinite(n)) return null;
  return Math.round(n * (m[3] ? UNIT[m[3].toLowerCase()] : 1) * 100) / 100;
}

const trimZero = (n: number) => String(Math.round(n * 100) / 100).replace(/\.0+$/, "");
const group = (n: number) => {
  const s = String(Math.round(n));
  if (s.length <= 3) return s;
  return `${s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${s.slice(-3)}`;
};

/** 6500000 → "₹65 lakh". Indian grouping, no locale data needed. */
export function inr(n: number): string {
  if (n >= 1e7) return `₹${trimZero(n / 1e7)} crore`;
  if (n >= 1e5) return `₹${trimZero(n / 1e5)} lakh`;
  return `₹${group(n)}`;
}

const clip = (s: string, n: number) => {
  const t = s.replace(/\s+/g, " ").trim();
  if (t.length <= n) return t;
  const cut = t.slice(0, n - 1);
  return `${(/\s/.test(t[n - 1] ?? "") ? cut : cut.replace(/\s+\S*$/, "") || cut).replace(/[\s,;:–—-]+$/, "")}…`;
};

const strip = (s: string) => s.replace(/\*\*/g, "").trim();

/** The full wording of a chart as legend rows (shown beside the graphic, where it can wrap instead of being cut off). */
export function legendOf(c: DeckChart): { title: string; detail: string }[] {
  if (c.kind === "market") return c.rings.map((r) => ({ title: `${r.label}: ${r.value}`, detail: r.note }));
  if (c.kind === "funds") return c.slices.map((s) => ({ title: s.label, detail: `${Math.round(s.pct)}%${s.amount ? ` · ${s.amount}` : ""}` }));
  return [];
}

// ── Market: TAM / SAM / SOM ───────────────────────────────────────────────────────────────────
const RING_LINE = /^(TAM|SAM|SOM)\b[^:–—-]{0,40}[:–—-]\s*(.+)$/i;
const PHRASE = /(₹?\s*\d[\d,]*(?:\.\d+)?\s*(?:crore|cr|lakh|lac|million|billion|thousand|k)?)\s+([A-Za-z][A-Za-z-]*(?:\s+[A-Za-z-]+){0,2}?)(?=\s+(?:in|across|of|who|from|and|with|at|per|by)\b|[;,.()]|$)/gi;

function splitValue(text: string): { value: string; note: string } {
  const t = strip(text);
  const m = t.match(/^(₹?\s*\d[\d,]*(?:\.\d+)?\s*(?:crore|cr|lakh|lac|million|billion|thousand|k|%)?)\s*(.*)$/i);
  if (m) return { value: m[1].trim(), note: clip(m[2].replace(/^[\s,;:–—-]+/, ""), 90) };
  return { value: clip(t, 24), note: "" };
}

export function marketChart(lines: string[], marketInput: string): { chart: MarketChart | null; used: string[] } {
  const found: Record<string, { value: string; note: string; line: string }> = {};
  for (const l of lines) {
    const m = strip(l).match(RING_LINE);
    if (m) found[m[1].toUpperCase()] = { ...splitValue(m[2]), line: l };
  }
  const ordered = (["TAM", "SAM", "SOM"] as const).filter((k) => found[k]);
  if (ordered.length >= 2) {
    return {
      chart: { kind: "market", rings: ordered.map((k) => ({ label: k, value: found[k].value, note: found[k].note })), caption: "TAM, SAM and SOM as stated in your deck." },
      used: ordered.map((k) => found[k].line),
    };
  }
  // "TAM: ₹4,000 crore; SAM: ₹600 crore; SOM: ₹40 crore" typed (or imported from the Market Sizing Lab) in the answer itself.
  const typed: Record<string, { value: string; note: string }> = {};
  for (const m of marketInput.matchAll(/\b(TAM|SAM|SOM)\b\s*[:–—-]\s*([^;\n]+)/gi)) typed[m[1].toUpperCase()] = splitValue(m[2]);
  const typedKeys = (["TAM", "SAM", "SOM"] as const).filter((k) => typed[k] && /\d/.test(typed[k].value));
  if (typedKeys.length >= 2) {
    return { chart: { kind: "market", rings: typedKeys.map((k) => ({ label: k, ...typed[k] })), caption: "TAM, SAM and SOM from your Market answer." }, used: [] };
  }
  // Fall back to the numbers in the "Market and customers" answer: biggest first.
  const phrases: { n: number; value: string; note: string }[] = [];
  for (const m of marketInput.matchAll(PHRASE)) {
    const n = amountOf(m[1]);
    if (n !== null && n >= 1000) phrases.push({ n, value: m[1].trim(), note: clip(m[2], 60) });
  }
  const top = phrases.sort((a, b) => b.n - a.n).slice(0, 3);
  if (top.length < 2) return { chart: null, used: [] };
  const labels = ["TAM", "SAM", "SOM"] as const;
  return {
    chart: { kind: "market", rings: top.map((p, i) => ({ label: labels[i], value: p.value, note: p.note })), caption: "Sized from the figures in your Market answer, largest first." },
    used: [],
  };
}

// ── Traction: monthly growth ──────────────────────────────────────────────────────────────────
export function tractionChart(lines: string[], tractionInput: string): TractionChart | null {
  const text = `${tractionInput} ${lines.join(" ")}`.replace(/\*\*/g, "");
  const g = text.match(/(\d+(?:\.\d+)?)\s*%\s*(?:m\s*-?\s*o\s*-?\s*m|month[\s-]*(?:on|over)[\s-]*month|monthly|per month|a month|growth\s+(?:per|a)\s+month)/i);
  if (!g) return null;
  const growth = parseFloat(g[1]) / 100;
  if (!(growth > 0) || growth > 3) return null;
  const tot = text.match(/(\d[\d,]*(?:\.\d+)?)\s+([A-Za-z][A-Za-z ]{1,22}?)\s+in\s+(?:the\s+(?:last|first)\s+)?(\d{1,2})\s*months?/i);
  // The period the growth covers: the one stated with the total, else the first "N months" that is not
  // something else (18 months of runway, a 24-month plan).
  const period = [...text.matchAll(/(\d{1,2})\s*-?\s*months?\b(?!\s*(?:of\s+)?(?:runway|plan|roadmap|contract|lock))/gi)]
    .find((x) => !/runway\s*(?:of\s*)?$/i.test(text.slice(Math.max(0, (x.index ?? 0) - 12), x.index)));
  const mm = tot ? tot[3] : period?.[1];
  const months = Math.max(2, Math.min(12, mm ? parseInt(mm, 10) : 6));
  const total = tot ? parseFloat(tot[1].replace(/,/g, "")) : NaN;
  const weights = Array.from({ length: months }, (_, i) => Math.pow(1 + growth, i));
  const sum = weights.reduce((a, b) => a + b, 0);
  const pct = `${trimZero(growth * 100)}%`;
  if (Number.isFinite(total) && total > 0) {
    const unit = tot![2].trim().toLowerCase();
    const dp = total >= 50 ? 0 : 1;
    const points = weights.map((w, i) => ({ label: `M${i + 1}`, value: Number(((total * w) / sum).toFixed(dp)) }));
    return { kind: "traction", unit, points, caption: `Monthly ${unit}: your ${group(total)} over ${months} months, spread at your stated ${pct} month-on-month growth.` };
  }
  return {
    kind: "traction",
    unit: "index",
    points: weights.map((w, i) => ({ label: `M${i + 1}`, value: Math.round(100 * w) })),
    caption: `Growth index (month 1 = 100) at your stated ${pct} month-on-month growth.`,
  };
}

// ── Business model: where each sale goes ─────────────────────────────────────────────────────
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function unitChart(lines: string[], modelInput: string): { chart: UnitChart | null; used: string[] } {
  const line = lines.find((l) => /^unit economics\b/i.test(strip(l)));
  if (line) {
    const body = strip(line).replace(/^unit economics\s*[:–—-]\s*/i, "");
    let total = "";
    let totalN = 0;
    const segs: { label: string; value: number; pct?: number }[] = [];
    for (const piece of body.split(/[·•|;]|→|->/)) {
      const m = piece.match(/^\s*(.*?)\s*(?:₹|rs\.?\s*)\s*([\d,]+(?:\.\d+)?)\s*([A-Za-z /]*?)\s*(?:\(\s*(\d+(?:\.\d+)?)\s*%\s*\))?\s*$/i);
      if (!m) continue;
      const label = m[1].replace(/[:=]+$/, "").trim();
      const value = parseFloat(m[2].replace(/,/g, ""));
      if (!Number.isFinite(value) || !label) continue;
      if (/\b(price|gmv|arpu|revenue per|per sale|selling)\b/i.test(label) && !/\b(net|partner|share|cost|profit)\b/i.test(label)) {
        totalN = value;
        total = `${inr(value)}${m[3] ? ` ${m[3].trim()}` : ""}`.trim();
      } else segs.push({ label: cap(label), value, pct: m[4] ? parseFloat(m[4]) : undefined });
    }
    // At most 6 parts (what a shared link keeps): the smallest beyond 5 are added up as "Other",
    // so the shares still add up to 100%.
    if (segs.length > 6) {
      const rest = [...segs].sort((a, b) => b.value - a.value);
      const kept = rest.slice(0, 5);
      segs.splice(0, segs.length, ...segs.filter((x) => kept.includes(x)), { label: "Other", value: rest.slice(5).reduce((a, x) => a + x.value, 0) });
    }
    if (segs.length >= 2) {
      const sum = segs.reduce((a, s) => a + s.value, 0);
      return {
        chart: {
          kind: "unit",
          total: total || inr(totalN || sum),
          segments: segs.map((s) => ({ label: s.label, value: s.value, display: inr(s.value), share: s.value / sum })),
          caption: "Where each sale goes, as stated in your deck.",
        },
        used: [line],
      };
    }
  }
  // From the "How you make money" answer: a price and an "a:b" split with a partner.
  const price = modelInput.match(/(?:₹|rs\.?\s*)\s*([\d,]+(?:\.\d+)?)/i);
  const split = modelInput.match(/(\d{1,2})\s*[:/]\s*(\d{1,2})/);
  if (price && split) {
    const a = parseInt(split[1], 10);
    const b = parseInt(split[2], 10);
    if (a + b === 100 && a > 0 && b > 0) {
      const p = parseFloat(price[1].replace(/,/g, ""));
      const who = modelInput.match(/\bwith\s+(?:the\s+|a\s+|our\s+)?([A-Za-z]+(?:\s+[A-Za-z]+)?)/i)?.[1] ?? "partner";
      return {
        chart: {
          kind: "unit",
          total: inr(p),
          segments: [
            { label: `${cap(who.split(" ").pop()!)} share`, value: (p * a) / 100, display: inr((p * a) / 100), share: a / 100 },
            { label: "Net revenue", value: (p * b) / 100, display: inr((p * b) / 100), share: b / 100 },
          ],
          caption: `From your ${a}:${b} split: the first figure is taken as the partner's share. Edit your answer if it is the other way round.`,
        },
        used: [],
      };
    }
  }
  return { chart: null, used: [] };
}

// ── The ask: use of funds ─────────────────────────────────────────────────────────────────────
const DEFAULT_FUNDS = [
  { label: "Product & technology", pct: 35 },
  { label: "Sales & distribution", pct: 30 },
  { label: "Team", pct: 20 },
  { label: "Operations & reserve", pct: 15 },
];

export function fundsChart(lines: string[], askInput: string): { chart: FundsChart; used: string[] } {
  const total = amountOf(askInput);
  const withAmounts = (slices: { label: string; pct: number }[]) =>
    slices.map((s) => ({ ...s, amount: total ? inr((total * s.pct) / 100) : undefined }));
  const line = lines.find((l) => /^use of funds\b/i.test(strip(l)));
  if (line) {
    const body = strip(line).replace(/^use of funds\s*[:–—-]\s*/i, "");
    const slices: { label: string; pct: number }[] = [];
    for (const piece of body.split(/[·•|;,]/)) {
      const m = piece.match(/^\s*(.+?)\s*[:\-–—]?\s*(\d{1,3}(?:\.\d+)?)\s*%/) ?? piece.match(/(\d{1,3}(?:\.\d+)?)\s*%\s*[:\-–—]?\s*(.+)$/);
      if (!m) continue;
      const swapped = /^\d/.test(m[1]);
      const label = clip(swapped ? m[2] : m[1], 44);
      const pct = parseFloat(swapped ? m[1] : m[2]);
      if (label && pct > 0) slices.push({ label: cap(label), pct });
    }
    const sum = slices.reduce((a, s) => a + s.pct, 0);
    if (slices.length >= 2 && sum >= 90 && sum <= 110) {
      const norm = slices.map((s) => ({ label: s.label, pct: Math.round((s.pct / sum) * 1000) / 10 }));
      return { chart: { kind: "funds", slices: withAmounts(norm), total: total ? inr(total) : undefined, caption: "Use of funds as stated in your deck.", illustrative: false }, used: [line] };
    }
  }
  return {
    chart: { kind: "funds", slices: withAmounts(DEFAULT_FUNDS), total: total ? inr(total) : undefined, caption: "Typical seed-stage split for illustration. Replace it with your own plan.", illustrative: true },
    used: line ? [line] : [],
  };
}
