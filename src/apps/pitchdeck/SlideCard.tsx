import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { DeckChartView, legendColors } from "./ChartViews";
import { legendOf } from "./charts";
import { bodyTop, chartPanelH, headlineSize, type DeckSlide } from "./deck";
import type { ResolvedTheme } from "./themes";

/*
 * One 16:9 slide, drawn at a fixed 1280 x 720 design size so it looks the same in the Slides tab, in a thumbnail and
 * in the PDF. <ScaledSlide> shrinks it to whatever width it is given.
 */

export const SLIDE_W = 1280;
export const SLIDE_H = 720;

const loadedFonts = new Set<string>();

/** Loads the theme's Google Fonts (when it has any) so slides and the PDF draw in them. Safe to call repeatedly. */
export async function ensureThemeFonts(theme: ResolvedTheme): Promise<void> {
  if (typeof document === "undefined" || !theme.googleFonts?.length) return;
  for (const f of theme.googleFonts) {
    if (loadedFonts.has(f)) continue;
    loadedFonts.add(f);
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = `https://fonts.googleapis.com/css2?family=${f.replace(/ /g, "+")}&display=swap`;
    document.head.appendChild(link);
  }
  try {
    await Promise.race([
      Promise.all(theme.googleFonts.map((f) => document.fonts.load(`700 40px "${f.split(":")[0]}"`))),
      new Promise((r) => setTimeout(r, 2500)),
    ]);
  } catch {
    /* the fallback font is fine */
  }
}

const bulletSize = (words: number, narrow: boolean) => (words <= 24 ? 34 : words <= 40 ? 30 : words <= 58 ? 26 : 22) - (narrow ? 2 : 0);

