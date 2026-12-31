import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { SEOHead } from "@/components/SEOHead";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { getRefCode } from "@/lib/refTracking";
import { useWallet, useRefreshWallet } from "@/hooks/useWallet";
import { BONUS_SALE, CREDIT_PACKS, PLANS, bonusCredits, formatPrice, guessCurrency, type CreditPack, type Currency } from "@/data/creditPacks";
import { ensureRazorpay } from "@/hooks/useRazorpayScript";
import { Zap, Loader2, ChevronDown, Check, ShieldCheck, Gift, Building2, ArrowRight } from "lucide-react";
import LoginPromptDialog from "@/components/auth/LoginPromptDialog";
import { seoFor } from "@/lib/seo/pages";
import AppleCreditPacks from "@/components/wallet/AppleCreditPacks";
import { canBuyInThisApp } from "@/lib/nativeApp";
import { ModernPage } from "@/components/modern/ModernPage";
import {
  BTN_INK, BTN_OUTLINE, BTN_PRIMARY, BTN_QUIET, CARD, CARD_DARK, CARD_MOTION, EYEBROW, FOCUS_RING, LIME_CHIP, QUIET_CHIP, STICKER, TEXT_FAINT, TEXT_SOFT, rupeesFor,
} from "@/components/modern/styles";
import { Kinetic } from "@/components/modern/motion/Kinetic";
import { Slider } from "@/components/ui/slider";
import { usePricingMap } from "@/hooks/usePricingMap";
import { useAppCountLabel } from "@/lib/appCount";
import { cn } from "@/lib/utils";
import { Container } from "@/components/Container";

/** Days, hours, minutes and seconds left until `end`; null once it has passed. Ticks every second. */
function useCountdown(end: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (Date.now() > end) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [end]);
  const left = end - now;
  if (left <= 0) return null;
  const s = Math.floor(left / 1000);
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}

