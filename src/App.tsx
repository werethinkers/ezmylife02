import { CONTAINER_CLASS } from "@/components/Container";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useLocation, Navigate } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { PageLoading, RouteBoundary } from "@/components/RouteBoundary";
import { LegacyShell } from "@/components/modern/LegacyShell";
import { LEGACY_PATHS, followsTheme, useModernTheme } from "@/components/modern/theme";
import { ToolAccessGuard } from "@/components/ToolAccessGuard";
import { AnimatePresence, motion } from "framer-motion";
import { Suspense, lazy, useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { LoadingScreen } from "@/components/LoadingScreen";
import { usePageTracking } from "@/hooks/usePageTracking";
import { useRefCapture } from "@/hooks/useRefCapture";
import { QuickLookProvider } from "@/components/store/QuickLook";
import { MobileDock } from "@/components/MobileDock";
import { SkipLink } from "@/components/SkipLink";
import { cn } from "@/lib/utils";
import { featureRoutes } from "./featureRoutes";
import { MotionLayer } from "@/components/modern/motion/MotionLayer";
import { CommandSearchProvider } from "@/components/modern/CommandSearch";
import { prefetchStartupData } from "@/lib/startupData";
// The home page is part of the main bundle: lazy-loading it made the first visit wait for a second
// download after the app script, before anything on "/" could draw.
import Home from "./pages/Home";
// Tik, the website guide (help, "do it for me" agent and chat). Replaces the old help button.
const Guide = lazy(() => import("@/components/guide/Guide").then((m) => ({ default: m.Guide })));

const CreditPromptHost = lazy(() => import("@/components/wallet/CreditPromptHost"));
const DedicatedBulk = lazy(() => import("@/apps/bulk/DedicatedBulk"));

// While a page's code loads: the page's own background straight away (the modern pages in the visitor's light
// or dark choice, cream elsewhere, so never a flash of the other one), and a skeleton only after a short delay
// so cached/instant chunks don't flash one.
const DelayedFallback = () => {
  const { pathname } = useLocation();
  const { dark } = useModernTheme();
  const modern = followsTheme(pathname);
  const [show, setShow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShow(true), 200);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className={cn("min-h-screen", modern && dark ? "dark bg-[#0B0B0C]" : "bg-background")} aria-busy="true" aria-label="Loading">
      {show && (
        <div className="animate-pulse">
          <div className={CONTAINER_CLASS}>
            <div className="mt-2.5 h-[54px] rounded-full bg-zinc-200/60 dark:bg-zinc-800/60" />
          </div>
          <div className={cn(CONTAINER_CLASS, "space-y-6 py-12")}>
            <div className="h-5 w-40 rounded-full bg-zinc-200 dark:bg-zinc-800" />
            <div className="h-10 w-2/3 max-w-xl rounded-xl bg-zinc-200 dark:bg-zinc-800" />
            <div className="h-4 w-1/2 max-w-md rounded bg-zinc-200 dark:bg-zinc-800" />
            <div className="grid gap-4 pt-4 md:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-56 rounded-2xl border border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900" />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// Build cache buster v2

// Lazy load pages for better performance (all but Home, imported above)
const Tools = lazy(() => import("./pages/Tools"));
const ToolViewer = lazy(() => import("./pages/ToolViewer"));
const ToolPreview = lazy(() => import("./pages/ToolPreview"));
const About = lazy(() => import("./pages/About"));

const Auth = lazy(() => import("./pages/Auth"));
const AuthCallback = lazy(() => import("./pages/AuthCallback"));
const Profile = lazy(() => import("./pages/Profile"));
const Subscription = lazy(() => import("./pages/Subscription"));
const Credits = lazy(() => import("./pages/Credits"));
const CreditsSuccess = lazy(() => import("./pages/CreditsSuccess"));
const CreditsHistory = lazy(() => import("./pages/CreditsHistory"));
const NotFound = lazy(() => import("./pages/NotFound"));
const RefundPolicy = lazy(() => import("./pages/RefundPolicy"));

const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const AdminRedirect = lazy(() => import("./pages/AdminRedirect"));
const AdminUserDetail = lazy(() => import("./pages/AdminUserDetail"));
const SpeedyNotebook = lazy(() => import("./pages/SpeedyNotebook"));
const PromptMaster = lazy(() => import("./pages/PromptMaster"));
const GetExtension = lazy(() => import("./pages/GetExtension"));
const MobileShortcuts = lazy(() => import("./pages/MobileShortcuts"));
const StartupAnalyser = lazy(() => import("./pages/StartupAnalyser"));
const MeetNudge = lazy(() => import("./pages/MeetNudge"));
const GoogleBusinessApp = lazy(() => import("./apps/google-business/GoogleBusinessApp"));
const GoogleBusinessReview = lazy(() => import("./apps/google-business/pages/Review"));
const MeetNudgeGuestForm = lazy(() => import("./pages/MeetNudgeGuestForm"));
const Virasat = lazy(() => import("./pages/Virasat"));
const BulkJobs = lazy(() => import("./pages/BulkJobs"));
const BulkJobDetail = lazy(() => import("./pages/BulkJobDetail"));
const ProductVision360 = lazy(() => import("./pages/ProductVision360"));
const UseCaseLanding = lazy(() => import("./pages/UseCaseLanding"));
const IndustryLanding = lazy(() => import("./pages/IndustryLanding"));
const Explore = lazy(() => import("./pages/Explore"));
const PromoPage = lazy(() => import("./pages/PromoPage"));
const Kit = lazy(() => import("./pages/Kit"));
const OAuthConsent = lazy(() => import("./pages/OAuthConsent"));
const CreateGallery = lazy(() => import("./pages/instant/CreateGallery"));
const Builder = lazy(() => import("./pages/instant/Builder"));
const PublishedPage = lazy(() => import("./pages/instant/PublishedPage"));
const PublishDone = lazy(() => import("./pages/instant/PublishDone"));
const ProductPromo = lazy(() => import("./pages/instant/ProductPromo"));
const MyPages = lazy(() => import("./pages/instant/MyPages"));
const PageLeads = lazy(() => import("./pages/instant/PageLeads"));




const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      gcTime: 30 * 60 * 1000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      retry: 1,
    },
  },
});

