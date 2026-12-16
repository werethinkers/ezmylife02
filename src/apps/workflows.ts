// Role templates for the Workspace Builder: an ordered set of real apps for a goal, and which
// shared details matter for it. Every id must exist in tools_catalog (missing/non-live ids
// are skipped at render time).

export interface WorkflowStep {
  toolId: string;
  why: string;
}

export interface RoleTemplate {
  id: string;
  emoji: string;
  label: string;
  goal: string;
  /** Show the client/engagement panel (for people who serve clients). */
  usesClient: boolean;
  /** Show this month's revenue/expense numbers. */
  usesMoney: boolean;
  steps: WorkflowStep[];
}

export const ROLES: RoleTemplate[] = [
  {
    id: "gst-accountant", emoji: "🧾", label: "GST Accountant / CA", usesClient: true, usesMoney: true,
    goal: "Bill a client, track their costs, estimate GST/TDS, check profit and send the engagement letter — entering client details once.",
    steps: [
      { toolId: "tool-1", why: "Raise the GST invoice — client and items carry forward" },
      { toolId: "auto-text-extractor", why: "Snap the client's bills into a table" },
      { toolId: "tool-2", why: "Log this month's expenses" },
      { toolId: "tool-4", why: "GST & TDS from the invoice and expense totals" },
      { toolId: "tool-3", why: "Profit for the month, pre-filled" },
      { toolId: "tool-6", why: "Engagement letter with the client's details" },
      { toolId: "tool-8", why: "Reply to a GST notice for this client" },
      { toolId: "tool-5", why: "Chase an overdue fee" },
    ],
  },
  {
    id: "founder", emoji: "🚀", label: "Founder / Startup", usesClient: false, usesMoney: true,
    goal: "Validate the idea, plan launch marketing, hire the first people and paper the deals.",
    steps: [
      { toolId: "startup-analyser", why: "Investor-style analysis of the business" },
      { toolId: "cognimap", why: "Pressure-test the big decision" },
      { toolId: "tool-18", why: "A lead magnet to collect early users" },
      { toolId: "tool-16", why: "Launch campaign plan and messages" },
      { toolId: "html-editor", why: "A simple landing page" },
      { toolId: "tool-28", why: "Job post for the first hire" },
      { toolId: "tool-29", why: "Interview guide and scorecard" },
      { toolId: "tool-6", why: "Contract for a vendor or freelancer" },
    ],
  },
  {
    id: "retail", emoji: "🏪", label: "Shop owner / Retailer", usesClient: false, usesMoney: true,
    goal: "Keep stock in check, order from suppliers, run offers and look after customers.",
    steps: [
      { toolId: "tool-25", why: "See what needs reordering" },
      { toolId: "tool-22", why: "Purchase order to the supplier" },
      { toolId: "tool-26", why: "Rate suppliers on price and delivery" },
      { toolId: "tool-1", why: "Bill a customer" },
      { toolId: "tool-12", why: "Three offers with the maths done" },
      { toolId: "tool-19", why: "Check a discount won't eat your margin" },
      { toolId: "tool-13", why: "Reply to Google reviews" },
      { toolId: "tool-39", why: "Collect and act on feedback" },
    ],
  },
  {
    id: "food", emoji: "🍛", label: "Restaurant / Food business", usesClient: false, usesMoney: true,
    goal: "Cut wastage, keep the kitchen safe and stocked, roster staff and win reviews.",
    steps: [
      { toolId: "tool-21", why: "Log wastage and see what it costs" },
      { toolId: "tool-25", why: "Stock levels and reorder points" },
      { toolId: "tool-22", why: "Order from suppliers" },
      { toolId: "tool-10", why: "Kitchen safety protocol" },
      { toolId: "tool-27", why: "Quality checklist" },
      { toolId: "tool-33", why: "Weekly shift roster" },
      { toolId: "tool-35", why: "Attendance for payroll" },
      { toolId: "tool-13", why: "Reply to Zomato / Google reviews" },
    ],
  },
  {
    id: "marketer", emoji: "📣", label: "Marketer / Agency", usesClient: true, usesMoney: false,
    goal: "Plan a month of content for a client and produce the posts, captions and visuals.",
    steps: [
      { toolId: "tool-15", why: "4-week content calendar" },
      { toolId: "content-idea-generator", why: "Fresh post ideas" },
      { toolId: "social-post-generator", why: "Write the posts" },
      { toolId: "caption-generator", why: "Captions" },
      { toolId: "hashtag-generator", why: "Hashtags" },
      { toolId: "image-creator", why: "Original visuals" },
      { toolId: "thumbnail-maker", why: "YouTube thumbnails" },
      { toolId: "tool-16", why: "Paid campaign plan" },
    ],
  },
  {
    id: "hr", emoji: "🧑‍💼", label: "HR / People manager", usesClient: false, usesMoney: false,
    goal: "Hire, onboard, track attendance, run payroll and review performance.",
    steps: [
      { toolId: "tool-28", why: "Write the job post" },
      { toolId: "pdf-profile-extractor", why: "Shortlist from resume PDFs" },
      { toolId: "tool-29", why: "Interview guide" },
      { toolId: "tool-35", why: "Daily attendance" },
      { toolId: "tool-34", why: "Monthly payroll" },
      { toolId: "tool-30", why: "Salary breakup" },
      { toolId: "tool-36", why: "Performance review" },
      { toolId: "tool-31", why: "Warning letter, when needed" },
    ],
  },
  {
    id: "student", emoji: "🎓", label: "Student", usesClient: false, usesMoney: false,
    goal: "Turn notes and textbooks into a study plan, flashcards and practice quizzes.",
    steps: [
      { toolId: "study-planner", why: "Plan the weeks before the exam" },
      { toolId: "ocr", why: "Photos of notes → text" },
      { toolId: "dictionary-extractor-ai", why: "Key terms from a chapter" },
      { toolId: "flashcard-maker", why: "Flashcards" },
      { toolId: "quiz-maker", why: "Practice quiz" },
      { toolId: "assignment-tracker", why: "Track assignments" },
      { toolId: "bibliography-generator", why: "References for the project" },
    ],
  },
  {
    id: "teacher", emoji: "👩‍🏫", label: "Teacher", usesClient: false, usesMoney: false,
    goal: "Plan lessons and make engaging material — quizzes, video checkpoints, diagrams, stories.",
    steps: [
      { toolId: "lesson-planner", why: "Lesson plan" },
      { toolId: "smart-diagram-ai", why: "Diagram for the board" },
      { toolId: "interactive-videos", why: "Quiz checkpoints on a YouTube lesson" },
      { toolId: "quiz-maker", why: "Class quiz" },
      { toolId: "storybook-creator", why: "A story that teaches the value" },
      { toolId: "grade-calculator", why: "Grades" },
    ],
  },
  {
    id: "creator", emoji: "🎬", label: "Content creator", usesClient: false, usesMoney: false,
    goal: "From idea to published video: script, thumbnail, caption and hashtags.",
    steps: [
      { toolId: "content-idea-generator", why: "Video ideas" },
      { toolId: "video-script-writer", why: "Script" },
      { toolId: "thumbnail-maker", why: "Thumbnail" },
      { toolId: "caption-generator", why: "Caption" },
      { toolId: "hashtag-generator", why: "Hashtags" },
      { toolId: "content-workflow", why: "The whole flow for the next post" },
    ],
  },
];

