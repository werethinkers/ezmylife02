import { APP_COUNT } from "@/config/site";

export { APP_COUNT };

/**
 * The app count for page copy. Kept as a hook so existing callers do not change, but it returns
 * the one site-wide constant (src/config/site.ts): titles, meta tags and hero text then always agree.
 */
export function useAppCountLabel(): string {
  return APP_COUNT;
}
