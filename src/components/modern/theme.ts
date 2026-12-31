import { useEffect, useSyncExternalStore } from "react";
import { useLocation } from "react-router-dom";
import { isModernPath as canBeDark } from "./modernPaths";

/*
 * Light or dark for the modern look. The choice is remembered in this browser and shared by every
 * modern page, its header and the phone tab bar. The rest of the site has no dark mode, so the
 * choice only applies while a modern page is on screen.
 */

const KEY = "ez.theme.v1";
type Mode = "light" | "dark";

function readMode(): Mode {
  try {
    return localStorage.getItem(KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

let mode: Mode = readMode();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function toggleModernTheme() {
  mode = mode === "dark" ? "light" : "dark";
  try {
    localStorage.setItem(KEY, mode);
  } catch {
    /* storage blocked: the choice lasts until the page reloads */
  }
  listeners.forEach((l) => l());
}

export function useModernTheme() {
  const dark = useSyncExternalStore(subscribe, () => mode === "dark", () => false);
  return { dark, toggle: toggleModernTheme };
}

const PAGE_BG = { light: "#FAF7F2", dark: "#0B0B0C" } as const;

/** Tints the browser bar and the page behind the scroll edge to match, while the page is on screen. */
export function usePageTint(dark: boolean) {
  useEffect(() => {
    const root = document.documentElement;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const before = { bg: root.style.backgroundColor, scheme: root.style.colorScheme, themeColor: meta?.content };
    const bg = dark ? PAGE_BG.dark : PAGE_BG.light;
    root.style.backgroundColor = bg;
    root.style.colorScheme = dark ? "dark" : "light";
    if (meta) meta.content = bg;
    return () => {
      root.style.backgroundColor = before.bg;
      root.style.colorScheme = before.scheme;
      if (meta && before.themeColor != null) meta.content = before.themeColor;
    };
  }, [dark]);
}

/** A page that follows the light/dark choice: the modern pages, the older ones inside them, and an app's own page. */
export const followsTheme = (pathname: string) => canBeDark(pathname) || pathname.startsWith("/tool/");

/** Classes for a menu, dialog or drawer, which open outside the page and so do not inherit its theme. */
export function useOverlayTheme(): string {
  const { dark } = useModernTheme();
  const { pathname } = useLocation();
  return dark && followsTheme(pathname) ? "ez-modern dark" : "ez-modern";
}

/**
 * Pages drawn in the modern look. Parts of the site chrome that live outside the page (the phone
 * tab bar) read this to match. Add a path here when a new page is wrapped in <ModernPage>.
 */
const MODERN_PATHS = [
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
export { LEGACY_PATHS } from "./modernPaths";
