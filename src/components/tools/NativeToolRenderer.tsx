import { Suspense, lazy, useRef } from "react";
import { Loader2 } from "lucide-react";
import AppRenderer from "@/apps/AppRenderer";
import { hasEngineApp } from "@/apps/registry";
import { USAGE_GATED } from "@/apps/prices";
import { UsageGate } from "@/apps/shell/UsageGate";
import { SaveBar } from "@/apps/output/SaveBar";
import type { TemplateId } from "@/apps/output/types";
import { useToolsCatalog } from "@/hooks/useToolsCatalog";

// Each tool loads only when it is opened (keeps the tool page fast).
const ImageColorPicker = lazy(() => import("./ImageColorPicker").then((m) => ({ default: m.ImageColorPicker })));
const ImageResizer = lazy(() => import("./ImageResizer").then((m) => ({ default: m.ImageResizer })));
const ImageCropper = lazy(() => import("./ImageCropper").then((m) => ({ default: m.ImageCropper })));
const BackgroundRemover = lazy(() => import("./BackgroundRemover").then((m) => ({ default: m.BackgroundRemover })));
const ImageWatermark = lazy(() => import("./ImageWatermark").then((m) => ({ default: m.ImageWatermark })));
const PassportPhotoMaker = lazy(() => import("./PassportPhotoMaker").then((m) => ({ default: m.PassportPhotoMaker })));
// The same photo maker under another app's own name and size (batch 6, F117: PAN Card Photo Resize opened as
// "Passport Photo Maker" on the passport size). Made once per id, so React keeps the same component between renders.
const photoMakerFor = (id: string): React.ComponentType => {
  const PhotoMakerFor = () => <PassportPhotoMaker toolId={id} />;
  return PhotoMakerFor;
};
const SignatureGenerator = lazy(() => import("./SignatureGenerator").then((m) => ({ default: m.SignatureGenerator })));
const ImageRotator = lazy(() => import("./ImageRotator").then((m) => ({ default: m.ImageRotator })));
const ImageCompressor = lazy(() => import("./ImageCompressor").then((m) => ({ default: m.ImageCompressor })));
const ImageMerger = lazy(() => import("./ImageMerger").then((m) => ({ default: m.ImageMerger })));
const ImageBlur = lazy(() => import("./ImageBlur").then((m) => ({ default: m.ImageBlur })));
const ImagePixelate = lazy(() => import("./ImagePixelate").then((m) => ({ default: m.ImagePixelate })));
const ImageGrayscale = lazy(() => import("./ImageGrayscale").then((m) => ({ default: m.ImageGrayscale })));
const UnblurImage = lazy(() => import("./PhotoSharpener").then((m) => ({ default: m.UnblurImage })));
const UnblurFace = lazy(() => import("./PhotoSharpener").then((m) => ({ default: m.UnblurFace })));
const PhotoEnhancer = lazy(() => import("./PhotoSharpener").then((m) => ({ default: m.PhotoEnhancer })));
const ImageUpscaler = lazy(() => import("./PhotoSharpener").then((m) => ({ default: m.ImageUpscaler })));
const ObjectRemover = lazy(() => import("./ObjectRemover").then((m) => ({ default: m.ObjectRemover })));
const InstagramResize = lazy(() => import("./FitResizer").then((m) => ({ default: m.InstagramResize })));
const WhatsappDp = lazy(() => import("./FitResizer").then((m) => ({ default: m.WhatsappDp })));
const ImageBeautify = lazy(() => import("./ImageBeautify").then((m) => ({ default: m.ImageBeautify })));
const AIFaceGenerator = lazy(() => import("./AIFaceGenerator").then((m) => ({ default: m.AIFaceGenerator })));
const ImageTextOverlay = lazy(() => import("./ImageTextOverlay").then((m) => ({ default: m.ImageTextOverlay })));
const DpiConverter = lazy(() => import("./DpiConverter").then((m) => ({ default: m.DpiConverter })));
const MetadataViewer = lazy(() => import("./MetadataViewer").then((m) => ({ default: m.MetadataViewer })));
const ImageSplitter = lazy(() => import("./ImageSplitter").then((m) => ({ default: m.ImageSplitter })));
const AddLogoToImage = lazy(() => import("./AddLogoToImage").then((m) => ({ default: m.AddLogoToImage })));
const InvoiceGenerator = lazy(() => import("./InvoiceGenerator").then((m) => ({ default: m.InvoiceGenerator })));
const InvoiceGeneratorRefined = lazy(() => import("./InvoiceGeneratorRefined").then((m) => ({ default: m.InvoiceGeneratorRefined })));
const ExpenseTracker = lazy(() => import("./ExpenseTracker").then((m) => ({ default: m.ExpenseTracker })));
const ContractDrafter = lazy(() => import("./ContractDrafter").then((m) => ({ default: m.ContractDrafter })));
const SalaryCalculator = lazy(() => import("./SalaryCalculator").then((m) => ({ default: m.SalaryCalculator })));
const TaxEstimator = lazy(() => import("./TaxEstimator").then((m) => ({ default: m.TaxEstimator })));
const JobPostGenerator = lazy(() => import("./JobPostGenerator").then((m) => ({ default: m.JobPostGenerator })));
const ProfitCalculator = lazy(() => import("./ProfitCalculator").then((m) => ({ default: m.ProfitCalculator })));
const QuizMaker = lazy(() => import("./QuizMaker").then((m) => ({ default: m.QuizMaker })));
const LessonPlanner = lazy(() => import("./LessonPlanner").then((m) => ({ default: m.LessonPlanner })));
const GradeCalculator = lazy(() => import("./GradeCalculator").then((m) => ({ default: m.GradeCalculator })));
const StudyPlanner = lazy(() => import("./StudyPlanner").then((m) => ({ default: m.StudyPlanner })));
const FlashcardMaker = lazy(() => import("./FlashcardMaker").then((m) => ({ default: m.FlashcardMaker })));
const AssignmentTracker = lazy(() => import("./AssignmentTracker").then((m) => ({ default: m.AssignmentTracker })));
const BibliographyGenerator = lazy(() => import("./BibliographyGenerator").then((m) => ({ default: m.BibliographyGenerator })));
const ExamScheduler = lazy(() => import("./ExamScheduler").then((m) => ({ default: m.ExamScheduler })));
const SocialPostGenerator = lazy(() => import("./SocialPostGenerator").then((m) => ({ default: m.SocialPostGenerator })));
const CaptionGenerator = lazy(() => import("./CaptionGenerator").then((m) => ({ default: m.CaptionGenerator })));
const HashtagGenerator = lazy(() => import("./HashtagGenerator").then((m) => ({ default: m.HashtagGenerator })));
const ContentIdeaGenerator = lazy(() => import("./ContentIdeaGenerator").then((m) => ({ default: m.ContentIdeaGenerator })));
const VideoScriptWriter = lazy(() => import("./VideoScriptWriter").then((m) => ({ default: m.VideoScriptWriter })));
const ContentWorkflow = lazy(() => import("./ContentWorkflow").then((m) => ({ default: m.ContentWorkflow })));
const ThumbnailMaker = lazy(() => import("./ThumbnailMaker"));
const VideoMaker = lazy(() => import("./VideoMaker"));

