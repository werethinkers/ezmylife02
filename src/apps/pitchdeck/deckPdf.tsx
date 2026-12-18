import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import type { MadePdf } from "../output/render";
import type { PdfDoc } from "../output/types";
import { ensureThemeFonts, SLIDE_H, SLIDE_W, SlideCard } from "./SlideCard";

/*
 * The deck as a 16:9 PDF: each slide is drawn by the same <SlideCard> the Slides tab shows (theme, logo and charts
 * included), photographed, and placed on its own landscape page. What you see in Slides is what you save.
 * The pages are pictures, so for text you can edit or search use the PowerPoint file.
 */

const waitFrames = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));

function shrink(canvas: HTMLCanvasElement, width: number): string {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = Math.round((canvas.height / canvas.width) * width);
  c.getContext("2d")?.drawImage(canvas, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.85);
}

export async function makeDeckPdf(doc: PdfDoc, onProgress?: (done: number, total: number) => void): Promise<MadePdf> {
  const deck = doc.deck;
  if (!deck) throw new Error("Not a deck");
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas"), import("jspdf")]);
  await ensureThemeFonts(deck.theme);
  try {
    await document.fonts.ready;
  } catch {
    /* fine */
  }
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.style.cssText = "position:fixed;left:-20000px;top:0;pointer-events:none;";
  document.body.appendChild(host);
  try {
    const pdf = new jsPDF({ unit: "pt", format: [960, 540], orientation: "landscape", compress: true });
    pdf.setProperties({ title: `${deck.name} pitch deck`, creator: "ezyourlife.com", subject: "Investor pitch deck" });
    const previews: string[] = [];
    for (let i = 0; i < deck.slides.length; i++) {
      const el = document.createElement("div");
      host.appendChild(el);
      const root = createRoot(el);
      flushSync(() => root.render(createElement(SlideCard, { slide: deck.slides[i], theme: deck.theme, name: deck.name, total: deck.slides.length })));
      await waitFrames();
      // The logo is a data: URL, but wait for it anyway so it is never missing from the page.
      await Promise.all([...el.querySelectorAll("img")].map((im) => (im.complete ? Promise.resolve() : new Promise((r) => { im.onload = im.onerror = () => r(null); }))));
      const canvas = await html2canvas(el.firstElementChild as HTMLElement, {
        scale: 1.5,
        backgroundColor: deck.theme.bg,
        useCORS: true,
        logging: false,
        width: SLIDE_W,
        height: SLIDE_H,
        windowWidth: SLIDE_W,
      });
      if (i > 0) pdf.addPage([960, 540], "landscape");
      pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, 960, 540, undefined, "FAST");
      previews.push(shrink(canvas, 640));
      root.unmount();
      el.remove();
      onProgress?.(i + 1, deck.slides.length);
      await new Promise((r) => setTimeout(r, 0));
    }
    return { blob: pdf.output("blob"), previews, pages: deck.slides.length };
  } finally {
    host.remove();
  }
}
