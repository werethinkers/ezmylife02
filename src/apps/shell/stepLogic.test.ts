// The rules of step-by-step forms. Run: npm run test:steps
import assert from "node:assert/strict";
import { anyFilled, fieldsSummary, isDone, placeFor, summaryLine, type StepStatus } from "./stepLogic";
import type { Field } from "../types";

const step = (ok: boolean, filled = false, settled?: boolean): StepStatus => ({ id: "x", ok, filled, settled });
let n = 0;
const test = (name: string, run: () => void) => {
  run();
  n++;
  console.log(`ok ${name}`);
};

test("a blank form is left alone", () => {
  assert.equal(placeFor([step(false), step(true), step(true)]), null);
  assert.equal(placeFor([]), null);
});
test("everything needed is there: all steps unlocked, the last one open", () => {
  assert.deepEqual(placeFor([step(true, true), step(true), step(true)]), { open: 2, reached: 2 });
});
test("half filled: the first step that needs something is open", () => {
  assert.deepEqual(placeFor([step(true, true), step(false), step(true)]), { open: 1, reached: 1 });
  assert.deepEqual(placeFor([step(false, true), step(false), step(true)]), { open: 0, reached: 0 }, "only the client is known: step 1 alone");
});
test("a later step that holds something is unlocked too", () => {
  assert.deepEqual(placeFor([step(false), step(true, true), step(true)]), { open: 0, reached: 1 });
});
test("an example unlocks every step, and stops at one it could not fill", () => {
  assert.deepEqual(placeFor([step(true, true), step(true, true), step(true)], true), { open: 2, reached: 2 });
  assert.deepEqual(placeFor([step(false), step(true, true), step(true)], true), { open: 0, reached: 2 }, "the photo is still needed");
});
test("example text still in a step does not take a returning person past it", () => {
  const s = [step(true, true, true), step(true, false, false), step(true, false, false)];
  assert.deepEqual(placeFor(s), { open: 1, reached: 1 });
  assert.deepEqual(placeFor(s, true), { open: 2, reached: 2 }, "but asking for the example does");
});
test("a tick needs the step passed and still right", () => {
  const s = [step(true, true), step(false), step(true)];
  assert.equal(isDone(s, 0, 0), false, "not before Continue");
  assert.equal(isDone(s, 2, 0), true);
  assert.equal(isDone(s, 2, 1), false, "emptied again");
  assert.equal(isDone(s, 2, 2), false, "nothing in the last step yet");
  assert.equal(isDone([step(true, true)], 0, 0), true);
});

const fields: Field[] = [
  { key: "name", label: "Name", required: true },
  { key: "fee", label: "Fee", type: "money" },
  { key: "tone", label: "Tone", type: "select", default: "Formal" },
  { key: "rows", label: "Items", type: "rows", columns: [{ key: "a", label: "A" }], defaultRows: [{ a: "" }] },
];
test("defaults do not count as filled in", () => {
  assert.equal(anyFilled(fields, { name: "", fee: "", tone: "Formal", rows: [{ a: "" }] }), false);
  assert.equal(anyFilled(fields, { name: "", fee: "", tone: "Warm", rows: [] }), true);
  assert.equal(anyFilled(fields, { name: " ", rows: [{ a: "Cake" }] }), true);
});
test("one line says what a step holds", () => {
  assert.equal(fieldsSummary(fields, { name: "Riverside Cafe", fee: "25000", tone: "", rows: [{ a: "x" }, { a: "y" }, { a: "" }] }), "Riverside Cafe · ₹25,000 · 2 items");
  assert.equal(fieldsSummary(fields, {}), "Nothing added");
  assert.equal(summaryLine(["a\n b", null, false, "x".repeat(60)]), `a b · ${"x".repeat(35)}…`);
});
console.log(`\n${n} passed`);
