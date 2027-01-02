import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CONTAINER_CLASS } from "@/components/Container";
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, Check, ChevronDown, Eye, Loader2, PencilLine, RotateCcw, Eraser } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { LoginPromptDialog } from "@/components/auth/LoginPromptDialog";
import { PageSeo } from "@/components/seo/PageSeo";
import { getProduct } from "@/instant/catalog";
import { ProductRenderer } from "@/instant/renderers";
import { DesignRail, styleLabel } from "@/instant/DesignPreview";
import { FieldInput } from "@/instant/builder/FieldInput";
import { clearDraft, clearPaying, markPaying, readDraft, readFullDraft, wasPaying, writeDraft, type Draft } from "@/instant/draftStore";
import { FieldMemory } from "@/apps/shell/FieldMemory";
import { ContinueButton, StepBody, StepProgress, showField, useSteps } from "@/apps/shell/steps";
import { summaryLine } from "@/apps/shell/stepLogic";
import { useProducts } from "@/instant/useProducts";
import { useRefreshWallet, useWallet } from "@/hooks/useWallet";
import { fmtCredits } from "@/lib/creditRate";
import { CheckoutError, checkout, createPage, getMyPage, getShop, rememberShop, republish, savePage, tagShopOnce, uploadContentImages, publishPrepaid, payPageWithCredits } from "@/instant/api";
import { isMobile, pageUrlFor, titleOf } from "@/instant/util";
import type { Content, Field, Product } from "@/instant/types";
import { cn } from "@/lib/utils";
import { PhoneMockup } from "@/components/ui/phone-mockup";
import { FlowSteps } from "@/components/brand/FlowSteps";
import { WEBSITE_CATEGORIES } from "@/components/brand/nav";
import { FindBusinessOnMaps } from "@/components/live/FindBusinessOnMaps";
import { placeToBuilderContent } from "@/lib/placeFill";
import type { ImportedPlace, ImportedReview } from "@/lib/mindcase";

// Field types whose `max` is a number of characters (on others it counts items or photos).
const TEXT_TYPES: string[] = ["text", "textarea", "phone", "email", "url"];
const fieldMax = (p: Product, id: string) => p.steps.flatMap((s) => s.fields).find((f) => f.id === id)?.max;
// ?sender= and ?recipient= are ordinary URL text (the iOS keyboard and "make your own" both encode them
// normally), so hyphens and plus signs in a name are kept. Only ?to= on a card uses "-" for spaces.
const plainName = (raw: string | null) => (raw ?? "").replace(/[<>{}\\]/g, "").replace(/\s+/g, " ").trim().slice(0, 30);

const SAMPLE_GUARDED = ["reviews", "rating", "reviews_count", "team", "stats"];

/** What is wrong with each field as it stands, by field id. */
function problems(p: Product, c: Content): Record<string, string> {
  const errors: Record<string, string> = {};
  p.steps.forEach((s) => s.fields.forEach((f: Field) => {
    const v = c[f.id];
    let e = "";
    if (f.required && (v == null || String(v).trim() === "")) e = "Required";
    else if (f.type === "phone" && v && !isMobile(v)) e = "Enter a 10-digit mobile number";
    else if (f.max && TEXT_TYPES.includes(f.type) && typeof v === "string" && v.length > f.max) e = `Keep this to ${f.max} characters (it has ${v.length}).`;
    else if (f.type === "phone" && v && String(v).replace(/\D/g, "").endsWith("9000000000")) e = "Replace the sample number with your own";
    // Example reviews, ratings and people must never go live as if they were real.
    else if (SAMPLE_GUARDED.includes(f.id) && v && JSON.stringify(v) === JSON.stringify(p.sample[f.id]) && (!Array.isArray(v) || v.length > 0))
      e = "This is sample text. Replace it with your real details, or clear it.";
    if (e) errors[f.id] = e;
  }));
  return errors;
}

const isEmpty = (v: unknown) => (Array.isArray(v) ? v.length === 0 : v == null || String(v).trim() === "");

