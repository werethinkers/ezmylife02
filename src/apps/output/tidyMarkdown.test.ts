// Run: npm run test:pitchdeck
import assert from "node:assert/strict";
import { tidyMarkdown } from "./tidyMarkdown";

assert.equal(tidyMarkdown("brands likeIFFCO and Coromandel"), "brands like IFFCO and Coromandel");
assert.equal(tidyMarkdown("brands like**IFFCO** pay"), "brands like **IFFCO** pay");
assert.equal(tidyMarkdown("pay **₹150**per test"), "pay **₹150** per test");
assert.equal(tidyMarkdown("**Bold** word and **more** text"), "**Bold** word and **more** text");
assert.equal(tidyMarkdown("**Bold**, then **x**."), "**Bold**, then **x**.");
assert.equal(tidyMarkdown("runs on iOS and macOS, WhatsApp, YouTube"), "runs on iOS and macOS, WhatsApp, YouTube");
assert.equal(tidyMarkdown("see https://example.comABC/likeIFFCO now"), "see https://example.comABC/likeIFFCO now");
assert.equal(tidyMarkdown("```\nlikeIFFCO\n```"), "```\nlikeIFFCO\n```");
assert.equal(tidyMarkdown("- [ ] Add your email"), "- [ ] Add your email");
console.log("tidyMarkdown tests ok");
