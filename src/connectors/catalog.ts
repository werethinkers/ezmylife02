// Every app a customer can connect to Ezyourlife, and what each one is used for inside our apps.
// Docs: docs/connectors.md
//
// Three ways a connector signs in:
//  - "google": Google's own sign-in popup in the browser (one OAuth client, a scope per job). No server.
//  - "pkce":   a browser popup with PKCE (Dropbox, Microsoft OneDrive). No secret, no server.
//  - "server": the app needs a client secret, so the popup goes through our `connectors` edge function,
//              which keeps the token in Supabase (table connector_accounts) and makes the calls.
//  - "link":   nothing to sign in to (WhatsApp share links).
// A connector whose keys are not set yet shows as "Switching on soon" and never as a dead button.

export type ConnectorGroup = "google" | "social" | "files" | "business";
export type ConnectorAuth = "google" | "pkce" | "server" | "link";

/** What a connector can do for our apps. */
export type Capability =
  | "import-photos" // bring photos into websites, cards and photo apps
  | "import-files" // bring a document into a form or a reader app
  | "save-file" // save a PDF or Word result
  | "email-draft" // put a result in the person's mail as a draft
  | "calendar" // add a due date, a follow-up or a post reminder
  | "contacts" // pick a client or send a card to people
  | "post" // publish a written post
  | "products" // bring products into a website or a listing app
  | "crm" // add a lead or client to the person's CRM
  | "message"; // send a result on WhatsApp

export interface ConnectorDef {
  id: string;
  name: string;
  group: ConnectorGroup;
  auth: ConnectorAuth;
  /** One line a shop owner understands. */
  blurb: string;
  /** What it does inside Ezyourlife, shown on the connect sheet. */
  uses: string[];
  capabilities: Capability[];
  /** What we ask the app for, in plain words (shown before connecting). */
  access: string[];
  /** Browser env var(s) that switch it on. "server" connectors are switched on by the edge function's secrets. */
  env?: string[];
  /** OAuth scopes for "google" connectors. */
  scopes?: string[];
  brand: string;
}

export const GROUPS: { id: ConnectorGroup; label: string; blurb: string }[] = [
  { id: "google", label: "Google", blurb: "Photos, Drive, Gmail, Calendar and Contacts" },
  { id: "social", label: "Social", blurb: "Instagram, Facebook and LinkedIn" },
  { id: "files", label: "Files & notes", blurb: "Dropbox, OneDrive and Notion" },
  { id: "business", label: "Business", blurb: "WhatsApp Business, Zoho, HubSpot and Shopify" },
];

const G = ["VITE_GOOGLE_PHOTOS_CLIENT_ID"];

