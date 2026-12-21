// Creates a Razorpay order for a credit pack and a `credit_purchases` row.
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// usd: price in US dollars for Razorpay International checkout (src/data/creditPacks.ts shows the same).
const PACKS: Record<string, { inr: number; credits: number; label: string; usd?: number; noBonus?: boolean }> = {
  p10:   { inr: 10,   credits: 15,   label: "15 credits" },
  p50:   { inr: 50,   credits: 80,   label: "80 credits",    usd: 0.99 },
  p100:  { inr: 100,  credits: 180,  label: "180 credits",   usd: 1.99 },
  p250:  { inr: 250,  credits: 500,  label: "500 credits",   usd: 3.99 },
  p500:  { inr: 500,  credits: 1100, label: "1,100 credits", usd: 6.99 },
  p1000: { inr: 1000, credits: 2200, label: "2,200 credits", usd: 12.99 },
  // The kit sold on /kit: the 2,200 credits of p1000 plus 800 free, and the paid
  // purchase also grants one website and one visiting card (kit_grant_on_paid).
  kit999: { inr: 999, credits: 3000, label: "Business kit: 3,000 credits, website and visiting card", noBonus: true },
};

// Year-end sale: 30% more credits on every pack (not the kit) until 31 Dec 2026, 11:59:59 pm IST.
// Same rule as BONUS_SALE in src/data/creditPacks.ts. Prices do not change.
const SALE_ENDS_AT = Date.parse("2026-12-31T23:59:59+05:30");
const SALE_BONUS_PERCENT = 30;

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const keyId = Deno.env.get("RAZORPAY_KEY_ID");
    const keySecret = Deno.env.get("RAZORPAY_KEY_SECRET");
    if (!keyId || !keySecret) {
      console.error("Razorpay env vars missing: keyId=", !!keyId, "keySecret=", !!keySecret);
      throw new Error("Razorpay not configured. Contact support with error code: RAZORPAY_MISSING_CONFIG");
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } },
    );

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("No authorization header");
    const { data: ud, error: ue } = await supabase.auth.getUser(authHeader.replace("Bearer ", ""));
    if (ue || !ud.user?.email) throw new Error("Auth failed");
    const user = ud.user;

    const { pack_id, coupon_code, ref_code, currency: wanted } = await req.json();
    const pack = PACKS[pack_id];
    if (!pack) throw new Error("Invalid pack");
    const currency = wanted === "USD" && pack.usd != null ? "USD" : "INR";
    const bonus = !pack.noBonus && Date.now() <= SALE_ENDS_AT ? Math.round((pack.credits * SALE_BONUS_PERCENT) / 100) : 0;
    const credits = pack.credits + bonus;

    // Influencer attribution only: recorded on the purchase row, never applied as
    // a discount. The amount charged is the pack price, exactly as before.
    const refCode = String(ref_code ?? "").toLowerCase().trim();
    const cleanRef = /^[a-z0-9-]{3,20}$/.test(refCode) ? refCode : null;

    // Smallest unit: paise for INR, cents for USD.
    const amount = currency === "USD" ? Math.round(pack.usd! * 100) : pack.inr * 100;

    const orderRes = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Basic " + btoa(`${keyId}:${keySecret}`),
      },
      body: JSON.stringify({
        amount,
        currency,
        receipt: `cr_${user.id.slice(0, 6)}_${Date.now()}`,
        notes: { user_id: user.id, pack_id, credits, bonus_credits: bonus },
      }),
    });
    if (!orderRes.ok) {
      const errText = await orderRes.text();
      // USD orders need "International payments" switched on in the Razorpay dashboard.
      if (currency === "USD") {
        console.error(`Razorpay USD order refused ${orderRes.status}:`, errText);
        throw new Error("INTERNATIONAL_NOT_ENABLED");
      }
      console.error(`Razorpay API error ${orderRes.status}:`, errText);
      throw new Error(`Razorpay error: ${errText}`);
    }
    const order = await orderRes.json();

    const { data: purchase, error: pe } = await supabase
      .from("credit_purchases")
      .insert({
        user_id: user.id,
        pack_id,
        // inr_amount stays the pack's rupee price (reports and receipts); a USD order also records
        // its own currency and amount, which settlePayment checks against Razorpay.
        inr_amount: pack.inr,
        currency,
        amount_minor: amount,
        credits,
        razorpay_order_id: order.id,
        coupon_code: coupon_code ?? null,
        ref_code: cleanRef,
      })
      .select()
      .single();
    if (pe) throw new Error(pe.message);

    return new Response(
      JSON.stringify({
        order_id: order.id,
        amount: order.amount,
        currency: order.currency,
        key_id: keyId,
        purchase_id: purchase.id,
        pack_id,
        credits,
        bonus_credits: bonus,
        description: `${pack.label}${bonus ? ` + ${bonus} bonus` : ""} · ${currency === "USD" ? `$${pack.usd!.toFixed(2)}` : `₹${pack.inr}`}`,
        user_email: user.email,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
    );
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("create-razorpay-order error:", msg);
    return new Response(JSON.stringify({ error: msg }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 500,
    });
  }
});
