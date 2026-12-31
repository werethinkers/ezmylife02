/*
 * The form fields' class names, split out of ./studioUi so a foundational,
 * widely-imported module like shell/Fields.tsx can use them without pulling in studioUi's catalog
 * and tool-media dependencies (those are heavier, browser-only hooks that a plain form control
 * has no business depending on — and that broke the node-based app-definition checker when it did).
 */

// Keeps a heading in Unbounded even inside the `.ez-modern` wrapper (used for dark-mode tokens),
// which otherwise switches --font-display to Space Grotesk.
export const UNBOUNDED = { fontFamily: "'Unbounded', 'Hind', system-ui, sans-serif" } as const;

export const CONTROL =
  "rounded-xl border border-black/10 bg-cream text-foreground focus:border-black/40 focus:ring-2 focus:ring-pinkCta/40 dark:border-white/15 dark:bg-black/30 dark:focus:border-white/50";
export const LABEL = "text-xs font-semibold text-foreground";
export const HINT = "text-xs text-black/60 dark:text-white/60";
