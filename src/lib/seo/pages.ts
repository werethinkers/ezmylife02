// What search engines see for each fixed page of the site: title, description and a short readable text.
//
// One list, read in three places, so they always agree:
// - the page itself sets its title and description from here (seoFor),
// - the build writes a static HTML page for each entry (scripts/prerender-pages.mjs), and lists it in the sitemap,
// - a signed-in-only page shows this text to signed-out visitors instead of bouncing them to /auth (ProtectedRoute).
//
// Adding a public page: add one entry here and use seoFor() on the page. App pages (/tool/<id>), the
// "AI tool for" and "AI for" pages and /make/<id> pages are generated from their own data and need nothing here.
// "{count}" is replaced with the live app count ("240+"). Internal labels for apps never go in this text.

export interface SitePage {
  path: string;
  /** Under ~60 characters shows in full on Google. Must be unique. */
  title: string;
  /** About 120 to 160 characters. Must be unique. */
  description: string;
  h1: string;
  /** Plain sentences for the static page and the signed-out intro. */
  text: string[];
  /** Only signed-in members can use the page; signed-out visitors see the text and a sign-in button. */
  signedIn?: boolean;
  /** Links shown on the static page, as [label, path]. */
  links?: [string, string][];
}

const MAIN_LINKS: [string, string][] = [
  ["Business apps", "/ai-apps"],
  ["Websites", "/websites"],
  ["Cards and invites", "/cards"],
  ["Prices and credits", "/credits"],
  ["Find apps by business type or job", "/explore"],
];