export function SlideCard({ slide, theme, name, total, position }: { slide: DeckSlide; theme: ResolvedTheme; name: string; total: number; /** 1-based place in the deck shown, when slide numbers have gaps (a shared deck). */ position?: number }) {
  const shownN = position ?? slide.n;
  const t = theme;
  const heading = { fontFamily: t.headingFont } as const;
  const logo = t.logo ? <img src={t.logo} alt="" style={{ maxHeight: 40, maxWidth: 150, objectFit: "contain" }} /> : null;
  const base = { position: "relative", width: SLIDE_W, height: SLIDE_H, background: t.bg, color: t.text, fontFamily: t.bodyFont, overflow: "hidden", textAlign: "left", lineHeight: 1.3 } as const;

  if (slide.n === 1) {
    return (
      <div style={base}>
        <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 18, background: t.accent }} />
        <div style={{ position: "absolute", right: -140, top: -120, width: 560, height: 560, borderRadius: "50%", background: t.accent, opacity: 0.18 }} />
        <div style={{ position: "absolute", right: 120, bottom: -150, width: 340, height: 340, borderRadius: "50%", background: t.accent2, opacity: 0.22 }} />
        {t.logo && <img src={t.logo} alt="" style={{ position: "absolute", left: 96, top: 70, maxHeight: 96, maxWidth: 280, objectFit: "contain" }} />}
        <div style={{ position: "absolute", left: 96, right: 360, top: 230 }}>
          <span style={{ display: "inline-block", background: t.accent, color: t.onAccent, borderRadius: 999, padding: "8px 22px", fontSize: 20, fontWeight: 700, letterSpacing: 3 }}>INVESTOR PITCH</span>
          <div style={{ ...heading, fontSize: slide.headline.length > 22 ? 78 : 96, fontWeight: 800, lineHeight: 1.05, marginTop: 28 }}>{slide.headline}</div>
          {slide.bullets[0] && <div style={{ fontSize: 36, color: t.muted, marginTop: 26, lineHeight: 1.3, maxWidth: 780 }}>{slide.bullets[0]}</div>}
        </div>
      </div>
    );
  }

  const hasSide = !!slide.chart;
  const legend = slide.chart ? legendOf(slide.chart) : [];
  const swatches = slide.chart ? legendColors(slide.chart, t) : [];
  const compactLegend = legend.length > 3;
  const words = slide.words;
  const size = bulletSize(words, hasSide);
  return (
    <div style={base}>
      <div style={{ position: "absolute", left: 0, top: 0, right: 0, height: 10, background: t.accent }} />
      <div style={{ position: "absolute", left: 72, right: 72, top: 52, display: "flex", alignItems: "center", gap: 16 }}>
        <svg width={46} height={46} viewBox="0 0 46 46" aria-hidden style={{ flex: "none" }}>
          <circle cx={23} cy={23} r={23} fill={t.accent} />
          <text x={23} y={30.5} textAnchor="middle" fontSize={22} fontWeight={800} fill={t.onAccent} fontFamily={t.bodyFont}>
            {shownN}
          </text>
        </svg>
        <span style={{ fontSize: 22, fontWeight: 700, letterSpacing: 3, color: t.muted, textTransform: "uppercase" }}>{slide.kicker}</span>
      </div>
      <div style={{ ...heading, position: "absolute", left: 72, right: 72, top: 118, fontSize: headlineSize(slide), fontWeight: 800, lineHeight: "1.18" }}>{slide.headline}</div>
      <div style={{ position: "absolute", left: 72, right: 72, top: bodyTop(slide), bottom: 92, display: "flex", gap: 48, justifyContent: !slide.bullets.length && !slide.table && !legend.length ? "center" : "flex-start" }}>
        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 14, overflow: "hidden" }}>
          {legend.length > 0 && (
            // Up to 3 rows: a bold line with its detail underneath. More than that: title and detail share a line, so the
            // legend and the bullets after it always fit on the slide.
            <div style={{ display: "flex", flexDirection: "column", gap: compactLegend ? 10 : 16, marginBottom: slide.bullets.length ? 10 : 0 }}>
              {legend.map((l, i) => (
                <div key={i} style={{ display: "flex", gap: 14, alignItems: "flex-start" }}>
                  <span style={{ flex: "none", width: compactLegend ? 20 : 24, height: compactLegend ? 20 : 24, marginTop: compactLegend ? 5 : 5, borderRadius: 6, background: swatches[i], border: `2px solid ${t.muted}` }} />
                  <span style={{ minWidth: 0 }}>
                    <span style={{ fontSize: compactLegend ? 26 : 30, fontWeight: 800, lineHeight: 1.2, display: compactLegend ? "inline" : "block" }}>{l.title}</span>
                    {l.detail && <span style={{ fontSize: compactLegend ? 22 : 24, color: t.muted, lineHeight: 1.3, display: compactLegend ? "inline" : "block", marginLeft: compactLegend ? 12 : 0 }}>{l.detail}</span>}
                  </span>
                </div>
              ))}
            </div>
          )}
          {slide.bullets.map((b, i) => (
            <div key={i} style={{ display: "flex", gap: 16, fontSize: size, lineHeight: 1.28 }}>
              <span style={{ flex: "none", width: 12, height: 12, marginTop: size * 0.5 - 6, borderRadius: 3, background: t.accent2 }} />
              <span>{b}</span>
            </div>
          ))}
          {slide.table && (
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 24, marginTop: 6 }}>
              <thead>
                <tr>
                  {slide.table.head.map((h, i) => (
                    <th key={i} style={{ background: t.accent, color: t.onAccent, textAlign: "left", padding: "10px 14px", fontWeight: 700 }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {slide.table.rows.slice(0, 6).map((r, ri) => (
                  <tr key={ri} style={{ background: ri % 2 ? "transparent" : t.surface }}>
                    {r.map((c, ci) => (
                      <td key={ci} style={{ padding: "9px 14px", borderBottom: `1px solid ${t.surface}` }}>{c}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {slide.chart && (
          <div style={{ flex: "none", width: 520, display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ height: chartPanelH(slide), background: t.surface, borderRadius: 26, padding: 18 }}>
              <DeckChartView chart={slide.chart} theme={t} />
            </div>
            <div style={{ fontSize: 15, color: t.muted, lineHeight: 1.3 }}>{slide.chart.caption}</div>
          </div>
        )}
      </div>
      <div style={{ position: "absolute", left: 72, right: 72, bottom: 28, display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 18, color: t.muted }}>
        <span style={{ fontWeight: 600 }}>{name}</span>
        <span style={{ display: "flex", alignItems: "center", gap: 18 }}>
          {logo}
          <span>
            {shownN} / {total}
          </span>
        </span>
      </div>
    </div>
  );
}

/** A slide that fills its container's width at 16:9, however small. */
export function ScaledSlide({ slide, theme, name, total, position, className }: { slide: DeckSlide; theme: ResolvedTheme; name: string; total: number; position?: number; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.4);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const set = () => el.clientWidth > 0 && setScale(el.clientWidth / SLIDE_W);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    void ensureThemeFonts(theme);
  }, [theme]);
  return (
    <div ref={box} className={className} style={{ position: "relative", width: "100%", aspectRatio: "16 / 9", overflow: "hidden", background: theme.bg }}>
      <div style={{ position: "absolute", left: 0, top: 0, width: SLIDE_W, height: SLIDE_H, transform: `scale(${scale})`, transformOrigin: "top left" }}>
        <SlideCard slide={slide} theme={theme} name={name} total={total} position={position} />
      </div>
    </div>
  );
}
