// Run: npm run test:pitchdeck
import assert from "node:assert/strict";
import { prefillFrom } from "../lib/handoffPrefill";
import type { Handoff } from "../lib/handoff";
import type { Field } from "../types";
import { buildDeck } from "./deck";
import { buildDeckHandoff, deckDigest, marketNumbersFromText } from "./handoffMap";
import { SAMPLE_INPUTS, sampleDeckMd } from "./sample";

const ANSWERS = { ...SAMPLE_INPUTS, problem: "Farmers wait 3–6 weeks for soil test results.", solution: "A ₹40,000 sensor kit run by village entrepreneurs.", competition: "Government soil health cards (slow), lab startups (₹500+).", team: "Ankit (IIT Kharagpur), Pooja (agronomist)", audience: "Seed / Series A VCs" };
const slides = buildDeck(sampleDeckMd(), ANSWERS);
const deck = buildDeckHandoff(slides, ANSWERS);
const h = (to: string): Handoff => ({ from: "pitch-deck-builder", fromName: "Pitch Deck Builder", to, text: sampleDeckMd(), at: Date.now(), deck });
const f = (key: string, type = "text", options?: string[]): Field => ({ key, label: key, type, options } as unknown as Field);

// Investor Q&A Rehearsal: the real field keys and options.
const qa = prefillFrom(h("investor-q-a-rehearsal"), "investor-q-a-rehearsal", [f("startup"), f("summary", "textarea"), f("investor", "select", ["Angel investor", "Seed VC", "Series A VC", "Shark Tank style panel", "Bank or NBFC lender"]), f("toughness", "select", ["Friendly", "Realistic", "Very tough"])]);
assert.equal(qa.values.startup, "KhetiMitra");
assert.equal(qa.values.investor, "Seed VC");
assert.equal(qa.values.toughness, undefined, "toughness left at its own default");
assert.ok(qa.values.summary.includes("Traction: 6,200 tests in 7 months"));
assert.ok(qa.values.summary.includes("My deck, slide by slide:") && qa.values.summary.includes("9. Go-to-Market:") && qa.values.summary.includes("12. The Ask & Contact:"), "all 12 slides");
assert.ok(qa.values.summary.length <= 6000);
// unknown audience -> no investor guess
assert.equal(prefillFrom({ ...h("investor-q-a-rehearsal"), deck: { ...deck, inputs: { ...ANSWERS, audience: "Corporate partner" } } }, "investor-q-a-rehearsal", [f("investor", "select", ["Angel investor"])]).values.investor, undefined);

// Business Plan Studio: overview, market, model and the ask as numbers.
const bp = prefillFrom(h("business-plan-studio"), "business-plan-studio", [f("business"), f("city"), f("idea", "textarea"), f("purpose", "select", ["Bank loan / MUDRA", "Investors", "Government scheme", "Our own planning"]), f("customers", "textarea"), f("competitors", "textarea"), f("investment", "money"), f("price", "money"), f("team", "textarea"), f("margin", "number")]);
assert.equal(bp.values.business, "KhetiMitra");
assert.ok(bp.values.idea.includes("Soil testing at the farm gate") && bp.values.idea.includes("Problem: Farmers wait"));
assert.equal(bp.values.purpose, "Investors");
assert.equal(bp.values.customers, ANSWERS.market);
assert.equal(bp.values.investment, "20000000", "₹2 crore as rupees");
assert.equal(bp.values.price, "150");
assert.equal(bp.values.city, undefined);
assert.equal(bp.values.margin, undefined, "nothing invented");
assert.match(bp.stillNeeded!, /city/);

// Market Sizing Lab.
const ms = prefillFrom(h("market-sizing-lab"), "market-sizing-lab", [f("product", "textarea"), f("geography"), f("price", "money"), f("buyers"), f("known", "textarea"), f("purpose", "select", ["Investor deck", "Bank loan"])]);
assert.ok(ms.values.product.includes("Soil testing at the farm gate in 10 minutes"));
assert.equal(ms.values.geography, "Malwa");
assert.equal(ms.values.price, "150");
assert.equal(ms.values.purpose, "Investor deck");
assert.ok(ms.values.known.includes("From my deck: TAM: 14 crore farm holdings in India; SAM: 2 lakh farmers in Malwa; SOM: 20,000 farmers in 18 months"), ms.values.known);
assert.ok(ms.values.known.includes("Traction: 6,200 tests"));

// Startup Analyser.
const sa = prefillFrom(h("startup-analyser"), "startup-analyser", []);
assert.equal(sa.values.companyName, "KhetiMitra");
assert.ok(sa.text!.includes("Traction: 6,200 tests") && sa.text!.includes("Competition: Government soil health cards") && sa.text!.includes("1. Title:"));

// A destination with no mapping falls back to the shared behaviour.
assert.deepEqual(prefillFrom(h("somewhere-else"), "somewhere-else", [f("x")]).values, {});

// Back from the Market Sizing Lab: its numbers become the deck's "Market" answer.
const table = "## Market size\n\n| Layer | Size | How |\n|---|---|---|\n| **TAM** | ₹4,000 crore | all farm holdings × spend |\n| **SAM** | ₹600 crore | Malwa |\n| **SOM** | ₹40 crore | 3 years |\n";
assert.equal(marketNumbersFromText(table), "TAM: ₹4,000 crore; SAM: ₹600 crore; SOM: ₹40 crore");
assert.equal(marketNumbersFromText("TAM: ₹12,000 crore soil market\nSAM — ₹900 crore\nnothing here"), "TAM: ₹12,000 crore soil market; SAM: ₹900 crore");
assert.equal(marketNumbersFromText("no numbers"), "");
const back = prefillFrom({ from: "market-sizing-lab", fromName: "Market Sizing Lab", to: "pitch-deck-builder", text: table, at: Date.now() }, "pitch-deck-builder", [f("startup"), f("market", "textarea")]);
assert.deepEqual(back.values, { market: "TAM: ₹4,000 crore; SAM: ₹600 crore; SOM: ₹40 crore" });
// ...and that answer draws the market rings
const ring = buildDeck(sampleDeckMd().replace(/- TAM:.*\n- SAM:.*\n- SOM:.*\n/, ""), { ...ANSWERS, market: back.values.market })[4].chart!;
assert.ok(ring.kind === "market" && ring.rings.length >= 2);

assert.ok(deckDigest(deck).split("\n").length === 12);
console.log("handoff tests ok");