/** The year-end sale band: what it is, when it ends (a real fixed date), and a live countdown. */
function SaleBand() {
  const left = useCountdown(BONUS_SALE.endsAt);
  if (!left) return null;
  const tiles = [
    { v: left.d, l: "Days" },
    { v: left.h, l: "Hours" },
    { v: left.m, l: "Minutes" },
    { v: left.s, l: "Seconds" },
  ];
  return (
    <section
      aria-label={`${BONUS_SALE.name}: ${BONUS_SALE.percent}% bonus credits until 31 December`}
      className={cn(CARD_DARK, "spotlight-card flex flex-col gap-6 p-6 sm:p-8 md:flex-row md:items-center md:justify-between")}
    >
      <div className="max-w-xl space-y-2">
        <span className={cn(LIME_CHIP, "gap-1.5")}>
          <Gift className="h-3.5 w-3.5" aria-hidden /> {BONUS_SALE.name} · Christmas &amp; New Year
        </span>
        <h2 className="font-display text-xl font-bold sm:text-2xl">
          <span className="grad-text">+{BONUS_SALE.percent}% credits</span> on every pack
        </h2>
        <p className="text-sm text-white/70">
          Same prices, {BONUS_SALE.percent}% more credits. Ends 31 December 2026 at 11:59 pm India time.
        </p>
      </div>
      <div className="shrink-0">
        <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-limePill">Sale ends in</p>
        <div className="grid grid-cols-4 gap-2" role="timer" aria-live="off">
          {tiles.map((t) => (
            <div key={t.l} className="flex flex-col items-center rounded-xl bg-white/[0.07] px-2 py-2.5 sm:w-[72px]">
              <span className="font-display text-xl font-bold tabular-nums sm:text-2xl">{String(t.v).padStart(2, "0")}</span>
              <span className="mt-0.5 text-[10px] text-white/70">{t.l}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/** One value pack: who it is for, the price, and the credits (with the sale bonus while it runs). */
function PlanCard({ planId, name, line, badge, pack, currency, busy, onBuy }: {
  planId: string; name: string; line: string; badge?: string; pack: CreditPack; currency: Currency; busy: boolean; onBuy: () => void;
}) {
  const bonus = bonusCredits(pack);
  const total = pack.credits + bonus;
  const featured = planId === "creators";
  return (
    <div className={cn("flex h-full flex-col justify-between gap-5 p-6", featured ? CARD_DARK : CARD, CARD_MOTION)}>
      <div>
        <span className={featured ? LIME_CHIP : QUIET_CHIP}>{badge ?? "One-time payment"}</span>
        <h3 className="mt-3 font-display text-xl font-bold">{name}</h3>
        <p className={cn("mt-1 text-sm", featured ? "text-white/70" : TEXT_SOFT)}>{line}</p>
        <div className="mt-3 flex flex-wrap items-baseline gap-x-2">
          <span className="font-display text-3xl font-bold">{formatPrice(pack, currency)}</span>
          <span className={cn("text-xs", featured ? "text-white/75" : TEXT_SOFT)}>for {total.toLocaleString("en-IN")} credits</span>
        </div>
        {bonus > 0 && (
          <p className={cn("mt-1 text-xs font-semibold", featured ? "text-limePill" : "text-emerald-700 dark:text-emerald-400")}>
            {pack.credits.toLocaleString("en-IN")} + {bonus.toLocaleString("en-IN")} bonus credits
          </p>
        )}
      </div>
      <button type="button" onClick={onBuy} disabled={busy} aria-label={`Get ${name}: ${total.toLocaleString("en-IN")} credits`} className={cn(featured ? BTN_PRIMARY : cn(BTN_INK, "magnetic-btn"), "w-full py-2.5 disabled:opacity-60")}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : `Add ${total.toLocaleString("en-IN")} credits`}
      </button>
    </div>
  );
}

const ESTIMATE_MIN = 15;
const ESTIMATE_MAX = 1005;
/** What the estimator counts, at each app's own live price. */
const ESTIMATE_APPS = [
  { id: "pitch-deck-builder", label: "Pitch decks" },
  { id: "brand-identity-studio", label: "Brand kits" },
  { id: "linkedin-profile-makeover", label: "LinkedIn reports" },
  { id: "age-calculator", label: "Runs of a 1-credit app" },
];

/** Slide to see how many results a number of credits gives, from the real app prices. */
function CreditEstimator({ rupees }: { rupees: boolean }) {
  const [credits, setCredits] = useState(255);
  const { costOf } = usePricingMap();
  return (
    <section aria-labelledby="estimate-h" className={cn(CARD, "spotlight-card space-y-5 p-6")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="estimate-h" className="font-display text-base font-bold">
            What can {credits.toLocaleString("en-IN")} credits{rupees && ` (~₹${rupeesFor(credits).toLocaleString("en-IN")})`} build?
          </h2>
          <p className={cn("text-xs", TEXT_FAINT)}>Slide to estimate your usage across apps and studios.{rupees && " Bigger packs cost less per credit."}</p>
        </div>
        <span className={cn(LIME_CHIP, "px-3 text-xs")}>{credits.toLocaleString("en-IN")} credits</span>
      </div>
      <Slider min={ESTIMATE_MIN} max={ESTIMATE_MAX} step={15} value={[credits]} onValueChange={(v) => setCredits(v[0])} aria-label="Number of credits" />
      <ul className="grid grid-cols-2 gap-3 text-center sm:grid-cols-4" aria-live="polite">
        {ESTIMATE_APPS.map((a) => (
          <li key={a.id} className="rounded-2xl bg-cream p-3 dark:bg-black/25">
            <Link to={`/tool/${a.id}`} className={cn("block rounded-xl", FOCUS_RING)}>
              <span className="block font-display text-lg font-bold tabular-nums">{Math.floor(credits / costOf(a.id)).toLocaleString("en-IN")}</span>
              <span className={cn("block text-xs", TEXT_SOFT)}>{a.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

const PACK_NAMES: Record<string, string> = { p10: "Micro trial", p50: "Quick top-up", p100: "Everyday pack" };

const Credits = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { toast } = useToast();
  const { free, paid, total, isLoading: walletLoading } = useWallet();
  const refreshWallet = useRefreshWallet();
  const countLabel = useAppCountLabel();

  const [busyPack, setBusyPack] = useState<string | null>(null);
  const [couponCode, setCouponCode] = useState("");
  const [couponBusy, setCouponBusy] = useState(false);
  const [couponOpen, setCouponOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [pendingPack, setPendingPack] = useState<string | null>(null);
  const [currency, setCurrency] = useState<Currency>(guessCurrency);
  const packOf = (id: string) => CREDIT_PACKS.find((p) => p.id === id)!;

  useEffect(() => { ensureRazorpay(); }, []);

  // ?next=/path: where to send people back after buying (a card's "Send all", a page waiting to publish).
  useEffect(() => {
    const next = searchParams.get("next");
    if (next && next.startsWith("/") && !next.startsWith("//")) { try { sessionStorage.setItem("credits_next", next); } catch { /* ignore */ } }
  }, [searchParams]);

  useEffect(() => {
    const pack = searchParams.get("pack");
    if (pack && user) {
      const t = setTimeout(() => buyPack(pack), 600);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, user]);

  const buyPack = async (packId: string) => {
    if (!canBuyInThisApp()) return;
    const pack = CREDIT_PACKS.find((p) => p.id === packId);
    if (!pack) return;
    if (!user) {
      setPendingPack(packId);
      try { localStorage.setItem("auth_redirect_to", `/credits?pack=${packId}`); } catch { /* ignore */ }
      setLoginOpen(true);
      return;
    }
    try {
      setBusyPack(packId);
      await ensureRazorpay();
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { setLoginOpen(true); return; }

      const { data: orderData, error } = await supabase.functions.invoke("create-razorpay-order", {
        body: { pack_id: packId, ref_code: getRefCode(), currency: pack.usd != null ? currency : "INR" },
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (orderData?.error === "INTERNATIONAL_NOT_ENABLED") {
        setCurrency("INR");
        throw new Error("Card payments in US dollars are not switched on yet. Prices are now shown in rupees: please try again.");
      }
      if (error || orderData?.error) throw new Error(orderData?.error || error?.message);

      const options = {
        key: orderData.key_id,
        amount: orderData.amount,
        currency: orderData.currency,
        name: "EZYOURLIFE",
        description: orderData.description,
        order_id: orderData.order_id,
        handler: async (resp: any) => {
          const { data: v, error: ve } = await supabase.functions.invoke("verify-razorpay-payment", {
            body: {
              razorpay_order_id: resp.razorpay_order_id,
              razorpay_payment_id: resp.razorpay_payment_id,
              razorpay_signature: resp.razorpay_signature,
              purchase_id: orderData.purchase_id,
            },
            headers: { Authorization: `Bearer ${session.access_token}` },
          });
          if (ve || !v?.success) {
            toast({ title: "Verification failed", description: "Please contact support.", variant: "destructive" });
            return;
          }
          await refreshWallet();
          navigate(`/credits/success?credits=${orderData.credits ?? pack.credits}&pack=${packId}`);
        },
        prefill: { email: orderData.user_email },
        theme: { color: "#7c3aed" },
        modal: { ondismiss: () => setBusyPack(null) },
      };
      const rzp = new (window as any).Razorpay(options);
      rzp.on("payment.failed", (r: any) => {
        toast({ title: "Payment failed", description: r.error?.description || "Try again.", variant: "destructive" });
      });
      rzp.open();
    } catch (e: any) {
      toast({ title: "Error", description: e.message || "Could not start payment", variant: "destructive" });
    } finally {
      setBusyPack(null);
    }
  };

  const handleCoupon = async () => {
    if (!couponCode.trim()) return;
    try {
      setCouponBusy(true);
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { navigate("/auth"); return; }
      // Visiting-card codes look like K7M2-9XQP-4TRD and have their own claim function.
      if (/^[A-Za-z0-9]{4}-[A-Za-z0-9]{4}-[A-Za-z0-9]{4}$/.test(couponCode.trim())) {
        const { data: card, error: cardErr } = await supabase.functions.invoke("claim-card-promo", {
          body: { code: couponCode.trim() },
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (cardErr) throw cardErr;
        if (card?.ok) {
          toast({ title: "Card claimed", description: `${card.credits} gift credits added. Each app can use them ${card.per_app_limit} times.` });
          setCouponCode("");
          await refreshWallet();
        } else {
          toast({ title: "Card not claimed", description: card?.message || "Could not claim", variant: "destructive" });
        }
        return;
      }
      const { data, error } = await supabase.functions.invoke("redeem-coupon", {
        body: { coupon_code: couponCode },
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (error) throw error;
      if (data?.success) {
        toast({ title: "Coupon redeemed", description: data.message });
        setCouponCode("");
        await refreshWallet();
      } else {
        toast({ title: "Invalid coupon", description: data?.error || "Could not redeem", variant: "destructive" });
      }
    } catch (e: any) {
      toast({ title: "Error", description: e.message || "Try again", variant: "destructive" });
    } finally {
      setCouponBusy(false);
    }
  };

  const canBuy = canBuyInThisApp();
  const inRupees = canBuy && currency === "INR";

  return (
    <ModernPage section="prices">
      <SEOHead
        {...seoFor("/credits", "")}
      />
      <Container as="main" className="space-y-10 overflow-x-clip pb-4 pt-8">
        <div className="hero-stagger mx-auto max-w-2xl text-center">
          <span className={STICKER}>Pay as you go{inRupees && ` · ₹${CREDIT_PACKS[0].inr} = ${CREDIT_PACKS[0].credits} credits`}</span>
          <Kinetic as="h1" className="mt-3 font-display text-3xl font-bold sm:text-4xl">
            Simple credits. Zero monthly lock-in.
          </Kinetic>
          <p className={cn("mt-2 text-sm sm:text-base", TEXT_SOFT)}>
            One balance for all {countLabel} AI apps and studios. You pay once, and credits are used only when an app gives you a result.
          </p>
        </div>

        {/* Wallet snapshot */}
        {user ? (
          <div className={cn("flex flex-wrap items-center justify-between gap-4 p-5 sm:px-6", CARD)}>
            <div className="flex items-center gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-limePill text-black">
                <Zap className="h-5 w-5" aria-hidden />
              </span>
              <div>
                <p className={EYEBROW}>Your credits</p>
                <p className="font-display text-2xl font-bold tabular-nums">{walletLoading ? "—" : total.toLocaleString("en-IN")}</p>
                <p className={cn("text-xs", TEXT_SOFT)}>
                  <span className="tabular-nums">{free.toLocaleString("en-IN")}</span> free · <span className="tabular-nums">{paid.toLocaleString("en-IN")}</span> paid
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link to="/credits/history" className={BTN_OUTLINE}>
                Payments and usage
              </Link>
              <Link to="/ai-apps" className={BTN_OUTLINE}>
                Use an app
              </Link>
            </div>
          </div>
        ) : null}

        {canBuy && <SaleBand />}

        {canBuy ? (
          <>
            <section aria-labelledby="plans-title">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h2 id="plans-title" className="font-display text-lg font-bold">Featured value packs</h2>
                <div role="group" aria-label="Currency" className="inline-flex rounded-full border border-black/10 bg-white/85 p-1 dark:border-white/10 dark:bg-surfaceDark">
                  {(["INR", "USD"] as Currency[]).map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-pressed={currency === c}
                      onClick={() => setCurrency(c)}
                      className={cn("rounded-full px-3.5 py-1.5 text-xs font-bold transition", currency === c ? "bg-limePill text-black" : cn(TEXT_SOFT, "hover:text-foreground"), FOCUS_RING)}
                    >
                      {c === "INR" ? "₹ India" : "$ International"}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                {PLANS.map((p) => (
                  <PlanCard
                    key={p.id}
                    planId={p.id}
                    name={p.name}
                    line={p.line}
                    badge={"badge" in p ? p.badge : undefined}
                    pack={packOf(p.packId)}
                    currency={currency}
                    busy={busyPack === p.packId}
                    onBuy={() => buyPack(p.packId)}
                  />
                ))}
              </div>
            </section>

            <section aria-labelledby="small-title">
              <h2 id="small-title" className="mb-4 font-display text-lg font-bold">Starter packs</h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                {CREDIT_PACKS.filter((p) => !p.badge && (currency === "INR" || p.usd != null)).map((p) => {
                  const bonus = bonusCredits(p);
                  const credits = (p.credits + bonus).toLocaleString("en-IN");
                  return (
                    <div key={p.id} className="card-surface kpi-tile-motion flex items-center justify-between gap-4 rounded-2xl p-5">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold">{PACK_NAMES[p.id] ?? "Top-up"}</p>
                        <p className="mt-0.5 font-display text-xl font-bold">
                          {formatPrice(p, currency)} <span className={cn("font-sans text-xs font-normal", TEXT_SOFT)}>· {credits} credits</span>
                        </p>
                        {bonus > 0 && <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">Includes {bonus} bonus</p>}
                      </div>
                      <button type="button" onClick={() => buyPack(p.id)} disabled={busyPack === p.id} aria-label={`Add ${credits} credits for ${formatPrice(p, currency)}`} className={cn(BTN_QUIET, "min-h-10 shrink-0 disabled:opacity-60")}>
                        {busyPack === p.id ? <Loader2 className="h-4 w-4 animate-spin" /> : "Add"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        ) : (
          <section className={cn("mx-auto max-w-xl p-5", CARD)}>
            {/* iPhone app: credits are paid with Apple in-app purchase (docs/ios-app.md) */}
            <AppleCreditPacks onNeedLogin={() => setLoginOpen(true)} onBought={(credits) => navigate(`/credits/success?credits=${credits}`)} />
          </section>
        )}

        <CreditEstimator rupees={inRupees} />

        {/* Coupon */}
        <Collapsible open={couponOpen} onOpenChange={setCouponOpen} className={cn(!canBuy && "hidden")}>
          <CollapsibleTrigger asChild>
            <Button variant="ghost" size="sm">
              <ChevronDown className={`h-4 w-4 transition-transform ${couponOpen ? "rotate-180" : ""}`} />
              Have a coupon code?
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="mt-2 flex max-w-sm gap-2">
              <Input placeholder="Enter coupon" aria-label="Coupon code" value={couponCode} onChange={(e) => setCouponCode(e.target.value)} disabled={couponBusy} />
              <button
                type="button"
                onClick={handleCoupon}
                disabled={couponBusy || !couponCode.trim()}
                className={cn(BTN_INK, "h-11 disabled:opacity-60")}
              >
                {couponBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Apply"}
              </button>
            </div>
          </CollapsibleContent>
        </Collapsible>

        {/* How credits work */}
        <section aria-labelledby="how-credits-h">
          <h2 id="how-credits-h" className="mb-4 font-display text-lg font-bold">How credits work</h2>
          <ol className="grid gap-5 sm:grid-cols-3">
            {[
              { t: "Every app shows its price", s: "Browser apps use 1 credit, AI apps start at 2. Bigger jobs show more." },
              { t: "Credits only when it works", s: "If an app fails, you are not charged." },
              { t: "Free to start", s: "50 free credits when you sign up, 50 more after your first run." },
            ].map((x, i) => (
              <li key={x.t} className={cn("space-y-2 p-6", CARD, CARD_MOTION)}>
                <span className={EYEBROW}>Step {i + 1}</span>
                <h3 className="font-display text-base font-bold">{x.t}</h3>
                <p className={cn("text-sm", TEXT_SOFT)}>{x.s}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Websites, cards, and Company: a conversation, not a pack */}
        <section aria-label="More ways to buy" className="grid gap-5 md:grid-cols-3">
          <Link to="/websites" className={cn("block p-6", CARD, CARD_MOTION, FOCUS_RING)}>
            <h3 className="font-display text-base font-bold">Websites</h3>
            <p className={cn("mt-1 text-sm", TEXT_SOFT)}>Paid once per design, online for a year. The price is on each design.</p>
          </Link>
          <Link to="/cards" className={cn("block p-6", CARD, CARD_MOTION, FOCUS_RING)}>
            <h3 className="font-display text-base font-bold">Cards and invites</h3>
            <p className={cn("mt-1 text-sm", TEXT_SOFT)}>Paid once per card. The price is on each design.</p>
          </Link>
          {canBuy && (
            <Link to="/about#contact" className={cn("block p-6", CARD, CARD_MOTION, FOCUS_RING)}>
              <h3 className="flex items-center gap-2 font-display text-base font-bold">
                <Building2 className="h-4 w-4 text-orangeCta" aria-hidden /> Company
              </h3>
              <p className={cn("mt-1 text-sm", TEXT_SOFT)}>
                For teams and brands: bulk credits, apps built for your business, and your own version of a store app. We set it up with you.
              </p>
              <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold">
                Talk to us <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </span>
            </Link>
          )}
        </section>

        {/* Trust */}
        <ul className={cn("flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm", TEXT_SOFT)}>
          <li className="flex items-start gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-limePill" aria-hidden /> No recurring charges, ever.</li>
          <li className="flex items-start gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-limePill" aria-hidden /> Every app in the store, no monthly plan.</li>
          {canBuy && <li className="flex items-start gap-2"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-limePill" aria-hidden /> Secure payments with UPI, cards or netbanking in India, and cards in US dollars worldwide.</li>}
        </ul>
      </Container>
      <LoginPromptDialog open={loginOpen} onOpenChange={setLoginOpen} returnTo={pendingPack ? `/credits?pack=${pendingPack}` : "/credits"} />
    </ModernPage>
  );
};

export default Credits;
