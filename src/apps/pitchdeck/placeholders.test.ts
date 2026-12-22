// Run: npm run test:pitchdeck
import assert from "node:assert/strict";
import { buildDeck } from "./deck";
import { cleanValue, fillPlaceholders, findPlaceholders, inputKind } from "./placeholders";
import { SAMPLE_INPUTS, sampleDeckMd } from "./sample";
import { pitchDeckWhatsApp } from "../../../supabase/functions/_shared/pitchDeck";

const md = sampleDeckMd()
  .replace("Contact: founders@khetimitra.example", "Contact: [founder email / phone]")
  .replace("Welcome. In one line", "Welcome, visit [website]. In one line")
  .replace("- Pooja: agronomist, 9 years with KVKs", "- Pooja: agronomist, [500] farmers trained\n- Website: [Website]")
  .replace("Sensor kits 40%", "Sensor kits [40]%")
  .replace("GMV grows 3x a year; net revenue is 40% of it", "GMV grows to [₹37.5 Lakh]; see [the report](https://example.com/r) and ![chart](x.png)\n`[code span]`");

const found = findPlaceholders(md);
const keys = found.map((f) => f.key);
assert.deepEqual(keys.sort(), ["40", "500", "founder email / phone", "website", "₹37.5 lakh"].sort(), "unique blanks; links, images, code and the '- [ ]' checkbox are not blanks");
const web = found.find((f) => f.key === "website")!;
assert.equal(web.count, 2, "[website] and [Website] are one blank");
assert.equal(web.where, "Slide 1 · Title");
assert.match(found.find((f) => f.key === "500")!.context, /Pooja: agronomist, \[500\] farmers trained/);
assert.equal(found.find((f) => f.key === "founder email / phone")!.where, "Slide 12 · The Ask & Contact");
assert.deepEqual(findPlaceholders("## To complete\n- [ ] Add a phone\n- [x] done\n[ ]"), []);

// Fill: every occurrence, spelled either way; blanks left empty stay.
const filled = fillPlaceholders(md, { "founder email / phone": "ankit@khetimitra.in", website: "khetimitra.in", "₹37.5 Lakh": "₹40 lakh", "500": "  620  ", "40": "" });
assert.ok(!filled.includes("[founder email / phone]") && !filled.includes("[website]") && !filled.includes("[Website]") && !filled.includes("[500]") && !filled.includes("[₹37.5 Lakh]"));
assert.ok(filled.includes("Contact: ankit@khetimitra.in"));
assert.ok(filled.includes("visit khetimitra.in."));
assert.ok(filled.includes("620 farmers trained") && filled.includes("Website: khetimitra.in"));
assert.ok(filled.includes("[40]%"), "an empty answer leaves the blank");
assert.ok(filled.includes("[the report](https://example.com/r)") && filled.includes("![chart](x.png)") && filled.includes("`[code span]`"), "links, images and code untouched");
assert.deepEqual(findPlaceholders(filled).map((f) => f.key), ["40"]);
assert.equal(fillPlaceholders(md, {}), md);
assert.equal(cleanValue("a | b\n[c]"), "a / b c");
assert.equal(cleanValue("x".repeat(500)).length, 200);

// It reaches everything the deck shows: slides, charts, notes and the WhatsApp digest.
const slides = buildDeck(filled, SAMPLE_INPUTS);
assert.ok(slides[11].bullets.includes("Contact: ankit@khetimitra.in"));
assert.ok(slides[9].bullets.some((b) => b.includes("620 farmers trained")));
assert.ok(slides[0].notes.includes("visit khetimitra.in"));
const wa = pitchDeckWhatsApp(filled)!;
assert.ok(!wa.includes("[founder email"));
// the funds chart still reads its line after a blank in it is filled
const f2 = buildDeck(fillPlaceholders(md, { "40": "40" }), SAMPLE_INPUTS)[11].chart!;
assert.ok(f2.kind === "funds" && f2.slices[0].pct === 40 && !f2.illustrative);
const before = buildDeck(md, SAMPLE_INPUTS)[11].chart!;
assert.ok(before.kind === "funds" && before.illustrative, "with a blank in the funds line the chart falls back (and says so)");

assert.deepEqual(inputKind("founder email"), { type: "email", inputMode: "email" });
assert.deepEqual(inputKind("website"), { type: "url", inputMode: "url" });
assert.deepEqual(inputKind("phone"), { type: "tel", inputMode: "tel" });
assert.equal(inputKind("founder email / phone").type, "text");
assert.equal(inputKind("500").type, "text");
console.log("placeholder tests ok");

// "Fill N missing details" (retest B001, Dec 22 2026): "[X]" figures are blanks; "- [x]" checkboxes are not.
{
  const deck = [
    "## Slide 9: Go-to-market",
    "- CAC: ₹[X] per acquisition",
    "## Slide 11: Financials",
    "| Year | Revenue | Growth |",
    "|---|---|---|",
    "| FY26 | ₹[X] lakh | [X]% |",
    "## Slide 12: The Ask",
    "- [x] Pilot done",
    "- [ ] Series A",
    "Contact: [founder email / phone]",
  ].join("\n");
  const blanks = findPlaceholders(deck);
  const x = blanks.find((p) => p.key === "x");
  assert.ok(x, "[X] is listed as a blank");
  assert.equal(x!.count, 3);
  assert.equal(x!.where, "Slide 9 · Go-to-market");
  assert.equal(blanks.length, 2, "checkboxes are not blanks");
  const filled = fillPlaceholders(deck, { x: "12" });
  assert.match(filled, /₹12 per acquisition/);
  assert.match(filled, /₹12 lakh \| 12%/);
  assert.match(filled, /- \[x\] Pilot done/, "checkbox kept");
}
console.log("placeholders [X] tests ok");
