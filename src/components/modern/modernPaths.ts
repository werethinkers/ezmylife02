/**
 * Pages that follow the visitor's light or dark choice. The phone tab bar reads this to match, and the build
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

/** Older pages drawn inside the modern look by <LegacyShell> (src/components/modern/LegacyShell.tsx). */
export const LEGACY_PATHS = /^\/(admin|developers?|profile|subscription|my-pages|credits\/(history|success)|refund-policy|terms|privacy)(\/|$)/;

/** Every page that can be dark: the modern pages plus the older ones inside <LegacyShell>. */
export const DARK_PATHS: RegExp[] = [...MODERN_PATHS, LEGACY_PATHS];

export const isModernPath = (pathname: string) => DARK_PATHS.some((r) => r.test(pathname));

/** First-paint colours of the dark and the light page (index.css). */
export const BOOT_COLORS = {
  dark: { bg: "#0B0B0C", fg: "#F7F6F2" },
  light: { bg: "#FAF7F2", fg: "#141413" },
} as const;
