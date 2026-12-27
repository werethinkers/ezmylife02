// Carousel Studio: each carousel has the 7 to 10 slides the app promises, and nothing meant for the customer
// is printed on a slide. Dev-site bug report, Dec 27 2026 (batch 4): 5-slide carousels, with "[check]" on them.
// No imports, so the tests run it under Node as well as Deno.

export const CAROUSEL_APP = "carousel-studio";
const MIN_SLIDES = 7;
const MAX_SLIDES = 10;

/** Each carousel's heading and how many slide rows its first table has. Only headings followed by a table whose
 *  first column is the slide number count, so the design system and posting plan are left out. */
export function carouselSlides(md: string): { title: string; slides: number }[] {
  const out: { title: string; slides: number }[] = [];
  for (const part of md.split(/^(?=#{2,4}\s)/m)) {
    const heading = part.match(/^#{2,4}\s+(.+)/)?.[1]?.trim() ?? "";
    const rows = part.split("\n").filter((l) => /^\s*\|.*\|\s*$/.test(l));
    if (!heading || rows.length < 3 || !/^\s*\|[\s*_]*(slides?|स्लाइड|#|no\.?)(?![\p{L}\p{N}])/iu.test(rows[0])) continue;
    const slides = rows.slice(1).filter((l) => /^\s*\|[\s*_]*(slide\s*)?\d+/i.test(l)).length;
    if (slides) out.push({ title: heading.replace(/[*_]/g, "").slice(0, 60), slides });
  }
  return out;
}

export function carouselProblems(md: string): string[] {
  const wrong = carouselSlides(md).filter((c) => c.slides < MIN_SLIDES || c.slides > MAX_SLIDES);
  return wrong.length
    ? [`Every carousel must have ${MIN_SLIDES} to ${MAX_SLIDES} slides: ${wrong.map((c) => `"${c.title}" has ${c.slides}`).join(", ")}`]
    : [];
}

/** Takes "[check]" and "[check source]" marks out of the text; what needs checking is in its own list. */
export const cleanCarousels = (md: string): string => md.replace(/[ \t]*\[\s*(?:to\s+)?(?:check|verify)(?:\s+(?:source|this|fact))?\s*\]/gi, "");
