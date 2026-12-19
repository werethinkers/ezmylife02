import { legendOf, type DeckChart } from "./charts";
import { notesToPlain } from "../../../supabase/functions/_shared/pitchDeck";
import { bodyTop, chartPanelH, headlineSize, type DeckSlide } from "./deck";
import { mix, onColor, type ResolvedTheme } from "./themes";

/*
 * The deck as an editable PowerPoint file (.pptx; Google Slides opens it natively too).
 * Every slide is true 16:9 with a real title, editable text boxes, native shapes, tables and charts, and the
 * speaker notes in the Notes pane. Positions follow the 1280 x 720 design of the on-screen slides, so the file
 * looks like the Slides tab. No DOM is used, so it also runs (and is tested) in Node.
 */

const IN = 13.333 / 1280; // inches per design pixel
const x = (px: number) => px * IN;
const pt = (px: number) => Math.round(px * 0.75 * 10) / 10; // design px → points
const hex = (c: string) => c.replace("#", "").toUpperCase();

const bulletPx = (words: number, narrow: boolean) => (words <= 24 ? 34 : words <= 40 ? 30 : words <= 58 ? 26 : 22) - (narrow ? 2 : 0);

export interface PptxOptions {
  /** The startup's name, for the footer and the file's properties. */
  name: string;
  title?: string;
}

// pptxgenjs ships its own types, but its generic API is awkward to name here; the builder only touches a few members.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Pres = any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Slide = any;

function addChart(pres: Pres, s: Slide, chart: DeckChart, t: ResolvedTheme, box: { x: number; y: number; w: number; h: number }) {
  const font = t.pptxBody;
  const colors = t.chart.map(hex);
  if (chart.kind === "traction") {
    s.addChart(
      pres.charts.BAR,
      [{ name: chart.unit === "index" ? "Growth index" : `${chart.unit} per month`, labels: chart.points.map((p) => p.label), values: chart.points.map((p) => p.value) }],
      {
        ...box,
        barDir: "col",
        chartColors: [hex(t.accent)],
        showValue: true,
        dataLabelColor: hex(t.text),
        dataLabelFontSize: 11,
        dataLabelFontFace: font,
        catAxisLabelColor: hex(t.muted),
        catAxisLabelFontFace: font,
        catAxisLabelFontSize: 11,
        valAxisHidden: true,
        valGridLine: { style: "none" },
        showLegend: false,
        showTitle: true,
        title: chart.unit === "index" ? "Growth index" : `${chart.unit[0].toUpperCase()}${chart.unit.slice(1)} per month`,
        titleColor: hex(t.text),
        titleFontFace: font,
        titleFontSize: 13,
        barGapWidthPct: 40,
      },
    );
  } else if (chart.kind === "funds") {
    s.addChart(
      pres.charts.DOUGHNUT,
      [{ name: "Use of funds", labels: chart.slices.map((c) => `${c.label}${c.amount ? ` (${c.amount})` : ""}`), values: chart.slices.map((c) => c.pct) }],
      {
        ...box,
        holeSize: 58,
        chartColors: colors.slice(0, chart.slices.length),
        showPercent: true,
        showValue: false,
        showLegend: true,
        legendPos: "b",
        legendColor: hex(t.text),
        legendFontFace: font,
        legendFontSize: 11,
        dataLabelColor: "FFFFFF",
        dataLabelFontSize: 11,
        dataBorder: { pt: 2, color: hex(t.surface) },
      },
    );
  } else if (chart.kind === "market") {
    // Concentric native circles, flat at the bottom, with editable labels.
    const n = chart.rings.length;
    const radii = (n === 3 ? [200, 135, 70] : [200, 125]).map((r) => (r / 210) * (box.h / 2 - 0.05));
    const cx = box.x + box.w / 2;
    const bottom = box.y + box.h - 0.05;
    chart.rings.forEach((r, i) => {
      const fill = n === 3 ? [mix(t.accent, t.surface, 0.7), mix(t.accent, t.surface, 0.4), t.accent][i] : [mix(t.accent, t.surface, 0.62), t.accent][i];
      const d = radii[i] * 2;
      s.addShape(pres.shapes.OVAL, { x: cx - radii[i], y: bottom - d, w: d, h: d, fill: { color: hex(fill) }, line: { color: hex(t.surface), width: 2 } });
      const inner = i === n - 1;
      const top = inner ? bottom - radii[i] * 1.5 : bottom - d + 0.12;
      s.addText(
        [
          { text: r.label, options: { fontSize: 11, bold: true, color: hex(onColor(fill)), breakLine: true, charSpacing: 2 } },
          { text: r.value, options: { fontSize: inner ? 15 : 17, bold: true, color: hex(onColor(fill)), fontFace: t.pptxHeading } },
        ],
        { x: cx - 1.3, y: top, w: 2.6, h: inner ? radii[i] : (radii[i] - (radii[i + 1] ?? 0)) * 1.8, align: "center", valign: "top", fontFace: font, margin: 0, fit: "shrink" },
      );
    });
  } else if (chart.kind === "unit") {
    s.addText(chart.total, { x: box.x, y: box.y + 0.1, w: box.w, h: 0.7, fontSize: 28, bold: true, color: hex(t.text), fontFace: t.pptxHeading, margin: 0 });
    s.addText("Each sale splits into", { x: box.x, y: box.y + 0.8, w: box.w, h: 0.3, fontSize: 12, color: hex(t.muted), fontFace: font, margin: 0 });
    let cur = box.x;
    chart.segments.forEach((seg, i) => {
      const w = seg.share * box.w;
      const fill = t.chart[i % t.chart.length];
      s.addShape(pres.shapes.RECTANGLE, { x: cur, y: box.y + 1.25, w, h: 0.9, fill: { color: hex(fill) }, line: { color: hex(t.surface), width: 1 } });
      s.addText(`${Math.round(seg.share * 100)}%`, { x: cur, y: box.y + 1.25, w, h: 0.9, align: "center", valign: "middle", fontSize: 20, bold: true, color: hex(onColor(fill)), fontFace: font, margin: 0 });
      cur += w;
    });
    chart.segments.forEach((seg, i) => {
      const y = box.y + 2.45 + i * 0.5;
      s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: box.x, y: y + 0.06, w: 0.22, h: 0.22, rectRadius: 0.04, fill: { color: hex(t.chart[i % t.chart.length]) }, line: { color: hex(t.chart[i % t.chart.length]), width: 0 } });
      s.addText(seg.label, { x: box.x + 0.35, y, w: box.w - 1.9, h: 0.34, fontSize: 14, bold: true, color: hex(t.text), fontFace: font, margin: 0 });
      s.addText(seg.display, { x: box.x + box.w - 1.5, y, w: 1.5, h: 0.34, fontSize: 14, bold: true, align: "right", color: hex(t.text), fontFace: font, margin: 0 });
    });
  }
}

