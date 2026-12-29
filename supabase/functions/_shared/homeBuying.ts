// Home Buying Planner: one-time costs, the largest loan, a safe price and buy vs rent worked out in code.
// Dev-site bug report, batch 5 (Dec 29 2026, F106): the plan put all savings into the down payment and forgot the
// stamp duty, registration and legal costs; gave a loan bigger than the bank's loan-to-value limit allows; and
// compared buying with renting on different bases. Here: one-time costs come out of savings first; the loan is the
// smaller of what the EMI can carry and the RBI loan-to-value cap (90% up to ₹30 lakh, 80% up to ₹75 lakh, 75%
// above); and buy vs rent counts all cash out on both sides, with the renter investing what the buyer spends more.
import { FIXED, emi, inr, loanFor, rupees, num } from "./planMoney.ts";

export const HOME_BUYING_APP = "home-buying-planner";

const FIELD = {
  income: "Household take-home per month (₹)",
  emis: "Current EMIs (₹)",
  savings: "Savings for down payment (₹)",
  price: "Price of homes you are looking at (₹)",
  city: "City and area",
  type: "Property",
  rent: "Rent you pay now (₹)",
  rate: "Home loan rate you have been quoted (%)",
} as const;

/** Stamp duty plus registration, approximate, as a share of the price; confirmed on the state's registration site. */
const STATE_COSTS: [RegExp, string, number][] = [
  [/maharashtra|mumbai|pune|thane|nagpur|nashik|navi mumbai/i, "Maharashtra", 7],
  [/karnataka|bengaluru|bangalore|mysuru|mysore/i, "Karnataka", 6.6],
  [/delhi|new delhi/i, "Delhi", 7],
  [/tamil nadu|chennai|coimbatore|madurai/i, "Tamil Nadu", 9],
  [/telangana|hyderabad|secunderabad/i, "Telangana", 7.5],
  [/gujarat|ahmedabad|surat|vadodara|rajkot/i, "Gujarat", 5.9],
  [/uttar pradesh|noida|lucknow|ghaziabad|kanpur/i, "Uttar Pradesh", 8],
  [/haryana|gurugram|gurgaon|faridabad/i, "Haryana", 8],
  [/west bengal|kolkata/i, "West Bengal", 8],
  [/kerala|kochi|thiruvananthapuram|kozhikode/i, "Kerala", 10],
  [/madhya pradesh|indore|bhopal|jabalpur/i, "Madhya Pradesh", 10.5],
  [/rajasthan|jaipur|udaipur|jodhpur/i, "Rajasthan", 7],
];
const DEFAULT_STATE_PCT = 7;
export const LEGAL_COSTS = 50000;
export const SAFE_EMI_SHARE = 40;
export const TENURE_YEARS = 20;
export const ASSUME = { appreciation: 5, rentRise: 5, invest: 8, maintenancePerMonth: 0 } as const;

export const ltvCap = (price: number) => (price <= 30e5 ? 0.9 : price <= 75e5 ? 0.8 : 0.75);

export function oneTimeCosts(price: number, city: string, type: string): { stampReg: number; stampPct: number; state: string; gst: number; legal: number; total: number } {
  const hit = STATE_COSTS.find(([re]) => re.test(city));
  const stampPct = hit ? hit[2] : DEFAULT_STATE_PCT;
  const stampReg = (price * stampPct) / 100;
  // GST on an under-construction home: 5%, or 1% for an affordable home (up to ₹45 lakh); none on ready or resale.
  const gst = /under-construction/i.test(type) ? price * (price <= 45e5 ? 0.01 : 0.05) : 0;
  return { stampReg, stampPct, state: hit ? hit[1] : "", gst, legal: LEGAL_COSTS, total: stampReg + gst + LEGAL_COSTS };
}