export const SITE_PAGES: SitePage[] = [
  {
    path: "/",
    title: "EZYOURLIFE: {count} AI apps, websites and cards for business",
    description: "Business apps, websites and cards for small businesses in India. {count} AI apps for bills, customers, staff and photos. Pay only for results, 100 free credits.",
    h1: "Run your whole business from one place",
    text: [
      "EZYOURLIFE is an app store for small businesses in India. {count} AI apps make bills, letters, posts, photos and plans in your browser, with nothing to install.",
      "You pay in credits, and only when an app gives you a result. New accounts start with 100 free credits, and credit packs start at ₹10.",
      "You can also make a business website, a QR menu, a digital visiting card or a wedding invitation, pay once, and share one link on WhatsApp.",
    ],
    links: MAIN_LINKS,
  },
  {
    path: "/ai-apps",
    title: "{count} AI apps for small business, no sign-up to browse",
    description: "Browse {count} AI apps for bills, customers, staff, photos and content. Try any app in your browser and pay only for results. 100 free credits to start.",
    h1: "Business apps",
    text: [
      "Every app on EZYOURLIFE, sorted by what you need done: run your business, photos and content, and smart helpers.",
      "Open any app without signing up to see what it does. Sign in when you are ready to use it.",
    ],
    links: MAIN_LINKS,
  },
  {
    path: "/studios",
    title: "Studios: business plan, resume, photos and more, finished for you",
    description: "Answer a few questions and a studio finishes the whole job: business plan, pitch deck, catalogue photos, resume, tax plan or family book. 100 free credits to start.",
    h1: "Big jobs, finished for you",
    text: [
      "Studios on EZYOURLIFE do a whole job from start to finish: a business plan, a pitch deck, catalogue photos, a resume, a tax plan or a family book.",
      "Answer a few questions, and the studio builds each part in order. You pay in credits only when you get a result, and new accounts start with 100 free credits.",
    ],
    links: MAIN_LINKS,
  },
  {
    path: "/business",
    title: "My Business: orders, bills, stock and GST in one tab",
    description: "Free business app for shops and services in India. Enter an order once: bill, advance, stock, books, GST and WhatsApp reminders are done for you.",
    h1: "Your whole business, in one tab",
    text: [
      "My Business on EZYOURLIFE runs a shop or service from one screen: orders and appointments, bills, payments and dues, stock and recipes, purchases, expenses, staff attendance and pay, GST, reminders and a website.",
      "Pick your business from 99 types, from a sabzi thela and kirana store to a salon, clinic, bakery or startup. Entering your data is free, and messages go from your own WhatsApp.",
    ],
    links: [["Studios", "/studios"], ...MAIN_LINKS],
  },
  {
    path: "/creators",
    title: "Earn as a creator: free website and commission on every sale",
    description: "Creators get a free website and visiting card, their own link to the ₹999 business kit, and commission on every sale, with a live dashboard of clicks and buyers.",
    h1: "Share Ezyourlife. Earn on every sale.",
    text: [
      "If your followers run shops, salons or small businesses, share the EZYOURLIFE ₹999 kit: a business website, a digital visiting card and 3,000 credits.",
      "You get a free website and visiting card in your name, your own offer link, and commission on every sale it brings, with a live dashboard of clicks, buyers, refund requests and commission.",
      "Message us to join. Commission is approved after the buyer's 7-day refund window and paid by bank transfer.",
    ],
    links: [["See the ₹999 kit", "/kit"], ["List your app", "/list-your-app"], ["Creator sign in", "/influencer"], ...MAIN_LINKS],
  },
  {
    path: "/list-your-app",
    title: "List your app on EZYOURLIFE and earn a share",
    description: "Built a web app? Put it in the EZYOURLIFE store through Claude or the website. We review it, set the price in credits, and you earn a share when people use it.",
    h1: "Built an app? List it with us.",
    text: [
      "Put your web app in the EZYOURLIFE store, next to {count} business apps. People pay in credits when they use it, and you earn a share.",
      "Add the EzYourLife connector in Claude and say \"Put my app on EzYourLife\", or upload one file from your developer page. Our team tries every app, sets the price and approves it before it goes live.",
      "Apps today are one file up to 10 MB that work on a phone, with no AI calls, logins or payments of their own.",
    ],
    links: [["Earn as a creator", "/creators"], ...MAIN_LINKS],
  },
  {
    path: "/workflows",
    title: "Workflows: one request, the whole job done",
    description: "See every EZYOURLIFE workflow with a picture of each step: what you can run today, ready-made app sequences for your work, and the whole jobs we are building next.",
    h1: "One request. The whole job done.",
    text: [
      "Workflows on EZYOURLIFE put apps in order so one request turns into finished work: your business online from one description, a studio that hands you a full package, and ready-made app sequences for accountants, shop owners, restaurants, founders, teachers and more.",
      "Next we are joining steps you can already do one by one into single requests: from seeing a product to selling it, from a sofa photo to a carpenter's package, from purchase bills to sorted accounts. You approve anything that buys, publishes or changes your books, and you pay in credits only when you get a result.",
    ],
    links: [["Studios", "/studios"], ...MAIN_LINKS],
  },
  {
    path: "/studios/site-watch",
    title: "Site Watch: see problems on your sites and get them fixed",
    description: "Try Site Watch on sample data. Photos and footage from roads, solar plants and construction sites become alerts, tasks for your crew and proof of work.",
    h1: "Site Watch",
    text: [
      "Site Watch turns photos, drone and camera footage from roads, solar plants and construction sites into alerts, tasks for your crew and proof that the work is done.",
      "Try the demo with sample sites and see every step. Need one made for your own venture? Contact the team.",
    ],
    links: [["Studios", "/studios"], ...MAIN_LINKS],
  },
  {
    path: "/studios/bhed-prabhed",
    title: "Bhed Prabhed: split a topic into parts and finer parts",
    description: "Turn a topic into a table of parts that open into finer parts, with photos and notes on each. View it as a table or a map, save it to your account, export it.",
    h1: "Bhed Prabhed",
    text: [
      "Bhed Prabhed splits one topic into its parts, and each part into finer parts, as many levels deep as you need. Add notes, photos, audio or video to any part.",
      "See the chart as a table or as a map, search it, step back through earlier versions, and export it as an outline, a document or a zip. A new map costs 25 credits; opening and editing your maps is free.",
    ],
    links: [["Studios", "/studios"], ...MAIN_LINKS],
  },
  {
    path: "/studios/furniture-sheets",
    title: "Furniture Sheets: a technical design sheet from one photo",
    description: "Upload a photo of any sofa, chair or table and get a design sheet with exploded view, sizes, section, materials and parts list, plus colourways and room scenes.",
    h1: "Furniture Sheets",
    text: [
      "Upload a photo of a piece of furniture and get a full technical design sheet: an exploded assembly, front, side and top views, a section, construction details, a material and finish schedule and a parts list with a title block you can fill in.",
      "Choose light, blueprint, line-art or vintage drawing styles, edit the parts list and sizes, then draw it again. Make catalogue views, new colourways and room scenes from the same photo, and download everything as PNG, PDF, a parts list file or one zip.",
    ],
    links: [["Studios", "/studios"], ...MAIN_LINKS],
  },
  {
    path: "/mail-brain",
    title: "Mail Brain: your Gmail read for you by AI | EZYOURLIFE",
    description: "Connect Gmail and get every mail read for you: a short summary, tasks, reminders and a reply draft. Reading mail is free; AI reading is 0.08 credits a mail.",
    h1: "Mail Brain",
    text: [
      "Mail Brain connects your Gmail accounts and reads every new mail for you. Each mail comes back with a short summary, the tasks and reminders in it, and a reply draft in your own words.",
      "Viewing your mail here is free. You pay only when you press Fetch, at 0.08 credits a mail, and you see the price before anything is taken. Failed runs are never charged.",
    ],
    signedIn: true,
    links: [["Business apps", "/ai-apps"], ["Prices and credits", "/credits"], ["Find apps by business type or job", "/explore"]],
  },
  {
    path: "/explore",
    title: "Find AI apps by business type or job | EZYOURLIFE",
    description: "Pick your type of business or the job you need done, and see the EZYOURLIFE apps that fit. Pay only for results, credit packs from ₹10.",
    h1: "Find apps for your work",
    text: ["Pick your type of business or the job you need done. We show the apps that fit."],
    links: MAIN_LINKS,
  },
  {
    path: "/credits",
    title: "Prices and credits: pay only for what you use | EZYOURLIFE",
    description: "EZYOURLIFE apps use credits only when they give you a result. Packs from ₹10, no monthly plan, and 100 free credits to start. Failed runs are never charged.",
    h1: "Pay only for what you use",
    text: [
      "Apps are paid with credits. Buy a pack from ₹10, and an app uses its credits only when it gives you a result.",
      "New accounts get 100 free credits. There is no monthly plan. Websites and cards are paid once, on their own page.",
    ],
    links: MAIN_LINKS,
  },
  {
    path: "/about",
    title: "About EZYOURLIFE: the AI app store for small business",
    description: "What is EZYOURLIFE? An AI app store with {count} live apps for bills, customers, staff, photos and content, built in India. Meet the founders and read our mission.",
    h1: "AI shouldn't feel complicated. It should feel useful.",
    text: [
      "EZYOURLIFE puts {count} AI apps in one place, so a shop owner, a freelancer or a student can get real work done without learning a new tool for every job.",
      "Every app runs in your browser. You pay only for results. Write to us at support@ezyourlife.com.",
    ],
    links: MAIN_LINKS,
  },
  {
    path: "/websites",
    title: "Business websites, QR menus and visiting cards | EZYOURLIFE",
    description: "Pick a ready-made website for your gym, salon, clinic, shop or kitchen. Add your details, see it live, pay once and share one link. QR menus and visiting cards too.",
    h1: "Make a website",
    text: [
      "A website stays online. You get one link to put on WhatsApp, Google and your shop board, with call and WhatsApp buttons built in.",
      "Pick a design, add your details, see it live, and pay once.",
    ],
    links: MAIN_LINKS,
  },
  {
    path: "/cards",
    title: "Wedding invitations and festival cards online",
    description: "Digital invitations, festival greetings and birthday surprises with music, photos and RSVPs. Make one in minutes, pay once and share it on WhatsApp.",
    h1: "Send a card or invite",
    text: ["A card is made for one moment. Add names, a photo and your message, pay once, and send the link on WhatsApp."],
    links: MAIN_LINKS,
  },
  {
    path: "/create",
    title: "Websites, cards and invites made in minutes | EZYOURLIFE",
    description: "Ready-made business websites, QR menus, wedding invitations and birthday surprises. Preview it live, pay once and share one link on WhatsApp.",
    h1: "Websites, cards and invites",
    text: ["Ready-made designs for your business and your celebrations. Add your details, see it live, pay once and share one link."],
    links: MAIN_LINKS,
  },
  {
    path: "/kit",
    title: "Your business online for ₹999 | EZYOURLIFE",
    description: "A published website, a digital visiting card and 3,000 credits for business apps. One payment of ₹999, no subscription.",
    h1: "Everything for ₹999",
    text: ["One payment of ₹999 gets your business a published website, a digital visiting card and 3,000 credits for business apps. No subscription."],
    links: MAIN_LINKS,
  },
  {
    path: "/refund-policy",
    title: "Cancellation and refund policy | EZYOURLIFE",
    description: "Read the EZYOURLIFE cancellation and refund policy: how to ask for a refund, when refunds are given and how long they take.",
    h1: "Cancellation and refund policy",
    text: ["How cancellations and refunds work on EZYOURLIFE, and how long a refund takes to reach you."],
    links: [["Contact support", "/about#contact"]],
  },
  {
    path: "/terms",
    title: "Terms and conditions | EZYOURLIFE",
    description: "The terms for using EZYOURLIFE: accounts, credits, promotional and gift credits, payments, refunds and acceptable use.",
    h1: "Terms and conditions",
    text: ["The rules for using EZYOURLIFE, including how credits, gift credits and refunds work."],
    links: [["Refund policy", "/refund-policy"], ["Contact support", "/about#contact"]],
  },
  {
    path: "/keyboard",
    title: "iPhone keyboard and voice shortcuts | EZYOURLIFE",
    description: "Type / in WhatsApp, Instagram or Mail to use your shortcuts and EZYOURLIFE apps, or say what you need to Siri and tap the result in.",
    h1: "Your shortcuts and apps in every app on your iPhone",
    text: [
      "The EZYOURLIFE keyboard puts your saved shortcuts and apps in every app on your iPhone. Type / and a few letters, then tap a shortcut or run an app.",
      "Say \"Hey Siri, ask EZYOURLIFE\" or press the Action Button to ask by voice. The result is copied and ready to tap in from the keyboard.",
    ],
    links: [["Business apps", "/ai-apps"], ["Prices and credits", "/credits"], ["Privacy policy", "/privacy"]],
  },
  {
    path: "/privacy",
    title: "Privacy policy | EZYOURLIFE",
    description: "What EZYOURLIFE collects, why, who it is shared with, how long it is kept, and how to see, change or delete your data.",
    h1: "Privacy policy",
    text: ["What we collect when you use EZYOURLIFE, how we use it, and how to change or delete your data."],
    links: [["Terms and conditions", "/terms"], ["Contact support", "/about#contact"]],
  },
  {
    path: "/startup-analyser",
    title: "AI Startup Analyser: competitors, numbers and team | EZYOURLIFE",
    description: "Describe a startup and get competitor analysis, financial projections, a team assessment and an investor-ready report, made by AI in minutes.",
    h1: "AI Startup Analyser",
    text: [
      "Describe a startup idea or company and get a full report: competitors, market, financial projections, team strengths and risks.",
      "Ask follow-up questions in chat, and download the report to share with partners or investors.",
    ],
    signedIn: true,
  },
  {
    path: "/notebook",
    title: "Speedy Notebook: AI writing with shortcuts | EZYOURLIFE",
    description: "Write faster with Speedy Notebook: shortcuts that expand as you type, smart autocomplete, speech-to-text and AI help to analyse your documents.",
    h1: "Speedy Notebook",
    text: [
      "A notebook that writes with you. Type a short shortcut and it expands into a full line, speak to type, and let AI complete or check your text.",
      "Your shortcuts also work in the EZYOURLIFE browser extension and on your phone.",
    ],
    signedIn: true,
  },
  {
    path: "/promptmaster",
    title: "Prompt Master: build better AI prompts | EZYOURLIFE",
    description: "Build clear AI prompts for images, videos, stories and text. Pick subject, style, lighting and motion, then save your favourites as shortcuts.",
    h1: "Prompt Master",
    text: ["Build a clear prompt for any AI tool by picking the subject, style, lighting, camera and motion. Save the prompts you like as shortcuts."],
    signedIn: true,
  },
  {
    path: "/meet-nudge",
    title: "Meet Nudge: scan business cards at events | EZYOURLIFE",
    description: "Capture contacts at events: scan business cards with AI, keep every contact in one list, and follow up on time. Made for networking and trade fairs.",
    h1: "Meet Nudge",
    text: ["Scan a business card and the contact is saved with name, number and company. Keep every event's contacts in one list and get a nudge to follow up."],
    signedIn: true,
  },
  {
    path: "/virasat",
    title: "Virasat: turn your life stories into a keepsake book",
    description: "Record or write your life stories and turn them into a personalised keepsake book your children and grandchildren will treasure.",
    h1: "Virasat",
    text: ["Speak or write the stories of your life, one at a time. Virasat turns them into a beautiful keepsake book for your family."],
    signedIn: true,
  },
  {
    path: "/tools/productvision-360",
    title: "ProductVision 360: product photos from every angle",
    description: "Upload one product photo and get a clean set of product angles with new backgrounds, ready for your shop, Amazon or Instagram. Failed angles are free.",
    h1: "Catalogue-ready product angles in one click",
    text: ["Upload a single product photo. ProductVision 360 makes a clean, multi-angle product set, swaps backgrounds, and gives you a pack ready to publish."],
    signedIn: true,
  },
  {
    path: "/get-extension",
    title: "EZYOURLIFE browser extension for Chrome, Edge and Firefox",
    description: "Use your EZYOURLIFE shortcuts on any website. The browser extension works in Chrome, Firefox, Brave and Edge, including ChatGPT and Gemini.",
    h1: "Get the browser extension",
    text: ["Install the EZYOURLIFE extension and your shortcuts expand on any website you type in, including ChatGPT, Gemini and email."],
    signedIn: true,
  },
  {
    path: "/mobile-shortcuts",
    title: "Use your EZYOURLIFE shortcuts on your phone",
    description: "Set up your EZYOURLIFE text shortcuts on Android and iPhone so they expand in WhatsApp, email and every app you type in.",
    h1: "Shortcuts on mobile",
    text: ["Use the shortcuts you made in Speedy Notebook on your phone, in WhatsApp, email and every app."],
    signedIn: true,
  },
];

const BY_PATH = new Map(SITE_PAGES.map((p) => [p.path, p]));

export const sitePage = (path: string): SitePage | undefined => BY_PATH.get(path);

export const withCount = (s: string, count: string) => s.split("{count}").join(count);

/** Title and description for a page, ready for <PageSeo> or <SEOHead>. */
export function seoFor(path: string, count: string) {
  const p = BY_PATH.get(path);
  if (!p) throw new Error(`No search text for ${path}; add it to src/lib/seo/pages.ts`);
  const title = withCount(p.title, count);
  return { path, title: title.includes("EZYOURLIFE") ? title : `${title} | EZYOURLIFE`, description: withCount(p.description, count) };
}

/** Words that are only for the team and must never appear in public text (Abhi, 12 Oct 2026). */
export const INTERNAL_WORDS = /\b(flagship|complex|hero)\b/i;

/** "AI tool for" and "AI for" pages with fewer matching apps than this are kept out of search. */
export const MIN_LANDING_APPS = 3;
