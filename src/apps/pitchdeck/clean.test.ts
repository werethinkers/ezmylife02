// Run: npm run test:pitchdeck
import assert from "node:assert/strict";
import { cleanDeckText, cleanLine, notesToPlain, parseNoteBlocks, parsePitchSlides, pitchDeckWhatsApp, slideParts } from "../../../supabase/functions/_shared/pitchDeck";
import { handlePitchShare } from "../../../supabase/functions/_shared/pitchShare";
import { buildDeck } from "./deck";
import { MemoryStore } from "./memoryStore";
import { findPlaceholders, fillPlaceholders } from "./placeholders";
import { SAMPLE_INPUTS, sampleDeckMd } from "./sample";
import { buildSnapshot } from "./shareSnapshot";
import { resolveTheme } from "./themes";

// "Key message:" in every spelling the model uses
for (const [raw, want] of [
  ["- Key message: Soil testing at the farm gate in 10 minutes.", "- Soil testing at the farm gate in 10 minutes."],
  ["- **Key message:** Soil testing", "- Soil testing"],
  ["- **Key message**: Soil testing", "- Soil testing"],
  ["* KEY MESSAGE - Soil testing", "* Soil testing"],
  ["Key message – Soil testing", "Soil testing"],
  ["- A key message of the deck is clarity", "- A key message of the deck is clarity"],
  ["- Our key message: farmers first", "- Our key message: farmers first"],
] as const) assert.equal(cleanDeckText(raw), want, raw);
assert.equal(cleanLine("Key message: Hello"), "Hello");
assert.equal(cleanDeckText(cleanDeckText("- Key message: x")), "- x", "idempotent");

// "[placeholder: …]"
assert.equal(cleanDeckText("Contact: [placeholder: founder email / phone]"), "Contact: [founder email / phone]");
assert.equal(cleanDeckText("Raise [Placeholder - ₹X lakh] and [placeholder: number]"), "Raise [₹X lakh] and [number]");
assert.equal(cleanDeckText("[placeholders are fun]"), "[placeholders are fun]", "only the labelled prefix is removed");

// An OLD saved deck (as the model wrote it) comes out clean from every reader.
const old = sampleDeckMd()
  .replace("- KhetiMitra\n- Soil testing at the farm gate in 10 minutes", "- Key message: KhetiMitra\n- Soil testing at the farm gate in 10 minutes")
  .replace("- Farmers wait 3–6 weeks for soil test results", "- Key message: Farmers wait 3–6 weeks for soil test results")
  .replace("Contact: founders@khetimitra.example", "Contact: [placeholder: founder email / phone]")
  .replace("- 38 village operators", "- [placeholder: number] village operators");
const slides = buildDeck(old, SAMPLE_INPUTS);
assert.equal(slides[0].headline, "KhetiMitra");
assert.equal(slides[1].headline, "Farmers wait 3–6 weeks for soil test results");
assert.ok(slides[11].bullets.includes("Contact: [founder email / phone]"));
assert.ok(slides[5].bullets.includes("[number] village operators"));
assert.ok(!JSON.stringify(slides).match(/key message|placeholder:/i));
assert.ok(!pitchDeckWhatsApp(old)!.match(/key message|placeholder/i));
const blanks = findPlaceholders(old);
assert.deepEqual(blanks.map((b) => b.key).sort(), ["founder email / phone", "number"]);
assert.equal(blanks.find((b) => b.key === "number")!.token, "number");
assert.ok(!blanks.some((b) => /placeholder/i.test(b.context + b.token)), "labels and context never show the prefix");
const filled = fillPlaceholders(old, { "founder email / phone": "a@b.in", number: "45" });
assert.ok(filled.includes("Contact: a@b.in") && filled.includes("45 village operators") && !/placeholder|key message/i.test(filled));

// Slide 11 speaker note with a raw pipe table
const tableNote = `### Slide 11: Financials\n**On the slide:**\n- GMV grows 3x\n**Visual:** A table of the plan.\n\n| Metric | Year 1 (Estimate) | Year 2 |\n| :--- | :--- | :--- |\n| GMV | ₹9 lakh | ₹27 lakh |\n| Net revenue | ₹3.6 lakh | ₹10.8 lakh |\n\n**Say this:** Net revenue is 40% of GMV.\n\n| Year | Margin |\n|---|---|\n| 1 | 58% |\n`;
const part = slideParts(parsePitchSlides(tableNote)[0]);
assert.equal(part.visual.split("\n")[0], "A table of the plan.");
assert.ok(part.visual.includes("| GMV | ₹9 lakh | ₹27 lakh |"));
const blocks = parseNoteBlocks(part.visual);
assert.deepEqual(blocks[0], { t: "p", text: "A table of the plan." });
assert.deepEqual(blocks[1], { t: "table", head: ["Metric", "Year 1 (Estimate)", "Year 2"], rows: [["GMV", "₹9 lakh", "₹27 lakh"], ["Net revenue", "₹3.6 lakh", "₹10.8 lakh"]] }, "separator row dropped, no raw pipes");
assert.ok(notesToPlain(part.visual).split("\n").every((l) => !l.includes("|") && !l.includes(":---")));
assert.equal(notesToPlain(part.visual).split("\n")[2], "GMV · ₹9 lakh · ₹27 lakh");
const noteBlocks = parseNoteBlocks(part.notes);
assert.equal(noteBlocks[0].t, "p");
assert.equal(noteBlocks[1].t, "table", "a table inside Say this is handled too");
assert.equal(parseNoteBlocks("plain sentence. another.").length, 1);
assert.equal(parseNoteBlocks("").length, 0);
// the on-slide table still works, and a prose-only slide is unchanged
assert.equal(buildDeck(sampleDeckMd(), SAMPLE_INPUTS)[10].table!.rows.length, 3);
assert.equal(slideParts(parsePitchSlides(sampleDeckMd())[1]).visual, "A simple chart for Problem.");

// A link shared BEFORE this fix is repaired when it is opened.
const store = new MemoryStore();
const deps = { store, userId: async () => "u", secret: "s", now: Date.now };
const call = async (body: unknown) => JSON.parse(await (await handlePitchShare(new Request("https://x.test/f", { method: "POST", body: JSON.stringify(body) }), deps)).text());
const snap = buildSnapshot(slides, resolveTheme(undefined), "KhetiMitra", true);
const saved = await call({ action: "save", deckRef: "d", snapshot: snap, includeNotes: true });
store.rows[0].snapshot = { ...snap, slides: snap.slides.map((s) => (s.n === 2 ? { ...s, headline: "Key message: Farmers wait", bullets: ["[placeholder: number] farmers"], notes: "Say [placeholder: x]" } : s)) };
const open = await call({ action: "get", shareId: saved.share.shareId });
const s2 = open.snapshot.slides.find((s: { n: number }) => s.n === 2);
assert.equal(s2.headline, "Farmers wait");
assert.deepEqual(s2.bullets, ["[number] farmers"]);
assert.equal(s2.notes, "Say [x]");
console.log("clean tests ok");