export interface HomeFigures {
  income: number;
  emis: number;
  savings: number;
  rate: number;
  safeEmi: number;
  emiLoan: number;
  safePrice: number;
  price: number | null;
  costs: ReturnType<typeof oneTimeCosts> | null;
  down: number | null;
  loanNeeded: number | null;
  ltvLoan: number | null;
  maxLoan: number | null;
  newEmi: number | null;
  shortfall: number | null;
}

function fits(price: number, savings: number, emiLoan: number, city: string, type: string) {
  const costs = oneTimeCosts(price, city, type);
  const down = savings - costs.total;
  const need = price - down;
  return down > 0 && need <= Math.min(emiLoan, ltvCap(price) * price);
}

export function homeFigures(inputs: Record<string, unknown> | undefined): HomeFigures | null {
  const income = rupees(inputs?.[FIELD.income]);
  const savings = rupees(inputs?.[FIELD.savings]);
  if (!income || savings === null) return null;
  const emis = rupees(inputs?.[FIELD.emis]) ?? 0;
  const rate = num(inputs?.[FIELD.rate]) || 8.5;
  const city = String(inputs?.[FIELD.city] ?? "");
  const type = String(inputs?.[FIELD.type] ?? "");
  const safeEmi = Math.max(0, (income * SAFE_EMI_SHARE) / 100 - emis);
  const emiLoan = loanFor(safeEmi, rate, TENURE_YEARS * 12);
  // The highest price that fits both the savings (after one-time costs) and the loan limits, to the nearest ₹10,000.
  let lo = 0, hi = savings + emiLoan + 1e5;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (fits(mid, savings, emiLoan, city, type)) lo = mid; else hi = mid;
  }
  const safePrice = Math.floor(lo / 10000) * 10000;
  const price = rupees(inputs?.[FIELD.price]);
  if (!price) return { income, emis, savings, rate, safeEmi, emiLoan, safePrice, price: null, costs: null, down: null, loanNeeded: null, ltvLoan: null, maxLoan: null, newEmi: null, shortfall: null };
  const costs = oneTimeCosts(price, city, type);
  const down = savings - costs.total;
  const loanNeeded = price - down;
  const ltvLoan = ltvCap(price) * price;
  const maxLoan = Math.min(emiLoan, ltvLoan);
  return { income, emis, savings, rate, safeEmi, emiLoan, safePrice, price, costs, down, loanNeeded, ltvLoan, maxLoan, newEmi: emi(loanNeeded, rate, TENURE_YEARS * 12), shortfall: Math.max(0, loanNeeded - maxLoan) };
}

/** Ten years of buying against renting, all cash out on both sides; returns each side's wealth at the end. */
export function buyVsRent(price: number, upfront: number, loan: number, rate: number, rent: number) {
  const months = 120;
  const monthlyEmi = emi(loan, rate, TENURE_YEARS * 12);
  const r = rate / 1200;
  const g = ASSUME.invest / 1200;
  let owed = loan;
  let renterPot = upfront; // the renter invests what the buyer paid up front
  let buyerPot = 0;
  let rentNow = rent;
  for (let m = 1; m <= months; m++) {
    if (m > 1 && (m - 1) % 12 === 0) rentNow *= 1 + ASSUME.rentRise / 100;
    owed = owed * (1 + r) - monthlyEmi;
    renterPot *= 1 + g;
    buyerPot *= 1 + g;
    const diff = monthlyEmi - rentNow;
    if (diff > 0) renterPot += diff; else buyerPot += -diff;
  }
  const home = price * Math.pow(1 + ASSUME.appreciation / 100, 10);
  return { monthlyEmi, home, owed: Math.max(0, owed), buyer: home - Math.max(0, owed) + buyerPot, buyerPot, renter: renterPot, rentEnd: rentNow };
}