/** Builds the .pptx and returns its bytes. */
export async function buildPptx(slides: DeckSlide[], theme: ResolvedTheme, opts: PptxOptions): Promise<ArrayBuffer> {
  const mod = (await import("pptxgenjs")) as unknown as { default?: unknown };
  const Pptx = ((mod.default as { default?: unknown })?.default ?? mod.default ?? mod) as new () => Pres;
  const pres: Pres = new Pptx();
  const t = theme;
  pres.layout = "LAYOUT_WIDE";
  pres.title = opts.title || `${opts.name} pitch deck`;
  pres.company = opts.name;
  pres.author = opts.name;

  const bg = { color: hex(t.bg) };
  // Two masters give every slide a real title placeholder (shown in outline view and by Google Slides).
  pres.defineSlideMaster({
    title: "DECK_TITLE",
    background: bg,
    objects: [
      { rect: { x: 0, y: 0, w: x(18), h: 7.5, fill: { color: hex(t.accent) } } },
      { placeholder: { options: { name: "title", type: "title", x: x(96), y: x(300), w: x(780), h: x(210), fontFace: t.pptxHeading, fontSize: pt(88), bold: true, color: hex(t.text), valign: "top", margin: 0 }, text: "" } },
    ],
  });
  pres.defineSlideMaster({
    title: "DECK_CONTENT",
    background: bg,
    objects: [
      { rect: { x: 0, y: 0, w: 13.333, h: x(10), fill: { color: hex(t.accent) } } },
      { placeholder: { options: { name: "title", type: "title", x: x(72), y: x(118), w: x(1136), h: x(140), fontFace: t.pptxHeading, fontSize: pt(48), bold: true, color: hex(t.text), valign: "top", margin: 0, fit: "shrink" }, text: "" } },
    ],
  });

  const total = slides.length;
  for (const d of slides) {
    if (d.n === 1) {
      const s: Slide = pres.addSlide({ masterName: "DECK_TITLE" });
      s.addShape(pres.shapes.OVAL, { x: x(740), y: x(-120), w: x(560), h: x(560), fill: { color: hex(t.accent), transparency: 82 }, line: { color: hex(t.accent), width: 0, transparency: 100 } });
      s.addShape(pres.shapes.OVAL, { x: x(820), y: x(530), w: x(340), h: x(340), fill: { color: hex(t.accent2), transparency: 78 }, line: { color: hex(t.accent2), width: 0, transparency: 100 } });
      if (t.logo) s.addImage({ data: t.logo, x: x(96), y: x(70), w: x(280), h: x(96), sizing: { type: "contain", w: x(280), h: x(96) } });
      s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: x(96), y: x(230), w: x(250), h: x(46), rectRadius: 0.22, fill: { color: hex(t.accent) }, line: { color: hex(t.accent), width: 0 } });
      s.addText("INVESTOR PITCH", { x: x(96), y: x(230), w: x(250), h: x(46), align: "center", valign: "middle", fontSize: pt(20), bold: true, charSpacing: 3, color: hex(t.onAccent), fontFace: t.pptxBody, margin: 0 });
      s.addText(d.headline, { placeholder: "title", fontSize: pt(d.headline.length > 22 ? 78 : 96), y: x(300) });
      if (d.bullets[0]) s.addText(d.bullets[0], { x: x(96), y: x(530), w: x(780), h: x(120), fontSize: pt(34), color: hex(t.muted), fontFace: t.pptxBody, valign: "top", margin: 0, fit: "shrink" });
      if (d.notes) s.addNotes(notesToPlain(d.notes));
      continue;
    }

    const s: Slide = pres.addSlide({ masterName: "DECK_CONTENT" });
    s.addShape(pres.shapes.OVAL, { x: x(72), y: x(52), w: x(46), h: x(46), fill: { color: hex(t.accent) }, line: { color: hex(t.accent), width: 0 } });
    s.addText(String(d.n), { x: x(72), y: x(52), w: x(46), h: x(46), align: "center", valign: "middle", fontSize: pt(22), bold: true, color: hex(t.onAccent), fontFace: t.pptxBody, margin: 0 });
    s.addText(d.kicker.toUpperCase(), { x: x(134), y: x(52), w: x(700), h: x(46), valign: "middle", fontSize: pt(22), bold: true, charSpacing: 3, color: hex(t.muted), fontFace: t.pptxBody, margin: 0 });
    s.addText(d.headline, { placeholder: "title", fontSize: pt(headlineSize(d)) });

    const top = bodyTop(d);
    const panelH = chartPanelH(d);
    const centered = !!d.chart && !d.bullets.length && !d.table && !legendOf(d.chart).length;
    const bodyH = 720 - 92 - top;
    const hasChart = !!d.chart;
    const textW = hasChart ? 1136 - 520 - 48 : 1136;
    const size = bulletPx(d.words, hasChart);
    // A market or use-of-funds chart keeps its full wording in a legend on the left, as on the slide.
    const legend = d.chart ? legendOf(d.chart) : [];
    const left = [...legend.map((l) => (l.detail ? `${l.title} · ${l.detail}` : l.title)), ...d.bullets];
    if (left.length) {
      s.addText(
        left.map((b) => ({ text: b, options: { bullet: { indent: 22 }, breakLine: true, paraSpaceAfter: 10 } })),
        { x: x(72), y: x(top), w: x(textW), h: x(d.table ? Math.min(bodyH - 220, left.length * size * 1.7) : bodyH), fontSize: pt(size), color: hex(t.text), fontFace: t.pptxBody, valign: "top", margin: 0, fit: "shrink" },
      );
    }
    if (d.table) {
      const rows = [
        d.table.head.map((h) => ({ text: h, options: { bold: true, color: hex(t.onAccent), fill: { color: hex(t.accent) } } })),
        ...d.table.rows.slice(0, 6).map((r, ri) => r.map((c) => ({ text: c, options: { color: hex(t.text), fill: { color: hex(ri % 2 ? t.bg : t.surface) } } }))),
      ];
      const ty = left.length ? top + Math.min(bodyH - 220, left.length * size * 1.7) + 12 : top;
      s.addTable(rows, { x: x(72), y: x(ty), w: x(hasChart ? textW : 1136), fontSize: 14, fontFace: t.pptxBody, border: { type: "solid", pt: 0.5, color: hex(t.surface) }, margin: [0.05, 0.1, 0.05, 0.1] });
    }
    if (d.chart) {
      const px0 = centered ? (1280 - 520) / 2 : 1280 - 72 - 520;
      s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: x(px0), y: x(top), w: x(520), h: x(panelH), rectRadius: 0.2, fill: { color: hex(t.surface) }, line: { color: hex(t.surface), width: 0 } });
      addChart(pres, s, d.chart, t, { x: x(px0 + 22), y: x(top + 22), w: x(520 - 44), h: x(panelH - 44) });
      s.addText(d.chart.caption, { x: x(px0), y: x(top + panelH + 8), w: x(520), h: x(34), fontSize: pt(15), color: hex(t.muted), fontFace: t.pptxBody, valign: "top", margin: 0, fit: "shrink" });
    }
    s.addText(opts.name, { x: x(72), y: x(662), w: x(700), h: x(30), valign: "middle", fontSize: pt(18), bold: true, color: hex(t.muted), fontFace: t.pptxBody, margin: 0 });
    s.addText(`${d.n} / ${total}`, { x: x(1208 - 120), y: x(662), w: x(120), h: x(30), align: "right", valign: "middle", fontSize: pt(18), color: hex(t.muted), fontFace: t.pptxBody, margin: 0 });
    if (t.logo) s.addImage({ data: t.logo, x: x(1208 - 120 - 170), y: x(657), w: x(150), h: x(40), sizing: { type: "contain", w: x(150), h: x(40) } });
    if (d.notes) s.addNotes(notesToPlain(d.notes));
  }
  return (await pres.write({ outputType: "arraybuffer" })) as ArrayBuffer;
}

export const PPTX_MIME = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
