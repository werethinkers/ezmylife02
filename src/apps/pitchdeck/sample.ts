// A full sample deck and its Step 2 answers, shared by the pitch-deck tests and the browser checks.
import type { DeckInputs } from "./deck";

export const SAMPLE_INPUTS: DeckInputs = {
  startup: "KhetiMitra",
  oneLiner: "Soil testing at the farm gate in 10 minutes",
  market: "14 crore farm holdings in India; we start with 2 lakh farmers in Malwa (MP).",
  traction: "6,200 tests in 7 months, 38 village operators, ₹9.3 lakh revenue, 22% month-on-month growth.",
  model: "₹150 per test, split 60:40 with the village operator; fertiliser brands pay for lead referrals.",
  ask: "₹2 crore seed for 18 months",
};

const NAMES = ["Title", "Problem", "Solution", "Product", "Market", "Traction", "Business Model", "Competition", "Go-to-Market", "Team", "Financials", "The Ask & Contact"];

const ON: Record<number, string[]> = {
  1: ["KhetiMitra", "Soil testing at the farm gate in 10 minutes"],
  2: ["Farmers wait 3–6 weeks for soil test results", "Most never test, so they overuse urea and DAP", "Government labs are far and slow"],
  3: ["A ₹40,000 sensor kit, run by village entrepreneurs", "Results and a fertiliser plan in Hindi on WhatsApp", "10 minutes, ₹150 a test"],
  4: ["Portable kit plus a WhatsApp advisory bot", "Works offline at the farm gate", "Hindi first, 4 more languages next"],
  5: ["14 crore holdings; we start with 2 lakh in Malwa", "TAM: 14 crore farm holdings in India", "SAM: 2 lakh farmers in Malwa", "SOM: 20,000 farmers in 18 months"],
  6: ["6,200 tests in 7 months", "38 village operators", "₹9.3 lakh GMV (₹3.72 lakh net revenue)", "22% month-on-month growth"],
  7: ["Per test the company keeps 40% of GMV", "Fertiliser brands pay for lead referrals", "Unit economics: Price ₹150 per test → Partner share ₹90 (60%) · Net revenue ₹60 (40%)"],
  8: ["Government cards are slow; lab startups cost ₹500+", "We are faster and cheaper at the farm"],
  9: ["Village operators sell door to door", "Fertiliser dealers refer farmers", "KVK partnerships open new districts"],
  10: ["Ankit: IIT Kharagpur, ex-Mahindra Agri", "Pooja: agronomist, 9 years with KVKs"],
  11: ["GMV grows 3x a year; net revenue is 40% of it"],
  12: ["Raising ₹2 crore seed for 18 months", "Use of funds: Sensor kits 40% · Operators & sales 30% · Team 20% · Reserve 10%", "Contact: founders@khetimitra.example"],
};

const NOTES: Record<number, string> = {
  1: "Welcome. In one line: we test soil at the farm gate in ten minutes.",
  5: "We start small and local. Malwa has two lakh farmers we can reach with our current operators.",
  6: "Six thousand two hundred tests in seven months, growing twenty-two percent every month.",
  7: "Careful here: the operator keeps sixty percent, so our net revenue is forty percent of GMV.",
  12: "We are raising two crore. Here is where it goes, and how to reach us.",
};

export function sampleDeckMd(): string {
  const slides = NAMES.map((nm, i) => {
    const n = i + 1;
    const table = n === 11 ? "\n| Year | GMV | Net revenue | Gross margin |\n|---|---|---|---|\n| 1 | ₹9 lakh | ₹3.6 lakh | 58% |\n| 2 | ₹27 lakh | ₹10.8 lakh | 62% |\n| 3 | ₹81 lakh | ₹32.4 lakh | 66% |" : "";
    return `### Slide ${n}: ${nm}\n**On the slide:**\n${(ON[n] ?? [`Key message for ${nm}`]).map((l) => `- ${l}`).join("\n")}${table}\n**Visual:** A simple chart for ${nm}.\n**Say this:** ${NOTES[n] ?? `Speaker notes for ${nm}. A second sentence.`}\n`;
  }).join("\n");
  const qa = Array.from({ length: 10 }, (_, i) => `**Q${i + 1}. Why does question ${i + 1} matter?**\nA: Because answer ${i + 1} explains the numbers.`).join("\n\n");
  return `# KhetiMitra — Pitch Deck\n\n## Slides 1 to 12\n\n${slides}\n## Likely investor questions\n\n${qa}\n\n## To complete\n- [ ] Add the founder phone number\n`;
}
