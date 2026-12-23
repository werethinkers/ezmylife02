// Run: npm run test:pitchdeck
import assert from "node:assert/strict";
import "../output/tidyMarkdown.test";
import "../pitchdeck/deck.test";
import "../pitchdeck/clean.test";
import "../pitchdeck/handoffMap.test";
import "../pitchdeck/placeholders.test";
import "../pitchdeck/share.test";
import "../pitchdeck/pptx.test";
import "../pitchdeck/charts.test";
import { PITCH_SLIDES, clipWords, parseInvestorQA, parsePitchSlides, pitchDeckProblems, pitchDeckWhatsApp } from "../../../supabase/functions/_shared/pitchDeck";

const slideNames = PITCH_SLIDES;
const sample = (skip: number[] = [], opts: { renameNine?: string } = {}) => {
  const slides = slideNames
    .map((name, i) => ({ n: i + 1, name }))
    .filter((s) => !skip.includes(s.n))
    .map(({ n, name }) => {
      const title = n === 9 && opts.renameNine ? opts.renameNine : name;
      const on =
        n === 1 ? "KhetiMitra\nSoil testing at the farm gate in 10 minutes"
        : n === 6 ? "6,200 tests in 7 months\n38 village operators\n₹9.3 lakh GMV (₹3.72 lakh net revenue)\n22% month-on-month growth"
        : n === 12 ? "Raising ₹2 crore seed for 18 months\nContact: [founder email / phone]"
        : `Key message for ${name} that is reasonably descriptive and long enough to be clipped somewhere sensible later on`;
      return `### Slide ${n}: ${title}\n**On the slide:**\n${on.split("\n").map((l) => `- ${l}`).join("\n")}\n**Visual:** A 4-step horizontal process diagram with icons.\n**Say this:** Speaker notes for ${name}.`;
    })
    .join("\n\n");
  const qa = Array.from({ length: 10 }, (_, i) => `**Q${i + 1}. Why will question ${i + 1} matter to an investor?**\nA: Because answer ${i + 1} explains the numbers in plain words and shows we have thought it through carefully.`).join("\n\n");
  return `# KhetiMitra — Pitch Deck\n\n## Deck overview\n1. Title\n\n## Slides 1 to 12\n\n${slides}\n\n## Likely investor questions\n\n${qa}\n\n## Design tips\n- Keep it light.\n`;
};

// 1. A complete deck passes.
assert.deepEqual(pitchDeckProblems(sample()), []);
assert.equal(parsePitchSlides(sample()).length, 12);
assert.equal(parseInvestorQA(sample()).length, 10);
// the last slide must not swallow the investor questions
assert.ok(!parsePitchSlides(sample())[11].body.includes("Why will question"));

// 2. The old failure: Go-to-Market dropped, Contact becomes slide 12 -> flagged.
const old = sample([9]);
assert.ok(pitchDeckProblems(old).some((p) => /Slide 9/.test(p)));
assert.ok(pitchDeckProblems(sample([], { renameNine: "Marketing" })).some((p) => /Go-to-Market/.test(p)));
assert.ok(pitchDeckProblems(sample([12])).some((p) => /Slide 12/.test(p)));
assert.ok(pitchDeckProblems(sample() + "\n### Slide 13: Contact\nx").some((p) => /exactly 12/.test(p)));
assert.ok(pitchDeckProblems(sample().replace("Contact: [founder email / phone]", "Thank you")).some((p) => /Contact/.test(p)));
assert.ok(pitchDeckProblems(sample().replace(/\*\*Q10\.[\s\S]*?(?=\n\n## Design)/, "")).some((p) => /10/.test(p)));

// 3. WhatsApp digest: nothing cut mid-word, all 12 slides, key numbers, Q&A, within the size limit.
const wa = pitchDeckWhatsApp(sample())!;
assert.ok(wa.length <= 3500, `length ${wa.length}`);
for (let n = 1; n <= 12; n++) assert.ok(new RegExp(`^${n}\\. \\*`, "m").test(wa), `slide ${n} in digest`);
assert.ok(wa.includes("*Go-to-Market*"));
assert.ok(wa.includes("₹9.3 lakh GMV"));
assert.ok(wa.includes("*Ask:* Raising ₹2 crore seed"));
assert.ok(wa.includes("Q1."));
assert.ok(!/horizontal pr\b/.test(wa));
// a clipped line ("…") ends on a whole word of the deck, never half of one
const deck = sample();
for (const line of wa.split("\n").filter((l) => l.endsWith("…"))) {
  const last = line.slice(0, -1).trim().split(/\s+/).pop()!.replace(/[^\p{L}\p{N}₹]+$/u, "");
  assert.ok(new RegExp(`(^|[^\\p{L}\\p{N}])${last.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^\\p{L}\\p{N}]|$)`, "u").test(deck), `half word? "${line}"`);
}
console.log(wa);

// 4. clipWords never splits a word.
const sentence = "Farmers wait 3–6 weeks for soil test results from government labs";
for (let max = 12; max < sentence.length; max++) {
  const c = clipWords(sentence, max);
  const body = c.replace(/…$/, "");
  assert.ok(sentence.startsWith(body) && (sentence[body.length] === undefined || /\s/.test(sentence[body.length]) || body.length === 0 || /\s/.test(sentence[body.length - 1] ?? "")), `${max}: "${c}"`);
  assert.ok(c.length <= max, `${max}: "${c}" is ${c.length}`);
}
assert.equal(pitchDeckWhatsApp("just some text"), null);
// F001 (Dec 23): figure blanks on a slide are a problem; the contact blank on Slide 12 is not.
const blankFin = sample().replace("### Slide 11: Financials\n**On the slide:**\n- ", "### Slide 11: Financials\n**On the slide:**\n- Year 1 net revenue [X], Year 2 [Y], Year 3 [₹Z lakh]\n- ");
assert.ok(pitchDeckProblems(blankFin).some((p) => /Slide 11 \(Financials\) has blanks where figures belong \(\[X\], \[Y\], \[₹Z lakh\]\)/.test(p)), pitchDeckProblems(blankFin).join("; "));
assert.ok(!pitchDeckProblems(sample()).some((p) => /blanks/.test(p)));
assert.ok(!pitchDeckProblems(sample().replace("Speaker notes for Team.", "See [website] for more.")).some((p) => /blanks/.test(p)));
console.log("pitchDeck tests ok");
