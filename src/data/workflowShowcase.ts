// The workflows shown on /workflows: how one request turns into finished work.
//
// Source: the founders' strategic vision (Dec 2026). Each workflow says honestly where it stands:
// - "live": works on the site today,
// - "parts": not one flow yet, but every step listed under `today` is a live app you can use now,
// - "next": the direction we are building towards; nothing on the page may suggest it works today.
// Keep numbers out unless they are real (see docs/design.md, "Words"). Internal labels for apps
// never appear here.

export type WorkflowStatus = "live" | "parts" | "next";

/** A step in a figure. `icon` is a key of FIGURE_ICONS in src/components/workflows/WorkflowFigure.tsx. */
export interface FigureStep {
  label: string;
  icon: string;
}

/** How a figure is drawn. */
export type WorkflowFigureSpec =
  /** Steps in a line, left to right (top to bottom on a phone). */
  | { kind: "chain"; steps: FigureStep[] }
  /** One request fans out into several results. */
  | { kind: "fan"; from: FigureStep; to: FigureStep[] }
  /** A line of steps, then a yes/no check that either carries on or stops. */
  | { kind: "decision"; steps: FigureStep[]; check: string; yes: FigureStep[]; no: string }
  /** A request in, a list of results out. */
  | { kind: "package"; from: FigureStep; to: string[]; note?: string }
  /** Bigger and bigger units of work, side by side. */
  | { kind: "tiers"; tiers: { label: string; line: string; icon: string }[] }
  /** Layers stacked under a request, one running through all the others. */
  | { kind: "layers"; request: string; layers: string[]; across: string };

/** A live app or page that does a step of the workflow today. */
export interface TodayLink {
  label: string;
  to: string;
}

export interface ShowcaseWorkflow {
  id: string;
  title: string;
  /** What the person says or wants, in their words. */
  ask?: string;
  line: string;
  status: WorkflowStatus;
  figure: WorkflowFigureSpec;
  /** Live apps that do parts of it today. */
  today?: TodayLink[];
  /** A plain caveat shown under the figure. */
  note?: string;
}

export const STATUS_LABEL: Record<WorkflowStatus, string> = {
  live: "Live today",
  parts: "Next · steps live today",
  next: "Coming next",
};

/** Workflows people can run on the site today. */
export const LIVE_WORKFLOWS: ShowcaseWorkflow[] = [
  {
    id: "business-kit",
    title: "Your business online, from one description",
    ask: "I run a tiffin service in Indore. Put me online.",
    line: "Describe your business once and get a website, a digital visiting card, a catalogue and a QR code people can scan.",
    status: "live",
    figure: {
      kind: "fan",
      from: { label: "Describe your business", icon: "message" },
      to: [
        { label: "Business website", icon: "globe" },
        { label: "Digital visiting card", icon: "card" },
        { label: "Catalogue or menu", icon: "book" },
        { label: "QR code", icon: "qr" },
      ],
    },
    today: [
      { label: "Business websites", to: "/websites?cat=business" },
      { label: "Menus and catalogues", to: "/websites?cat=menus" },
      { label: "Visiting cards", to: "/websites?cat=profiles" },
      { label: "My Business app", to: "/business" },
    ],
    note: "Websites and cards are paid once per design, separate from credits.",
  },
  {
    id: "task-to-deliverable",
    title: "From one task to a finished package",
    line: "An app does one job. A studio runs a set of steps in order and hands you a professional package. Websites and cards are ready products you keep.",
    status: "live",
    figure: {
      kind: "tiers",
      tiers: [
        { label: "Apps", line: "One job: a caption, an invoice, a product photo", icon: "app" },
        { label: "Studios", line: "Many steps in order: a brand kit, an ad campaign, headshots, a teaching unit", icon: "layers" },
        { label: "Websites and cards", line: "Ready products: websites, QR menus, catalogues, visiting cards, invitations", icon: "globe" },
      ],
    },
    today: [
      { label: "Brand Identity Studio", to: "/tool/brand-identity-studio" },
      { label: "Ad Campaign Studio", to: "/tool/ad-campaign-studio" },
      { label: "AI Headshot Studio", to: "/tool/ai-headshot-studio" },
      { label: "Teacher Unit Studio", to: "/tool/teacher-unit-studio" },
      { label: "All studios", to: "/studios" },
    ],
  },
  {
    id: "pay-for-results",
    title: "One balance for every app",
    line: "Every app runs on the same credits. Credits are used only when an app gives you a result. There is no monthly plan, and new accounts start with 100 free credits.",
    status: "live",
    figure: {
      kind: "chain",
      steps: [
        { label: "Open any app", icon: "app" },
        { label: "Get your result", icon: "check" },
        { label: "Credits used for that result only", icon: "wallet" },
        { label: "Same balance for the next app", icon: "repeat" },
      ],
    },
    today: [{ label: "Prices and credits", to: "/credits" }],
  },
];

