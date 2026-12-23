import assert from "node:assert/strict";
import { formatProjectionValue as f, prepareMermaid, readableAmount, projectionUnit } from "./projectionFormat";

// F014 cases from the Zepto run (Dec 23, 2026)
assert.equal(f(1200, "Revenue (USD Millions)"), "$1,200");
assert.equal(f(-8, "EBITDA Margin (%)"), "-8%");
assert.equal(f(12.5, "Gross Margin"), "12.5%");
assert.equal(f(3500000, "Monthly Active Users"), "3,500,000");
assert.equal(f(450, "Revenue (₹ Crore)"), "₹450");
assert.equal(f(25000000, "Revenue (INR)"), "₹2.5 Cr");
assert.equal(f(450000, "Net Burn", ["Metric", "FY25 (₹)"]), "₹4.5 L");
assert.equal(f(2_500_000, "Revenue"), "$2.5M");
assert.equal(f(-1_200, "EBITDA"), "-$1.2K");
assert.equal(f(null, "Revenue"), "N/A");
assert.equal(f(20, "Revenue Growth (YoY)"), "20%");
assert.equal(projectionUnit("Customer Acquisition Cost (USD)").kind, "money");
assert.equal(f(1500, "Number of Dark Stores"), "1,500");
// F016
assert.equal(readableAmount("450000000"), "450 million");
assert.equal(readableAmount("$1500000000"), "$1.5 billion");
assert.equal(readableAmount("Series F"), "Series F");
// F015 helper
assert.equal(prepareMermaid("```mermaid\ngraph TD; A-->B; B-->C\n```"), "graph TD\n A-->B\n B-->C");
console.log("projectionFormat: all tests pass");