// Ask for the store's data as soon as the app script runs, in parallel, not after each page draws.
prefetchStartupData(queryClient);

/**
 * Keeps <html data-boot> (the first-paint colour set in index.html) in step with what is on screen: "dark" only on
 * a page that follows the theme while the visitor has chosen dark, "light" otherwise. Runs on the first page too
 * (a page built as dark must not stay dark for a light visitor), on every route change and on every theme toggle,
 * so index.html's boot-only rules never outlive the first paint.
 */
function useBootColour(pathname: string) {
  const { dark } = useModernTheme();
  useLayoutEffect(() => {
    document.documentElement.setAttribute("data-boot", followsTheme(pathname) && dark ? "dark" : "light");
  }, [pathname, dark]);
}

/** Mounts its children once the browser is idle after the first paint, so they never compete with the page. */
function AfterFirstPaint({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const w = window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(() => setReady(true), { timeout: 2500 });
      return () => w.cancelIdleCallback?.(id);
    }
    const t = setTimeout(() => setReady(true), 1200);
    return () => clearTimeout(t);
  }, []);
  return ready ? <>{children}</> : null;
}

// Opacity only: a transform here would become the box that every position:fixed layer inside a page is placed in.
const pageVariants = {
  initial: { opacity: 0 },
  animate: {
    opacity: 1,
    transition: {
      duration: 0.1,
      ease: [0.25, 0.46, 0.45, 0.94] as const,
    },
  },
  exit: {
    opacity: 0,
    transition: {
      duration: 0.06,
      ease: [0.25, 0.46, 0.45, 0.94] as const,
    },
  },
};

