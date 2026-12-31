import { WEBSITE_CATEGORIES } from "@/components/brand/nav";
import type { Product, Theme } from "./types";
import { DAYS, SITE, fmtDate, greetingOf, plainName, priceText, safeImg, t12 } from "./util";

/*
 * What a website's or card's landing page (/make/:productId) shows from the design's own sample details: the five
 * slides in the hero's phone, and the words of the live sample. The words that sell it are in ./promo.ts.
 */

export const isSiteProduct = (p: Product) => (WEBSITE_CATEGORIES as readonly string[]).includes(p.category);

export interface SampleSlide {
  /** Small capitals over the title. */
  kicker: string;
  title: string;
  text?: string;
  /** Rows of "name … value". */
  rows?: [string, string][];
  /** Fills the slide behind the words (first slide only). */
  cover?: string;
  photos?: string[];
  /** The words on the slide's button. */
  button: string;
}

type Row = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");
const rowsOf = (v: unknown) => (Array.isArray(v) ? (v as Row[]) : []);
/** Pictures with a real address ("sample:" ones are drawn by the design itself). */
const imgOf = (v: unknown) => {
  const src = safeImg(v);
  return src && !src.startsWith("sample:") ? src : undefined;
};
const photosOf = (v: unknown) => rowsOf(v).map((r) => imgOf(r?.photo)).filter((x): x is string => !!x).slice(0, 4);

/** The slides of the hero's phone: always five, from the design's own sample. */
export function sampleSlides(p: Product): SampleSlide[] {
  const c = p.sample as Row;
  const site = isSiteProduct(p);
  const cover = imgOf(c.cover) ?? imgOf(c.photo) ?? photosOf(c.memories)[0] ?? photosOf(c.gallery)[0];
  const link: SampleSlide = {
    kicker: "Your link",
    title: site ? "Your own link and QR code" : "One link to send",
    text: `${SITE.replace("https://", "")}/p/your-page`,
    button: "Share on WhatsApp",
  };
  const photos = (list: string[], title: string, button: string): SampleSlide => ({ kicker: "Photos", title, photos: list, button });

  if (p.family === "business" || p.family === "menu") {
    const items = rowsOf(p.family === "menu" ? c.items : c.services).slice(0, 4);
    const pics = photosOf(c.gallery).length ? photosOf(c.gallery) : photosOf(c.items);
    const days = (Array.isArray(c.open_days) ? (c.open_days as string[]) : []).length;
    const highlights = (Array.isArray(c.highlights) ? (c.highlights as unknown[]) : []).map(str).filter(Boolean).slice(0, 4);
    return [
      { kicker: [str(c.area), str(c.city)].filter(Boolean).join(", ") || "Welcome", title: str(c.name), text: str(c.tagline), cover, button: "WhatsApp enquiry" },
      { kicker: p.family === "menu" ? "Menu" : "Services and prices", title: p.family === "menu" ? "What we serve" : "What we offer", rows: items.map((r) => [str(r.name), priceText(r.price)]), button: p.family === "menu" ? "Order on WhatsApp" : "Book on WhatsApp" },
      pics.length > 1 ? photos(pics, "See for yourself", "View all photos") : { kicker: "Why us", title: str(c.offer) || "Good to know", rows: highlights.map((h) => [h, "✓"]), text: highlights.length ? undefined : str(c.order_note), button: "Ask a question" },
      { kicker: "Visit", title: "Hours and location", text: str(c.address), rows: [[days === DAYS.length ? "Every day" : `${days} days a week`, `${t12(str(c.opens))} – ${t12(str(c.closes))}`]], button: "Get directions" },
      link,
    ];
  }
  if (p.family === "profile") {
    const links = rowsOf(c.links).slice(0, 4);
    return [
      { kicker: str(c.location) || "Hello", title: str(c.name), text: [str(c.title), str(c.company)].filter(Boolean).join(", "), cover, button: "Save my contact" },
      { kicker: "About", title: "A little about me", text: str(c.about), button: "WhatsApp me" },
      { kicker: "Links", title: "Find me online", rows: links.map((l) => [str(l.label), "↗"]), button: "Open my links" },
      { kicker: "Contact", title: "Get in touch", rows: [["Email", str(c.email)]], button: "Call or WhatsApp" },
      link,
    ];
  }
  if (p.family === "event") {
    const pics = photosOf(c.gallery);
    return [
      { kicker: str(c.tagline) || "You are invited", title: str(c.hosts), text: fmtDate(str(c.date)), cover, button: "Open the invitation" },
      { kicker: "When and where", title: str(c.venue), text: str(c.address), rows: [["Date", fmtDate(str(c.date), { day: "numeric", month: "short", year: "numeric" })], ...(str(c.time) ? ([["Time", t12(str(c.time))]] as [string, string][]) : [])], button: "Get directions" },
      photos(pics, "A few moments", "View all photos"),
      { kicker: "RSVP", title: "Will you be there?", text: "Guests reply in one tap, and every reply is saved for you.", button: "RSVP on WhatsApp" },
      link,
    ];
  }
  // Greetings and personal cards.
  const solemn = p.opts.opening === "candle";
  const memories = photosOf(c.memories);
  const greeting = greetingOf(str((p.opts as Row).greeting) || p.name, c);
  const from = str(c.sender) ? `From ${str(c.sender)}` : "";
  return [
    { kicker: plainName(p.name), title: greeting, text: from, cover, button: solemn ? "Open the page" : "Tap to open" },
    { kicker: "Your message", title: str(c.recipient) && !solemn ? `Dear ${str(c.recipient)}` : "Your own words", text: str(c.message).split("\n")[0], button: "Read it all" },
    memories.length ? photos(memories, "Your photos", "See the memories") : { kicker: "Your name", title: str(c.sender) || "Signed by you", text: "Your name closes the greeting, so everyone knows who it is from.", button: solemn ? "Read more" : "Send wishes back" },
    solemn ? { kicker: "Remember", title: "Light a candle", text: "Family and friends can light a candle on the page.", button: "Light a candle" } : { kicker: "Reply", title: "They can answer you", text: "One tap opens WhatsApp with a reply to you.", button: "Reply on WhatsApp" },
    link,
  ];
}

