import { useParams, useNavigate, Navigate } from "react-router-dom";
import { CONTAINER_CLASS } from "@/components/Container";
import { useEffect, useLayoutEffect, useMemo, useState, useCallback, useRef } from "react";
import { createPortal } from "react-dom";
import { tools, getToolUrl } from "@/data/tools";
import { supabase } from "@/integrations/supabase/client";
import { ModernHeader } from "@/components/modern/ModernHeader";
import { useModernTheme, usePageTint } from "@/components/modern/theme";
import { Aurora } from "@/components/modern/motion/Aurora";
import { BTN_QUIET } from "@/components/modern/styles";
import { ToolBar, useToolPanes } from "@/components/tools/ToolBar";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2, AlertCircle, Maximize2, Minimize2 } from "lucide-react";
import { NativeToolRenderer, hasNativeImplementation, TOOL_ALIASES } from "@/components/tools/NativeToolRenderer";
import { ToolDemoPreview } from "@/components/tools/ToolDemoPreview";
import { APPS, hasEngineApp } from "@/apps/registry";
import { BulkButton } from "@/apps/bulk/BulkButton";
import { NextApps } from "@/apps/shell/NextApps";
import { FieldMemory } from "@/apps/shell/FieldMemory";
import { logActivity } from "@/lib/activityLogger";
import { PageSeo } from "@/components/seo/PageSeo";
import { Logo } from "@/components/brand/Logo";
import { GiveGet } from "@/components/brand/GiveGet";
import { appInfo } from "@/data/goals";
import { appIntroOf } from "@/data/appKind";
import { appSeoDescription, appSeoKeywords, appSeoTitle, sentence } from "@/lib/appSeo";
import { AppAbout } from "@/components/tools/AppAbout";
import { MoreCategoryApps } from "@/components/tools/MoreCategoryApps";
import { LINKEDIN_APP } from "@/apps/flagship/linkedin";
import { isDeveloperApp } from "@/lib/devApps";
import DeveloperApp from "@/apps/hosted/DeveloperApp";
import { hasRefinedChrome } from "@/data/refinedTools";
import { STUDIO_IDS } from "@/data/studios";
import { promoPath } from "@/lib/promoPath";
import { ModernFooter } from "@/components/modern/ModernFooter";
import { useStaticToolName } from "@/hooks/useStaticToolName";
import { useAuth } from "@/contexts/AuthContext";
import { hasDraft } from "@/apps/lib/store";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

// The page's own buttons in the bar (Bulk mode, Full screen): just the icon on a phone.
const BAR_BTN = cn(BTN_QUIET, "h-9 border-0 px-3 py-0 shadow-none max-sm:w-9 max-sm:px-0 max-sm:[&_span]:sr-only");

interface CatalogTool {
  name: string;
  description: string;
  category: string;
  dedicated_route: string | null;
  has_uploaded_files: boolean;
  is_live: boolean;
  demo_input: string | null;
  demo_output: string | null;
}

