// Run: npm run test:pitchdeck
import assert from "node:assert/strict";
import { amountOf, inr } from "./charts";
import { buildDeck, readability } from "./deck";
import { resolveTheme, THEMES, contrast, isHex } from "./themes";

const INPUTS = {
  startup: "KhetiMitra",
  market: "14 crore farm holdings in India; we start with 2 lakh farmers in Malwa (MP).",
  traction: "6,200 tests in 7 months, 38 village operators, ₹9.3 lakh revenue, 22% month-on-month growth.",
  model: "₹150 per test, split 60:40 with the village operator; fertiliser brands pay for lead referrals.",
  ask: "₹2 crore seed for 18 months",
};
const slide = (n: number, name: string, on: string[], extra = "") =>
  `### Slide ${n}: ${name}\n**On the slide:**\n${on.map((l) => `- ${l}`).join("\n")}${extra}\n**Visual:** A chart.\n**Say this:** Notes for ${name}. Second sentence.\n`;
const names = ["Title", "Problem", "Solution", "Product", "Market", "Traction", "Business Model", "Competition", "Go-to-Market", "Team", "Financials", "The Ask & Contact"];
const deckMd = (over: Record<number, string[]> = {}, extra: Record<number, string> = {}) =>
  `# KhetiMitra — Pitch Deck\n\n## Slides 1 to 12\n\n` + names.map((nm, i) => slide(i + 1, nm, over[i + 1] ?? [`Key message for ${nm}`, "A supporting point"], extra[i + 1] ?? "")).join("\n");

// amounts
assert.equal(amountOf("₹9.3 lakh"), 930000);
assert.equal(amountOf("14 crore farm holdings"), 140000000);
assert.equal(inr(200000000 * 0.35 / 10), "₹70 lakh");
assert.equal(inr(150), "₹150");
assert.equal(inr(1234567), "₹12.35 lakh");

// 1. Charts from the Step 2 answers alone (deck lines carry no chart data).
let deck = buildDeck(deckMd(), INPUTS);
assert.equal(deck.length, 12);
const market = deck[4].chart;
assert.ok(market && market.kind === "market");
assert.equal(market.rings[0].label, "TAM");
assert.equal(market.rings[0].value, "14 crore");
assert.equal(market.rings[1].value, "2 lakh");
const traction = deck[5].chart;
assert.ok(traction && traction.kind === "traction");
assert.equal(traction.points.length, 7);
assert.equal(traction.unit, "tests");
const total = traction.points.reduce((a, p) => a + p.value, 0);
assert.ok(Math.abs(total - 6200) <= 7, `sum ${total}`);
assert.ok(traction.points[6].value > traction.points[0].value * 3);
const unit = deck[6].chart;
assert.ok(unit && unit.kind === "unit");
assert.equal(unit.total, "₹150");
assert.equal(unit.segments[0].display, "₹90");
assert.equal(unit.segments[1].label, "Net revenue");
assert.equal(unit.segments[1].display, "₹60");
const funds = deck[11].chart;
assert.ok(funds && funds.kind === "funds" && funds.illustrative);
assert.equal(funds.slices.reduce((a, s) => a + s.pct, 0), 100);
assert.equal(funds.slices[0].amount, "₹70 lakh");
assert.equal(funds.total, "₹2 crore");
assert.equal(deck[0].chart, undefined);

// 2. Charts from figures the deck states win, and their lines are not repeated as text.
deck = buildDeck(
  deckMd({
    5: ["A ₹4,000 crore market", "TAM: ₹4,000 crore soil-testing market", "SAM: ₹600 crore in Malwa", "SOM: ₹40 crore in 3 years"],
    7: ["Per test, the company keeps 40%", "Unit economics: Price ₹150 per test → Partner share ₹90 (60%) · Net revenue ₹60 (40%)"],
    12: ["Raising ₹2 crore", "Use of funds: Product 40% · Sales 35% · Team 25%", "Contact: a@b.in"],
  }),
  INPUTS,
);
const m2 = deck[4].chart!;
assert.ok(m2.kind === "market" && m2.rings.length === 3 && m2.rings[2].label === "SOM" && m2.rings[0].value === "₹4,000 crore");
assert.deepEqual(deck[4].bullets, []);
assert.equal(deck[4].headline, "A ₹4,000 crore market");
const u2 = deck[6].chart!;
assert.ok(u2.kind === "unit" && u2.segments.length === 2 && Math.abs(u2.segments[0].share - 0.6) < 1e-9);
assert.ok(!deck[6].bullets.some((b) => /unit economics/i.test(b)));
const f2 = deck[11].chart!;
assert.ok(f2.kind === "funds" && !f2.illustrative && f2.slices.length === 3 && f2.slices[0].amount === "₹80 lakh");
assert.deepEqual(deck[11].bullets, ["Contact: a@b.in"]);

// 3. No numbers, no chart (nothing invented).
const bare = buildDeck(deckMd(), { startup: "X", market: "Farmers", traction: "Some pilots", model: "Subscriptions" });
assert.equal(bare[4].chart, undefined);
assert.equal(bare[5].chart, undefined);
assert.equal(bare[6].chart, undefined);
assert.ok(bare[11].chart && bare[11].chart.kind === "funds"); // the ask slide always shows a labelled default split

// 4. Notes, visual and tables come through.
deck = buildDeck(deckMd({}, { 11: "\n| Year | GMV | Net revenue |\n|---|---|---|\n| 1 | ₹9 lakh | ₹3.6 lakh |\n| 2 | ₹20 lakh | ₹8 lakh |" }), INPUTS);
assert.deepEqual(deck[10].table, { head: ["Year", "GMV", "Net revenue"], rows: [["1", "₹9 lakh", "₹3.6 lakh"], ["2", "₹20 lakh", "₹8 lakh"]] });
assert.equal(deck[1].notes, "Notes for Problem. Second sentence.");
assert.equal(deck[1].visual, "A chart.");

// 5. Readability thresholds.
assert.equal(readability(45).level, "green");
assert.equal(readability(46).level, "amber");
assert.equal(readability(70).level, "amber");
assert.equal(readability(71).level, "red");
assert.equal(readability(0).label, "Scannable");

// 6. Themes: five, readable, and a brand colour replaces the accent everywhere.
assert.equal(THEMES.length, 5);
for (const t of THEMES) {
  assert.ok(contrast(t.bg, t.text) >= 7, `${t.id} text contrast`);
  assert.ok(contrast(t.bg, t.muted) >= 4.5, `${t.id} muted contrast ${contrast(t.bg, t.muted).toFixed(2)}`);
  assert.ok(isHex(t.accent) && isHex(t.accent2) && isHex(t.bg));
}
const custom = resolveTheme({ themeId: "clean-minimal", primary: "#ff6600", logo: "data:image/png;base64,AAAA" });
assert.equal(custom.accent, "#FF6600");
assert.equal(custom.chart[0], "#FF6600");
assert.equal(custom.logo, "data:image/png;base64,AAAA");
assert.ok(custom.customAccent);
assert.equal(resolveTheme({ themeId: "executive-navy", primary: "nope" }).accent, THEMES[4].accent);
assert.equal(resolveTheme(undefined).id, "dark-tech");
console.log("pitchdeck model tests ok");