/** Where single apps are heading: whole jobs from one request. Steps exist today as separate apps. */
export const STORY_WORKFLOWS: ShowcaseWorkflow[] = [
  {
    id: "product-to-launch",
    title: "From seeing a product to selling it",
    ask: "Find out if we can sell this at a margin we like. If it works, get it ready to launch.",
    line: "Today this takes many tools: finding vendors, comparing prices, working out the margin, shooting photos and writing listings. The goal is one request that checks the numbers first and stops early if they don't work.",
    status: "parts",
    figure: {
      kind: "decision",
      steps: [
        { label: "Identify the product", icon: "scan" },
        { label: "Find vendors", icon: "search" },
        { label: "Compare competitor prices", icon: "compare" },
        { label: "Work out the margin", icon: "calc" },
      ],
      check: "Margin good enough?",
      yes: [
        { label: "Ask vendors for quotes", icon: "mail" },
        { label: "Product photos", icon: "camera" },
        { label: "Listings", icon: "list" },
        { label: "You approve the launch", icon: "approve" },
      ],
      no: "Explains why, suggests other options and stops. No more credits are used.",
    },
    today: [
      { label: "Product Idea Validator", to: "/tool/product-idea-validator" },
      { label: "Competitor Teardown", to: "/tool/competitor-teardown" },
      { label: "Quotation Comparison", to: "/tool/tool-77" },
      { label: "Catalogue Photo Studio", to: "/tool/catalogue-photo-studio" },
      { label: "Marketplace Listing Writer", to: "/tool/marketplace-listing-writer" },
    ],
    note: "Vendor details and quotes need checking, buying and publishing need your approval, and no marketplace connection is offered yet.",
  },
  {
    id: "sofa-to-carpenter",
    title: "From seeing a sofa to getting it made",
    ask: "Eight feet wide, beige upholstery. Prepare everything my carpenter needs.",
    line: "A designer sees a piece they like and gets a package a carpenter can build from. Changes in plain words, like \"thinner armrests\", should update the drawings, quantities and cost together.",
    status: "parts",
    figure: {
      kind: "package",
      from: { label: "A photo and a few words", icon: "camera" },
      to: [
        "3D model to your size",
        "Front, side and top views",
        "CAD/DXF drawings",
        "Specification sheet",
        "Materials and upholstery list",
        "Bill of quantities and cost",
        "Package for the carpenter",
      ],
      note: "Revise in plain words",
    },
    today: [{ label: "Furniture Sheets", to: "/studios/furniture-sheets" }],
    note: "Furniture Sheets turns a furniture photo into a technical design sheet today. Drawings need a designer's review and a check that they can be made.",
  },
  {
    id: "requirement-to-supplier",
    title: "From a requirement to the right supplier",
    ask: "Within two weeks, to our quality bar.",
    line: "Share a drawing or a sample and your conditions. The request for quotes is drafted, suppliers are compared against your rules, and you get a recommendation. You approve the order.",
    status: "parts",
    figure: {
      kind: "chain",
      steps: [
        { label: "Drawing or sample + your conditions", icon: "file" },
        { label: "Requests for quotes drafted", icon: "mail" },
        { label: "Suppliers compared against your rules", icon: "compare" },
        { label: "Recommendation", icon: "star" },
        { label: "You approve", icon: "approve" },
      ],
    },
    today: [
      { label: "Supplier Order", to: "/tool/tool-22" },
      { label: "Quotation Comparison", to: "/tool/tool-77" },
      { label: "Vendor Rater", to: "/tool/tool-26" },
      { label: "Purchase Order", to: "/tool/tool-42" },
    ],
  },
  {
    id: "invoices-to-books",
    title: "From purchase bills to sorted accounts",
    line: "Purchase invoices are matched to GSTR-2B, mismatches are sorted by type, follow-ups to vendors are drafted and corrections are suggested. Your accounting software is updated only after you approve.",
    status: "parts",
    figure: {
      kind: "chain",
      steps: [
        { label: "Purchase invoices + GSTR-2B", icon: "file" },
        { label: "Matched line by line", icon: "compare" },
        { label: "Mismatches sorted", icon: "list" },
        { label: "Vendor follow-ups drafted", icon: "mail" },
        { label: "You approve corrections", icon: "approve" },
      ],
    },
    today: [
      { label: "GST Reconciliation Check", to: "/tool/gst-reconciliation-check" },
      { label: "GST invoice", to: "/tool/tool-1" },
    ],
    note: "No GST filing and no Tally connection is offered.",
  },
  {
    id: "business-on-the-move",
    title: "Your business moves with you",
    ask: "Make the invoice, add GST, send it and update the books.",
    line: "You are travelling and a customer asks for an invoice. You reply once, and the bill is made, GST is added, it is sent and your books are updated. Later, a changed address or price should update everywhere it appears.",
    status: "parts",
    figure: {
      kind: "chain",
      steps: [
        { label: "Customer asks for an invoice", icon: "message" },
        { label: "You reply once", icon: "phone" },
        { label: "Bill made with GST", icon: "receipt" },
        { label: "Sent to the customer", icon: "send" },
        { label: "Books updated", icon: "book" },
      ],
    },
    today: [{ label: "My Business app: bills, GST and WhatsApp", to: "/business" }],
    note: "Today you make the bill in My Business and send it from your own WhatsApp. Doing it from one reply is what we are building.",
  },
  {
    id: "pay-in-place",
    title: "Pay where you are, then carry on",
    line: "If your balance runs low in the middle of a task, a small top-up appears right there. Pay, and the same task carries on to its result without you losing your place.",
    status: "next",
    figure: {
      kind: "chain",
      steps: [
        { label: "Ask from where you are", icon: "message" },
        { label: "Balance too low", icon: "wallet" },
        { label: "Small top-up appears", icon: "plus" },
        { label: "Pay", icon: "card" },
        { label: "Same task carries on", icon: "repeat" },
        { label: "Result arrives", icon: "check" },
      ],
    },
    note: "Where a platform does not allow paying in place, the shortest safe checkout is used and you come back to your task. Automatic top-up would only ever be something you switch on, with limits.",
  },
];