const ToolViewer = () => {
  const { toolId } = useParams<{ toolId: string }>();
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [uploadedToolUrl, setUploadedToolUrl] = useState<string | null>(null);
  const [catalogInfo, setCatalogInfo] = useState<CatalogTool | null>(null);
  const [catalogChecked, setCatalogChecked] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const { dark } = useModernTheme();
  usePageTint(dark);
  // The running app is drawn into ONE persistent DOM node (via a portal) that is moved between the page and the
  // full-screen frame. Moving the node never unmounts the app, so the form, the generated result and the active tab
  // survive entering and leaving full screen. The frame itself is a portal on <body>: a `position: fixed` element
  // inside the page cannot fill the screen, because the page-transition wrapper above it (`will-change: transform`)
  // becomes its containing block and is only as tall as the page's in-flow content, which is nothing once the
  // chrome is hidden: that was the blank cream "full screen".
  const [appHost] = useState<HTMLDivElement | null>(() => {
    if (typeof document === "undefined") return null;
    const el = document.createElement("div");
    el.style.display = "contents";
    return el;
  });
  const pageSlotRef = useRef<HTMLDivElement>(null);
  const fullscreenSlotRef = useRef<HTMLDivElement>(null);

  const tool = tools.find(t => t.toolId === toolId);
  const toolUrl = toolId ? getToolUrl(toolId) : null;
  const isNativeTool = toolId ? hasNativeImplementation(toolId) : false;
  // Apps published by outside developers (ids start with "dev-") run in a sandbox: src/apps/hosted.
  const isHosted = isDeveloperApp(toolId);
  // Studios, document apps and the two in data/refinedTools.ts list related apps and explain themselves in their own frame.
  const toolEngine = toolId ? APPS[toolId]?.engine : undefined;
  const refinedChrome = hasRefinedChrome(toolId ?? "", toolEngine);
  const { user } = useAuth();
  const [confirmLeave, setConfirmLeave] = useState(false);

  const hasLoggedRef = useRef(false);

  // The bar shows the app's name. It is the page's <h1> unless the app draws its own, so every app page has exactly
  // one (an app's own title block, data-app-title, is hidden here). Watched live: apps load lazily.
  const mainRef = useRef<HTMLElement>(null);
  const [appHasH1, setAppHasH1] = useState(false);
  const panes = useToolPanes(mainRef, toolId, !isLoading && !isFullscreen);
  useEffect(() => {
    const el = mainRef.current;
    if (!el) return;
    const check = () => setAppHasH1([...el.querySelectorAll("h1")].some((h) => !h.closest("[aria-hidden='true']") && !h.closest("[data-app-title]")));
    check();
    const mo = new MutationObserver(check);
    mo.observe(el, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [toolId, isLoading, isFullscreen]);

  // Check if tool has a dedicated route or uploaded files in the catalog
  useEffect(() => {
    if (!toolId) return;

    const checkCatalog = async () => {
      const { data } = await supabase
        .from("tools_catalog")
        .select("name, description, category, dedicated_route, has_uploaded_files, is_live, demo_input, demo_output")
        .eq("id", toolId)
        .maybeSingle();

      if (isHosted) {
        if (data) setCatalogInfo(data as CatalogTool);
        setIsLoading(false);
        setCatalogChecked(true);
        return;
      }

      if (data) {
        // Redirect to dedicated route if set — do this FIRST and don't touch
        // any other state so the orphan-guard below cannot fire.
        if ((data as any).dedicated_route) {
          setRedirecting(true);
          navigate((data as any).dedicated_route, { replace: true });
          return;
        }

        setCatalogInfo(data as CatalogTool);

        // Load uploaded tool via storage URL
        if ((data as any).has_uploaded_files) {
          const { data: publicUrl } = supabase.storage
            .from("tool-uploads")
            .getPublicUrl(`${toolId}/index.html`);
          if (publicUrl?.publicUrl) {
            setUploadedToolUrl(publicUrl.publicUrl);
            setIsLoading(false);
            setCatalogChecked(true);
            return;
          }
        }
      }

      // Fallback: native or iframe tool
      if (isNativeTool) {
        setIsLoading(false);
      } else if (tool && toolUrl) {
        // Has a static URL - will load via iframe
      } else if (data) {
        // Tool exists in catalog but has no URL/native - show preview
        setIsLoading(false);
      } else {
        setError("Tool not found");
        setIsLoading(false);
      }
      setCatalogChecked(true);
    };

    checkCatalog();
  }, [toolId, navigate, isNativeTool, isHosted, tool, toolUrl]);

  // Log tool usage once
  useEffect(() => {
    if (tool && !hasLoggedRef.current) {
      hasLoggedRef.current = true;
      logActivity("tool_usage", {
        tool_id: toolId,
        tool_name: tool.title,
        tool_category: tool.category || "",
      });
    }
  }, [tool, toolId]);

  // Handle escape key to exit fullscreen
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.key === "Escape" && isFullscreen) {
      // Escape first closes whatever is open on top (the Save / Use in… menu, a dialog); only a bare Escape leaves full screen.
      if (e.defaultPrevented || document.querySelector("[role='menu'], [role='listbox'], [role='alertdialog'], [role='dialog'][data-state='open'], [aria-label='Tik, your guide']")) return;
      setIsFullscreen(false);
    }
  }, [isFullscreen]);

  useEffect(() => {
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  // Lock body scroll when fullscreen
  useEffect(() => {
    if (isFullscreen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => { document.body.style.overflow = ""; };
  }, [isFullscreen]);

  const handleIframeLoad = () => setIsLoading(false);
  const handleIframeError = () => { setError("Failed to load tool"); setIsLoading(false); };
  const toggleFullscreen = () => setIsFullscreen(!isFullscreen);

  // Puts the app's node in whichever slot is showing (runs before paint, so there is no flash).
  useLayoutEffect(() => {
    const slot = isFullscreen ? fullscreenSlotRef.current : pageSlotRef.current;
    if (appHost && slot && appHost.parentElement !== slot) slot.appendChild(appHost);
  });

  // Determine the iframe source
  const iframeSrc = uploadedToolUrl || toolUrl;
  // An app with no database row yet takes its name from the built-in catalogue, not its id (batch 6, F111).
  const staticName = useStaticToolName(toolId, !isLoading && !tool?.title && !catalogInfo?.name);
  const toolTitle = tool?.title || catalogInfo?.name || staticName || toolId || "Tool";
  const toolDescription = tool?.description || catalogInfo?.description || "";
  const toolCategory = tool?.category || catalogInfo?.category || "";

  // The landing page is filed under the catalogue's name, which can differ from the title in the header.
  const landingName = catalogInfo?.name || staticName || tool?.title;
  const backTo = toolId && landingName ? promoPath({ id: toolId, name: landingName }) : toolId && STUDIO_IDS.has(toolId) ? "/studios" : "/ai-apps";
  const goBack = () => navigate(backTo);
  // Studio tools keep an unsubmitted form as a draft (see PlanApp); check before leaving so an
  // accidental tap on the header "← Back" doesn't lose it silently.
  const onBackClick = () => {
    if (refinedChrome && toolId && hasDraft(toolId, user?.id)) setConfirmLeave(true);
    else goBack();
  };

  // Error state - truly not found
  if (error) {
    return (
      <div className={cn("ez-modern ez-page min-h-screen", dark && "dark")}>
        <Aurora />
        <ModernHeader />
        <main id="main-content" className="flex min-h-[80vh] flex-col items-center justify-center gap-4 px-4 text-center">
          <AlertCircle className="h-16 w-16 text-destructive" />
          <h1 className="text-2xl font-bold text-foreground">We couldn't find that app</h1>
          <p className="text-muted-foreground">It may have been renamed. Browse the apps to find it.</p>
          <Button onClick={() => navigate("/ai-apps")} variant="outline">
            <ArrowLeft className="mr-2 h-4 w-4" /> See all apps
          </Button>
        </main>
      </div>
    );
  }

  // Tool exists in catalog but has no implementation yet — redirect to catalog.
  if (catalogChecked && !redirecting && !isNativeTool && !isHosted && !iframeSrc && !uploadedToolUrl && catalogInfo) {
    return <Navigate to="/ai-apps" replace />;
  }

  const renderContent = () => {
    if (isHosted) return <DeveloperApp toolId={toolId!} />;
    if (isNativeTool && !uploadedToolUrl) {
      // Remembers entries across apps and offers them back in any matching field.
      return <FieldMemory><NativeToolRenderer toolId={toolId!} /></FieldMemory>;
    }
    return (
      <iframe
        src={iframeSrc!}
        className="w-full h-full border-0"
        onLoad={handleIframeLoad}
        onError={handleIframeError}
        title={toolTitle}
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals allow-downloads"
        referrerPolicy="no-referrer"
      />
    );
  };

  // Full-screen frame: a bar with the name and "Exit full screen", and the app below it filling the rest.
  const fullscreenFrame = (
    <div
      className={cn("ez-modern fixed inset-0 z-50 flex flex-col bg-background text-foreground", dark && "dark")}
      role="dialog"
      aria-modal="true"
      aria-label={`${toolTitle}, full screen`}
    >
      <div className="z-30 flex h-14 shrink-0 items-center justify-between border-b border-black/10 bg-background px-4 dark:border-white/10">
        <div className="flex min-w-0 items-center gap-3">
          <Logo compact />
          <span className="truncate text-sm font-bold text-foreground">{toolTitle}</span>
        </div>
        <Button onClick={toggleFullscreen} variant="ghost" size="sm" className="gap-2" aria-label="Exit full screen">
          <Minimize2 className="h-4 w-4" />
          <span className="hidden sm:inline">Exit full screen</span>
        </Button>
      </div>
      <div data-tool-page="" className="min-h-0 flex-1 overflow-auto [--tool-top:1rem] [--tool-view:calc(100dvh-3.5rem)]">
        <div ref={fullscreenSlotRef} className={isNativeTool && !uploadedToolUrl ? "min-h-full pb-8" : "h-full min-h-[500px]"} />
      </div>
    </div>
  );

  // Same words as the page written for search engines at build time (scripts/prerender-apps.mjs).
  const seoName = catalogInfo?.name || tool?.title || toolTitle;
  const seoCategory = catalogInfo?.category || tool?.category || "";
  const seoInfo = appInfo(seoCategory, toolId);
  const seoIntro = appIntroOf(toolId) || catalogInfo?.description || tool?.description || "";
  const seoDesc = appSeoDescription(seoName, seoIntro, seoInfo.give, seoInfo.get);
  const seoKeywords = appSeoKeywords(seoName, seoCategory);
  const seoJsonLd = catalogInfo
    ? {
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        name: seoName,
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web",
        description: sentence(seoIntro || seoName),
        url: `https://ezyourlife.com/tool/${toolId}`,
      }
    : undefined;

  return (
    <div className={cn("ez-modern ez-page flex min-h-screen flex-col overflow-x-clip antialiased [--tool-top:10.25rem] max-lg:[--tool-top:8.75rem]", dark && "dark")}>
      <PageSeo
        title={appSeoTitle(seoName, catalogInfo?.description || tool?.description || "")}
        description={seoDesc}
        keywords={seoKeywords}
        path={`/tool/${toolId}`}
        jsonLd={seoJsonLd}
      />
      <Aurora />
      {!isFullscreen && (
        <>
          <ModernHeader stickyFrom="lg" />
          <ToolBar
            toolId={toolId ?? ""}
            title={toolTitle}
            heading={!appHasH1}
            onBack={onBackClick}
            panes={panes}
            priced={!isHosted}
            actions={
              <>
                {toolId && <BulkButton toolId={toolId} className={BAR_BTN} />}
                <Button onClick={toggleFullscreen} variant="outline" size="sm" aria-label="Full screen" title="Full screen" className={BAR_BTN}>
                  <Maximize2 className="h-3.5 w-3.5" aria-hidden />
                  <span className="max-xl:sr-only">Full screen</span>
                </Button>
              </>
            }
          />
        </>
      )}

      <main id="main-content" ref={mainRef} data-tool-page="" data-mobile-pane={panes.split ? panes.pane : undefined} className="flex-1 scroll-mt-[var(--tool-top)]">
      {/* Older apps don't carry the shared app frame, so show what they do in plain words here.
          Refined-chrome native tools (e.g. tool-1) build their own version of this inside their
          own screen, so they're excluded here too even though they aren't an engine app. */}
      {!isFullscreen && isNativeTool && !uploadedToolUrl && toolCategory && !hasEngineApp(toolId ?? "") && !refinedChrome && (
        <div className={cn(CONTAINER_CLASS, "pt-5")}>
          <GiveGet give={appInfo(toolCategory, toolId).give} get={appInfo(toolCategory, toolId).get} time={null} className="max-w-2xl" />
        </div>
      )}


      {isLoading && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-background/80 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-4">
            <Loader2 className="h-8 w-8 animate-spin text-ink" />
            <p className="font-semibold text-muted-foreground">Opening {toolTitle}…</p>
          </div>
        </div>
      )}

      <div
        className={cn(
          isNativeTool && !uploadedToolUrl ? "min-h-[calc(100vh-14rem)] pb-10" : "h-[calc(100vh-7rem)] min-h-[500px]",
          (isLoading || isFullscreen) && "hidden",
        )}
      >
        {/* The app itself is drawn into appHost (see above), which sits here, or in the full-screen frame. */}
        <div ref={pageSlotRef} className={isNativeTool && !uploadedToolUrl ? undefined : "h-full"} />
      </div>

      {/* Engine apps and refined-chrome native tools list related apps inside their own frame;
          every other older app gets the generic suggestions strip. */}
      {!isFullscreen && toolId && !isLoading && !hasEngineApp(toolId) && !refinedChrome && <NextApps toolId={toolId} />}

      {!isFullscreen && !hasEngineApp(toolId ?? "") && !refinedChrome && <ToolDemoPreview
        demoInput={catalogInfo?.demo_input}
        demoOutput={catalogInfo?.demo_output}
        toolName={toolTitle}
      />}

      {!isFullscreen && toolId && !isHosted && seoCategory && !isLoading && (
        <AppAbout toolId={toolId} name={seoName} description={seoIntro} category={seoCategory} wide accordion={toolId === LINKEDIN_APP} />
      )}
      {!isFullscreen && toolId === LINKEDIN_APP && seoCategory && !isLoading && <MoreCategoryApps toolId={toolId} category={seoCategory} />}

      </main>

      {!isLoading && !isFullscreen && <ModernFooter />}

      <AlertDialog open={confirmLeave} onOpenChange={setConfirmLeave}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave without saving?</AlertDialogTitle>
            <AlertDialogDescription>
              Your answers here are saved as a draft, so you can pick up where you left off next time. Leave this page now?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Stay</AlertDialogCancel>
            <AlertDialogAction onClick={() => goBack()}>Leave</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {appHost ? createPortal(renderContent(), appHost) : null}
      {isFullscreen && typeof document !== "undefined" ? createPortal(fullscreenFrame, document.body) : null}
    </div>
  );
};

/** Alias ids (see TOOL_ALIASES) go to the real app's page, so they are charged and named like it. */
const ToolViewerPage = () => {
  const { toolId } = useParams<{ toolId: string }>();
  const target = toolId ? TOOL_ALIASES[toolId] : undefined;
  if (target) return <Navigate to={`/tool/${target}${window.location.search}${window.location.hash}`} replace />;
  return <ToolViewer />;
};

export default ToolViewerPage;