// Map of tool IDs to native components
const nativeTools: Record<string, React.ComponentType> = {
  // (tool-22 Supplier Order and tool-20 Stock Audit used to point at the salary calculator and
  //  job-post generator by mistake; they are now real apps in src/apps.)
  // Color & Basic
  "image-color-picker": ImageColorPicker,
  
  // Resize tools
  "resize-image-pixel": ImageResizer,
  "resize-image-cm": ImageResizer,
  "resize-image-mm": ImageResizer,
  "resize-image-inch": ImageResizer,
  "resize-image-3.5x4.5": ImageResizer,
  "resize-image-3-5x4-5": ImageResizer,

  // AI image (mapped to closest native impl until dedicated UIs ship)
  "ai-face-generator": AIFaceGenerator,
  "remove-object-photo": ObjectRemover,
  "resize-35x45mm": ImageResizer,
  "resize-2x2-inch": ImageResizer,
  "resize-3x4-inch": ImageResizer,
  "resize-4x6-inch": ImageResizer,
  "resize-600x600": ImageResizer,
  "resize-a4": ImageResizer,
  "bulk-image-resizer": ImageResizer,
  "upscale-image-ai": ImageUpscaler,
  
  // Crop tools
  "freehand-crop": ImageCropper,
  "circle-crop": ImageCropper,
  "square-crop": ImageCropper,
  
  // Background
  "remove-background": BackgroundRemover,
  "blur-background": ImageBlur,
  
  // Watermark & Logo
  "watermark-images": ImageWatermark,
  "add-logo-image": AddLogoToImage,
  
  // Passport & ID Photos
  "passport-photo-maker": PassportPhotoMaker,
  "ai-id-photo-generator": photoMakerFor("ai-id-photo-generator"),
  "ssc-photo-resize": photoMakerFor("ssc-photo-resize"),
  "pan-card-resize": photoMakerFor("pan-card-resize"),
  "upsc-photo-resize": photoMakerFor("upsc-photo-resize"),
  "psc-photo-resize": photoMakerFor("psc-photo-resize"),
  
  // Signature
  "generate-signature": SignatureGenerator,
  "resize-signature": SignatureGenerator,
  "resize-sign-6x2": SignatureGenerator,
  "resize-signature-50x20": SignatureGenerator,
  
  // Rotate & Flip
  "rotate-image": ImageRotator,
  "flip-image": ImageRotator,
  
  // Compress
  "reduce-image-size-kb": ImageCompressor,
  "increase-image-size-kb": ImageCompressor,
  "increase-image-quality": ImageCompressor,
  
  // Merge & Split
  "join-images": ImageMerger,
  "merge-photo-signature": ImageMerger,
  "split-image": ImageSplitter,
  "instagram-grid": ImageSplitter,
  
  // Blur & Effects
  "blur-image": ImageBlur,
  "blur-face": ImageBlur,
  "motion-blur": ImageBlur,
  "unblur-image": UnblurImage,
  "unblur-face": UnblurFace,
  
  // Pixelate
  "pixelate-image": ImagePixelate,
  "pixelate-face": ImagePixelate,
  "censor-photo": ImagePixelate,
  "picture-pixel-art": ImagePixelate,
  
  // Color filters
  "grayscale-image": ImageGrayscale,
  "black-white": ImageGrayscale,
  
  // Beautify & Enhance
  "beautify-image": ImageBeautify,
  "retouch-image": ImageBeautify,
  "blemish-remover": ImageBeautify,
  "ai-photo-enhancer": PhotoEnhancer,
  "super-resolution": ImageUpscaler,
  
  // Text
  "add-text-image": ImageTextOverlay,
  "add-name-dob-photo": ImageTextOverlay,
  
  // DPI & Metadata
  "convert-dpi": DpiConverter,
  "check-dpi": DpiConverter,
  "view-metadata": MetadataViewer,
  "edit-metadata": MetadataViewer,
  "remove-metadata": MetadataViewer,
  
  // Social Media
  "instagram-resize": InstagramResize,
  "whatsapp-dp": WhatsappDp,
  "youtube-banner": ImageResizer,
  "zoom-out-image": ImageResizer,

  // ===== INDUSTRY / BUSINESS TOOLS =====
  
  // Finance & Accounting
  "invoice-generator": InvoiceGenerator,
  "ai-invoice-generator": InvoiceGenerator,
  // "tool-1" gets the refined neo-brutalist redesign; the other two ids above keep the plain look.
  "tool-1": InvoiceGeneratorRefined,
  "expense-tracker": ExpenseTracker,
  "tool-2": ExpenseTracker,
  "profit-calculator": ProfitCalculator,
  "tool-3": ProfitCalculator,
  "tax-estimator": TaxEstimator,
  "tool-4": TaxEstimator,
  
  // Legal & Compliance
  "contract-drafter": ContractDrafter,
  "tool-6": ContractDrafter,
  
  // HR & Staffing
  "salary-calculator": SalaryCalculator,
  "tool-30": SalaryCalculator,
  "hiring-job-post": JobPostGenerator,
  "job-post-generator": JobPostGenerator,
  "tool-28": JobPostGenerator,

  // ===== EDUCATION TOOLS =====
  "quiz-maker": QuizMaker,
  "quiz": QuizMaker,
  "lesson-planner": LessonPlanner,
  "lesson-plan": LessonPlanner,
  "grade-calculator": GradeCalculator,
  "cgpa-calculator": GradeCalculator,
  "study-planner": StudyPlanner,
  "study-schedule": StudyPlanner,
  "flashcard-maker": FlashcardMaker,
  "flashcards": FlashcardMaker,
  "assignment-tracker": AssignmentTracker,
  "assignments": AssignmentTracker,
  "bibliography-generator": BibliographyGenerator,
  "citation-generator": BibliographyGenerator,
  "exam-scheduler": ExamScheduler,
  "exam-planner": ExamScheduler,

  // ===== CONTENT CREATION TOOLS =====
  "social-post-generator": SocialPostGenerator,
  "caption-generator": CaptionGenerator,
  "hashtag-generator": HashtagGenerator,
  "content-idea-generator": ContentIdeaGenerator,
  "video-script-writer": VideoScriptWriter,
  "content-workflow": ContentWorkflow,

  // ===== AI CREATION TOOLS =====
  "thumbnail-maker": ThumbnailMaker,
  "ai-thumbnail-generator": ThumbnailMaker,
  "video-maker": VideoMaker,
  "ai-video-generator": VideoMaker,
};

