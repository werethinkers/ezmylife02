import type React from "react";

/** Pointer-follow light for `.ez-spot` cards: sets --mx/--my on the element under the pointer. */
export function trackSpot(e: React.PointerEvent<HTMLElement>) {
  const el = e.currentTarget;
  const r = el.getBoundingClientRect();
  el.style.setProperty("--mx", `${e.clientX - r.left}px`);
  el.style.setProperty("--my", `${e.clientY - r.top}px`);
}
