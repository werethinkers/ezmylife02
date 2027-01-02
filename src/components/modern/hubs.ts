import { useLocation } from "react-router-dom";

/** The four pages that list everything of one kind. Every landing page belongs to one of them. */
const HUBS = ["/ai-apps", "/studios", "/websites", "/cards"];
const pathOf = (address: string) => address.split("?")[0].replace(/\/+$/, "");

/**
 * Link state for a card that opens a landing page: on a hub it holds the hub's address with its search and filters, so
 * that page's Back button can return to the same list. Undefined on every other page.
 */
export function useFromHub(): { fromHub: string } | undefined {
  const { pathname, search } = useLocation();
  return HUBS.includes(pathOf(pathname)) ? { fromHub: pathname + search } : undefined;
}

/** The hub address in a page's link state, if it came with one. */
export function hubIn(state: unknown): string | null {
  const from = (state as { fromHub?: unknown } | null)?.fromHub;
  return typeof from === "string" && HUBS.includes(pathOf(from)) ? from : null;
}

/** True when two addresses are the same page, whatever is searched or filtered on it. */
export const samePage = (a: string, b: string) => pathOf(a) === pathOf(b);
