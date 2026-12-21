// Run: npm run test:pitchdeck   (set PPTX_OUT=<path> to also keep the generated file)
import assert from "node:assert/strict";
import fs from "node:fs";
import JSZip from "jszip";
import { buildDeck } from "./deck";
import { buildPptx } from "./pptx";
import { SAMPLE_INPUTS, sampleDeckMd } from "./sample";
import { resolveTheme, THEMES } from "./themes";

// A 2 x 2 PNG logo.
const LOGO = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEUlEQVR4nGP8z8Dwn4EIwDiqEAAAbNMD/XVqjwAAAABJRU5ErkJggg==";

const slides = buildDeck(sampleDeckMd(), SAMPLE_INPUTS);
assert.equal(slides.length, 12);

for (const t of THEMES) {
  const theme = resolveTheme({ themeId: t.id, primary: t.id === "clean-minimal" ? "#E11D48" : undefined, logo: LOGO });
  const bytes = await buildPptx(slides, theme, { name: "KhetiMitra" });
  const zip = await JSZip.loadAsync(bytes);
  const names = Object.keys(zip.files);
  const count = (re: RegExp) => names.filter((n) => re.test(n)).length;

  assert.equal(count(/^ppt\/slides\/slide\d+\.xml$/), 12, `${t.id}: 12 slides`);
  // Speaker notes live in the native Notes pane, one per slide that has notes (all 12 do).
  assert.equal(count(/^ppt\/notesSlides\/notesSlide\d+\.xml$/), 12, `${t.id}: 12 notes slides`);
  // Native charts: traction (bar) and use of funds (doughnut).
  assert.equal(count(/^ppt\/charts\/chart\d+\.xml$/), 2, `${t.id}: 2 native charts`);
  assert.ok(count(/^ppt\/embeddings\/.*\.xlsx$/) >= 2, `${t.id}: chart data workbooks (editable charts)`);
  const pres = await zip.file("ppt/presentation.xml")!.async("string");
  assert.match(pres, /<p:sldSz cx="12192000" cy="6858000"/, `${t.id}: 16:9`);

  const xml = async (n: number) => zip.file(`ppt/slides/slide${n}.xml`)!.async("string");
  const notes = async (n: number) => zip.file(`ppt/notesSlides/notesSlide${n}.xml`)!.async("string");
  const s1 = await xml(1);
  assert.match(s1, /KhetiMitra/);
  assert.match(s1, /type="title"/, "title placeholder");
  assert.match(s1, /<p:pic>/, "logo on the title slide");
  const s5 = await xml(5);
  assert.equal((s5.match(/prst="ellipse"/g) ?? []).length >= 3, true, "market rings are native ellipses");
  assert.match(s5, />TAM</);
  const s6 = await xml(6);
  assert.match(s6, /<p:graphicFrame>/, "traction chart frame");
  const s7 = await xml(7);
  assert.match(s7, /Partner share/);
  assert.match(s7, /₹90/);
  const s11 = await xml(11);
  assert.match(s11, /<a:tbl>/, "financials table is native");
  assert.match(s11, /Net revenue/);
  const s12 = await xml(12);
  assert.match(s12, /<p:graphicFrame>/, "use-of-funds doughnut frame");
  assert.match(s12, /Contact: founders@khetimitra.example/);
  assert.match(await notes(7), /operator keeps sixty percent/);
  assert.match(await notes(1), /ten minutes/);
  // Every slide is editable text, not a picture of text: only the logo is an image.
  for (let n = 1; n <= 12; n++) assert.ok(/<a:t>/.test(await xml(n)), `slide ${n} has text`);
  if (process.env.PPTX_OUT && t.id === "dark-tech") fs.writeFileSync(process.env.PPTX_OUT, Buffer.from(bytes));
}
console.log("pptx tests ok");
