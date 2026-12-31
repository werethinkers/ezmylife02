import type { Listed } from "@/instant/useProducts";
import { CATEGORIES } from "@/instant/catalog";
import { groupOf } from "@/instant/catalog/groups";
import { WEBSITE_CATEGORIES } from "@/components/brand/nav";
import { designPreviewUrl } from "@/data/previewManifest";

/**
 * The few facts a modern design card needs about one website or card design. Cards import only
 * this type, so a page can show them without loading the whole design catalogue; this file (which
 * does load it) is used by the pages that already have the catalogue, and by the home page's
 * lazily loaded design feed.
 */
export interface DesignLite {
  id: string;
  name: string;
  tagline: string;
  /** A website (stays online) rather than a card or invite (sent once). */
  site: boolean;
  categoryName: string;
  /** Category and group ids, e.g. "business" and "fitness". */
  category: string;
  group: string;
  /** What a business page lists, in its own words, e.g. "Membership plans". */
  offer: string | null;
  /** How many days the page stays online, and in how many looks it comes. */
  days: number;
  looks: number;
  seasonal: string | null;
  credits: number;
  featured: boolean;
  /** Phone picture of the real design, when there is one. */
  image: string | null;
  /** The look the design opens with; "Customize" starts from it. */
  firstTheme: string | null;
  /** For designs without a picture: the design's own colours and sample title. */
  sampleTitle: string;
  /** Three colours that tell this design apart: its first version shares its palette with many others, so they come from the next one. */
  colors: [string, string, string] | null;
  theme: { bg: string; tx: string; mu: string; ac: string; on: string; line: string; display: string; body: string } | null;
}

export function toDesignLite(l: Listed): DesignLite {
  const p = l.product;
  const t = p.themes[0];
  const own = p.themes[1] ?? t;
  return {
    id: p.id,
    name: p.name,
    tagline: p.tagline ?? "",
    site: (WEBSITE_CATEGORIES as readonly string[]).includes(p.category),
    categoryName: CATEGORIES.find((c) => c.id === p.category)?.name ?? "",
    category: p.category,
    group: groupOf(p.id),
    offer: typeof p.opts.servicesTitle === "string" ? p.opts.servicesTitle : null,
    days: l.days,
    looks: p.themes.length,
    seasonal: p.seasonal ?? null,
    credits: l.credits,
    featured: l.featured || !!p.popular,
    image: designPreviewUrl(p.id),
    firstTheme: t?.id ?? null,
    sampleTitle: String(p.sample?.[p.titleField] ?? p.name),
    colors: own ? [own.c.ac, own.c.ac2, own.c.bg] : null,
    theme: t ? { bg: t.c.bg, tx: t.c.tx, mu: t.c.mu, ac: t.c.ac, on: t.c.on, line: t.c.line, display: t.f.d, body: t.f.b } : null,
  };
}