/*
 * Apps on this page that make a document (not a picture): they get "Get your result as:
 * PDF · Word · WhatsApp · Text" under them, read from what the app shows (docs/output-formats.md).
 * Invoice Generator builds its own PDF, so it is not listed.
 */
const DOC_OUTPUT = new Map<React.ComponentType, TemplateId>([
  [ExpenseTracker, "register"],
  [ProfitCalculator, "statement"],
  [TaxEstimator, "statement"],
  [SalaryCalculator, "statement"],
  [GradeCalculator, "statement"],
  [ContractDrafter, "letter"],
  [JobPostGenerator, "document"],
  [QuizMaker, "document"],
  [FlashcardMaker, "document"],
  [BibliographyGenerator, "document"],
  [LessonPlanner, "plan"],
  [StudyPlanner, "plan"],
  [ExamScheduler, "plan"],
  [AssignmentTracker, "register"],
  [SocialPostGenerator, "document"],
  [CaptionGenerator, "document"],
  [HashtagGenerator, "document"],
  [ContentIdeaGenerator, "document"],
  [VideoScriptWriter, "document"],
  [ContentWorkflow, "document"],
]);

/** Whether an app with its own page offers PDF, Word and WhatsApp output. */
export const hasDocOutput = (toolId: string) => {
  const C = nativeTools[toolId];
  return !!C && (DOC_OUTPUT.has(C) || C === InvoiceGenerator);
};