/** A finished step in one line: "Priya · Happy Birthday · 3 photos". Photos and lists are counted, never spelled out. */
function stepSummary(fields: Field[], c: Content): string {
  return summaryLine(fields.map((f) => {
    const v = c[f.id];
    if (isEmpty(v) || f.type === "toggle") return "";
    if (f.type === "photo") return "Photo added";
    if (Array.isArray(v)) return `${v.length} ${f.type === "gallery" ? "photo" : f.itemLabel ?? "item"}${v.length === 1 ? "" : "s"}`;
    return typeof v === "string" || typeof v === "number" ? String(v) : "";
  })) || "Nothing added";
}

// /create/:productId is kept only so old bookmarks and shared links still work: the 7-step form
// editor now lives at /make/:productId (step 2 of its wizard — see ProductPromo.tsx), so this just
// forwards there with the query string (design, page, publish, …) intact.
export default function Builder() {
  const { productId = "" } = useParams();
  const location = useLocation();
  return <Navigate to={`/make/${productId}${location.search}`} replace />;
}

export function BuilderInner({ product, onBack }: { product: Product; onBack: () => void }) {
  const [params, setParams] = useSearchParams();
  const editId = params.get("page");
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user, loading: authLoading } = useAuth();
  const { list, loading: productsLoading } = useProducts();
  // Websites and cards are paid in credits only. Short of credits, the person buys a pack and comes back.
  const listed = list.find((l) => l.product.id === product.id);
  const { total: balance, wallet, isLoading: walletLoading } = useWallet();
  const refreshWallet = useRefreshWallet();
  const needCredits = listed?.credits ?? 0;
  const canPayCredits = !!user && needCredits > 0 && balance >= needCredits;
  // ?design=<theme id> opens a specific design (used by the kit links), unless a saved page is being edited.
  const wantedDesign = params.get("design");
  // The form's starting point for one person: their own draft on this device (drafts are kept per
  // account, so another account on this browser starts blank), else a guest's draft they sign in from
  // (the sign-in round trip), else the sample, with any ?sender= / ?shop= prefills laid over it.
  const startFor = useCallback((owner: string | undefined): Draft => {
    const fresh: Draft = { variantId: product.themes[0].id, content: { ...product.sample } };
    const saved = editId ? null : readDraft(product.id, owner);
    const base = saved ?? fresh;
    const withDesign = wantedDesign && !editId && product.themes.some((t) => t.id === wantedDesign) ? { ...base, variantId: wantedDesign } : base;
    if (editId) return withDesign;
    // From a card ("make your own"): ?sender=<their name>. From a shop's QR: ?shop=<shop slug>.
    // From the iOS keyboard: ?sender=, ?recipient=, ?message= pre-fill those fields.
    const cap = (id: string, v: string) => { const m = fieldMax(product, id); return m ? v.slice(0, m) : v; };
    const sender = cap("sender", plainName(params.get("sender")));
    const recipient = cap("recipient", plainName(params.get("recipient")));
    const message = params.get("message") ? cap("message", params.get("message")!) : null;
    const shop = params.get("shop");
    const extra: Content = {};
    if (sender && product.steps.some((st) => st.fields.some((f) => f.id === "sender"))) extra.sender = sender;
    if (recipient && product.steps.some((st) => st.fields.some((f) => f.id === "recipient"))) extra.recipient = recipient;
    if (message && product.steps.some((st) => st.fields.some((f) => f.id === "message"))) extra.message = message;
    if (shop && /^[a-z0-9][a-z0-9-]{1,40}$/.test(shop) && product.family === "festival") extra.shop = shop;
    return Object.keys(extra).length ? { ...withDesign, content: { ...withDesign.content, ...extra } } : withDesign;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product]);
  const initialOwner = useRef(user?.id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const initial = useMemo<Draft>(() => startFor(user?.id), [startFor]);
  const [variantId, setVariantId] = useState(initial.variantId);
  const [content, setContent] = useState<Content>(initial.content);
  const [pageId, setPageId] = useState<string | undefined>(editId ?? initial.pageId);
  const [published, setPublished] = useState<{ slug: string } | null>(null);
  // An offline page ("Take offline" on My pages) is still paid for: editing it puts it back online for free.
  const [offline, setOffline] = useState(false);
  // A draft with many photos keeps them in IndexedDB; publishing waits until they are back (see below).
  const [draftReady, setDraftReady] = useState(() => !!editId || (!authLoading && !initial.idb));
  // Which step has its "More details" fold open.
  const [moreOpen, setMoreOpen] = useState(-1);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [tab, setTab] = useState<"edit" | "preview">("edit");
  const [busy, setBusy] = useState<string | null>(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const theme = product.themes.find((t) => t.id === variantId) ?? product.themes[0];

  // One step on the page at a time. The form starts with example text in every field, so for placing someone who comes
  // back only what differs from the example, or a step they had already passed, counts as theirs.
  const passed = useRef(editId ? product.steps.length - 1 : initial.reached ?? 0);
  const wrong = useMemo(() => problems(product, content), [product, content]);
  const steps = useSteps(product.steps.map((st, i) => {
    const changed = (f: Field) => JSON.stringify(content[f.id] ?? "") !== JSON.stringify(product.sample[f.id] ?? "");
    const ok = !st.fields.some((f) => wrong[f.id]);
    const theirs = st.fields.some((f) => changed(f) && !isEmpty(content[f.id]));
    return { id: `step-${i}`, ok, filled: theirs || (passed.current > 0 && i <= passed.current), settled: ok && (i < passed.current || (theirs && st.fields.every((f) => !f.required || changed(f)))) };
  }));
  // A draft, or ?sender= and the like, filled something in: open where the person left off.
  useEffect(() => {
    if (!editId) steps.arrive();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A shop QR: remember the shop for this person, and show its name so they can keep or remove the offer.
  const shopSlug = typeof content.shop === "string" ? content.shop : null;
  const [shopName, setShopName] = useState<string | null>(null);
  useEffect(() => {
    const qs = params.get("shop");
    if (qs && /^[a-z0-9][a-z0-9-]{1,40}$/.test(qs)) rememberShop(qs);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (user) tagShopOnce(); }, [user]);
  useEffect(() => {
    if (!shopSlug) { setShopName(null); return; }
    getShop(shopSlug).then((s) => setShopName(s?.name ?? null), () => setShopName(null));
  }, [shopSlug]);

  // Once sign-in has loaded, the form shows this person's own draft (the first render may have run
  // before it knew who is signed in). A draft with many photos lives in IndexedDB: bring its photos
  // back, and keep publishing and autosave waiting until they are (draftReady).
  const loadedFor = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (editId) { setDraftReady(true); return; }
    if (authLoading) return;
    const owner = user?.id;
    if (loadedFor.current === (owner ?? null)) return;
    loadedFor.current = owner ?? null;
    if (owner !== initialOwner.current) {
      const start = startFor(owner);
      setContent(start.content); setVariantId(start.variantId); setPageId(start.pageId);
      passed.current = start.reached ?? 0;
      steps.arrive();
      initialOwner.current = owner;
    }
    if (!readDraft(product.id, owner)?.idb) { setDraftReady(true); return; }
    setDraftReady(false);
    readFullDraft(product.id, owner).then((d) => {
      if (!d || loadedFor.current !== (owner ?? null)) return; // someone else signed in meanwhile
      setContent(d.content);
      passed.current = d.reached ?? 0;
      steps.arrive();
      setVariantId(wantedDesign && product.themes.some((t) => t.id === wantedDesign) ? wantedDesign : d.variantId);
    }).finally(() => { if (loadedFor.current === (owner ?? null)) setDraftReady(true); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, user?.id, product.id, editId]);

  // Editing an existing page: load it from the database.
  useEffect(() => {
    if (!editId || !user) return;
    getMyPage(editId).then((row) => {
      if (!row || row.product_id !== product.id) return;
      setContent(row.content); setVariantId(row.variant_id); setPageId(row.id);
      steps.unlockAll();
      if ((row.status === "published" || row.status === "unpublished") && row.slug) {
        setPublished({ slug: row.slug });
        setOffline(row.status === "unpublished");
      }
    }).catch(() => toast({ title: "Couldn't open that page", variant: "destructive" }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editId, user, product.id, toast]);

  useEffect(() => {
    if (!user) return;
    supabase.rpc("has_role", { _user_id: user.id, _role: "admin" }).then(({ data }) => setIsAdmin(!!data));
  }, [user]);

  // Autosave the draft on this device.
  const reached = steps.reached;
  useEffect(() => {
    if (editId) return;
    if (authLoading || !draftReady) return; // don't overwrite a saved draft before it has been checked and restored
    const t = setTimeout(() => { void writeDraft(product.id, { variantId, content, pageId, ownerId: user?.id, reached }); }, 400);
    return () => clearTimeout(t);
  }, [product.id, variantId, content, pageId, editId, user?.id, authLoading, draftReady, reached]);

  const set = (id: string, v: unknown) => { setContent((c) => ({ ...c, [id]: v })); if (errors[id]) setErrors((e) => { const n = { ...e }; delete n[id]; return n; }); };

  const revealRef = useRef(steps.reveal);
  revealRef.current = steps.reveal;
  /** "Continue" on step i: its own fields have to be right first. */
  const advance = (i: number) => {
    const ids = product.steps[i].fields.map((f) => f.id).filter((id) => wrong[id]);
    if (ids.length) {
      setErrors((e) => ({ ...e, ...Object.fromEntries(ids.map((id) => [id, wrong[id]])) }));
      showField(`field-${ids[0]}`);
      return;
    }
    steps.next(i);
  };

  const publish = useCallback(async (free = false) => {
    const bad = problems(product, content);
    const badStep = product.steps.findIndex((st) => st.fields.some((f) => bad[f.id]));
    if (badStep >= 0) { setErrors(bad); setTab("edit"); revealRef.current(badStep); showField(`field-${product.steps[badStep].fields.find((f) => bad[f.id])!.id}`); toast({ title: "A few details are missing", description: "Fill the highlighted fields to publish." }); return; }
    if (!user) {
      await writeDraft(product.id, { variantId, content, pageId, reached });
      try { localStorage.setItem("auth_redirect_to", `/make/${product.id}?publish=1`); } catch { /* ignore */ }
      setLoginOpen(true); return;
    }
    try {
      setBusy("Saving your page…");
      let id = pageId;
      // A page id carried in this device's draft must still be this person's own unpublished draft.
      // Otherwise (deleted, already published, another account's) start a new page, so a new card is never
      // written over a live one and a stale id never blocks publishing.
      if (id && !editId) {
        const row = await getMyPage(id);
        const mine = row && row.owner_id === user.id && row.product_id === product.id;
        if (mine && row.status === "published" && wasPaying(id)) {
          // A payment from this device went through but its answer was lost: the page is already live and
          // paid for, so finish here instead of making a new page and charging again.
          clearPaying(id); clearDraft(product.id, user.id); refreshWallet();
          toast({ title: "Your page is live" });
          navigate(`/create/done/${id}`); return;
        }
        if (!mine || !["draft", "pending_payment"].includes(row.status)) id = undefined;
      }
      const title = titleOf(product, content);
      if (!id) { const row = await createPage(user.id, product.id, variantId, title, {}); id = row.id; setPageId(id); }
      setBusy("Uploading photos…");
      const uploaded = await uploadContentImages(user.id, id, content);
      setContent(uploaded);
      await savePage(id, variantId, title, uploaded);
      // Only a new page's draft lives on this device; editing a saved page never touches it.
      if (!editId) await writeDraft(product.id, { variantId, content: uploaded, pageId: id, ownerId: user.id, reached });

      if (published) {
        setBusy(offline ? "Putting your page back online…" : "Updating your live page…");
        const r = await republish(id);
        if (!r.ok) throw new Error(r.reason === "expired" ? "This page's year online has ended. Renew it from My pages." : "Couldn't update the live page.");
        checkout({ action: "updated", page_id: id }).catch(() => undefined); // WhatsApp + email confirmation
        toast({ title: offline ? "Your page is back online" : "Live page updated" });
        navigate(`/create/done/${id}`); return;
      }

      // The ₹999 kit prepays one business website and one visiting card. If this
      // page is covered by an unused one, it publishes free and no payment opens.
      setBusy("Checking your kit…");
      const prepaid = await publishPrepaid(id);
      if (prepaid?.ok) {
        clearDraft(product.id, user.id);
        toast({ title: "Published with your kit", description: "This one was already paid for." });
        navigate(`/create/done/${id}`); return;
      }

      if (needCredits > 0 && !free) {
        // Not enough credits: the page and draft are saved, so after buying it opens here and publishes.
        const toCredits = (have: number) => {
          setBusy(null);
          toast({ title: `This needs ${fmtCredits(needCredits)}`, description: `You have ${fmtCredits(have)}. Buy credits and you'll come straight back to publish.` });
          navigate(`/credits?next=${encodeURIComponent(`/make/${product.id}?publish=1`)}`); // the saved draft carries the page id
        };
        // The balance on this page can lag (it reads 0 while the wallet loads), so only a loaded, short
        // balance skips straight to buying; otherwise the server decides.
        if (wallet && !canPayCredits) { toCredits(balance); return; }
        setBusy("Paying with credits…");
        markPaying(id);
        try {
          const paid = await payPageWithCredits(id);
          clearPaying(id);
          if (paid.published) {
            clearDraft(product.id, user.id);
            refreshWallet();
            toast({ title: paid.charged ? `${fmtCredits(paid.charged)} used` : "Your page is live", description: paid.charged ? "Your page is live." : undefined });
            navigate(`/create/done/${id}`); return;
          }
        } catch (e) {
          if (e instanceof CheckoutError && e.status === 402) { clearPaying(id); refreshWallet(); toCredits(balance); return; }
          // Paying with credits is one database transaction (charge, order, publish), so a failure means
          // nothing was charged. If it did go through and only the answer was lost, the page is live: check.
          refreshWallet();
          const now = await getMyPage(id).catch(() => null);
          if (now?.status === "published") {
            clearPaying(id); clearDraft(product.id, user.id);
            toast({ title: "Your page is live" });
            navigate(`/create/done/${id}`); return;
          }
          // Still unknown (offline): the paying mark stays, so the next Publish checks the page before paying.
          throw e;
        }
      }

      // Free products, and admins testing with "Publish free".
      setBusy("Publishing…");
      const order = await checkout({ action: "create", page_id: id, free });
      if (order.published) { clearDraft(product.id, user.id); refreshWallet(); navigate(`/create/done/${id}`); return; }
      throw new Error("Couldn't publish. Please try again.");
    } catch (e) {
      setBusy(null);
      toast({ title: "Couldn't publish", description: e instanceof Error ? e.message : "Please try again.", variant: "destructive" });
    }
  }, [product, content, user, variantId, pageId, published, offline, editId, navigate, toast, canPayCredits, needCredits, balance, wallet, refreshWallet, reached]);

  // Coming back from sign-in with ?publish=1 continues straight to checkout.
  useEffect(() => {
    // Wait for what publishing reads: the price (product list), the wallet, and a big draft's photos.
    const ready = user && !busy && draftReady && !productsLoading && !walletLoading;
    if (params.get("publish") === "1" && ready) { params.delete("publish"); setParams(params, { replace: true }); publish(); }
  }, [params, user, busy, publish, setParams, draftReady, productsLoading, walletLoading]);

  const isSite = (WEBSITE_CATEGORIES as readonly string[]).includes(product.category);
  const cta = published ? (offline ? "Put back online" : "Update live page") : needCredits ? `Use ${fmtCredits(needCredits)} and publish` : "Publish free";
  // The phone's bottom bar is narrow, so it gets a shorter label.
  const ctaShort = published ? (offline ? "Put back online" : "Update live page") : needCredits ? `Publish · ${fmtCredits(needCredits)}` : "Publish free";

  return (
    <div className="min-h-screen bg-background">
      <PageSeo title={`Create a ${product.name} | EZYOURLIFE`} description={product.description} path={`/make/${product.id}`} />
      <header className="sticky top-0 z-40 border-b-2 border-ink bg-card">
        <div className="container mx-auto px-4 h-16 flex items-center gap-3">
          <button type="button" onClick={onBack} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-ink bg-card shadow-soft hover:bg-sun" aria-label="Back to the design"><ArrowLeft className="h-5 w-5" /></button>
          <div className="min-w-0 flex-1">
            <p className="truncate font-bold">{product.glyph} {product.name}</p>
            <p className="truncate text-xs text-muted-foreground">{published ? `Live at ${pageUrlFor(published.slug).replace("https://", "")}` : `${needCredits ? `${fmtCredits(needCredits)}, paid once${user ? ` · you have ${fmtCredits(balance)}` : ""}` : "Free"} · online for a year`}</p>
          </div>
          {steps.atEnd && <Button className="hidden h-11 md:inline-flex" disabled={!!busy || !draftReady} onClick={() => publish()}>{busy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Check className="h-4 w-4 mr-2" />}{busy ?? cta}</Button>}
        </div>
      </header>
      <div className={cn(CONTAINER_CLASS, "pt-5")}>
        <FlowSteps flow={isSite ? "website" : "card"} step={2} className="max-w-3xl" />
      </div>

      {/* grid-cols-1 on the section is what keeps it phone-wide: without it the column grows to its widest
          child's minimum width and the whole page ends up wider than the screen. overflow-x-clip is the safety net. */}
      <div className={cn(CONTAINER_CLASS, "grid grid-cols-1 gap-8 overflow-x-clip py-6 pb-32 md:grid-cols-[minmax(0,1fr)_420px] md:pb-10")}>
        <section className={cn("grid grid-cols-1 gap-6 content-start min-w-0", tab === "preview" && "hidden md:grid")} aria-label="Edit">
          <div className="grid gap-2">
            <h1 className="font-display text-2xl font-extrabold md:text-3xl">{product.name}</h1>
            <p className="text-[16px] text-muted-foreground">{product.description}</p>
            <p className="text-sm font-semibold">
              <span className="md:hidden">Fill one step at a time. Tap Preview any time to see your {isSite ? "website" : "card"}.</span>
              <span className="hidden md:inline">Fill one step at a time on the left. Your {isSite ? "website" : "card"} changes on the right as you type.</span>
            </p>
          </div>

          {shopSlug && shopName && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-ink bg-sun px-4 py-3">
              <p className="text-sm font-semibold">Your card will carry {shopName}'s Diwali offer at the bottom.</p>
              <Button type="button" variant="outline" size="sm" className="border-2 border-ink bg-card" onClick={() => setContent((c) => { const n = { ...c }; delete n.shop; return n; })}>Remove offer</Button>
            </div>
          )}

          <div className="grid gap-2">
            <p className="text-sm font-bold">Choose a design <span className="font-semibold text-muted-foreground">· {theme.name}, {styleLabel(theme).toLowerCase()} ({product.themes.findIndex((t) => t.id === theme.id) + 1} of {product.themes.length})</span></p>
            <DesignRail product={product} value={theme.id} onChange={setVariantId} />
          </div>

          {/* Local business websites: "Find my business on Google Maps" fills the form's own fields from the listing. */}
          {product.category === "business" && (
            <div className="rounded-3xl border-2 border-ink bg-card p-4 shadow-soft md:p-5">
              <FindBusinessOnMaps
                idPrefix={`make-${product.id}`}
                look="block"
                onFound={(place: ImportedPlace, reviews: ImportedReview[]) => {
                  const ids = new Set(product.steps.flatMap((st) => st.fields.map((f) => f.id)));
                  setContent((c) => {
                    const fill = placeToBuilderContent(place, reviews, c, typeof product.sample.whatsapp === "string" ? product.sample.whatsapp : undefined);
                    return { ...c, ...Object.fromEntries(Object.entries(fill).filter(([k]) => ids.has(k))) };
                  });
                  toast({ title: `Filled in from Google Maps: ${place.name}`, description: "Check each step before you publish." });
                }}
              />
            </div>
          )}

          {/* One step at a time (src/apps/shell/steps.tsx): the next one appears when this one is right, a finished one
              folds to a line, and a missing field opens the step it is in. */}
          <FieldMemory className="grid grid-cols-1 gap-3">
            <StepProgress steps={steps} />
            {product.steps.map((st, i) => {
              const view = steps.at(i);
              if (!view.shown) return null;
              const isOpen = view.open;
              const errs = st.fields.filter((f) => errors[f.id]).length;
              const line = errs ? `${errs} to fix` : !isOpen && view.done ? stepSummary(st.fields, content) : "";
              return (
                <div key={st.title} id={`step-${i}`} data-step={view.n} className={cn("scroll-mt-24 rounded-3xl border-2 bg-card transition-shadow", i > 0 && "step-in", errs ? "border-destructive" : "border-ink", isOpen ? "shadow-block" : "shadow-soft")}>
                  <button type="button" id={`step-head-${i}`} data-step-head aria-expanded={isOpen} aria-controls={`step-body-${i}`} onClick={view.toggle}
                    className="flex w-full items-center gap-3 rounded-3xl px-4 py-4 text-left md:px-5">
                    <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-ink text-sm font-bold tabular-nums", errs ? "bg-destructive text-white" : view.done ? "bg-emerald-600 text-white" : isOpen ? "bg-ink text-cream" : "bg-card")}>
                      {errs ? "!" : view.done ? <><Check className="h-4 w-4" aria-hidden /><span className="sr-only">Done</span></> : view.n}
                    </span>
                    <span className="grid min-w-0 flex-1">
                      <span className="truncate font-bold">{st.title}</span>
                      {line && <span className={cn("truncate text-xs font-semibold", errs ? "text-destructive" : "text-muted-foreground")}>{line}</span>}
                    </span>
                    <ChevronDown className={cn("h-5 w-5 shrink-0 transition-transform", isOpen && "rotate-180")} aria-hidden="true" />
                  </button>
                  <StepBody id={`step-body-${i}`} labelledBy={`step-head-${i}`} open={isOpen} className="grid grid-cols-1 gap-5 border-t-2 border-ink/15 px-4 pb-5 pt-4 md:px-5">
                      {st.hint && <p className="-mt-1 text-sm text-muted-foreground">{st.hint}</p>}
                      {(() => {
                        // A long step shows its first fields and anything required or wrong; the other optional
                        // fields sit in one "More details" fold, so the step never feels like a long form.
                        const long = st.fields.length > 5;
                        const main = st.fields.filter((f, k) => !long || k < 4 || f.required || errors[f.id]);
                        const more = st.fields.filter((f) => !main.includes(f));
                        const input = (f: Field) => <div key={f.id} id={`field-${f.id}`} className="min-w-0"><FieldInput field={f} value={content[f.id]} onChange={(v) => set(f.id, v)} error={errors[f.id]} /></div>;
                        return (
                          <>
                            {main.map(input)}
                            {more.length > 0 && (
                              <details className="group rounded-2xl border bg-muted/20" onToggle={(e) => { const o = (e.currentTarget as HTMLDetailsElement).open; setMoreOpen((m) => (o ? i : m === i ? -1 : m)); }} open={moreOpen === i}>
                                <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
                                  <span className="grid min-w-0 flex-1">
                                    <span className="text-sm font-bold">More details <span className="font-semibold text-muted-foreground">· optional</span></span>
                                    <span className="truncate text-xs text-muted-foreground">{more.map((f) => f.label).join(", ")}</span>
                                  </span>
                                  <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
                                </summary>
                                <div className="grid gap-5 border-t px-4 pb-4 pt-4">{more.map(input)}</div>
                              </details>
                            )}
                          </>
                        );
                      })()}
                      {!view.last ? (
                        <ContinueButton to={view.n + 1} onClick={() => advance(i)} className="mt-0" />
                      ) : (
                        // On a phone the bottom bar already carries the publish button, so it isn't repeated here.
                        <>
                          <Button className="hidden h-11 md:inline-flex" disabled={!!busy || !draftReady} onClick={() => publish()}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}{busy ?? cta}</Button>
                          <p className="text-sm font-semibold text-muted-foreground md:hidden">All set. Check Preview, then publish below.</p>
                        </>
                      )}
                  </StepBody>
                </div>
              );
            })}
          </FieldMemory>

          <div className="flex flex-wrap gap-2 text-sm">
            <Button variant="ghost" size="sm" onClick={() => { setContent((c) => ({ ...blank(product), ...(typeof c.shop === "string" && c.shop ? { shop: c.shop } : {}) })); setErrors({}); passed.current = 0; steps.reset(); }}><Eraser className="h-4 w-4" /> Clear the example text</Button>
            <Button variant="ghost" size="sm" onClick={() => { setContent({ ...product.sample }); setErrors({}); steps.unlockAll(); }}><RotateCcw className="h-4 w-4" /> Bring back the example</Button>
            {isAdmin && !published && <Button variant="outline" size="sm" disabled={!!busy || !draftReady} onClick={() => publish(true)}>Publish free (admin test)</Button>}
          </div>
        </section>

        <aside className={cn("self-start md:sticky md:top-20", tab === "edit" && "hidden md:block")} aria-label="Live preview">
          <p className="mb-3 hidden items-center gap-2 text-sm font-bold md:flex"><Eye className="h-4 w-4" /> Live preview · this is what people will see</p>
          <PhoneMockup className="max-w-[400px]" screenBg={theme.c.bg} screenFg={theme.c.tx} screenClassName="h-[calc(100svh-254px)] md:h-[min(686px,calc(100dvh-196px))]" screenStyle={{ ["--ip-vh" as string]: "640px" }}>
            <div className="h-full overflow-y-auto overflow-x-hidden">
              <ProductRenderer product={product} theme={theme} content={content} mode="preview" pageUrl={pageUrlFor(published?.slug)} />
            </div>
          </PhoneMockup>
        </aside>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-40 flex items-center gap-3 border-t-2 border-ink bg-card px-4 pb-[calc(12px+env(safe-area-inset-bottom,0px))] pt-3 md:hidden">
        <div className="flex shrink-0 rounded-xl border-2 border-ink bg-sand p-1">
          <button type="button" onClick={() => setTab("edit")} aria-pressed={tab === "edit"} className={cn("inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm font-bold", tab === "edit" && "bg-ink text-cream")}><PencilLine className="h-4 w-4" /> Edit</button>
          <button type="button" onClick={() => setTab("preview")} aria-pressed={tab === "preview"} className={cn("inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm font-bold", tab === "preview" && "bg-ink text-cream")}><Eye className="h-4 w-4" /> Preview</button>
        </div>
        {steps.atEnd ? (
          <Button className="h-12 min-w-0 flex-1 px-3" disabled={!!busy || !draftReady} onClick={() => publish()}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}<span className="truncate">{busy ? "Working…" : ctaShort}</span></Button>
        ) : (
          <p className="min-w-0 flex-1 text-right text-sm font-bold tabular-nums">Step {(steps.open >= 0 ? steps.open : steps.reached) + 1} of {steps.count}</p>
        )}
      </nav>

      <LoginPromptDialog open={loginOpen} onOpenChange={setLoginOpen} returnTo={`/make/${product.id}?publish=1`} />
    </div>
  );
}

function blank(p: Product): Content {
  const c: Content = {};
  p.steps.forEach((s) => s.fields.forEach((f) => { if (f.type === "toggle") c[f.id] = p.sample[f.id] ?? true; if (f.type === "days") c[f.id] = p.sample[f.id]; if (f.type === "time") c[f.id] = p.sample[f.id]; }));
  return c;
}
