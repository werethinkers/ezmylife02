export interface CreditPack {
  id: string;
  inr: number;
  credits: number;
  badge?: string;
  /** Price for visitors paying in US dollars (Razorpay International). Absent: not sold in USD. */
  usd?: number;
}

export const CREDIT_PACKS: CreditPack[] = [
  { id: "p10",   inr: 10,   credits: 15 },
  { id: "p50",   inr: 50,   credits: 80,   usd: 0.99 },
  { id: "p100",  inr: 100,  credits: 180,  usd: 1.99 },
  { id: "p250",  inr: 250,  credits: 500,  usd: 3.99,  badge: "Popular" },
  { id: "p500",  inr: 500,  credits: 1100, usd: 6.99,  badge: "Better value" },
  { id: "p1000", inr: 1000, credits: 2200, usd: 12.99, badge: "Best value" },
];

/** Credits per ₹ for the smallest pack — used to highlight savings. */
export const BASELINE_CREDITS_PER_RUPEE = CREDIT_PACKS[0].credits / CREDIT_PACKS[0].inr;

/**
 * The plans on /credits: the same packs, named for who they suit. Company is a conversation, not a pack.
 * Keep in step with PACKS in supabase/functions/create-razorpay-order/index.ts.
 */
export const PLANS = [
  { id: "personal", packId: "p250", name: "Personal", line: "For your own work: resumes, letters, photos and plans." },
  { id: "creators", packId: "p500", name: "Creators", line: "For posts, captions, thumbnails and videos every week.", badge: "Most popular" },
  { id: "business", packId: "p1000", name: "Small business", line: "For bills, customers, staff and stock, every day.", badge: "Best value" },
] as const;

/**
 * Year-end sale: every pack gives 30% more credits until 31 Dec 2026, 11:59:59 pm IST. Prices do not
 * change. The server (create-razorpay-order) applies the same rule, so what the page shows is what lands.
 */
export const BONUS_SALE = {
  name: "Year-end sale",
  percent: 30,
  endsAt: Date.parse("2026-12-31T23:59:59+05:30"),
} as const;

export const saleActive = (now = Date.now()) => now <= BONUS_SALE.endsAt;

/** Extra credits a pack gives right now (0 when the sale is over). */
export const bonusCredits = (pack: Pick<CreditPack, "credits">, now = Date.now()) =>
  saleActive(now) ? Math.round((pack.credits * BONUS_SALE.percent) / 100) : 0;

export type Currency = "INR" | "USD";

/** India pays in ₹; everyone else sees $ when the pack has a USD price. Guessed from the time zone. */
export function guessCurrency(): Currency {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    return tz === "Asia/Kolkata" || tz === "Asia/Calcutta" ? "INR" : "USD";
  } catch {
    return "INR";
  }
}

export const formatPrice = (pack: CreditPack, currency: Currency) =>
  currency === "USD" && pack.usd != null ? `$${pack.usd.toFixed(2)}` : `₹${pack.inr.toLocaleString("en-IN")}`;
