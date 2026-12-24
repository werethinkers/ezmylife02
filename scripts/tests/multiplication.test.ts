import { multiplicationProblems, resultProblems } from "../../supabase/functions/_shared/outputGuard.ts";

let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) { failed++; console.error(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`);
};

// F038: Market Sizing Lab, Dec 23, 2026.
const topDown = [
  "| Step | Metric | Value Used | Source Type to Verify |",
  "| --- | --- | --- | --- |",
  "| 3 | Target Clinics in Maharashtra (SAM) | 30,000 | Calculated (2,50,000 × 12%) |",
  "| 4 | Maharashtra Annual Market Value (SAM) | ₹18,00,00,000 | Calculated (30,000 clinics × ₹6,000/year) |",
  "| 5 | All India Annual Market Value (TAM) | ₹15,00,00,00,000 | Calculated (2,50,000 clinics × ₹6,000/year) |",
].join("\n");
let p = multiplicationProblems(topDown);
check("TAM ten times too big is caught", p.length === 1 && p[0].includes("1,50,00,00,000"), JSON.stringify(p));

const bottomUp = [
  "| Component | Value Used | Basis / Calculation |",
  "| --- | --- | --- |",
  "| **Effective Obtainable Buyers (SOM)** | 3,375 clinics | 30,000 clinics × 37.5% (adjusted realistic conversion) |",
  "| **Bottom-up SOM Revenue** | ₹2,02,50,000 | 3,375 clinics × ₹6,000 |",
].join("\n");
p = multiplicationProblems(bottomUp);
check("SOM buyers that don't follow from the % are caught", p.length === 1 && p[0].includes("11,250"), JSON.stringify(p));

check("right rows pass", multiplicationProblems([
  "| A | B | C |", "|---|---|---|",
  "| Buyers | 11,250 clinics | 30,000 clinics × 37.5% |",
  "| Revenue | ₹18 crore | 30,000 × ₹6,000 |",
].join("\n")).length === 0);

check("prose with = is checked", multiplicationProblems("TAM: 2,50,000 × ₹6,000 = ₹1,500 crore.").length === 1);
check("prose right", multiplicationProblems("TAM: 2,50,000 × ₹6,000 = ₹150 crore.").length === 0);
check("small counts not checked", multiplicationProblems("| Plan | 2 × 30 min sessions | ₹5,000 |").length === 0);
check("no figure beside: no problem", multiplicationProblems("| Note | 4 × ₹12,000 | creators on Instagram |").length === 0);
check("in resultProblems", resultProblems(topDown).some((x) => x.includes("gives")));

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("all multiplication tests passed");