/** The live sample of a card: its closed front, and what a tap on it reveals. */
export function sampleReveal(p: Product): { open: string; close: string; title: string; text: string; facts: string[] } {
  const c = p.sample as Row;
  if (p.family === "event") {
    return {
      open: "✨ Tap to open your invitation",
      close: "Invitation opened. Hide it",
      title: str(c.hosts),
      text: str(c.story) || str(c.tagline),
      facts: [fmtDate(str(c.date), { day: "numeric", month: "long", year: "numeric" }), str(c.time) && t12(str(c.time)), str(c.venue), "RSVP on WhatsApp"].filter(Boolean) as string[],
    };
  }
  const solemn = p.opts.opening === "candle";
  return {
    open: solemn ? "Tap to open the page" : p.family === "festival" ? "✨ Tap to open your greeting" : "✨ Tap to open your surprise",
    close: solemn ? "Hide the page" : p.family === "festival" ? "Greeting opened. Hide it" : "🎉 Surprise opened. Hide it",
    title: str(c.recipient) ? (solemn ? greetingOf(str((p.opts as Row).greeting), c) : `Dear ${str(c.recipient)}`) : "",
    text: str(c.message),
    facts: [str(c.sender) && (solemn ? `Shared by ${str(c.sender)}` : `From ${str(c.sender)}`), "Reply on WhatsApp"].filter(Boolean) as string[],
  };
}

/** A soft glow of the design's accent over its own page colour. Colours in ./themes.ts are all six-digit hex. */
export const themeBackdrop = (t: Theme) => `radial-gradient(120% 90% at 100% 0%, ${t.c.ac}40, transparent 60%), radial-gradient(90% 80% at 0% 100%, ${t.c.ac2}2E, transparent 60%), ${t.c.bg}`;
/**
 * A small picture of a design. The looks share the brand colours and differ in lettering and layout, so the swatch
 * draws the layout: a block, a photo, two halves, a ruled page and so on. The left side stays plain for the "Aa" on it.
 */
export function themeSwatch(t: Theme): string {
  const { bg, sf, tx, ac, ac2, line } = t.c;
  switch (t.s) {
    case "bold":
      return `linear-gradient(${ac}, ${ac}) 100% 100% / 46% 62% no-repeat, ${bg}`;
    case "photo":
      return `radial-gradient(circle at 78% 34%, ${ac2} 0 9px, transparent 10px), linear-gradient(160deg, transparent 52%, ${ac} 53%) 100% 0 / 58% 100% no-repeat, ${bg}`;
    case "split":
      return `linear-gradient(90deg, ${bg} 0 50%, ${ac} 50%)`;
    case "editorial":
      return `repeating-linear-gradient(${tx}55 0 1px, transparent 1px 9px) 92% 60% / 40% 37px no-repeat, ${bg}`;
    case "soft":
      return `radial-gradient(circle at 88% 100%, ${ac} 0 34px, transparent 35px), radial-gradient(circle at 66% 12%, ${ac2} 0 12px, transparent 13px), ${bg}`;
    case "minimal":
      return `linear-gradient(${ac}, ${ac}) 88% 50% / 26% 3px no-repeat, ${bg}`;
    default:
      return `linear-gradient(135deg, ${bg} 0 45%, ${ac} 78%, ${ac2}), ${sf || line}`;
  }
}
