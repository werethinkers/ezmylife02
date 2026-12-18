/*
 * "Use in another app": carries a result from one app into the next one the user opens
 * (e.g. a supplier list → Supplier Order, an OCR result → AI Data Analysis).
 */

/** A brand's visual identity, carried alongside the result text when it's a real brand kit — so a
 *  destination tool (e.g. Packaging Design Studio) can pre-fill its own brand/colour fields and
 *  logo photo slot directly, instead of only getting a blob of text to paste from. */
export interface BrandContext {
  name: string;
  tagline?: string;
  /** Hex codes, each paired with its swatch name, e.g. "#B5541A (Deep Terracotta)". */
  colors: string[];
  fonts?: { heading?: string; body?: string };
  logoUrl?: string;
}

export interface Handoff {
  from: string;
  fromName: string;
  to: string;
  text: string;
  at: number;
  brand?: BrandContext;
  /** From the website guide's agent: form values by field key, filled from the person's request. */
  values?: Record<string, string>;
  /** From the agent, after the person tapped "Run it": run once as soon as nothing required is missing. */
  autorun?: boolean;
  /** What the result was made from, so the next app can fill its own form (see ./handoffPrefill.ts):
   *  the source app's form values and the text the person pasted (e.g. their LinkedIn profile). */
  input?: { values?: Record<string, string>; text?: string };
  /** From the Pitch Deck Builder: the finished deck, slide by slide, with the answers it was made from (see ../pitchdeck/handoffMap.ts). */
  deck?: import("../pitchdeck/handoffMap").DeckHandoff;
}

const KEY = "ez.handoff";
/** The same handoff also rides in the router's navigation state (history.state.usr), so it survives a
 *  reload of the destination page or a redirect that drops sessionStorage's copy. */
export const HANDOFF_STATE = "ezHandoff";
const TTL = 10 * 60 * 1000;

/** Saves a handoff for the next app. Returns it, to pass as router state too: navigate(path, { state: { [HANDOFF_STATE]: h } }). */
export function sendHandoff(h: Omit<Handoff, "at">): Handoff {
  const full = { ...h, at: Date.now() };
  try {
    sessionStorage.setItem(KEY, JSON.stringify(full));
  } catch {
    /* storage blocked: the router state still carries it */
  }
  return full;
}

/** The handoff in the current page's router state, if any. */
function fromRouterState(): Handoff | null {
  try {
    const st = window.history.state as { usr?: Record<string, unknown> } | null;
    const h = st?.usr?.[HANDOFF_STATE] as Handoff | undefined;
    return h && typeof h.to === "string" && typeof h.text === "string" ? h : null;
  } catch {
    return null;
  }
}

/** Removes the handoff from the router state without a navigation, so Back/Forward or a reload doesn't fill the form again. */
function clearRouterState() {
  try {
    const st = window.history.state as { usr?: Record<string, unknown> } | null;
    if (!st?.usr || !(HANDOFF_STATE in st.usr)) return;
    const { [HANDOFF_STATE]: _drop, ...usr } = st.usr;
    window.history.replaceState({ ...st, usr: Object.keys(usr).length ? usr : null }, "");
  } catch {
    /* ignore */
  }
}

/** Returns (and clears) a handoff addressed to this app, if one is waiting: from the router state
 *  first, else sessionStorage (valid 10 minutes). */
export function takeHandoff(toolId: string): Handoff | null {
  let h: Handoff | null = null;
  const routed = fromRouterState();
  if (routed?.to === toolId) {
    h = routed;
    clearRouterState();
  }
  try {
    const raw = sessionStorage.getItem(KEY);
    const stored = raw ? (JSON.parse(raw) as Handoff) : null;
    if (stored?.to === toolId) {
      // Same handoff (or a fresher one for this app): consume it so it isn't applied twice.
      if (!h && Date.now() - stored.at <= TTL) h = stored;
      sessionStorage.removeItem(KEY);
    }
  } catch {
    /* ignore */
  }
  return h;
}