function WithSaveBar({ toolId, template, children }: { toolId: string; template: TemplateId; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const { data: catalog = [] } = useToolsCatalog();
  const appName = catalog.find((t) => t.id === toolId)?.name ?? "Your result";
  return (
    <>
      <div ref={ref}>{children}</div>
      <SaveBar toolId={toolId} appName={appName} template={template} target={ref} className="mx-auto mt-4 max-w-6xl" />
    </>
  );
}

interface NativeToolRendererProps {
  toolId: string;
}

const Loading = () => (
  <div className="flex min-h-[50vh] items-center justify-center text-muted-foreground">
    <Loader2 className="h-6 w-6 animate-spin" aria-label="Loading app" />
  </div>
);

export const NativeToolRenderer = ({ toolId }: NativeToolRendererProps) => {
  // Browser-only apps cost the minimum per use (see UsageGate); AI apps charge on the server.
  if (hasEngineApp(toolId)) return USAGE_GATED.has(toolId) ? <UsageGate toolId={toolId}><AppRenderer toolId={toolId} /></UsageGate> : <AppRenderer toolId={toolId} />;
  const ToolComponent = nativeTools[toolId];
  if (!ToolComponent) return null;
  return (
    <Suspense fallback={<Loading />}>
      <div className="py-3 md:py-6">
        {(() => {
          const tool = USAGE_GATED.has(toolId) ? (
            <UsageGate toolId={toolId}>
              <ToolComponent />
            </UsageGate>
          ) : (
            <ToolComponent />
          );
          const template = DOC_OUTPUT.get(ToolComponent);
          return template ? (
            <WithSaveBar toolId={toolId} template={template}>
              {tool}
            </WithSaveBar>
          ) : (
            tool
          );
        })()}
      </div>
    </Suspense>
  );
};

/*
 * Old or alternative ids that open the same app as a catalogue id. They have no catalogue row
 * and no price of their own, so the page sends them to the real id: that is the one charged
 * (USAGE_GATED), priced and named. Without this, /tool/cgpa-calculator ran Grade Calculator
 * free under a raw-id title.
 */
export const TOOL_ALIASES: Record<string, string> = {
  "invoice-generator": "tool-1",
  "ai-invoice-generator": "tool-1",
  "expense-tracker": "tool-2",
  "profit-calculator": "tool-3",
  "tax-estimator": "tool-4",
  "contract-drafter": "tool-6",
  "salary-calculator": "tool-30",
  "hiring-job-post": "tool-28",
  "job-post-generator": "tool-28",
  "lesson-plan": "lesson-planner",
  "study-schedule": "study-planner",
  "flashcards": "flashcard-maker",
  "assignments": "assignment-tracker",
  "citation-generator": "bibliography-generator",
  "exam-planner": "exam-scheduler",
  "cgpa-calculator": "grade-calculator",
  "resize-image-3-5x4-5": "resize-image-3.5x4.5",
};

// Check if a tool has a native implementation
export const hasNativeImplementation = (toolId: string): boolean => toolId in nativeTools || hasEngineApp(toolId);
