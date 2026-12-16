/**
 * Pages drawn in the modern look (black page). The phone tab bar reads this to match, and the build
 * writes it into index.html so the very first paint, before any CSS or JS, is already the right colour.
 * Add a path here when a new page is wrapped in <ModernPage>. No imports: vite.config.ts reads this file.
 */
export const MODERN_PATHS: RegExp[] = [
  /^\/$/,
  /^\/ai-apps\/?$/,
  /^\/websites\/?$/,
  /^\/cards\/?$/,
  /^\/create\/?$/,
  /^\/studios\/?$/,
  /^\/credits\/?$/,
  /^\/about\/?$/,
  /^\/auth\/?$/,
  /^\/creators\/?$/,
  /^\/list-your-app\/?$/,
  /^\/explore\/?$/,
  /^\/promo\/.+$/,
  /^\/make\/.+$/,
];

export const isModernPath = (pathname: string) => MODERN_PATHS.some((r) => r.test(pathname));

/** First-paint colours: the dark modern page (.ez-modern) and the cream block look (:root in index.css). */
export const BOOT_COLORS = {
  dark: { bg: "#0A0A0C", fg: "#F4F4F7" },
  light: { bg: "#FAF7F0", fg: "#111111" },
} as const;
