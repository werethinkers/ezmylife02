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
import { motion } from "framer-motion";
import LoginPromptDialog from "@/components/auth/LoginPromptDialog";
import { seoFor } from "@/lib/seo/pages";
import AppleCreditPacks from "@/components/wallet/AppleCreditPacks";
import { canBuyInThisApp } from "@/lib/nativeApp";
import { ModernPage } from "@/components/modern/ModernPage";
import { BTN_OUTLINE, BTN_PRIMARY, CARD, CONTAINER, FOCUS_RING } from "@/components/modern/styles";
import { cn } from "@/lib/utils";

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

/** Days, hours, minutes and seconds as tiles (sale band and the phone bar). */
function countdownTiles(left: { d: number; h: number; m: number; s: number }) {
  return [
    { v: left.d, l: "Days", s: "d" },
    { v: left.h, l: "Hours", s: "h" },
    { v: left.m, l: "Minutes", s: "m" },
    { v: left.s, l: "Seconds", s: "s" },
  ];
}

/** The year-end sale band, right above the plans: what it is, when it ends (a real fixed date), and a live countdown. */
function SaleBand() {
  const left = useCountdown(BONUS_SALE.endsAt);
  if (!left) return null;
  const tiles = countdownTiles(left);
  return (
    <section
      aria-label={`${BONUS_SALE.name}: ${BONUS_SALE.percent}% bonus credits until 31 December`}
      className="relative isolate overflow-hidden rounded-[24px] border border-[hsl(var(--ember)/0.25)] bg-[linear-gradient(120deg,hsl(var(--ember)/0.10),hsl(var(--glow2)/0.08)_60%,transparent)] p-5 md:p-7"
    >
      <div aria-hidden className="absolute -right-16 -top-24 -z-10 h-64 w-64 rounded-full bg-[radial-gradient(circle,hsl(var(--ember)/0.25),transparent_65%)]" />
      <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-2 rounded-full bg-ember px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-white">
            <Gift className="h-3.5 w-3.5" aria-hidden /> {BONUS_SALE.name}
          </span>
          <p className="mt-3 font-display text-[30px] font-semibold leading-[1.02] tracking-[-0.04em] md:text-[44px]">
            <span className="ez-ink-grad">+{BONUS_SALE.percent}% credits</span> on every pack
          </p>
          <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
            Same prices, {BONUS_SALE.percent}% more credits. Ends 31 December 2026, 11:59 pm India time.
          </p>
        </div>
        <div className="shrink-0">
          <p className="pb-2 text-xs font-medium text-muted-foreground md:text-center">Sale ends in</p>
          <div className="grid grid-cols-4 gap-2" role="timer" aria-live="off">
            {tiles.map((t) => (
              <div key={t.l} className="flex min-w-[60px] flex-col items-center rounded-2xl border border-border bg-card py-2.5 shadow-soft-sm md:w-[76px]">
                <span className="font-display text-2xl font-semibold tabular-nums tracking-[-0.03em] md:text-3xl">{String(t.v).padStart(2, "0")}</span>
                <span className="mt-0.5 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">{t.l}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/** Phones: a slim bar at the bottom while the sale runs, so the discount stays in sight next to the plans. */
function SaleBar() {
  const left = useCountdown(BONUS_SALE.endsAt);
  if (!left) return null;
  const t = countdownTiles(left);
  return (
    <a
      href="#plans-title"
      className="fixed left-3 right-[84px] bottom-[calc(env(safe-area-inset-bottom)+84px)] z-40 flex items-center justify-between gap-3 rounded-2xl bg-foreground px-4 py-3 text-background shadow-soft-lg md:hidden"
    >
      <span className="flex items-center gap-2 text-[13px] font-semibold">
        <Gift className="h-4 w-4 text-[hsl(var(--ember-ink))]" aria-hidden />+{BONUS_SALE.percent}% credits
      </span>
      <span className="font-mono text-[12px] tabular-nums opacity-80">
        {t.slice(0, 3).map((x) => `${String(x.v).padStart(2, "0")}${x.s}`).join(" ")}
      </span>
    </a>
  );
}

const PLAN_STYLE: Record<string, string> = {
  personal: "border border-border bg-card",
  creators: "ez-on-dark border border-[#8B5CF6]/50 bg-[#0E0E12] bg-[radial-gradient(120%_80%_at_100%_0%,rgb(139_92_246/0.45),transparent_60%)] shadow-[0_30px_80px_-30px_rgb(139_92_246/0.6)]",
  business: "ez-on-dark border border-[#A78BFA]/40 bg-[linear-gradient(160deg,#6D28D9_0%,#4C1D95_55%,#2E1065_100%)]",
};

/** One plan card: who it is for, the price, credits (with the sale bonus while it runs) and what that buys. */
function PlanCard({ planId, name, line, badge, pack, currency, busy, onBuy }: {
  planId: string; name: string; line: string; badge?: string; pack: CreditPack; currency: Currency; busy: boolean; onBuy: () => void;
}) {
  const bonus = bonusCredits(pack);
  const total = pack.credits + bonus;
  const dark = planId !== "personal";
  const featured = planId === "creators";
  return (
    <motion.div whileHover={{ y: -4 }} transition={{ type: "spring", stiffness: 300, damping: 24 }} className={cn("relative flex h-full flex-col rounded-[28px] p-6 shadow-soft md:p-7", PLAN_STYLE[planId])}>
      <div className="flex items-center gap-2">
        <h3 className="font-display text-3xl font-semibold tracking-[-0.03em]">{name}</h3>
        {badge && (
          <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-semibold", featured ? "bg-primary text-primary-foreground" : dark ? "bg-white/15 text-white" : "bg-secondary text-foreground")}>{badge}</span>
        )}
      </div>
      <p className={cn("mt-1.5 min-h-[44px] text-sm", dark ? "text-white/65" : "text-foreground/65")}>{line}</p>
      <p className="mt-6 font-display text-5xl font-semibold tracking-[-0.04em]">
        {formatPrice(pack, currency)}
        <span className={cn("ml-2 align-middle text-sm font-normal tracking-normal", dark ? "text-white/55" : "text-foreground/55")}>one time</span>
      </p>
      <button
        type="button"
        onClick={onBuy}
        disabled={busy}
        className={cn(
          "mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-full text-[15px] font-semibold transition disabled:opacity-60",
          featured || dark ? "bg-white text-[#0A0A0C] hover:bg-white/90" : "bg-foreground text-background hover:opacity-90",
          FOCUS_RING,
        )}
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : `Get ${name}`}
        {!busy && bonus > 0 && <span className={cn("rounded-full px-2 py-0.5 text-[11px]", "bg-black/10")}>+{bonus} bonus</span>}
      </button>
      <ul className="mt-6 space-y-2.5 text-[14.5px]">
        <li className="flex items-center gap-2.5">
          <Zap className={cn("h-4 w-4 shrink-0", dark ? "text-[#C4B5FD]" : "text-ember")} aria-hidden />
          <span>
            <b className="tabular-nums">{total.toLocaleString("en-IN")}</b> credits
            {bonus > 0 && <span className={dark ? "text-white/55" : "text-foreground/55"}> ({pack.credits.toLocaleString("en-IN")} + {bonus.toLocaleString("en-IN")} bonus)</span>}
          </span>
        </li>
        <li className="flex items-center gap-2.5">
          <Check className="h-4 w-4 shrink-0" aria-hidden /> Up to {total.toLocaleString("en-IN")} runs of 1-credit apps
        </li>
        <li className="flex items-center gap-2.5">
          <Check className="h-4 w-4 shrink-0" aria-hidden /> Every app in the store, no monthly plan
        </li>
        <li className="flex items-center gap-2.5">
          <Check className="h-4 w-4 shrink-0" aria-hidden /> Credits only when an app gives a result
        </li>
      </ul>
    </motion.div>
  );
}

const Credits = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { toast } = useToast();
  const { free, paid, total, isLoading: walletLoading } = useWallet();
  const refreshWallet = useRefreshWallet();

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

  return (
    <ModernPage section="prices">
      <SEOHead
        {...seoFor("/credits", "")}
      />
      <main className={cn(CONTAINER, "overflow-x-hidden py-8 md:py-12")}>
        {/* Plans, with the sale right above them */}
        <section className="mt-4 md:mt-8" aria-labelledby="plans-title">
          <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
            <div>
              <h2 id="plans-title" className="font-display text-4xl font-semibold tracking-[-0.04em] md:text-6xl">
                All plans
              </h2>
              <p className="mt-2 text-[15px] text-muted-foreground">One payment, no monthly bill. Pick the one that fits how you work.</p>
            </div>
            {canBuyInThisApp() && (
              <div role="group" aria-label="Currency" className="inline-flex self-start rounded-full border border-border bg-card p-1 md:self-auto">
                {(["INR", "USD"] as Currency[]).map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={currency === c}
                    onClick={() => setCurrency(c)}
                    className={cn("rounded-full px-4 py-1.5 text-sm font-semibold transition", currency === c ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground", FOCUS_RING)}
                  >
                    {c === "INR" ? "₹ India" : "$ International"}
                  </button>
                ))}
              </div>
            )}
          </div>

          {canBuyInThisApp() ? (
            <>
              <div className="mt-6">
                <SaleBand />
              </div>
              <SaleBar />
              <div className="-mx-4 mt-6 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-px-4 px-4 pb-2 no-scrollbar md:mx-0 md:grid md:grid-cols-3 md:gap-5 md:overflow-visible md:px-0 md:pb-0 [&>*]:w-[86%] [&>*]:shrink-0 [&>*]:snap-center md:[&>*]:w-auto">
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

              {/* Company: a conversation, not a pack */}
              <div className={cn("mt-5 flex flex-col gap-5 p-6 md:flex-row md:items-center md:justify-between md:p-7", CARD)}>
                <div className="flex items-start gap-4">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-secondary">
                    <Building2 className="h-5 w-5" aria-hidden />
                  </span>
                  <div>
                    <h3 className="font-display text-2xl font-semibold tracking-[-0.03em]">Company</h3>
                    <p className="mt-1 max-w-xl text-sm text-muted-foreground">
                      For teams and brands: bulk credits, apps built for your business, and your own version of a store app. We set it up with you.
                    </p>
                  </div>
                </div>
                <Link to="/about#contact" className={cn(BTN_OUTLINE, "h-11 shrink-0 px-5")}>
                  Talk to us <ArrowRight className="h-4 w-4" aria-hidden />
                </Link>
              </div>

              {/* Smaller top-ups */}
              <div className="mt-10">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Small top-ups</p>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  {CREDIT_PACKS.filter((p) => !p.badge && (currency === "INR" || p.usd != null)).map((p) => {
                    const bonus = bonusCredits(p);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => buyPack(p.id)}
                        disabled={busyPack === p.id}
                        className={cn("group flex items-center justify-between rounded-2xl border border-border bg-card px-5 py-4 text-left transition hover:-translate-y-0.5 hover:shadow-soft disabled:opacity-60", FOCUS_RING)}
                      >
                        <span>
                          <span className="block font-display text-xl font-semibold">{formatPrice(p, currency)}</span>
                          <span className="text-sm text-muted-foreground">
                            {(p.credits + bonus).toLocaleString("en-IN")} credits{bonus > 0 ? ` (incl. ${bonus} bonus)` : ""}
                          </span>
                        </span>
                        {busyPack === p.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" aria-hidden />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <div className={cn("mt-8 max-w-xl p-5 shadow-soft", CARD)}>
              {/* iPhone app: credits are paid with Apple in-app purchase (docs/ios-app.md) */}
              <AppleCreditPacks onNeedLogin={() => setLoginOpen(true)} onBought={(credits) => navigate(`/credits/success?credits=${credits}`)} />
            </div>
          )}
        </section>

        {/* Wallet snapshot */}
        {user ? (
          <div className={cn("mt-10 flex flex-wrap items-center justify-between gap-4 p-5", CARD)}>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Your credits</p>
              <p className="flex items-center gap-2 font-display text-4xl font-semibold tabular-nums">
                <Zap className="h-6 w-6 text-[#A78BFA]" aria-hidden />
                {walletLoading ? "—" : total}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                <span className="tabular-nums">{free}</span> free · <span className="tabular-nums">{paid}</span> paid
              </p>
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

        {/* How credits work */}
        <ol className="mt-10 grid gap-3 sm:grid-cols-3">
          {[
            { t: "Every app shows its price", s: "Browser apps use 1 credit, AI apps start at 2. Bigger jobs show more." },
            { t: "Credits only when it works", s: "If an app fails, you are not charged." },
            { t: "Free to start", s: "50 free credits when you sign up, 50 more after your first run." },
          ].map((x, i) => (
            <li key={x.t} className={cn("flex gap-3 p-5", CARD)}>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary font-display font-semibold text-primary-foreground">{i + 1}</span>
              <span>
                <span className="block font-semibold">{x.t}</span>
                <span className="block text-sm text-muted-foreground">{x.s}</span>
              </span>
            </li>
          ))}
        </ol>

        {/* Coupon */}
        <Collapsible open={couponOpen} onOpenChange={setCouponOpen} className={cn("mt-6", !canBuyInThisApp() && "hidden")}>
          <CollapsibleTrigger asChild>
            <Button variant="ghost" size="sm">
              <ChevronDown className={`h-4 w-4 transition-transform ${couponOpen ? "rotate-180" : ""}`} />
              Have a coupon code?
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="mt-2 flex max-w-sm gap-2">
              <Input placeholder="Enter coupon" value={couponCode} onChange={(e) => setCouponCode(e.target.value)} disabled={couponBusy} />
              <button
                type="button"
                onClick={handleCoupon}
                disabled={couponBusy || !couponCode.trim()}
                className={cn(BTN_PRIMARY, "h-11 disabled:opacity-60")}
              >
                {couponBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Apply"}
              </button>
            </div>
          </CollapsibleContent>
        </Collapsible>

        {/* Websites and cards */}
        <section className="mt-12 grid gap-5 md:grid-cols-2">
          <Link to="/websites" className={cn("block p-6 transition hover:-translate-y-0.5", CARD)}>
            <p className="font-display text-xl font-bold">Websites</p>
            <p className="mt-1 text-zinc-600 dark:text-zinc-400">Paid once per design, online for a year. The price is on each design.</p>
          </Link>
          <Link to="/cards" className={cn("block p-6 transition hover:-translate-y-0.5", CARD)}>
            <p className="font-display text-xl font-bold">Cards and invites</p>
            <p className="mt-1 text-zinc-600 dark:text-zinc-400">Paid once per card. The price is on each design.</p>
          </Link>
        </section>

        {/* Trust */}
        <div className="mt-10 grid gap-4 text-[15px] text-zinc-700 dark:text-zinc-300 sm:grid-cols-3">
          <div className="flex items-start gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-orange-600 dark:text-orange-400" /> No recurring charges, ever.</div>
          <div className="flex items-start gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-orange-600 dark:text-orange-400" /> Credits are used only when an app works.</div>
          {canBuyInThisApp() && <div className="flex items-start gap-2"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-orange-600 dark:text-orange-400" /> Secure payments with UPI, cards or netbanking in India, and cards in US dollars worldwide.</div>}
        </div>
      </main>
      <LoginPromptDialog open={loginOpen} onOpenChange={setLoginOpen} returnTo={pendingPack ? `/credits?pack=${pendingPack}` : "/credits"} />
    </ModernPage>
  );
};

export default Credits;