export const CONNECTORS: ConnectorDef[] = [
  {
    id: "google-photos", name: "Google Photos", group: "google", auth: "google", brand: "#4285F4", env: G,
    scopes: ["https://www.googleapis.com/auth/photospicker.mediaitems.readonly"],
    blurb: "Pick photos from your Google Photos.",
    uses: ["Photos on your website and cards", "Photos for passport, product and food photo apps"],
    capabilities: ["import-photos"],
    access: ["Only the photos you pick in Google's own window. We never see the rest of your library."],
  },
  {
    id: "google-drive", name: "Google Drive", group: "google", auth: "google", brand: "#0F9D58", env: [...G, "VITE_GOOGLE_API_KEY"],
    scopes: ["https://www.googleapis.com/auth/drive.file"],
    blurb: "Open files from Drive and save your results there.",
    uses: ["Save invoices, letters and reports as PDF or Word", "Bring a PDF or photo from Drive into an app"],
    capabilities: ["import-files", "import-photos", "save-file"],
    access: ["Only files you pick or files Ezyourlife makes for you (Google's drive.file access)."],
  },
  {
    id: "gmail", name: "Gmail", group: "google", auth: "google", brand: "#EA4335", env: G,
    scopes: ["https://www.googleapis.com/auth/gmail.compose"],
    blurb: "Put a ready email in your Gmail drafts.",
    uses: ["Send an invoice or quotation from your own Gmail", "Turn an email reply app's result into a draft"],
    capabilities: ["email-draft"],
    access: ["Create drafts. Nothing is sent until you press Send in Gmail. We can't read your inbox."],
  },
  {
    id: "google-calendar", name: "Google Calendar", group: "google", auth: "google", brand: "#1A73E8", env: G,
    scopes: ["https://www.googleapis.com/auth/calendar.events"],
    blurb: "Add due dates and post reminders to your calendar.",
    uses: ["Payment due date for an invoice", "A reminder for when to post your content"],
    capabilities: ["calendar"],
    access: ["Add events you confirm. We don't read your other events."],
  },
  {
    id: "google-contacts", name: "Google Contacts", group: "google", auth: "google", brand: "#34A853", env: G,
    scopes: ["https://www.googleapis.com/auth/contacts.readonly"],
    blurb: "Pick a client or send a card to your contacts.",
    uses: ["Fill the client on an invoice or quotation", "Send a card to many people with their own names"],
    capabilities: ["contacts"],
    access: ["Read names, phone numbers and emails while you pick. Nothing is stored on our side."],
  },
  {
    id: "instagram", name: "Instagram", group: "social", auth: "server", brand: "#E1306C",
    blurb: "Use your posts' photos and publish to your business account.",
    uses: ["Bring your Instagram photos into a website or card", "Publish a caption with a photo"],
    capabilities: ["import-photos", "post"],
    access: ["Read your posts' photos", "Publish posts you confirm (Instagram business or creator account)"],
  },
  {
    id: "facebook", name: "Facebook Page", group: "social", auth: "server", brand: "#1877F2",
    blurb: "Post to your Facebook Page.",
    uses: ["Publish a post written by a marketing app"],
    capabilities: ["post"],
    access: ["Post on the Pages you choose, only when you press Post"],
  },
  {
    id: "linkedin", name: "LinkedIn", group: "social", auth: "server", brand: "#0A66C2",
    blurb: "Share a post on your LinkedIn.",
    uses: ["Publish a LinkedIn post written by a content app"],
    capabilities: ["post"],
    access: ["Share posts as you, only when you press Post"],
  },
  {
    id: "dropbox", name: "Dropbox", group: "files", auth: "pkce", brand: "#0061FF", env: ["VITE_DROPBOX_APP_KEY"],
    blurb: "Open files from Dropbox and save results there.",
    uses: ["Save PDFs into an Ezyourlife folder", "Bring photos and PDFs into an app"],
    capabilities: ["import-files", "import-photos", "save-file"],
    access: ["Files you pick", "Its own Apps/Ezyourlife folder for saving"],
  },
  {
    id: "onedrive", name: "OneDrive", group: "files", auth: "pkce", brand: "#0078D4", env: ["VITE_MICROSOFT_CLIENT_ID"],
    blurb: "Open files from OneDrive and save results there.",
    uses: ["Save PDFs and Word files into an Ezyourlife folder", "Bring photos and PDFs into an app"],
    capabilities: ["import-files", "import-photos", "save-file"],
    access: ["Files you pick", "Write files into OneDrive/Ezyourlife"],
  },
  {
    id: "notion", name: "Notion", group: "files", auth: "server", brand: "#111111",
    blurb: "Save any result as a Notion page.",
    uses: ["Keep plans, scripts and reports in your Notion"],
    capabilities: ["save-file"],
    access: ["Create pages inside the pages you share with Ezyourlife"],
  },
  {
    id: "whatsapp", name: "WhatsApp", group: "business", auth: "link", brand: "#25D366",
    blurb: "Send a result on WhatsApp from your own phone.",
    uses: ["Send an invoice, card or message in one tap"],
    capabilities: ["message"],
    access: ["Nothing to connect: WhatsApp opens with the message ready"],
  },
  {
    id: "whatsapp-business", name: "WhatsApp Business", group: "business", auth: "server", brand: "#128C7E",
    blurb: "Send from your WhatsApp Business number automatically.",
    uses: ["Send invoices and cards to customers without opening WhatsApp"],
    capabilities: ["message"],
    access: ["Send messages from the Business number you add (Meta's Cloud API)"],
  },
  {
    id: "zoho", name: "Zoho CRM", group: "business", auth: "server", brand: "#E42527",
    blurb: "Pick clients from Zoho and add new leads to it.",
    uses: ["Fill the client on a document", "Add a lead from a sales app"],
    capabilities: ["contacts", "crm"],
    access: ["Read contacts and leads", "Add leads you confirm"],
  },
  {
    id: "hubspot", name: "HubSpot", group: "business", auth: "server", brand: "#FF7A59",
    blurb: "Pick clients from HubSpot and add new contacts.",
    uses: ["Fill the client on a document", "Add a lead from a sales app"],
    capabilities: ["contacts", "crm"],
    access: ["Read contacts", "Add contacts you confirm"],
  },
  {
    id: "shopify", name: "Shopify", group: "business", auth: "server", brand: "#7AB55C",
    blurb: "Bring your products into websites, cards and listing apps.",
    uses: ["Product photos and prices on your website", "Product titles for listing and caption apps"],
    capabilities: ["products", "import-photos"],
    access: ["Read products (titles, prices, photos)"],
  },
];

export const connectorById = (id: string) => CONNECTORS.find((c) => c.id === id);

const env = (k: string) => String((import.meta.env as Record<string, string | undefined>)[k] ?? "").trim();

/**
 * Whether the connector can be used right now from the browser's point of view.
 * Server connectors are asked of the edge function (see useServerConnectorStatus); here they count as available.
 */
export function isConfigured(c: ConnectorDef): boolean {
  if (c.auth === "link" || c.auth === "server") return true;
  return (c.env ?? []).every((k) => env(k) !== "");
}

export const withCapability = (cap: Capability) => CONNECTORS.filter((c) => c.capabilities.includes(cap));
