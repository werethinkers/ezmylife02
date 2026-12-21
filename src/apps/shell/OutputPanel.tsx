import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Archive, Check, Coins, Copy, Download, FileText, FileType2, Link2, Loader2, Mail, MoreHorizontal, Presentation, Send, Share2, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { DarkMenuContent, DarkMenuItem, DarkMenuLabel, DarkMenuSeparator } from "./darkMenu";
import { BilingualMarkdown } from "../output/bilingual";
import { buildBrandAssetsZip } from "../output/assetPack";
import { markdownToBlocks } from "../output/markdown";
import { extractPalette } from "../output/palette";
import { useToolsCatalog } from "@/hooks/useToolsCatalog";
import { useToolPricing } from "@/hooks/useToolPricing";
import { downloadText, downloadWord, clipForWhatsApp, forWhatsApp, markdownToPlainText } from "../lib/files";
import { copyTextToClipboard } from "../lib/clipboard";
import { useWorkspace } from "../lib/workspace";
import { useOutputChoice } from "../output/choice";
import { docFromText } from "../output/buildDoc";
import { usePreparedPdf } from "../output/usePreparedPdf";
import { PdfView } from "../output/PdfView";
import { SectionEditor } from "../output/sectionEditor";
import { saveFile } from "../output/save";
import type { PdfDoc } from "../output/types";
import { HANDOFF_STATE, sendHandoff, type BrandContext, type Handoff } from "../lib/handoff";
import { useWorkContext } from "../lib/context";
import { cn } from "@/lib/utils";
import { buildDeck, type DeckContext } from "../pitchdeck/deck";
import { buildDeckHandoff } from "../pitchdeck/handoffMap";
import { resolveTheme } from "../pitchdeck/themes";
import { SlidesView } from "../pitchdeck/SlidesView";
import { SharePitch } from "../pitchdeck/SharePitch";

