import type { Field } from "../types";
import type { Handoff } from "../lib/handoff";
import { amountOf } from "./charts";
import type { DeckChart } from "./charts";
import type { DeckInputs, DeckSlide } from "./deck";

/*
 * "Use in…" for the Pitch Deck Builder: what each companion app gets from a finished deck (and the one thing the
 * Market Sizing Lab sends back). The handoff itself (router state with a sessionStorage copy) is the shared one in
 * ../lib/handoff.ts; this only decides what goes into each destination's own form.
 */

export const PITCH_DECK_ID = "pitch-deck-builder";

/** Everything Step 1 and Step 2 asked for. */
export type DeckAnswers = DeckInputs;

/** The structured deck that rides with the handoff: slide by slide, plus what the founder typed in. */
export interface DeckHandoff {
  v: 1;
  inputs: DeckAnswers;
  /** `facts`: what the slide's chart says, as plain lines ("TAM: 14 crore farm holdings"). */
  slides: { n: number; kicker: string; headline: string; bullets: string[]; facts?: string[]; notes?: string }[];
}

/** A chart's numbers as plain lines, so a destination app reads what the slide shows. */
export function chartFacts(c: DeckChart | undefined): string[] {
  if (!c) return [];
  switch (c.kind) {
    case "market":
      return c.rings.map((r) => `${r.label}: ${[r.value, r.note].filter(Boolean).join(" ")}`);
    case "traction":
      return [`Monthly ${c.unit}: ${c.points.map((p) => p.value).join(", ")}`];
    case "unit":
      return [`Unit economics: ${c.total} → ${c.segments.map((s) => `${s.label} ${s.display} (${Math.round(s.share * 100)}%)`).join(" · ")}`];
    case "funds":
      return [`Use of funds${c.illustrative ? " (illustrative)" : ""}: ${c.slices.map((s) => `${s.label} ${Math.round(s.pct)}%`).join(" · ")}`];
  }
}

export function buildDeckHandoff(slides: DeckSlide[], inputs: DeckAnswers): DeckHandoff {
  return {
    v: 1,
    inputs,
    slides: slides.map((s) => {
      const facts = chartFacts(s.chart);
      return { n: s.n, kicker: s.kicker, headline: s.headline, bullets: s.bullets, ...(facts.length ? { facts } : {}), ...(s.notes ? { notes: s.notes } : {}) };
    }),
  };
}

