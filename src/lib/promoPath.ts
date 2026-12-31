/** "GST Invoice Generator" → "gst-invoice-generator": how an app's landing page is addressed. */
export const promoSlug = (name: string) => name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

/**
 * The landing page of an app or studio. It uses the name, not the id: pages written in Admin are stored under the
 * name, so the id address of the same app would miss them.
 */
export const promoPath = (tool: { id: string; name: string }) => `/promo/${promoSlug(tool.name) || tool.id}`;

/** The landing page of a website or card design. */
export const designPath = (design: { id: string }) => `/make/${design.id}`;

/** Straight into making a design: an address that already names a look skips the landing page. */
export const customizePath = (design: { id: string; firstTheme: string | null }) =>
  design.firstTheme ? `${designPath(design)}?design=${encodeURIComponent(design.firstTheme)}` : designPath(design);
