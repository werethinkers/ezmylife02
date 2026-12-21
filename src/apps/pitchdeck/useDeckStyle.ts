import { useCallback, useState } from "react";
import { DEFAULT_STYLE, THEMES, isHex, type DeckStyle } from "./themes";

const KEY = "ez.pitchdeck.style";

function read(): DeckStyle {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT_STYLE;
    const v = JSON.parse(raw) as Partial<DeckStyle>;
    return {
      themeId: THEMES.some((t) => t.id === v.themeId) ? v.themeId! : DEFAULT_STYLE.themeId,
      primary: isHex(v.primary) ? v.primary : undefined,
      logo: typeof v.logo === "string" && v.logo.startsWith("data:image/") ? v.logo : undefined,
    };
  } catch {
    return DEFAULT_STYLE;
  }
}

/** The person's deck theme, brand colour and logo: remembered on this device between visits and decks. */
export function useDeckStyle(): [DeckStyle, (next: DeckStyle) => boolean] {
  const [style, setStyle] = useState<DeckStyle>(read);
  /** Returns false when the browser would not store it (the style still applies for this visit). */
  const update = useCallback((next: DeckStyle) => {
    setStyle(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
      return true;
    } catch {
      return false;
    }
  }, []);
  return [style, update];
}