const MAX = 5800; // the form fields take 6,000 characters
const clip = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).replace(/\s+\S*$/, "")}…`);
const one = (s?: string) => (s ?? "").replace(/\s+/g, " ").trim();

/** The deck slide by slide, as plain numbered lines. */
export function deckDigest(d: DeckHandoff, perSlide = 220): string {
  return d.slides
    .map((s) => `${s.n}. ${s.kicker}: ${clip([s.headline, ...s.bullets, ...(s.facts ?? [])].map(one).filter(Boolean).join(" · "), perSlide)}`)
    .join("\n");
}

/** The founder's own answers as labelled lines. */
function answersBlock(a: DeckAnswers, which: (keyof DeckAnswers)[]): string {
  const label: Record<string, string> = { oneLiner: "What we do", problem: "Problem", solution: "Solution", market: "Market", traction: "Traction", model: "How we make money", competition: "Competition", team: "Team", ask: "The ask", audience: "Pitching to" };
  return which
    .map((k) => (one(a[k]) ? `${label[k]}: ${one(a[k])}` : ""))
    .filter(Boolean)
    .join("\n");
}

/** Investor Q&A's select. */
const INVESTOR: Record<string, string> = { "Angel investors": "Angel investor", "Seed / Series A VCs": "Seed VC" };

/** A place named in the market answer ("we start with 2 lakh farmers in Malwa"), else the country if it names one. */
function geography(market: string): string {
  const start = market.match(/\b(?:start(?:ing)?|begin(?:ning)?|launch(?:ing)?)\b[^.;]*?\bin\s+([A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+)?)/);
  if (start) return start[1];
  const any = market.match(/\bin\s+([A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+)?)/);
  return any ? any[1] : /\bindia\b/i.test(market) ? "India" : "";
}

/** TAM / SAM / SOM lines out of a Market Sizing Lab result (a table row or a line), as "TAM: …; SAM: …; SOM: …". */
export function marketNumbersFromText(text: string): string {
  const out: string[] = [];
  for (const key of ["TAM", "SAM", "SOM"]) {
    const re = new RegExp(`(?:^|\\n)[^\\n]*\\b${key}\\b[^\\n]*`, "i");
    const line = text.match(re)?.[0]?.trim();
    if (!line) continue;
    // "| TAM | ₹4,000 crore | … |" → the cells after the label; "TAM: ₹4,000 crore …" → what follows the colon.
    const cells = line.includes("|") ? line.split("|").map((c) => c.replace(/\*\*/g, "").trim()).filter(Boolean) : [];
    const value = cells.length > 1 ? cells.slice(cells.findIndex((c) => new RegExp(`^${key}\\b`, "i").test(c)) + 1).find((c) => /\d/.test(c)) : line.replace(/\*\*/g, "").replace(new RegExp(`^.*?\\b${key}\\b[^:–—-]*[:–—-]\\s*`, "i"), "");
    if (value && /\d/.test(value)) out.push(`${key}: ${clip(one(value), 90)}`);
  }
  return out.join("; ");
}

export interface DeckPrefill {
  values: Record<string, string>;
  text?: string;
  stillNeeded?: string;
}

/** Keeps only keys the destination has, and only valid options for a select. */
function fit(fields: Field[], raw: Record<string, string | undefined>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of fields) {
    const v = raw[f.key]?.trim();
    if (!v || f.type === "rows") continue;
    if (f.type === "select" && f.options && !f.options.includes(v)) continue;
    out[f.key] = v.slice(0, 6000);
  }
  return out;
}

/** What `toolId` fills in from a deck sent by the Pitch Deck Builder; null when this destination has no mapping. */
export function deckPrefill(h: Handoff, toolId: string, fields: Field[]): DeckPrefill | null {
  const d = h.deck as DeckHandoff | undefined;
  if (!d) return null;
  const a = d.inputs;
  const price = a.model ? amountOf(a.model.match(/(?:₹|rs\.?)\s*[\d,]+(?:\.\d+)?\s*(?:crore|cr|lakh|lac|k)?/i)?.[0] ?? "") : null;
  const ask = a.ask ? amountOf(a.ask) : null;
  const tamLines = (d.slides.find((s) => s.n === 5)?.facts ?? []).filter((b) => /^(TAM|SAM|SOM)\b/i.test(b));

  switch (toolId) {
    case "investor-q-a-rehearsal": {
      const pitch = answersBlock(a, ["oneLiner", "problem", "solution", "market", "traction", "model", "competition", "team", "ask"]);
      const summary = clip(`${pitch}\n\nMy deck, slide by slide:\n${deckDigest(d, 200)}`, MAX);
      return { values: fit(fields, { startup: a.startup, summary, investor: INVESTOR[a.audience ?? ""] }) };
    }
    case "business-plan-studio":
      return {
        values: fit(fields, {
          business: a.startup,
          idea: [one(a.oneLiner), one(a.problem) && `Problem: ${one(a.problem)}`, one(a.solution) && `Solution: ${one(a.solution)}`].filter(Boolean).join("\n"),
          purpose: "Investors",
          customers: a.market,
          competitors: a.competition,
          investment: ask ? String(ask) : undefined,
          price: price ? String(price) : undefined,
          team: a.team,
        }),
        stillNeeded: "your city, your own funds, sales per month, monthly costs and margin",
      };
    case "market-sizing-lab": {
      const known = [answersBlock(a, ["market", "traction"]), tamLines.length ? `From my deck: ${tamLines.join("; ")}` : ""].filter(Boolean).join("\n");
      return {
        values: fit(fields, {
          product: [one(a.oneLiner), one(a.solution)].filter(Boolean).join(". "),
          geography: geography(a.market ?? ""),
          price: price ? String(price) : undefined,
          buyers: clip(one(a.market), 240),
          known,
          purpose: "Investor deck",
        }),
      };
    }
    case "startup-analyser":
      return {
        values: { companyName: a.startup ?? "" },
        text: clip([`Pitch summary for ${a.startup ?? "the startup"}`, answersBlock(a, ["oneLiner", "problem", "solution", "market", "traction", "model", "competition", "team", "ask"]), "", "Deck, slide by slide:", deckDigest(d, 240)].join("\n"), 18_000),
        stillNeeded: "the company website",
      };
    default:
      return null;
  }
}

/** Market Sizing Lab → Pitch Deck Builder: its TAM / SAM / SOM become the deck's "Market and customers" answer. */
export function sizingPrefill(h: Handoff): DeckPrefill | null {
  const nums = marketNumbersFromText(h.text);
  return nums ? { values: { market: nums }, stillNeeded: "your startup's name and the other details" } : null;
}