/** Markdown stripped back to something that reads correctly in WhatsApp or an email body. */
function plainText(md: string): string {
  return md
    .replace(/^\s*#{1,6}\s*/gm, "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/(^|\s)\*(?!\s)(.+?)\*/g, "$1$2")
    .replace(/^\s*[-*]\s+/gm, "• ")
    .replace(/`/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** The result header's buttons. The header strip is lime in light and dark mode alike, so its text,
 *  icons and hover stay ink: the theme's foreground (near-white in dark mode) made them unreadable there. */
const BAR_BTN = "min-h-[44px] min-w-[44px] gap-1.5 text-ink focus-visible:ring-ink";
const BAR_GHOST = `${BAR_BTN} hover:border-ink/60 hover:bg-ink/10`;
/** The selected format's button (pink, or sand while editing): an ink border to match. */
const BAR_ON = `${BAR_BTN} border-ink text-ink hover:text-ink`;

/** Most mail clients cut a mailto body somewhere past 2,000 characters. */
const MAILTO_BODY_LIMIT = 1800;

/**
 * Shows an AI result with the same actions everywhere: copy, PDF, Word, Markdown,
 * WhatsApp, email, refine with an instruction, and send it on to another app.
 * The PDF is made in the background as soon as the result is there, so every format is
 * ready at once; the person's "How do you want your result?" choice decides what opens first.
 */
export function OutputPanel({
  toolId,
  text,
  title,
  fileName,
  onRefine,
  refining,
  refineChips,
  sendTo,
  className,
  editable,
  onEdit,
  pdfDoc,
  brand,
  logoUrls,
  whatsappText,
  pdfSubtitle,
  handoffInput,
  deck,
  plainHeader,
  flowing,
}: {
  toolId: string;
  text: string;
  title: string;
  fileName: string;
  onRefine?: (instruction: string) => void;
  refining?: boolean;
  refineChips?: string[];
  sendTo?: string[];
  className?: string;
  editable?: boolean;
  onEdit?: (t: string) => void;
  /** A ready-made PDF document (calculators build theirs from numbers). Default: made from `text`. */
  pdfDoc?: PdfDoc;
  /** Carried to the destination app alongside the text, for "Use in…" (see ../lib/handoff). */
  brand?: BrandContext;
  /** Ready logo concept images (if any), included in the "Download Brand Assets" .zip's logos/ folder. */
  logoUrls?: string[];
  /** The WhatsApp message, when the app builds its own (a short summary). Default: the result made WhatsApp-ready. */
  whatsappText?: string;
  /** The line under the PDF's title, when the app builds its own. Default: the result's opening sentence. */
  pdfSubtitle?: string;
  /** What the result was made from (form values, pasted text), sent along by "Use in…" so the next app can fill its own form. */
  handoffInput?: Handoff["input"];
  /** Pitch Deck Builder: shows the result as 16:9 slides (a "Slides" tab), a themed slide PDF and a .pptx download. */
  deck?: DeckContext;
  /** The green header reads just "Your result" and "Save or share", with no step numbers: for an app whose form runs on to
   *  its own last step (the numbers 3 and 4 would clash with it). */
  plainHeader?: boolean;
  /** The report flows in the page's own scroll instead of a box that scrolls inside the card: for a result that sits below
   *  the form at full width. (Beside a form, the box keeps a long result from stretching the page past it.) */
  flowing?: boolean;
}) {
  const { creditCost, isLoading: priceLoading } = useToolPricing(toolId);
  const [copied, setCopied] = useState(false);
  const [instruction, setInstruction] = useState("");
  const [editing, setEditing] = useState(false);
  const navigate = useNavigate();
  const { ctx } = useWorkContext();
  const { data: catalog = [] } = useToolsCatalog();
  const targets = (sendTo ?? []).map((id) => catalog.find((t) => t.id === id && t.is_live)).filter(Boolean) as typeof catalog;
  const fromName = catalog.find((t) => t.id === toolId)?.name ?? "another app";
  const clientEmail = ctx.client?.email?.trim() || undefined;
  const { profile } = useWorkspace();
  const [choice] = useOutputChoice(toolId);
  // Any written result can be a PDF, including apps that don't ask the question up front.
  const offersPdf = true;
  // Pitch deck: the slides, theme and charts every format (Slides tab, PDF, PowerPoint) is made from.
  const deckKey = deck ? JSON.stringify([deck.inputs, deck.style]) : "";
  const deckSlides = useMemo(() => (deck ? buildDeck(text, deck.inputs) : null), [text, deckKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const deckTheme = useMemo(() => (deck ? resolveTheme(deck.style) : null), [deckKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const hasDeck = !!deckSlides && !!deckTheme && deckSlides.length >= 3;
  const deckName = deck?.inputs.startup?.trim() || title;
  const deckDoc = useMemo<PdfDoc | null>(
    () =>
      hasDeck
        ? { template: "report", title: deckName, kicker: "Pitch Deck", date: "", accent: "sun", landscape: true, blocks: [], fileName, deck: { slides: deckSlides!, theme: deckTheme!, name: deckName } }
        : null,
    [hasDeck, deckSlides, deckTheme, deckName, fileName],
  );
  const doc = useMemo(
    () => (offersPdf ? pdfDoc ?? deckDoc ?? docFromText({ toolId, text, appName: title, fileName, profile, subtitle: pdfSubtitle }) : null),
    [offersPdf, pdfDoc, deckDoc, toolId, text, title, fileName, profile, pdfSubtitle],
  );
  const [pptxBusy, setPptxBusy] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const downloadPptx = async () => {
    if (!hasDeck || pptxBusy) return;
    setPptxBusy(true);
    try {
      const { buildPptx, PPTX_MIME } = await import("../pitchdeck/pptx");
      const bytes = await buildPptx(deckSlides!, deckTheme!, { name: deckName });
      await saveFile(new Blob([bytes], { type: PPTX_MIME }), `${fileName}.pptx`, title);
      toast.success("PowerPoint saved. Open it in PowerPoint, Keynote or Google Slides (File → Import slides).", { duration: 6000 });
    } catch (e) {
      console.error("pptx failed", e);
      toast.error("The PowerPoint file could not be made on this device. Use the PDF instead.");
    } finally {
      setPptxBusy(false);
    }
  };
  const prepared = usePreparedPdf(doc);
  const firstView: ResultView =
    hasDeck && (choice === "pdf" || choice === "text")
      ? "slides"
      : choice === "pdf" && offersPdf
        ? "pdf"
        : choice === "whatsapp"
          ? "whatsapp"
          : choice === "word"
            ? "word"
            : "text";
  const [view, setView] = useState<ResultView>(firstView);
  useEffect(() => setView(firstView), [firstView]);
  const waMessage = useMemo(() => whatsappText ?? clipForWhatsApp(forWhatsApp(text), 3500), [whatsappText, text]);
  const showPdf = view === "pdf" && !editing;
  const savePdf = () => {
    if (prepared.state === "ready") void saveFile(prepared.pdf.blob, `${fileName}.pdf`, title);
    else if (prepared.state === "error") toast.error("The PDF could not be made on this device. Use Word instead.");
    else toast.info("Your PDF is nearly ready — try again in a moment.");
  };

  // The same safe copy the Copy buttons inside the result use: a synchronous hidden-textarea copy first, then the
  // Clipboard API. Calling navigator.clipboard alone fails when the browser blocks it (no permission, not focused).
  const copy = async () => {
    if (await copyTextToClipboard(text)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
      // A gap such as [add number] pasted as it is would go live as it is.
      const gaps = (text.match(/\[add [^\]\n]*\]/gi) ?? []).length;
      if (gaps > 0) toast.warning(`Copied. Replace the ${gaps === 1 ? "[add …] gap" : `${gaps} [add …] gaps`} before you paste it.`, { duration: 6000 });
    } else {
      toast.error("Copy failed — select the text and copy it manually.");
    }
  };

  // Only offered once there's a real colour palette to pack (any result with one gets it, not
  // just the Brand Identity Kit) — everything else in the .zip is built from that same palette.
  const hasPalette = useMemo(() => extractPalette(markdownToBlocks(text).blocks).palette.length >= 2, [text]);
  const [packing, setPacking] = useState(false);
  const downloadAssets = async () => {
    setPacking(true);
    try {
      const blob = await buildBrandAssetsZip({ text, brandName: title, logoUrls });
      await saveFile(blob, `${fileName}-brand-assets.zip`, title);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not build the assets pack.");
    } finally {
      setPacking(false);
    }
  };

  /** "Use in…": the result and what it was made from go to the next app, in sessionStorage and in the
   *  router state (so a reload or redirect there doesn't lose it). */
  const openIn = (to: string) => {
    // A pitch deck goes along as structured slides plus the answers it was made from, for each companion's own form.
    const h = sendHandoff({ from: toolId, fromName, to, text, brand, input: handoffInput, ...(hasDeck ? { deck: buildDeckHandoff(deckSlides!, deck!.inputs) } : {}) });
    navigate(`/tool/${to}`, { state: { [HANDOFF_STATE]: h } });
  };

  const refine = (i: string) => {
    const v = i.trim();
    if (!v || !onRefine) return;
    onRefine(v);
    setInstruction("");
  };

  // The toolbar's WhatsApp opens the preview tab; sharing happens from there, once the message has been seen.
  const whatsapp = () => {
    setEditing(false);
    setView("whatsapp");
  };
  const shareWhatsApp = () => window.open(`https://wa.me/?text=${encodeURIComponent(waMessage)}`, "_blank", "noopener,noreferrer");
  const copyWhatsApp = async () => {
    if (await copyTextToClipboard(waMessage)) toast.success("WhatsApp text copied.");
    else toast.error("Copy failed — select the text and copy it manually.");
  };

  /** Opens the person's mail app with the result in the body, to the saved client if there is one. */
  const email = async (to = "") => {
    const body = plainText(text);
    const long = body.length > MAILTO_BODY_LIMIT;
    if (long) {
      if (await copyTextToClipboard(body)) toast.success("Full document copied — paste it into the email that just opened.");
      else toast.info("This document is long, so the email may be cut short. Attach the Word file instead.");
    }
    const qs = new URLSearchParams({ subject: title, body: long ? `${body.slice(0, MAILTO_BODY_LIMIT)}\n\n…` : body });
    window.location.href = `mailto:${encodeURIComponent(to)}?${qs.toString().replace(/\+/g, "%20")}`;
  };

  // A mailto: link cannot attach a file, so this says what it really does: saves the .docx, opens a
  // drafted email, and tells the person to attach the file themselves.
  const docxThenEmail = async () => {
    const saved = await downloadWord(text, fileName, title);
    toast.success(`${saved} saved to your downloads. Attach it to the email that just opened.`, { duration: 8000 });
    window.location.href = `mailto:${encodeURIComponent(clientEmail ?? "")}?${new URLSearchParams({
      subject: title,
      body: `Dear Sir / Madam,\n\nPlease find the ${title.toLowerCase()} attached.\n\nRegards,\n`,
    })
      .toString()
      .replace(/\+/g, "%20")}`;
  };

  return (
    <div className={cn("overflow-hidden rounded-2xl border-2 border-ink bg-card shadow-block", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-ink bg-lime px-4 py-2.5 text-ink">
        <p className="flex min-w-0 items-center gap-2 text-[15px] font-bold">
          {!plainHeader && <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-sun text-xs text-ink" aria-hidden>3</span>}
          <span className="truncate">{plainHeader ? "Your result" : `Your result · ${title}`}</span>
        </p>
        <div className="flex flex-wrap items-center gap-1.5" aria-label="Save or share">
          <span className="mr-1 hidden items-center gap-1.5 text-xs font-bold lg:inline-flex">
            {!plainHeader && <span className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-ink bg-sand text-[10px] text-ink" aria-hidden>4</span>}
            Save or share:
          </span>

          {/* Always visible, on every screen size: the two most-used actions. */}
          {offersPdf && (
            <Button
              size="sm"
              variant={choice === "pdf" ? "default" : "ghost"}
              className={choice === "pdf" ? BAR_ON : BAR_GHOST}
              onClick={savePdf}
              aria-label="Download as PDF"
              aria-busy={prepared.state === "making" && !prepared.previous}
              title={prepared.state === "making" && !prepared.previous ? "Making your PDF…" : "Download as PDF"}
            >
              {/* Always the same icon: a spinner here read as a stray "C" beside the label while the PDF was still being made. */}
              <FileText className="h-3.5 w-3.5" aria-hidden />
              <span>{plainHeader ? "Download PDF" : "PDF"}</span>
            </Button>
          )}
          <Button size="sm" variant="ghost" className={BAR_GHOST} onClick={copy} aria-label={copied ? "Copied to clipboard" : "Copy result to clipboard"} title="Copy">
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? "Copied" : "Copy"}</span>
          </Button>

          {/* sm and up: every other action, each labelled and with a 44px target. On narrow phones
              these move into the single "More" menu below instead, so nothing is icon-only guesswork. */}
          <div className="hidden items-center gap-1.5 sm:flex">
            {choice === "word" && (
              <Button size="sm" className={BAR_ON} onClick={() => void downloadWord(text, fileName, title)} aria-label="Download as Word document" title="Download as Word document">
                <FileType2 className="h-3.5 w-3.5" />
                <span>{plainHeader ? "Download Word" : "Word"}</span>
              </Button>
            )}
            {editable && onEdit && (
              <Button
                size="sm"
                variant={editing ? "secondary" : "ghost"}
                className={editing ? BAR_ON : BAR_GHOST}
                onClick={() => setEditing((e) => !e)}
                aria-label={editing ? "Finish editing the result" : "Edit the result as text"}
                title={editing ? "Done editing" : "Edit"}
              >
                <FileText className="h-3.5 w-3.5" />
                <span>{editing ? "Done" : "Edit"}</span>
              </Button>
            )}
            {hasDeck && (
              <Button size="sm" variant="ghost" className={BAR_GHOST} onClick={() => void downloadPptx()} disabled={pptxBusy} aria-label="Download PowerPoint (.pptx)" title="Download PowerPoint (.pptx), opens in Google Slides too">
                {pptxBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Presentation className="h-3.5 w-3.5" />}
                <span>PowerPoint</span>
              </Button>
            )}
            {hasDeck && (
              <Button size="sm" variant="ghost" className={BAR_GHOST} onClick={() => setShareOpen(true)} aria-label="Share pitch link" title="Share a view-only link to this deck">
                <Link2 className="h-3.5 w-3.5" />
                <span>Share Pitch Link</span>
              </Button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="ghost" className={BAR_GHOST} aria-label="Save as a file" title="Save as a file">
                  <Download className="h-3.5 w-3.5" />
                  <span>Save</span>
                </Button>
              </DropdownMenuTrigger>
              <DarkMenuContent align="end">
                {hasDeck && (
                  <DarkMenuItem onClick={() => void downloadPptx()}>
                    <Presentation className="mr-2 h-3.5 w-3.5" /> PowerPoint (.pptx)
                  </DarkMenuItem>
                )}
                <DarkMenuItem onClick={() => void downloadWord(text, fileName, title)}>Word document (.docx)</DarkMenuItem>
                {offersPdf && (
                  <DarkMenuItem onClick={savePdf}>
                    <FileText className="mr-2 h-3.5 w-3.5" /> PDF document
                  </DarkMenuItem>
                )}
                <DarkMenuItem onClick={() => downloadText(text, `${fileName}.md`, "text/markdown")}>Markdown (.md)</DarkMenuItem>
                <DarkMenuItem onClick={() => downloadText(markdownToPlainText(text), `${fileName}.txt`)}>Plain text (.txt)</DarkMenuItem>
              </DarkMenuContent>
            </DropdownMenu>
            {/* Where the format tabs sit right below, this button only acts (opens WhatsApp with the message), as "Share";
                it never repeats the WhatsApp tab, which previews the message. */}
            <Button
              size="sm"
              variant={choice === "whatsapp" && !plainHeader ? "default" : "ghost"}
              className={choice === "whatsapp" && !plainHeader ? BAR_ON : BAR_GHOST}
              onClick={plainHeader ? shareWhatsApp : whatsapp}
              aria-label="Share on WhatsApp"
              title="Share on WhatsApp"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>{plainHeader ? "Share" : "WhatsApp"}</span>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="ghost" className={BAR_GHOST} aria-label="Email this result" title="Email">
                  <Mail className="h-3.5 w-3.5" />
                  <span>Email</span>
                </Button>
              </DropdownMenuTrigger>
              <DarkMenuContent align="end">
                {clientEmail && (
                  <>
                    <DarkMenuItem onClick={() => void email(clientEmail)}>Email to {clientEmail}</DarkMenuItem>
                    <DarkMenuSeparator />
                  </>
                )}
                <DarkMenuItem onClick={() => void email()}>Email in the message body</DarkMenuItem>
                <DarkMenuItem onClick={() => void docxThenEmail()}>Download .docx &amp; open email</DarkMenuItem>
              </DarkMenuContent>
            </DropdownMenu>
            {targets.length > 0 && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" variant="ghost" className={BAR_GHOST} aria-label="Use this result in another app" title="Use in…">
                    <Send className="h-3.5 w-3.5" />
                    <span>Use in…</span>
                  </Button>
                </DropdownMenuTrigger>
                <DarkMenuContent align="end">
                  <DarkMenuLabel className="text-xs">Open another app with this result</DarkMenuLabel>
                  <DarkMenuSeparator />
                  {targets.map((t) => (
                    <DarkMenuItem
                      key={t.id}
                      onClick={() => {
                        openIn(t.id);
                      }}
                    >
                      {t.name}
                    </DarkMenuItem>
                  ))}
                </DarkMenuContent>
              </DropdownMenu>
            )}
            {hasPalette && (
              <Button
                size="sm"
                variant="ghost"
                className={BAR_GHOST}
                onClick={downloadAssets}
                disabled={packing}
                aria-label="Download brand assets as a zip file"
                title="Download Brand Assets (.zip)"
              >
                {packing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Archive className="h-3.5 w-3.5" />}
                <span>Assets (.zip)</span>
              </Button>
            )}
          </div>

          {/* Below sm: the rest collapse into one labelled, 44px overflow menu instead of a row of bare icons. */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="ghost" className={cn(BAR_GHOST, "sm:hidden")} aria-label="More save and share options" title="More">
                <MoreHorizontal className="h-3.5 w-3.5" />
                <span>More</span>
              </Button>
            </DropdownMenuTrigger>
            <DarkMenuContent align="end" className="sm:hidden">
              {choice === "word" && <DarkMenuItem onClick={() => void downloadWord(text, fileName, title)}>Download as Word document</DarkMenuItem>}
              {editable && onEdit && <DarkMenuItem onClick={() => setEditing((e) => !e)}>{editing ? "Done editing" : "Edit the result as text"}</DarkMenuItem>}
              <DarkMenuSeparator />
              <DarkMenuLabel className="text-xs">Save as a file</DarkMenuLabel>
              {hasDeck && <DarkMenuItem onClick={() => setShareOpen(true)}>Share pitch link</DarkMenuItem>}
              {hasDeck && <DarkMenuItem onClick={() => void downloadPptx()}>PowerPoint (.pptx)</DarkMenuItem>}
              <DarkMenuItem onClick={() => void downloadWord(text, fileName, title)}>Word document (.docx)</DarkMenuItem>
              {offersPdf && <DarkMenuItem onClick={savePdf}>PDF document</DarkMenuItem>}
              <DarkMenuItem onClick={() => downloadText(text, `${fileName}.md`, "text/markdown")}>Markdown (.md)</DarkMenuItem>
              <DarkMenuItem onClick={() => downloadText(markdownToPlainText(text), `${fileName}.txt`)}>Plain text (.txt)</DarkMenuItem>
              <DarkMenuSeparator />
              <DarkMenuItem onClick={whatsapp}>Share on WhatsApp</DarkMenuItem>
              <DarkMenuSeparator />
              <DarkMenuLabel className="text-xs">Email</DarkMenuLabel>
              {clientEmail && <DarkMenuItem onClick={() => void email(clientEmail)}>Email to {clientEmail}</DarkMenuItem>}
              <DarkMenuItem onClick={() => void email()}>Email in the message body</DarkMenuItem>
              <DarkMenuItem onClick={() => void docxThenEmail()}>Download .docx &amp; open email</DarkMenuItem>
              {targets.length > 0 && (
                <>
                  <DarkMenuSeparator />
                  <DarkMenuLabel className="text-xs">Use this result in</DarkMenuLabel>
                  {targets.map((t) => (
                    <DarkMenuItem
                      key={t.id}
                      onClick={() => {
                        openIn(t.id);
                      }}
                    >
                      {t.name}
                    </DarkMenuItem>
                  ))}
                </>
              )}
              {hasPalette && (
                <>
                  <DarkMenuSeparator />
                  <DarkMenuItem onClick={downloadAssets} disabled={packing}>
                    Download Brand Assets (.zip)
                  </DarkMenuItem>
                </>
              )}
            </DarkMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {hasDeck && <SharePitch open={shareOpen} onOpenChange={setShareOpen} deckRef={deck?.ref} title={title} slides={deckSlides!} theme={deckTheme!} name={deckName} />}

      {offersPdf && !editing && (
        // Opaque and above the report, so the first lines of the report can never run under a tab label.
        <div className="relative z-20 flex gap-1 border-b-2 border-ink/10 bg-white px-4 pt-3 dark:border-zinc-800 dark:bg-zinc-900 sm:px-6" role="tablist" aria-label="Show the result as">
          {(hasDeck ? DECK_VIEWS : VIEWS).map((v) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={view === v}
              onClick={() => setView(v)}
              className={cn(
                "-mb-0.5 rounded-t-lg border-2 border-b-0 px-3 py-1 text-xs font-bold",
                view === v ? "border-ink bg-card dark:border-zinc-600" : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {VIEW_LABEL[v]}
            </button>
          ))}
        </div>
      )}
      {/* Mobile has no inner scrollbox; from sm up, a result beside its form keeps one so it can't stretch the page past the
          form. A `flowing` result (below the form) never scrolls twice. */}
      <div className={cn("px-4 pb-4 pt-6 sm:px-6", !flowing && "sm:max-h-[70vh] sm:overflow-y-auto")}>
        {view === "slides" && hasDeck && !editing ? (
          <SlidesView slides={deckSlides!} theme={deckTheme!} name={deckName} style={deck!.style} onStyleChange={deck!.onStyleChange} onDownloadPptx={() => void downloadPptx()} pptxBusy={pptxBusy} />
        ) : showPdf ? (
          <PdfView prepared={prepared} fileName={fileName} title={title} />
        ) : view === "whatsapp" && !editing ? (
          <WhatsAppPreview message={waMessage} onCopy={copyWhatsApp} onShare={shareWhatsApp} />
        ) : view === "word" && !editing ? (
          <WordView text={text} fileName={fileName} title={title} />
        ) : editing && onEdit ? (
          <SectionEditor text={text} onChange={onEdit} />
        ) : (
          <BilingualMarkdown text={text} />
        )}
      </div>

      {onRefine && (
        <div className="space-y-2 border-t-2 border-ink bg-sand px-4 py-3 text-ink dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100">
          {refineChips && refineChips.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {refineChips.map((c) => (
                <button
                  key={c}
                  type="button"
                  disabled={refining}
                  onClick={() => refine(c)}
                  className="rounded-full border-2 border-ink bg-white px-2.5 py-1 text-xs font-semibold text-ink transition-colors hover:bg-sun disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
                >
                  {c}
                </button>
              ))}
            </div>
          )}
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              refine(instruction);
            }}
          >
            <Input
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              placeholder="Ask for changes — e.g. make it shorter, add a Hindi version"
              disabled={refining}
              className="h-9 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              aria-label="Change request"
            />
            <Button
              type="submit"
              size="sm"
              className="h-9 gap-1.5 disabled:border-zinc-400 disabled:bg-zinc-300 disabled:text-zinc-700 disabled:opacity-100 dark:disabled:border-zinc-700 dark:disabled:bg-zinc-800 dark:disabled:text-zinc-400"
              disabled={refining || !instruction.trim()}
            >
              {refining ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
              Revise
            </Button>
          </form>
          <p className="flex items-start gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-300">
            <Coins className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
            {priceLoading ? "Each change rewrites the whole result and costs the app's price again." : `Revising costs ${creditCost} credit${creditCost === 1 ? "" : "s"}.`}
          </p>
        </div>
      )}
    </div>
  );
}

/** WhatsApp's *bold* shown as bold, everything else as plain text (React escapes it). */
function waLine(line: string, key: number) {
  const parts = line.split(/(\*[^*\n]+\*)/g);
  return (
    <span key={key}>
      {parts.map((p, i) => (/^\*[^*]+\*$/.test(p) ? <strong key={i}>{p.slice(1, -1)}</strong> : p))}
      {"\n"}
    </span>
  );
}

/** The four ways to read a result: the same four formats the form offers under "Open first as". */
type ResultView = "text" | "slides" | "pdf" | "word" | "whatsapp";
const VIEWS: ResultView[] = ["text", "pdf", "word", "whatsapp"];
/** A pitch deck adds the Slides tab right after Text. */
const DECK_VIEWS: ResultView[] = ["text", "slides", "pdf", "word", "whatsapp"];
const VIEW_LABEL: Record<ResultView, string> = { text: "Text", slides: "Slides", pdf: "PDF pages", word: "Word (.docx)", whatsapp: "WhatsApp" };

/** The Word file as it will open: a formatted preview of the document and a download button. */
function WordView({ text, fileName, title }: { text: string; fileName: string; title: string }) {
  const [saving, setSaving] = useState(false);
  const download = async () => {
    setSaving(true);
    try {
      const saved = await downloadWord(text, fileName, title);
      toast.success(`Saved ${saved}`);
    } catch {
      toast.error("The Word file could not be made. Try the PDF instead.");
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-muted-foreground">
          <FileType2 className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden /> {fileName}.docx · opens in Word, Google Docs and Pages
        </p>
        <Button className="min-h-[44px] gap-1.5" onClick={() => void download()} disabled={saving} aria-label="Download Word (.docx)">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Download className="h-4 w-4" aria-hidden />} Download Word (.docx)
        </Button>
      </div>
      <div className="rounded-xl border-2 border-ink/20 bg-card px-5 py-5 shadow-sm sm:px-8" aria-label="Preview of the Word file">
        <BilingualMarkdown text={text} />
      </div>
    </div>
  );
}

/** The WhatsApp message as it will be sent, with copy and share. */
function WhatsAppPreview({ message, onCopy, onShare }: { message: string; onCopy: () => void; onShare: () => void }) {
  return (
    <div className="space-y-3">
      <div className="rounded-2xl bg-[#ECE5DD] p-3 dark:bg-[#0B141A]">
        <div className="ml-auto max-w-[min(100%,28rem)] whitespace-pre-wrap break-words rounded-xl rounded-tr-sm bg-[#DCF8C6] px-3 py-2 text-[13px] leading-relaxed text-[#111111] shadow-sm dark:bg-[#005C4B] dark:text-white">
          {message.split("\n").map(waLine)}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" className="min-h-[44px] gap-1.5" onClick={onCopy}>
          <Copy className="h-4 w-4" aria-hidden /> Copy WhatsApp Text
        </Button>
        <Button size="sm" className="min-h-[44px] gap-1.5 bg-[#25D366] text-[#111111] hover:bg-[#1ebe5b]" onClick={onShare}>
          <Share2 className="h-4 w-4" aria-hidden /> Share on WhatsApp
        </Button>
      </div>
    </div>
  );
}