/** How a new app gets made. */
export const FACTORY_STEPS: FigureStep[] = [
  { label: "Find a need", icon: "search" },
  { label: "Understand the result wanted", icon: "target" },
  { label: "Plan the steps", icon: "list" },
  { label: "Build on shared parts", icon: "layers" },
  { label: "Check the output", icon: "check" },
  { label: "Put it live", icon: "rocket" },
  { label: "Connect to other workflows", icon: "link" },
  { label: "Keep improving", icon: "repeat" },
];

/** Every app is a building block: used alone today, a step in a bigger job later. */
export const BUILDING_BLOCKS = [
  { app: "Product photos", alone: "A shop owner uses it alone", step: "A step in launching a product online", to: "/tool/catalogue-photo-studio" },
  { app: "GST reconciliation", alone: "An accountant uses it alone", step: "A step in connected invoice processing", to: "/tool/gst-reconciliation-check" },
  { app: "Furniture sheets", alone: "An interior designer uses it alone", step: "A step from design to manufacturing", to: "/studios/furniture-sheets" },
];

/** What happens behind one sentence (the plan, not a running system). */
export const BEHIND_ONE_SENTENCE: WorkflowFigureSpec = {
  kind: "layers",
  request: "“I like this product. Find out if we can sell it profitably.”",
  layers: [
    "Where you ask",
    "Understanding what you want",
    "Your context",
    "Finding the right apps",
    "Running the steps in order",
    "Doing the work",
    "Checking the output",
    "Delivering the result",
    "Keeping things in step",
  ],
  across: "Credits, spending limits, permissions and a record of every action",
};

/** The road from an app store to work that happens wherever you are. Only the first is live. */
export const HORIZONS = [
  { label: "A wide set of apps", live: true },
  { label: "New apps, faster", live: false },
  { label: "Apps that connect", live: false },
  { label: "Work done wherever you are", live: false },
  { label: "Help before you ask", live: false },
];

/** How workflows keep people in charge. Promises about how they are built, so they say "will". */
export const SAFEGUARDS = [
  { h: "You approve what matters", d: "Buying, publishing, sending and changes to your books will always wait for your yes." },
  { h: "Spending stays in your hands", d: "Credits are used only when you get a result. Workflows will also respect spending limits you set." },
  { h: "Outputs get checked", d: "Each step's output will be checked, and drawings or tax work will still need a professional's review." },
  { h: "You can see every step", d: "Workflows will keep a record of each step they take, and you can switch off any access you gave." },
];