export function homeFacts(inputs: Record<string, unknown> | undefined): string {
  const h = homeFigures(inputs);
  if (!h) return "";
  const lines = [
    `Home figures, ${FIXED}`,
    `Safe EMI: ${SAFE_EMI_SHARE}% of take-home ${inr(h.income)} = ${inr((h.income * SAFE_EMI_SHARE) / 100)}, minus current EMIs ${inr(h.emis)} = ${inr(h.safeEmi)} a month. Over ${TENURE_YEARS} years at ${h.rate}% that carries a loan of ${inr(h.emiLoan)}.`,
    `Loan-to-value cap (RBI): 90% of the price up to ₹30 lakh, 80% up to ₹75 lakh, 75% above. The loan is the smaller of the EMI limit and this cap.`,
    `Safe price range: up to about ${inr(h.safePrice)}. At that price the one-time costs come out of savings first, the rest is the down payment, and the loan stays within both limits.`,
  ];
  if (h.price && h.costs && h.down !== null && h.loanNeeded !== null && h.maxLoan !== null && h.ltvLoan !== null) {
    const c = h.costs;
    lines.push(
      "Full cost of the home they are looking at:",
      "| Item | Amount |\n|---|---|",
      `| Price | ${inr(h.price)} |`,
      `| Stamp duty and registration, about ${c.stampPct}% ${c.state ? `in ${c.state}` : "(state not recognised: a typical figure)"} [confirm on the state registration site] | ${inr(c.stampReg)} |`,
      c.gst ? `| GST on an under-construction home (${h.price <= 45e5 ? "1%, affordable housing" : "5%"}) | ${inr(c.gst)} |` : "",
      `| Legal, valuation and loan processing (estimate) | ${inr(c.legal)} |`,
      `| One-time costs, paid from savings first | ${inr(c.total)} |`,
      `| Down payment left: savings ${inr(h.savings)} − one-time costs | ${inr(h.down)} |`,
      `| Loan needed: price − down payment | ${inr(h.loanNeeded)} |`,
      `| Largest loan: smaller of EMI limit ${inr(h.emiLoan)} and ${Math.round(ltvCap(h.price) * 100)}% cap ${inr(h.ltvLoan)} | ${inr(h.maxLoan)} |`,
      `| EMI on the loan needed (${TENURE_YEARS} years, ${h.rate}%) | ${inr(h.newEmi!)} |`,
      h.shortfall! > 0
        ? `This home needs ${inr(h.shortfall!)} more than the largest loan allows: say plainly it is beyond their safe range today, and show the options (a cheaper home up to the safe price, more savings first, a co-applicant).`
        : "This home fits within both loan limits.",
    );
    const rent = rupees(inputs?.[FIELD.rent]);
    if (rent && h.down > 0) {
      const b = buyVsRent(h.price, h.savings, h.loanNeeded, h.rate, rent);
      lines.push(
        `Buy vs rent over 10 years, on the same basis (both sides spend the same cash each month; whoever spends less invests the difference at ${ASSUME.invest}%). Assumptions: home value rises ${ASSUME.appreciation}% a year, rent ${ASSUME.rentRise}% a year; maintenance and tax benefits left out.`,
        "| | Buy | Rent |\n|---|---|---|",
        `| Up front | ${inr(h.savings)} (down payment + one-time costs) | ${inr(h.savings)} invested on day one |`,
        `| Each month | EMI ${inr(b.monthlyEmi)} | rent from ${inr(rent)} rising to ${inr(b.rentEnd)}, plus the difference invested |`,
        `| After 10 years | home ${inr(b.home)} − loan left ${inr(b.owed)}${b.buyerPot > 0 ? ` + investments ${inr(b.buyerPot)}` : ""} = ${inr(b.buyer)} | investments ${inr(b.renter)} |`,
        `On these assumptions ${b.buyer >= b.renter ? "buying" : "renting"} leaves them ${inr(Math.abs(b.buyer - b.renter))} better off after 10 years. Say how sensitive this is to the appreciation and return assumed.`,
      );
    }
  }
  return lines.filter(Boolean).join("\n");
}
