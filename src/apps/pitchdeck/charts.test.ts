// Traction chart period (bug P5, Dec 2026): "18 months runway" must not be read as the growth period.
import assert from "node:assert/strict";
import { tractionChart } from "./charts";

const months = (traction: string) => tractionChart([], traction)?.points.length;
assert.equal(months("We have 18 months runway; growing 20% MoM for 4 months"), 4);
assert.equal(months("18 months of runway, 20% MoM over 4 months"), 4);
assert.equal(months("A 24-month plan, 15% monthly for 5 months"), 5);
assert.equal(months("1,200 tests in the last 6 months, 18 months runway, 20% MoM"), 6);
console.log("charts tests ok");
