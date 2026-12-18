// Store-image capture page: draws one website or card design full screen with its sample content.
// Opened only by scripts/store-images/make.mjs through the dev server; the site build never includes it.
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "@/index.css";
import { getProduct } from "@/instant/catalog";
import { ProductRenderer } from "@/instant/renderers";

const q = new URLSearchParams(location.search);
const p = getProduct(q.get("id") ?? "");
const w = window as unknown as { __meta?: unknown; __ready?: boolean };
if (!p) {
  w.__meta = null;
  w.__ready = true;
} else {
  const t = p.themes.find((x) => x.id === q.get("theme")) ?? p.themes[0];
  w.__meta = { family: p.family, glyph: p.glyph, tagline: p.tagline, description: p.description, themes: p.themes.map((x) => ({ id: x.id, name: x.name, dark: x.dark, s: x.s })), steps: p.steps.map((s) => s.title) };
  // Short pages fill the screen with the design's own background, not the site's.
  document.documentElement.style.background = t.c.bg;
  document.body.style.background = t.c.bg;
  createRoot(document.getElementById("root")!).render(
    <BrowserRouter>
      <ProductRenderer product={p} theme={t} content={p.sample} mode="preview" pageUrl="https://ezyourlife.com/p/sample" />
    </BrowserRouter>,
  );
  w.__ready = true;
}