const AnimatedRoutes = () => {
  const location = useLocation();
  usePageTracking();
  useRefCapture();
  useBootColour(location.pathname);
  const routes = (
          <Routes location={location}>
            <Route path="/" element={<Home />} />
            <Route path="/ai-apps" element={<Tools />} />
            <Route path="/tools" element={<Navigate to="/ai-apps" replace />} />
            <Route
              path="/tool/:toolId"
              element={
                <ToolAccessGuard>
                  <ToolViewer />
                </ToolAccessGuard>
              }
            />
            <Route
              path="/tool-preview/:toolId"
              element={<ToolPreview />}
            />
            <Route path="/about" element={<About />} />
            {/* Workspace is built into every app now (next-app suggestions + remembered entries). */}
            <Route path="/workspace" element={<Navigate to="/ai-apps" replace />} />
            <Route path="/subscription" element={<Subscription />} />
            <Route path="/credits" element={<Credits />} />
            <Route
              path="/credits/history"
              element={
                <ProtectedRoute>
                  <CreditsHistory />
                </ProtectedRoute>
              }
            />
            <Route
              path="/credits/success"
              element={
                <ProtectedRoute>
                  <CreditsSuccess />
                </ProtectedRoute>
              }
            />
            <Route path="/contact" element={<Navigate to="/about#contact" replace />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/auth/callback" element={<AuthCallback />} />
            <Route path="/refund-policy" element={<RefundPolicy />} />
            <Route path="/coming-soon" element={<Navigate to="/ai-apps" replace />} />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <Profile />
                </ProtectedRoute>
              }
            />
            <Route
              path="/notebook"
              element={
                <ProtectedRoute>
                  <SpeedyNotebook />
                </ProtectedRoute>
              }
            />
            <Route
              path="/promptmaster"
              element={
                <ProtectedRoute>
                  <PromptMaster />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin"
              element={
                <ProtectedRoute>
                  <AdminDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/bulk-qa"
              element={
                <ProtectedRoute>
                  <AdminRedirect />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/user/:userId"
              element={
                <ProtectedRoute>
                  <AdminUserDetail />
                </ProtectedRoute>
              }
            />
            <Route
              path="/get-extension"
              element={
                <ProtectedRoute>
                  <GetExtension />
                </ProtectedRoute>
              }
            />
            <Route
              path="/mobile-shortcuts"
              element={
                <ProtectedRoute>
                  <MobileShortcuts />
                </ProtectedRoute>
              }
            />
            <Route
              path="/startup-analyser"
              element={
                <ProtectedRoute>
                  <StartupAnalyser />
                </ProtectedRoute>
              }
            />
            <Route
              path="/meet-nudge"
              element={
                <ProtectedRoute>
                  <MeetNudge />
                </ProtectedRoute>
              }
            />
            <Route path="/e/:eventSlug" element={<MeetNudgeGuestForm />} />
            <Route
              path="/google-business/*"
              element={
                <ProtectedRoute>
                  <GoogleBusinessApp />
                </ProtectedRoute>
              }
            />
            {/* Public customer review page for Google Business Kit (no sign-in) */}
            <Route path="/rv" element={<GoogleBusinessReview />} />
            <Route path="/meetnudge/:hostSlug/:eventSlug" element={<MeetNudgeGuestForm />} />
            <Route
              path="/virasat"
              element={
                <ProtectedRoute>
                  <Virasat />
                </ProtectedRoute>
              }
            />
            <Route
              path="/bulk/jobs"
              element={
                <ProtectedRoute>
                  <BulkJobs />
                </ProtectedRoute>
              }
            />
            <Route
              path="/bulk/jobs/:id"
              element={
                <ProtectedRoute>
                  <BulkJobDetail />
                </ProtectedRoute>
              }
            />
            <Route path="/promo/:slug" element={<PromoPage />} />
            <Route path="/kit" element={<Kit />} />
            <Route path="/oauth/consent" element={<OAuthConsent />} />
            <Route path="/create" element={<CreateGallery />} />
            <Route path="/websites" element={<CreateGallery kind="websites" />} />
            <Route path="/cards" element={<CreateGallery kind="cards" />} />
            <Route path="/create/done/:pageId" element={<ProtectedRoute><PublishDone /></ProtectedRoute>} />
            <Route path="/create/:productId" element={<Builder />} />
            <Route path="/make/:productId" element={<ProductPromo />} />
            <Route path="/p/:slug" element={<PublishedPage />} />
            <Route path="/my-pages" element={<ProtectedRoute><MyPages /></ProtectedRoute>} />
            <Route path="/my-pages/:pageId" element={<ProtectedRoute><PageLeads /></ProtectedRoute>} />
            <Route path="/admin/instant" element={<ProtectedRoute><AdminRedirect /></ProtectedRoute>} />
            {featureRoutes.map(({ path, page: Page, signedIn }) => (
              <Route key={path} path={path} element={signedIn ? <ProtectedRoute><Page /></ProtectedRoute> : <Page />} />
            ))}
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route
              path="/tools/productvision-360"
              element={
                <ProtectedRoute>
                  <ProductVision360 />
                </ProtectedRoute>
              }
            />
            <Route path="/ai-tool-for/:query" element={<UseCaseLanding />} />
            <Route path="/ai-for/:industry" element={<IndustryLanding />} />
            <Route path="/explore" element={<Explore />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
  );
  // Published pages, product pages and the builder own the whole screen and use fixed action bars, which a
  // transformed ancestor would break, so they render without the page-transition wrapper.
  if (/^\/(p|create|make)\//.test(location.pathname)) {
    return <RouteBoundary><Suspense fallback={<DelayedFallback />}>{routes}</Suspense></RouteBoundary>;
  }

  const page = (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={location.pathname}
        initial="initial"
        animate="animate"
        exit="exit"
        variants={pageVariants}
      >
        <RouteBoundary>
          <Suspense fallback={<DelayedFallback />}>
            {routes}
          </Suspense>
        </RouteBoundary>
      </motion.div>
    </AnimatePresence>
  );
  return LEGACY_PATHS.test(location.pathname) ? <LegacyShell>{page}</LegacyShell> : page;
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <BrowserRouter>
        <SkipLink />
        <Toaster />
        <Sonner />
        <AuthProvider>
          <CommandSearchProvider>
          <QuickLookProvider>
            <MotionLayer />
            <AnimatedRoutes />
            <MobileDock />
            {/* Helpers every page has but no page needs to draw: loaded once the first screen is up. */}
            <AfterFirstPaint>
              <Suspense fallback={null}>
                <Guide />
                <CreditPromptHost />
                <DedicatedBulk />
              </Suspense>
            </AfterFirstPaint>
          </QuickLookProvider>
          </CommandSearchProvider>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