/** Tools that read the shared client / numbers (shown with a "pre-filled" badge). */
export const CONTEXT_AWARE = new Set(["tool-1", "tool-2", "tool-3", "tool-4", "tool-6", "tool-8", "tool-5", "tool-9", "tool-14", "tool-11", "tool-22", "tool-15", "tool-16"]);

// End-to-end category workflows for every major profession and business type.
// Each gives a person a complete "this is the whole job" sequence, not just one app.
export const CATEGORY_WORKFLOWS: RoleTemplate[] = [
  {
    id: "ecommerce",
    emoji: "🛍️",
    label: "D2C & e-commerce seller",
    usesClient: false,
    usesMoney: true,
    goal: "See a product idea, check the margin, find suppliers, shoot photos, write listings and launch on marketplaces.",
    steps: [
      { toolId: "product-idea-validator", why: "Check demand, competition and margin before spending a rupee" },
      { toolId: "competitor-teardown", why: "See what the top sellers are doing right" },
      { toolId: "catalogue-photo-studio", why: "Studio-quality product shots from a phone photo" },
      { toolId: "marketplace-listing-writer", why: "Amazon / Flipkart listing: title, bullets, keywords" },
      { toolId: "online-store-launch-kit", why: "Setup checklist for the first 30 days of selling" },
      { toolId: "tool-12", why: "Launch offer with the maths checked" },
      { toolId: "tool-13", why: "Reply to early customer reviews" },
      { toolId: "seller-account-health-analyser", why: "Fix drops in sales or ratings early" },
    ],
  },
  {
    id: "real-estate",
    emoji: "🏠",
    label: "Real estate agent / developer",
    usesClient: true,
    usesMoney: true,
    goal: "List a property, reach buyers, run site visits and close the deal with the right paperwork.",
    steps: [
      { toolId: "property-photo-enhancer", why: "Make listing photos bright and inviting" },
      { toolId: "tool-18", why: "Buyer-magnet content for social" },
      { toolId: "tool-16", why: "Campaign plan to reach serious buyers" },
      { toolId: "tool-13", why: "Reply to inquiries and reviews" },
      { toolId: "tool-6", why: "Agreement or MOU for the sale" },
      { toolId: "tool-1", why: "Invoice or brokerage bill" },
      { toolId: "tool-4", why: "TDS on property purchase, calculated" },
    ],
  },
  {
    id: "clinic",
    emoji: "🩺",
    label: "Doctor / Clinic",
    usesClient: true,
    usesMoney: true,
    goal: "Manage appointments, prescriptions, billing and patient records without paperwork piling up.",
    steps: [
      { toolId: "tool-39", why: "Collect patient feedback after each visit" },
      { toolId: "tool-13", why: "Reply to Google reviews about the clinic" },
      { toolId: "tool-18", why: "Health tip content to bring in new patients" },
      { toolId: "tool-6", why: "Referral letter or patient consent form" },
      { toolId: "tool-1", why: "Consultation or procedure invoice" },
      { toolId: "tool-4", why: "GST on clinic services" },
      { toolId: "tool-3", why: "Monthly revenue and cost check" },
    ],
  },
  {
    id: "hospitality",
    emoji: "🏨",
    label: "Hotel / Stay / Hospitality",
    usesClient: false,
    usesMoney: true,
    goal: "Fill rooms, wow guests, manage staff rosters and keep the accounts straight.",
    steps: [
      { toolId: "food-menu-photo-studio", why: "Great photos of rooms, meals and facilities" },
      { toolId: "tool-13", why: "Reply to OTA and Google reviews" },
      { toolId: "tool-39", why: "Guest feedback form" },
      { toolId: "tool-33", why: "Staff roster for the week" },
      { toolId: "tool-35", why: "Attendance for payroll" },
      { toolId: "tool-34", why: "Monthly payroll run" },
      { toolId: "tool-1", why: "Guest bill / folio" },
      { toolId: "tool-3", why: "Revenue vs target this month" },
    ],
  },
  {
    id: "legal",
    emoji: "⚖️",
    label: "Lawyer / Legal firm",
    usesClient: true,
    usesMoney: true,
    goal: "Draft the right document, bill the client, follow up on fees and stay on top of compliance.",
    steps: [
      { toolId: "tool-6", why: "Draft the contract, agreement or notice" },
      { toolId: "auto-text-extractor", why: "Pull text from scanned court orders or agreements" },
      { toolId: "tool-1", why: "Professional invoice for the client" },
      { toolId: "tool-5", why: "Fee reminder for overdue clients" },
      { toolId: "tool-4", why: "GST / TDS on legal fees" },
      { toolId: "tool-3", why: "Firm profitability this month" },
      { toolId: "tool-39", why: "Client satisfaction check after the case" },
    ],
  },
  {
    id: "manufacturer",
    emoji: "🏭",
    label: "Manufacturer / Factory owner",
    usesClient: false,
    usesMoney: true,
    goal: "Track raw material, manage suppliers, control quality, invoice buyers and keep GST clean.",
    steps: [
      { toolId: "tool-25", why: "Raw material stock and reorder points" },
      { toolId: "tool-22", why: "Purchase order to the supplier" },
      { toolId: "tool-26", why: "Rate suppliers on delivery and quality" },
      { toolId: "tool-27", why: "Quality checklist for outgoing goods" },
      { toolId: "tool-1", why: "Tax invoice for the buyer" },
      { toolId: "gst-reconciliation-check", why: "Match GSTR-2A with purchases" },
      { toolId: "tool-3", why: "Factory margin this month" },
    ],
  },
  {
    id: "freelancer",
    emoji: "💻",
    label: "Freelancer / Independent consultant",
    usesClient: true,
    usesMoney: true,
    goal: "Win a client, deliver the project, invoice them and repeat without chasing payments.",
    steps: [
      { toolId: "startup-analyser", why: "Quick analysis of a client's business before the pitch" },
      { toolId: "tool-18", why: "Lead magnet or portfolio to attract clients" },
      { toolId: "tool-6", why: "Proposal, SOW or freelance contract" },
      { toolId: "tool-1", why: "Invoice with GST" },
      { toolId: "tool-5", why: "Payment reminder for overdue invoices" },
      { toolId: "tool-4", why: "TDS / GST on professional fees" },
      { toolId: "tool-3", why: "Monthly earnings and what's outstanding" },
    ],
  },
  {
    id: "event-planner",
    emoji: "🎉",
    label: "Event planner / Wedding planner",
    usesClient: true,
    usesMoney: true,
    goal: "Plan the event, brief vendors, track the budget and collect the final invoice.",
    steps: [
      { toolId: "tool-39", why: "Client brief and requirement form" },
      { toolId: "tool-22", why: "Purchase orders to caterer, decorator, AV" },
      { toolId: "tool-26", why: "Rate vendors after each event" },
      { toolId: "tool-6", why: "Client agreement and event contract" },
      { toolId: "tool-1", why: "Client invoice after the event" },
      { toolId: "tool-5", why: "Follow up on balance payment" },
      { toolId: "image-creator", why: "Post-event social posts" },
    ],
  },
  {
    id: "travel",
    emoji: "✈️",
    label: "Travel agent / Tour operator",
    usesClient: true,
    usesMoney: true,
    goal: "Package a tour, quote the client, book the suppliers and collect payment.",
    steps: [
      { toolId: "tool-39", why: "Collect travel dates, budget and preferences" },
      { toolId: "tool-22", why: "Hotel and transport bookings from suppliers" },
      { toolId: "tool-6", why: "Tour agreement and itinerary document" },
      { toolId: "tool-1", why: "Invoice for the tour package" },
      { toolId: "tool-5", why: "Advance and balance payment reminders" },
      { toolId: "tool-13", why: "Reply to travel reviews" },
      { toolId: "image-creator", why: "Destination promo post for Instagram" },
    ],
  },
  {
    id: "agricultural",
    emoji: "🌾",
    label: "Farmer / Agricultural business",
    usesClient: false,
    usesMoney: true,
    goal: "Track crop costs, find the best mandi price, bill buyers and manage daily labour.",
    steps: [
      { toolId: "tool-2", why: "Log seed, fertiliser and labour costs" },
      { toolId: "tool-25", why: "Stock of produce ready to sell" },
      { toolId: "tool-19", why: "Check if the mandi price gives you a profit" },
      { toolId: "tool-1", why: "Bill to the buyer or mandi agent" },
      { toolId: "tool-35", why: "Daily labour attendance" },
      { toolId: "tool-34", why: "Weekly labour payment" },
      { toolId: "tool-3", why: "Season profit and loss" },
    ],
  },
  {
    id: "construction",
    emoji: "🏗️",
    label: "Contractor / Builder",
    usesClient: true,
    usesMoney: true,
    goal: "Quote a project, buy materials, track labour and bill the client stage by stage.",
    steps: [
      { toolId: "tool-6", why: "Contract with the client (scope, payment terms)" },
      { toolId: "tool-22", why: "Material purchase orders to suppliers" },
      { toolId: "tool-25", why: "Site material stock" },
      { toolId: "tool-35", why: "Daily labour attendance at site" },
      { toolId: "tool-34", why: "Weekly labour payroll" },
      { toolId: "tool-1", why: "Stage-wise running bill to the client" },
      { toolId: "tool-4", why: "GST / TDS on the works contract" },
    ],
  },
];
