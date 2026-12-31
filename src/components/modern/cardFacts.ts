import {
  Baby,
  BookOpen,
  Briefcase,
  Building2,
  Calculator,
  Camera,
  Car,
  ChartLine,
  Contact,
  Dumbbell,
  FileText,
  FileUser,
  Flame,
  GraduationCap,
  HandHeart,
  Heart,
  HeartPulse,
  House,
  Image,
  Landmark,
  Mail,
  Megaphone,
  MessageCircle,
  Mic,
  Package,
  PartyPopper,
  PawPrint,
  PenLine,
  Plane,
  Rocket,
  Scale,
  Scissors,
  Shirt,
  Sparkles,
  Sprout,
  Store,
  Ticket,
  UtensilsCrossed,
  Users,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { CatalogTool } from "@/hooks/useToolsCatalog";
import { BROWSER_ONLY } from "@/apps/prices";
import { businessTrackers } from "@/apps/prices/business-trackers";
import { calculators } from "@/apps/prices/calculators";
import { converters } from "@/apps/prices/converters";
import { examPresets } from "@/apps/prices/exam-presets";
import { studioTabOf } from "@/data/studios";
import type { DesignLite } from "./designLite";
import type { DoodleSet } from "./CardDoodles";

/*
 * What a catalogue card says about its item besides its name, text and price: the category pill, the badge on the
 * picture, the small tag, the chips and the doodles. Everything is worked out from real data (the price lists say which
 * apps run in the browser, the product says its hosting days and looks), so a new item gets its own without a line here.
 */
export interface CardFacts {
  icon: LucideIcon;
  /** "Tools · Finance" */
  label: string;
  badge: string;
  chips: readonly string[];
  doodles: DoodleSet;
}

/** The first rule that fits the words wins, so narrow rules come before wide ones. */
type Rule = readonly [RegExp, DoodleSet];
const match = (rules: readonly Rule[], text: string) => rules.find(([test]) => test.test(text))?.[1];

/* ── Apps and studios ──────────────────────────────────────────────────────── */

/** Short category for the pill, its icon, and the doodles when no word rule fits. */
const TOOL_CATEGORY: Record<string, readonly [string, LucideIcon, DoodleSet]> = {
  "Marketing & Sales": ["Marketing", Megaphone, "marketing"],
  "Customer Service": ["Support", MessageCircle, "support"],
  Networking: ["Networking", Users, "visiting"],
  "Finance & Accounting": ["Finance", Wallet, "invoice"],
  "Legal & Compliance": ["Legal", Scale, "legal"],
  "HR & Staffing": ["HR", Users, "team"],
  "Operations & Inventory": ["Operations", Package, "stock"],
  "Image Tools": ["Image", Image, "photo"],
  "ID & Exam Photos": ["ID photo", Contact, "idphoto"],
  "Photo Enhance & Retouch": ["Photo", Image, "photo"],
  "Blur & Privacy": ["Privacy", Image, "privacy"],
  "Social Media Sizes": ["Social", Image, "social"],
  "AI Image Generation": ["Image", Image, "product"],
  Content: ["Content", PenLine, "writing"],
  "Content Creation": ["Content", PenLine, "social"],
  "AI Agent": ["Assistant", Sparkles, "tech"],
  Lab: ["Lab", Sparkles, "data"],
  Research: ["Research", FileText, "files"],
  "Writing & Editors": ["Writing", PenLine, "writing"],
  Popular: ["Assistant", Sparkles, "tech"],
  "Modern Science": ["Mind", Sparkles, "learning"],
  "For Students": ["Study", GraduationCap, "learning"],
  "For Teachers": ["Teaching", GraduationCap, "learning"],
  Personal: ["Family", Heart, "story"],
  Calculators: ["Calculator", Calculator, "calc"],
  "PDF & Files": ["Files", FileText, "files"],
  studios: ["Design", Sparkles, "home"],
};

const STUDIO_TAB: Record<string, readonly [string, LucideIcon, DoodleSet]> = {
  business: ["Strategy", Briefcase, "strategy"],
  marketing: ["Marketing", Megaphone, "marketing"],
  ecommerce: ["E-comm", Store, "shop"],
  creators: ["Content", Camera, "art"],
  money: ["Money", Wallet, "money"],
  legal: ["Legal", Scale, "legal"],
  careers: ["Careers", FileUser, "career"],
  education: ["Learning", GraduationCap, "learning"],
  family: ["Family", Heart, "story"],
  health: ["Health", HeartPulse, "health"],
};

const STUDIO_DOODLES: readonly Rule[] = [
  [/memorial|tribute-and/, "memorial"],
  [/wedding|love-story/, "wedding"],
  [/couple/, "love"],
  [/business-model/, "strategy"],
  [/course-creator/, "learning"],
  [/jewellery/, "jewellery"],
  [/food|recipe|restaurant|meal-plan/, "food"],
  [/packaging/, "stock"],
  [/try-on|wardrobe|size-chart/, "fashion"],
  [/catalogue-photo|lifestyle-scene|product-video|mockup/, "product"],
  [/headshot|photo-restoration/, "photo"],
  [/car-|accident/, "vehicle"],
  [/property|home-buying|rental/, "property"],
  [/interior|renovation|home-maintenance|housing-society|house-moving/, "home"],
  [/garden/, "farm"],
  [/trip|pilgrimage|visa|study-abroad|nri/, "travel"],
  [/pet-/, "pets"],
  [/baby|pregnancy/, "baby"],
  [/kids-money/, "money"],
  [/kids|parenting/, "kids"],
  [/family-function|event-marketing/, "event"],
  [/festive/, "diwali"],
  [/fitness/, "fitness"],
  [/skin-and-hair/, "beauty"],
  [/wellness/, "calm"],
  [/elder|parent-health/, "health"],
  [/podcast|speech|speaking|spoken|sales-call|interview|rehearsal|negotiation|maa-ki/, "speaking"],
  [/music/, "music"],
  [/youtube|shorts|video|screenplay|subtitle|webinar|documentary/, "video"],
  [/carousel|personal-brand|influencer|media-kit|creator-analytics|whatsapp/, "social"],
  [/comic|poster|brand-identity|art-book|book-cover/, "art"],
  [/ebook|newsletter|copy|email|press-kit|listing-writer|a-plus|thesis|literature|answer-writing|essay/, "writing"],
  [/mail-brain/, "letter"],
  [/tax|gst|unit-economics|valuation|pricing|cash-flow|financial-statement|budget|debt/, "calc"],
  [/analys|teardown|market-sizing|survey|seo|review-intelligence|validator|x-ray|comparator|company-research/, "data"],
  [/insurance|claim|dpdp|emergency-file|will-writer/, "legal"],
  [/handbook|new-manager|workplace|board-meeting|customer-persona/, "team"],
  [/import-export/, "transport"],
  [/coding/, "tech"],
  [/coach|tutor|exam|test/, "learning"],
];

const TOOL_DOODLES: readonly Rule[] = [
  [/signature|resize sign|authorization letter|power of attorney/, "signature"],
  [/passport|visa|pan card|ssc |upsc |psc |id photo|dob|3\.5cm|35mm|2x2|3x4/, "idphoto"],
  [/unblur|upscale|image quality/, "photo"],
  [/notice reply/, "letter"],
  [/blur face|pixelate|censor|metadata|watermark/, "privacy"],
  [/pdf|ocr|text extractor|to jpg|to webp|dictionary/, "files"],
  [/instagram|whatsapp|youtube|hashtag|caption|social/, "social"],
  [/resize|dpi|crop|split image|in kb|zoom out/, "resize"],
  [/color picker|pixel art|sketch|3d|image creator|logo|text to image/, "art"],
  [/productvision/, "product"],
  [/video|thumbnail/, "video"],
  [/storybook|virasat/, "story"],
  [/calculator|estimator|percentage/, "calc"],
  [/salary|payroll|loan|bad debt|payment|billing|commission|expense|advance recovery|benefit/, "money"],
  [/receipt|invoice|credit note|quotation|purchase|bill of/, "invoice"],
  [/delivery|supplier|vendor|stock|return auth/, "stock"],
  [/maintenance|work order|warranty/, "repair"],
  [/quality check|safety/, "stock"],
  [/property|rent |eviction|lien/, "property"],
  [/completion|training|quiz|flashcard|study|exam|grade|lesson|bibliography|assignment tracker|bhed/, "learning"],
  [/offer letter|experience|job |interview|promotion|appraisal|hiring/, "career"],
  [/letter|memo|resignation/, "letter"],
  [/meeting|attendance|shift|time sheet|task|scorecard|grievance|policy|handover/, "team"],
  [/lead magnet|outreach|campaign|offer|discount|loyalty|google business/, "marketing"],
  [/review|feedback|faq|ticket|follow-up/, "support"],
  [/data|diagram|cognimap/, "data"],
  [/startup/, "strategy"],
  [/prompt|bot/, "tech"],
  [/editor|notebook|words|idea|workflow|script/, "writing"],
  [/meet nudge/, "visiting"],
  [/johari|soul/, "calm"],
];

/** Apps that are one of a kind: what each really does or hands back, read from its own screen. */
const OWN_CHIPS: Record<string, readonly string[]> = {
  "tool-1": ["Auto GST", "PDF + WhatsApp", "DOCX"],
  "tool-22": ["Auto Totals", "PDF Order", "CSV Export"],
  "create-3d-images": ["3D Renders", "Style Choices", "Image Download"],
  "image-creator": ["Style Choices", "Any Shape", "Image Download"],
  "sketchflow-ai": ["Flowcharts", "Diagrams", "Image Download"],
  "smart-diagram-ai": ["AI Diagrams", "PNG Download", "No Install"],
  "ai-face-generator": ["AI Portraits", "Tweak & Redo", "PNG Download"],
  "thumbnail-maker": ["AI Thumbnail", "For Your Videos", "Image Download"],
  "video-maker": ["From Text", "From Images", "AI Video"],
  "interactive-videos": ["Video + Quiz", "For Lessons", "Beta"],
  "remove-background": ["Clean Cut-Out", "PNG Download", "No Install"],
  "productvision-360": ["Product Angles", "Background Swap", "360° Spin"],
  "furniture-sheets": ["Exploded View", "Sizes + Parts", "Room Scenes"],
  "html-editor": ["Edit + Format", "HTML Output", "No Install"],
  "rich-editor": ["Rich Formatting", "DOCX Download", "Text File"],
  "book-editor": ["Long Documents", "DOCX Download", "Text File"],
  "book-editor-html": ["Long Documents", "DOCX + HTML", "Text File"],
  "speedy-notebook": ["AI Rephrase", "Synced Shortcuts", "Auto-Save"],
  "wrong-written-words": ["Spelling Fixes", "Clean Text", "No Install"],
  "storybook-creator": ["AI Story", "PDF Book", "No Install"],
  ocr: ["Photo to Text", "PDF + DOCX", "WhatsApp Ready"],
  "auto-text-extractor": ["Auto Extract", "PDF + DOCX", "WhatsApp Ready"],
  "advance-text-extractor": ["Pick Excerpts", "PDF + DOCX", "WhatsApp Ready"],
  "pdf-profile-extractor": ["Contact Details", "Many PDFs", "CSV Export"],
  "pdf-metadata-ai-analyst": ["PDF Details", "AI Reading", "No Install"],
  "pdf-chart-image-extractor": ["Whole Pages", "Crop Figures", "ZIP Download"],
  "dictionary-extractor-ai": ["Word List", "From PDF or Text", "CSV Export"],
  "ai-data-analysis": ["Charts", "Data Insights", "No Install"],
  "advance-ai-bot": ["Many Sources", "PDF + DOCX", "WhatsApp Ready"],
  cognimap: ["Mental Models", "PDF + DOCX", "WhatsApp Ready"],
  "soul-mirror": ["Johari Window", "Self-Awareness", "No Install"],
  "content-workflow": ["Idea to Post", "PDF + DOCX", "WhatsApp Ready"],
  "content-idea-generator": ["Ideas + Hooks", "PDF + DOCX", "WhatsApp Ready"],
  "caption-generator": ["Captions", "PDF + DOCX", "WhatsApp Ready"],
  "social-post-generator": ["Ready Posts", "PDF + DOCX", "WhatsApp Ready"],
  "hashtag-generator": ["Hashtags", "PDF + DOCX", "WhatsApp Ready"],
  "video-script-writer": ["Scenes + Timing", "PDF + DOCX", "WhatsApp Ready"],
  "promptmaster-ai": ["AI Brainstorm", "Saved Favourites", "Many Formats"],
  "startup-analyser": ["Competitor Analysis", "Financials", "Full Report"],
  "meet-nudge": ["QR Contacts", "Card Scanner", "WhatsApp Follow-up"],
  virasat: ["AI Host", "Voice Stories", "Keepsake Book"],
  "google-business-kit": ["Local Keywords", "Review Links + QR", "Reviews Dashboard"],
  "bhed-prabhed": ["Table + Map", "Notes & Photos", "Export"],
  "dev-meeting-to-action": ["Decisions", "Action Items", "Follow-up Message"],
  "mail-brain": ["Mail Summary", "Tasks + Reminders", "Reply Draft"],
};
/** Places to work in or longer jobs, so no promise of a result in minutes. */
const WORKSPACE = /editor|notebook|virasat|meet-nudge|bhed|promptmaster|interactive|video-maker|google-business|startup-analyser|storybook/;
/** First chip of a photo app, by its doodles. */
const PHOTO_CHIP: Partial<Record<DoodleSet, string>> = { idphoto: "Exact Size", resize: "Exact Size", signature: "Form Ready", privacy: "Private Photos", social: "Social Sizes" };

type ToolSort = "calc" | "tracker" | "files" | "photo" | "form" | "ai";
const isPhoto = (t: CatalogTool) => t.tool_types?.includes("Image Tools") || /image|photo|blur|social media sizes/i.test(t.category ?? "");
/** How an app works, from the price lists: what runs in the browser is there by name, the rest runs on AI. */
function toolSort(t: CatalogTool): ToolSort {
  if (t.id in calculators) return "calc";
  if (t.id in businessTrackers) return "tracker";
  if (t.id in converters) return "files";
  if (t.id in examPresets) return "photo";
  // Remove Background is priced with the browser apps, but the photo does go to the server.
  if (!BROWSER_ONLY.has(t.id) || t.id === "remove-background") return "ai";
  if (t.tool_types?.includes("Calculators")) return "calc";
  return isPhoto(t) ? "photo" : "form";
}

const TOOL_TAG: Record<ToolSort, string> = {
  calc: "Instant Calc",
  tracker: "Live Sheet",
  files: "On-device",
  photo: "On-device",
  form: "Instant",
  ai: "AI Powered",
};
/** Catalogue apps that use no AI, though they are not on the browser-only price list. */
const NO_AI = new Set(["bhed-prabhed"]);

const INSTANT = "⚡ Instant · <15s";
/** Photo apps whose result is a fact or a smaller file, not a picture to keep in HD. */
const NOT_HD = /metadata|dpi|color-picker|reduce-image/;

const plainType = (type: string) => type.replace(/ Tools$/, "");
/** The app's own tags from the catalogue, minus any that repeat a word the card already shows. */
const ownTypes = (t: CatalogTool, shown: string) =>
  (t.tool_types ?? []).map(plainType).filter((x) => x.length <= 22 && /^[A-Z]/.test(x) && !/^(AI|AI & Automation)$/.test(x) && x.toLowerCase() !== shown.toLowerCase());

const DOC_CATEGORY = /finance|legal|hr &|operations|customer service|marketing/i;

function toolChips(t: CatalogTool, sort: ToolSort, shown: string, doodles: DoodleSet): readonly string[] {
  if (OWN_CHIPS[t.id]) return OWN_CHIPS[t.id];
  const own = ownTypes(t, shown);
  switch (sort) {
    case "calc":
      return ["Live Result", "PDF + WhatsApp", "No Install"];
    case "tracker":
      return ["Auto Totals", "PDF Export", "Edit Anytime"];
    case "files":
      return ["No Upload", `${/to (jpg|pdf|webp|text)/i.exec(t.name)?.[1].toUpperCase() ?? "PDF"} Output`, "No Install"];
    case "photo":
      return [/dpi/.test(t.id) ? "Print Ready" : (PHOTO_CHIP[doodles] ?? "Photo Download"), "Stays on Your Device", "No Install"];
    case "form":
      return [...own.slice(0, 1), "PDF + DOCX", "WhatsApp Ready"];
    default:
      // The shared document apps all hand back the same four formats (src/apps/output/choice.ts).
      if (/^tool-\d+$/.test(t.id) && DOC_CATEGORY.test(t.category ?? "")) return ["PDF + DOCX", "WhatsApp Ready", "Editable"];
      return own.slice(0, 3);
  }
}

/** Studios that hand back pictures; the rest write a report with several parts. */
const PHOTO_STUDIO = /photo|shot|scene|try-on|mockup|headshot|poster|packaging|book-cover|comic|car-listing/;
/** Studios that take you through a plan, a kit or a book part by part; the others work beside a live preview. */
const MANY_PARTS = /plan|kit|pack|book|studio|builder|funnel|calendar|course|maker|engine|playbook/;

export function toolFacts(t: CatalogTool): CardFacts & { tag?: string } {
  const tab = studioTabOf(t.id)?.tab;
  if (tab) {
    const [short, icon, fallback] = STUDIO_TAB[tab.id] ?? ["Studio", Sparkles, "strategy"];
    const pictures = PHOTO_STUDIO.test(t.id);
    const own = ownTypes(t, short);
    return {
      icon,
      label: `Studio · ${short}`,
      badge: !pictures && MANY_PARTS.test(t.id) ? "✦ Multi-Step Output" : "✦ Split Preview",
      chips: OWN_CHIPS[t.id] ?? (pictures ? [...own.slice(0, 2), "HD Download"] : [...own.slice(0, 1), "DOCX + PDF", "WhatsApp Ready"]),
      doodles: match(STUDIO_DOODLES, t.id) ?? fallback,
    };
  }
  const [short, icon, fallback] = TOOL_CATEGORY[t.category] ?? [t.category || "More", Sparkles, "tech"];
  const sort = toolSort(t);
  const doodles = match(TOOL_DOODLES, t.name.toLowerCase()) ?? fallback;
  const picture = sort === "photo" || (sort === "ai" && /image|thumbnail|vision|background|face/i.test(t.name));
  return {
    icon,
    label: `Tools · ${short}`,
    tag: NO_AI.has(t.id) ? "No AI" : TOOL_TAG[sort],
    badge: picture && !NOT_HD.test(t.id) ? "⚡ HD Export" : sort === "tracker" ? "⚡ Live Totals" : sort === "ai" ? (WORKSPACE.test(t.id) ? "⚡ Opens in Browser" : "⚡ Ready in <2 min") : INSTANT,
    chips: toolChips(t, sort, short, doodles),
    doodles,
  };
}

/* ── Websites, cards and invites ───────────────────────────────────────────── */

/** By category and group (src/instant/catalog/groups.ts): short name, icon, and the doodles when no word rule fits. */
const DESIGN_GROUP: Record<string, readonly [string, LucideIcon, DoodleSet]> = {
  "celebrations/love": ["Love", Heart, "love"],
  "celebrations/birthday": ["Birthday", PartyPopper, "birthday"],
  "celebrations/family": ["Family", Heart, "thanks"],
  "celebrations/milestones": ["Milestone", GraduationCap, "milestone"],
  "celebrations/care": ["Care", HandHeart, "thanks"],
  "festivals/hindu": ["Festival", Sparkles, "diwali"],
  "festivals/jain": ["Festival", Sparkles, "worship"],
  "festivals/faiths": ["Festival", Sparkles, "eid"],
  "festivals/national": ["Special day", Sparkles, "newyear"],
  "events/wedding": ["Wedding", Heart, "wedding"],
  "events/family": ["Family", House, "worship"],
  "events/work": ["Event", Ticket, "event"],
  "business/stores": ["Shop", Store, "shop"],
  "business/schools": ["School", GraduationCap, "learning"],
  "business/stays": ["Stay", House, "stay"],
  "business/fitness": ["Fitness", Dumbbell, "fitness"],
  "business/beauty": ["Beauty", Scissors, "beauty"],
  "business/education": ["Classes", BookOpen, "learning"],
  "business/shops": ["Maker", Store, "craft"],
  "business/events": ["Events", PartyPopper, "event"],
  "business/home": ["Services", Wrench, "repair"],
  "business/pro": ["Professional", Briefcase, "office"],
  "business/idea-doctors": ["Health", HeartPulse, "health"],
  "business/idea-food": ["Food", UtensilsCrossed, "food"],
  "business/idea-retail": ["Retail", Store, "shop"],
  "business/idea-vehicles": ["Vehicles", Car, "vehicle"],
  "business/idea-home": ["Services", Wrench, "repair"],
  "business/idea-pros": ["Professional", Briefcase, "office"],
  "business/idea-classes": ["Classes", BookOpen, "learning"],
  "business/idea-sports": ["Sports", Dumbbell, "sport"],
  "business/idea-beauty": ["Fashion", Shirt, "fashion"],
  "business/idea-stays": ["Stay", Plane, "stay"],
  "business/idea-events": ["Events", PartyPopper, "event"],
  "business/idea-b2b": ["Industry", Building2, "factory"],
  "business/idea-farm": ["Farm", Sprout, "farm"],
  "business/idea-property": ["Property", Building2, "property"],
  "business/idea-pets": ["Pets", PawPrint, "pets"],
  "business/idea-makers": ["Maker", Sparkles, "craft"],
  "business/idea-agents": ["Services", Landmark, "office"],
  "business/idea-community": ["Community", Users, "community"],
  "business/idea-creators": ["Creator", Mic, "social"],
  "business/idea-event-sites": ["Event", Ticket, "event"],
  "business/idea-startups": ["Startup", Rocket, "strategy"],
  "menus/food": ["Menu", UtensilsCrossed, "food"],
  "menus/catalogues": ["Catalogue", Package, "shop"],
  "menus/rates": ["Rate card", ChartLine, "calc"],
  "profiles/cards": ["CV", FileUser, "career"],
  "profiles/portfolios": ["Portfolio", Image, "art"],
  "profiles/pros": ["Profile", FileUser, "visiting"],
};
const DESIGN_FALLBACK: Record<string, readonly [string, LucideIcon, DoodleSet]> = {
  celebrations: ["Celebration", PartyPopper, "love"],
  festivals: ["Festival", Sparkles, "diwali"],
  events: ["Invite", Mail, "event"],
  business: ["Business", Briefcase, "shop"],
  menus: ["Menu", UtensilsCrossed, "food"],
  profiles: ["Profile", Contact, "visiting"],
};

const DESIGN_DOODLES: readonly Rule[] = [
  // Occasions first: a card must never carry the wrong mood.
  [/^tribute/, "memorial"],
  [/visiting-card/, "visiting"],
  [/birthday/, "birthday"],
  [/baby|naming-ceremony|maternity|child-specialist|fertility/, "baby"],
  [/^holi$/, "holi"],
  [/raksha|bhai-dooj|rakhi/, "rakhi"],
  [/christmas/, "christmas"],
  [/church|leader-page|membership/, "community"],
  [/^new-year|fireworks/, "newyear"],
  [/independence|republic/, "national"],
  [/sankranti/, "kite"],
  [/pongal|govardhan/, "farm"],
  [/^eid$|mosque|hajj/, "eid"],
  [/^graduation|congratulations/, "milestone"],
  [/hearing-aid/, "health"],
  [/college-fest|party-hall|decorator$|ticketing|escape-room/, "event"],
  [/agro-tourism|^tractor/, "farm"],
  [/cricket/, "sport"],
  [/handmade-store/, "craft"],
  [/subscription-box/, "stock"],
  [/ganesh|navratri|durga|garba|puja|katha|bhajan|satsang|temple|mandir|gurudwara|gurpurab|ashram|dharmik|pandit|agarbatti|kshamavani|jayanti|nirvan|bhandara|dharamshala|sanskrit/, "worship"],
  [/painted-diyas|^diwali|dhanteras/, "diwali"],
  [/housewarming|locksmith|key-shop/, "property"],
  [/florist/, "thanks"],
  [/hardware|electrical|gas-stove|fabricator|welding/, "repair"],
  [/retirement|farewell|friendship|thank-you|womens-day|mothers-day|fathers-day|teachers-day|get-well|sorry/, "thanks"],
  [/wedding|engagement|save-the-date|marriage|matrimony|baggi|band-baaja|banquet/, "wedding"],
  // Food
  [/baker|bakery|cake-toppers|chocolate|sweet|mithai|ice-cream/, "bakery"],
  [/juice|chai|coffee|cafe-menu|milk|water-tanker|ro-service|oil-mill|honey-brand/, "drinks"],
  [/restaurant|cloud-kitchen|dhaba|thali|mess$|caterer|food-truck|food-festival|food-bank|tiffin|street-food|chef|cooking|namkeen|pickle/, "food"],
  // People and places
  [/pet|veterinary|dog-|animal|gaushala|goat|poultry|cattle|horse|bird|aquarium/, "pets"],
  [/hotel|resort|hostel|homestay|villa|guest-house|cottage|bed-breakfast|serviced|houseboat|co-living|old-age|farmhouse/, "stay"],
  [/tour(s|-|$)|travel|trek|camping|glamping|safari|beach|visa|abroad|ticket-agent|passport|adventure/, "travel"],
  [/ambulance|doctor|clinic|hospital|pharma|surgical|medical|blood|health|nursing|dialysis|pathology|diagnostic|physio|rehab|dietitian/, "health"],
  [/yoga|spa$|meditation|naturopathy|ayurveda|counsellor-psych|life-coach|astrologer/, "calm"],
  [/gym|trainer|crossfit|zumba|pilates|boxing|running|marathon|athlete/, "fitness"],
  [/snooker|cricket|football|badminton|tennis|swimming|sports|skating|karate|archery|chess|paintball|arcade|cycling|pool$/, "sport"],
  [/preschool|kids|toy|play-zone|amusement|water-park|phonics|magician|balloon|party-rentals/, "kids"],
  // Looks and making
  [/jewel|silver|watch/, "jewellery"],
  [/salon|barber|makeup|mehendi|mehndi|nail|lash|threading|grooming|wig|hair|beautician|cosmetics|perfume|tattoo|image-consultant/, "beauty"],
  [/boutique|tailor|saree|lehenga|garment|fabric-|textile|handloom|kurti|sherwani|ethnic|costume|fashion|footwear|shoe|uniform|innerwear|bags|handbag|potli|embroidery|crochet|model-portfolio|macrame|block-print|umbrella/, "fashion"],
  [/photographer|photography|photo-|camera|drone|optical|eye-hospital/, "photo"],
  [/dj-|music|band$|singer|ghazal|dance|garba|sound-light|concert|choreographer|hearing/, "music"],
  [/youtuber|film|acting|(^|-)actor(-|$)|led-wall|cctv/, "video"],
  [/podcast|voice-over|emcee|comed|poet|kavi|speaker|speech|speaking|spoken|language|translator/, "speaking"],
  [/(^|-)art(s|ist|ists)?(-|$)|illustrator|cartoonist|designer|painter|rangoli|potter|sculptor|resin|calligraphy|sign|print|paper-craft|clay|architect$/, "art"],
  [/author|newsletter|book-|stationery|library|typing/, "writing"],
  // Trades
  [/driving|car-|bike|two-wheeler|taxi|tyre|battery-shop|ev-dealer|spare-parts|towing|rto|bus-|tempo|vehicle|cycle|van$/, "vehicle"],
  [/courier|parcel|packers|truck|exporter|import-export|warehouse|cold-storage|wholesaler|packaging/, "transport"],
  [/interior|decorator|furniture|furnishing|modular|flooring|house-painter|paint-shop|cleaning|garden(?!er-)|landscap|tiles|mattress|laundry|domestic|sofa|lighting|utensils|terrarium|nursery|plywood|glassware/, "home"],
  [/builder|real-estate|property|plot|surveyor|contractor|vastu|housing|coworking|meeting-room|civil|structural/, "property"],
  [/agri|farm|krishi|horticulture|vermicompost|organic|flour|rice|spice|dry-fruits|jaggery|millet|ghee|irrigation|kirana/, "farm"],
  [/lawyer|notary|legal|trademark|company-secretary|detective|stamp|claims|security|insurance/, "legal"],
  [/accountant|gst|mutual-fund|stock-market|payroll|recharge|crowdfunding|fundraiser|investor/, "money"],
  [/salon-rate/, "beauty"],
  [/digital-marketing|influencer|creator-bio/, "social"],
  [/computer|mobile|phone|electronics|web-|app-|saas|coding|robotics|gaming|gamer|hackathon|cyber|data-recovery|automation/, "tech"],
  [/resume|career|placement|job-fair|student-profile/, "career"],
  [/gift|hamper/, "love"],
  [/graduation|school|annual-day|tutor|coaching|teacher|science|abacus|upsc|ielts|workshop/, "learning"],
  [/product-launch|pitch|waitlist|consultant/, "strategy"],
  [/store-opening|flea|trade-fair/, "shop"],
];

/** How long a page stays online: "1 yr" or "90 days". */
const online = (days: number) => (days >= 365 ? `${Math.round(days / 365)} yr` : `${days} days`);

export function designFacts(d: DesignLite): CardFacts & { live: boolean; days: string; cta: string } {
  const [short, icon, fallback] = DESIGN_GROUP[`${d.category}/${d.group}`] ?? DESIGN_FALLBACK[d.category] ?? ["Design", Sparkles, "art"];
  const doodles = match(DESIGN_DOODLES, d.id) ?? fallback;
  const days = online(d.days);
  // A visiting card is kept with the websites, but nobody "builds a site" to make one.
  const visiting = d.id === "digital-visiting-card";
  const card = !d.site || visiting;
  const memorial = doodles === "memorial";
  const chips = {
    business: [...(d.offer ? [d.offer] : []), "WhatsApp Leads", "Printable QR"],
    menus: ["WhatsApp Orders", "Printable QR", "Free Price Edits"],
    profiles: ["Save Contact", "Printable QR", "Same-Link Edit"],
    celebrations: memorial ? ["Light a Candle", "Photos & Words", "Same-Link Edit"] : ["Music & Motion", "Photo Memories", "Same-Link Edit"],
    festivals: ["Music & Motion", d.seasonal ?? "Status Image", "Same-Link Edit"],
    events: ["Map Pin + RSVP", "Add to Calendar", "Same-Link Edit"],
  }[d.category] ?? ["Same-Link Edit"];
  return {
    icon: visiting ? Contact : doodles === "baby" && !d.site ? Baby : d.id === "diwali" ? Flame : icon,
    label: visiting ? "Card · Business" : `${card ? "Card" : "Website"} · ${short}`,
    live: d.site,
    badge: d.site ? `Live ${online(d.days).replace("yr", "Yr")} · ${d.looks} Themes` : memorial ? "Quiet Page · Free Edits" : "✨ Tap-to-Open · Free Edits",
    days,
    chips,
    doodles,
    cta: card ? "Start Making" : "Build Site",
  };
}
