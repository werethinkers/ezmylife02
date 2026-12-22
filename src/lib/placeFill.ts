// "Find my business on Google Maps": how a found business (and its reviews) fills the business-website
// builder (/create/<id>) and the Google Business setup brief. Pure functions, no browser APIs.
import type { ImportedPlace, ImportedReview } from "../../supabase/functions/_shared/mindcase.ts";

const DAYS: Record<string, string> = {
  monday: "Mon",
  tuesday: "Tue",
  wednesday: "Wed",
  thursday: "Thu",
  friday: "Fri",
  saturday: "Sat",
  sunday: "Sun",
};
const ORDER = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** "9", "9:30" with "AM"/"PM" (or a 24-hour "18:00") → minutes after midnight. */
function minutes(h: number, m: number, meridiem: string | undefined): number | null {
  if (h > 24 || m > 59) return null;
  const mer = meridiem?.toLowerCase();
  let hh = h;
  if (mer === "pm" && h < 12) hh += 12;
  if (mer === "am" && h === 12) hh = 0;
  return hh * 60 + m;
}

const hhmm = (mins: number) => `${String(Math.floor(mins / 60) % 24).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;

/** One day's hours as Google shows them ("9 AM to 6 PM", "9:30 AM to 1 PM, 2 to 6 PM", "Open 24 hours", "Closed"). */
export function dayHours(text: string): { opens: string; closes: string } | "closed" | null {
  const t = text.replace(/[\u202f\u00a0]/g, " ").trim();
  if (/^closed$/i.test(t)) return "closed";
  if (/24\s*hours/i.test(t)) return { opens: "00:00", closes: "23:59" };
  const times = [...t.matchAll(/(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?/gi)].map((m) => ({ h: +m[1], m: +(m[2] ?? 0), mer: m[3]?.replace(/\./g, "") }));
  if (times.length < 2) return null;
  const start = times[0];
  const end = times[times.length - 1];
  // "9 to 6 PM": a start without AM/PM takes the end's, unless that would put it after the end.
  let open = minutes(start.h, start.m, start.mer ?? end.mer);
  const close = minutes(end.h, end.m, end.mer);
  if (open == null || close == null) return null;
  if (!start.mer && end.mer && open > close) open = minutes(start.h, start.m, "am");
  if (open == null) return null;
  return { opens: hhmm(open), closes: hhmm(close === 24 * 60 ? 23 * 60 + 59 : close) };
}

/** The week's hours as the builder's fields: the days it opens, and the most common opening and closing times. */
export function weekHours(hours: Record<string, string>): { open_days: string[]; opens: string; closes: string } | null {
  const days: string[] = [];
  const opens = new Map<string, number>();
  const closes = new Map<string, number>();
  for (const [day, text] of Object.entries(hours)) {
    const d = DAYS[day.trim().toLowerCase()] ?? ORDER.find((x) => day.trim().toLowerCase().startsWith(x.toLowerCase()));
    const h = d ? dayHours(text) : null;
    if (!d || !h || h === "closed") continue;
    days.push(d);
    opens.set(h.opens, (opens.get(h.opens) ?? 0) + 1);
    closes.set(h.closes, (closes.get(h.closes) ?? 0) + 1);
  }
  if (!days.length) return null;
  const most = (m: Map<string, number>) => [...m.entries()].sort((a, b) => b[1] - a[1])[0][0];
  return { open_days: ORDER.filter((d) => days.includes(d)), opens: most(opens), closes: most(closes) };
}

/** An Indian phone number as the 10 digits the forms take ("+91 98765 43210" → "9876543210"); "" otherwise. */
export function indianPhone(raw: string): string {
  const d = raw.replace(/\D/g, "");
  if (d.length === 10) return d;
  if (d.length === 12 && d.startsWith("91")) return d.slice(2);
  if (d.length === 11 && d.startsWith("0")) return d.slice(1);
  return "";
}

/** Hours as one readable line ("Mon–Sat 10:00–20:00 · Sun closed"), for an AI brief. */
export function hoursLine(hours: Record<string, string>): string {
  return Object.entries(hours)
    .map(([day, h]) => `${DAYS[day.toLowerCase()] ?? day} ${h.replace(/[\u202f\u00a0]/g, " ")}`)
    .join(" · ");
}

const reviewText = (r: ImportedReview) => r.text.replace(/\s+/g, " ").trim();

/** Business-website builder content from a found business. Sample values it replaces: name, area, city, address,
 *  map link, hours, rating and review count; the phone (and WhatsApp while it still holds the sample number);
 *  the tagline only from Google's own description; reviews only when real ones came back. */
export function placeToBuilderContent(place: ImportedPlace, reviews: ImportedReview[], current: Record<string, unknown>, sampleWhatsapp?: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (place.name) out.name = place.name.slice(0, 32);
  if (place.description) out.tagline = place.description.slice(0, 120);
  if (place.area) out.area = place.area.slice(0, 40);
  if (place.city) out.city = place.city.slice(0, 30);
  if (place.address) out.address = place.address.slice(0, 200);
  if (place.mapsUrl) out.maps_url = place.mapsUrl;
  const phone = indianPhone(place.phone);
  if (phone) {
    out.phone = phone;
    const wa = typeof current.whatsapp === "string" ? current.whatsapp.trim() : "";
    if (!wa || wa === sampleWhatsapp) out.whatsapp = phone;
  }
  const week = weekHours(place.hours);
  if (week) Object.assign(out, week);
  if (place.rating != null) out.rating = String(place.rating).slice(0, 4);
  if (place.reviewCount != null) out.reviews_count = String(place.reviewCount).slice(0, 6);
  // Reviewers' names are not copied onto someone's website: each review is credited to Google.
  const real = reviews.map(reviewText).filter(Boolean);
  if (real.length) out.reviews = real.slice(0, 6).map((text) => ({ name: "Google review", text: text.slice(0, 300) }));
  return out;
}

/** The Google Business setup fields a found business fills, and the extra facts for the AI brief. */
export function placeToGbp(place: ImportedPlace, reviews: ImportedReview[]) {
  const facts: Record<string, string> = {};
  if (place.address) facts["Address on Google Maps"] = place.address;
  const hours = hoursLine(place.hours);
  if (hours) facts["Opening hours on Google Maps"] = hours;
  if (place.highlights.length) facts["What reviewers mention most (Google review highlights)"] = place.highlights.map((h) => `${h.keyword} (${h.count})`).join(", ");
  return {
    name: place.name,
    city: place.city,
    area: place.area,
    phone: place.phone,
    website: place.website,
    primaryCategory: place.category,
    secondaryCategories: place.categories.filter((c) => c && c !== place.category).slice(0, 9),
    rating: place.rating,
    userRatingCount: place.reviewCount,
    reviews: reviews.map((r) => ({ rating: r.stars, text: reviewText(r).slice(0, 400), author: "" })),
    editorialSummary: place.description,
    facts,
  };
}
