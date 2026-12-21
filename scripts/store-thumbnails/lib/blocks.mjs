// Building blocks for the app windows: tables, results, documents, chats, files and photo editors.
import { C, esc, inr, clip, header, callout, moneyNum, pub, asset } from "./common.mjs";

/** The big app window, bleeding off the right and bottom edges so it reads as zoomed in. */
export const appWindow = (name, icon, status, body, tone = "g", geo = "left:30px;top:28px;width:552px;height:330px") =>
  `<div class="win" style="${geo}">${header(name, icon, status, tone)}<div style="position:relative;padding:16px 18px;height:calc(100% - 44px)">${body}</div></div>`;

const toneColor = (t) => (t === "good" ? C.good : t === "warn" ? C.warn : t === "bad" ? C.bad : C.tx);

export function kpiRow(kpis) {
  return `<div style="display:flex;gap:10px;margin-bottom:14px">${kpis
    .slice(0, 3)
    .map(
      (k, i) => `<div class="glass" style="flex:1;padding:10px 13px;border-radius:12px;${i === 0 ? "background:linear-gradient(160deg,rgba(124,58,237,.28),rgba(124,58,237,.08));border-color:rgba(168,85,247,.45)" : ""}">
        <div class="lbl" style="font-size:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(k.l)}</div>
        <div class="big" style="font-size:${i === 0 ? 23 : 20}px;margin-top:3px;color:${toneColor(k.tone)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(k.v)}</div></div>`,
    )
    .join("")}</div>`;
}

/** cols: [{l, n (right-aligned), w}], rows: [[cell…]], tones: ["warn"|"bad"|null…], cells may be {pill, tone} */
export function table({ cols, rows, tones = [] }) {
  const cell = (c) => (c && typeof c === "object" ? `<span class="pill ${c.tone || ""}">${esc(c.pill)}</span>` : esc(c));
  return `<table class="tbl"><thead><tr>${cols.map((c) => `<th class="${c.n ? "n" : ""}" ${c.w ? `style="width:${c.w}px"` : ""}>${esc(c.l)}</th>`).join("")}</tr></thead><tbody>${rows
    .map(
      (r, i) =>
        `<tr style="${tones[i] ? `box-shadow:inset 3px 0 0 ${toneColor(tones[i])};background:${tones[i] === "bad" ? "rgba(248,113,113,.06)" : "rgba(251,191,36,.05)"}` : ""}">${r
          .map((c, j) => `<td class="${cols[j]?.n ? "n" : ""}" style="${j === 0 ? "font-weight:600" : ""}">${cell(c)}</td>`)
          .join("")}</tr>`,
    )
    .join("")}</tbody></table>`;
}

export function tableBody({ kpis, cols, rows, tones, action }) {
  return `${kpis?.length ? kpiRow(kpis) : ""}<div class="glass" style="border-radius:12px;padding:12px 6px 4px">${table({ cols, rows, tones })}</div>${
    action ? `<div style="position:absolute;right:46px;top:${kpis?.length ? 228 : 210}px">${action}</div>` : ""
  }`;
}

/** Inputs on the left, the answer large on the right. split: [{l, v}] draws a two-colour bar. */
export function calcBody({ inputs, main, sub = [], split, rows }) {
  const total = split ? split.reduce((s, x) => s + Math.max(0, Number(x.v) || 0), 0) || 1 : 1;
  const colors = [C.p2, C.good, C.blue, C.warn];
  return `<div style="display:flex;gap:16px;height:100%">
    <div style="width:196px;display:flex;flex-direction:column;gap:8px">${inputs
      .slice(0, 4)
      .map(([l, v]) => `<div class="field"><div class="l">${esc(l)}</div><div class="v">${esc(v)}</div></div>`)
      .join("")}</div>
    <div class="glass" style="flex:1;padding:16px 18px;border-radius:14px;background:linear-gradient(160deg,rgba(124,58,237,.22),rgba(255,255,255,.03));border-color:rgba(168,85,247,.4)">
      <div class="lbl" style="color:#C4B5FD">${esc(main.l)}</div>
      <div class="big grad" style="font-size:${String(main.v).length > 14 ? 30 : 38}px;line-height:1.1;margin-top:4px;white-space:nowrap">${esc(main.v)}</div>
      ${
        split
          ? `<div style="display:flex;height:12px;border-radius:6px;overflow:hidden;margin:14px 0 8px;background:rgba(255,255,255,.08)">${split
              .map((x, i) => `<div style="width:${(Math.max(0, Number(x.v) || 0) / total) * 100}%;background:${colors[i]}"></div>`)
              .join("")}</div>
             <div style="display:flex;gap:14px;flex-wrap:wrap">${split
               .map((x, i) => `<div style="font-size:11.5px;display:flex;align-items:center;gap:6px"><span style="width:8px;height:8px;border-radius:2px;background:${colors[i]}"></span><span class="mu">${esc(x.l)}</span> <b>${esc(x.f ?? inr(x.v))}</b></div>`)
               .join("")}</div>`
          : ""
      }
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px 14px;margin-top:${split ? 14 : 16}px">${sub
        .slice(0, rows || 4)
        .map(([l, v, t]) => `<div><div style="font-size:11px" class="mu">${esc(l)}</div><div style="font-size:15px;font-weight:650;margin-top:1px;color:${toneColor(t)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(v)}</div></div>`)
        .join("")}</div>
    </div></div>`;
}

/** A filled form on the left and the finished document on the right. */
export function docBody({ fields, docKicker, docTitle, docFor, docRows = [], docLines = [], status = "Ready", formats = ["PDF", "Word"] }) {
  return `<div style="display:flex;gap:16px;height:100%">
    <div style="width:178px;display:flex;flex-direction:column;gap:8px">${fields
      .slice(0, 4)
      .map(([l, v]) => `<div class="field"><div class="l">${esc(l)}</div><div class="v">${esc(v)}</div></div>`)
      .join("")}
      <div class="btn" style="margin-top:2px">✦ ${esc(status)}</div></div>
    <div style="flex:1;position:relative">
      <div class="paper" style="left:0;top:0;right:0;bottom:-40px;padding:18px 20px">
        <div style="font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:${C.p1}">${esc(docKicker)}</div>
        <div style="font-family:'Space Grotesk';font-size:21px;font-weight:700;letter-spacing:-.02em;line-height:1.15;margin-top:4px">${esc(docTitle)}</div>
        ${docFor ? `<div style="font-size:11.5px;color:#52525B;margin-top:3px">${esc(docFor)}</div>` : ""}
        <div style="height:1px;background:#E4E4E7;margin:11px 0 8px"></div>
        ${docRows
          .slice(0, 5)
          .map(([l, v]) => `<div style="display:flex;gap:10px;font-size:11.5px;padding:4px 0;border-bottom:1px dashed #E4E4E7;line-height:1.35"><span style="color:#71717A;width:104px;flex:none">${esc(l)}</span><b style="font-weight:600;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(v)}</b></div>`)
          .join("")}
        ${docLines.map((t, i) => `<div style="font-size:11.5px;margin-top:7px;display:flex;gap:7px"><b style="color:${C.p1}">${i + 1}.</b><span style="font-weight:550">${esc(t)}</span></div>`).join("")}
      </div>
      <div style="position:absolute;right:10px;top:10px;display:flex;gap:5px">${formats.map((f) => `<span class="pill" style="background:#18181B;color:#fff;border-color:#18181B;height:20px;font-size:10px">${esc(f)}</span>`).join("")}</div>
    </div></div>`;
}

export function chatBody({ msgs, chips = [], input }) {
  return `<div style="display:flex;flex-direction:column;gap:10px;height:100%">
    ${msgs
      .map((m) =>
        m.me
          ? `<div style="align-self:flex-end;max-width:72%;padding:10px 14px;border-radius:16px 16px 4px 16px;background:linear-gradient(135deg,${C.p1},${C.p2});font-size:13px;font-weight:550;line-height:1.4">${esc(m.t)}</div>`
          : `<div style="display:flex;gap:9px;max-width:86%"><span class="ic" style="width:26px;height:26px;border-radius:50%">✦</span><div class="glass" style="padding:10px 14px;border-radius:4px 16px 16px 16px;font-size:13px;line-height:1.45">${m.html ?? esc(m.t)}</div></div>`,
      )
      .join("")}
    ${chips.length ? `<div style="display:flex;gap:7px;flex-wrap:wrap;margin-top:2px">${chips.map((c) => `<span class="pill" style="height:26px;font-size:11.5px">${esc(c)}</span>`).join("")}</div>` : ""}
    ${input ? `<div class="field" style="display:flex;align-items:center;margin-top:auto;margin-bottom:36px;padding:9px 12px"><span class="mu" style="font-size:12.5px;flex:1">${esc(input)}</span><span class="ic" style="width:24px;height:24px">↑</span></div>` : ""}
  </div>`;
}

const fileIcon = (ext) => {
  const col = { PDF: "#EF4444", JPG: "#F59E0B", PNG: "#3B82F6", WEBP: "#10B981", HEIC: "#8B5CF6", TXT: "#A1A1AA", DOCX: "#2563EB", ZIP: "#A855F7" }[ext] || C.p2;
  return `<span style="width:34px;height:40px;border-radius:6px;flex:none;display:grid;place-items:end center;padding-bottom:5px;font-size:8.5px;font-weight:800;color:#fff;background:linear-gradient(160deg,${col},${col}AA);box-shadow:0 4px 12px ${col}55">${ext}</span>`;
};
export const fileChip = (name, size, ext, extra = "") =>
  `<div class="glass" style="display:flex;align-items:center;gap:10px;padding:8px 12px;border-radius:12px;${extra}">${fileIcon(ext)}<div style="min-width:0"><div style="font-size:12.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(name)}</div><div class="mu" style="font-size:11px">${esc(size)}</div></div></div>`;

export function convertBody({ inFiles, out, opts = [], outNote }) {
  return `<div style="display:flex;gap:14px;align-items:center;height:100%;padding-bottom:30px">
    <div style="width:200px;display:flex;flex-direction:column;gap:8px">${inFiles.map((f) => fileChip(f.n, f.s, f.e)).join("")}</div>
    <div style="display:flex;flex-direction:column;align-items:center;gap:6px;color:${C.p3}"><span style="font-size:26px">→</span></div>
    <div style="flex:1;display:flex;flex-direction:column;gap:10px">
      <div class="glass" style="padding:16px;border-radius:14px;background:linear-gradient(160deg,rgba(52,211,153,.16),rgba(255,255,255,.03));border-color:rgba(52,211,153,.4)">
        <div style="display:flex;align-items:center;gap:12px">${fileIcon(out.e)}<div><div style="font-size:14px;font-weight:650">${esc(out.n)}</div><div class="mu" style="font-size:11.5px">${esc(out.s)}</div></div></div>
        ${outNote ? `<div style="font-size:12px;margin-top:10px;color:#A7F3D0;font-weight:600">✓ ${esc(outNote)}</div>` : ""}
        <div class="btn" style="margin-top:12px;background:linear-gradient(135deg,#059669,#34D399);box-shadow:0 6px 20px rgba(16,185,129,.4)">↓ Download</div>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap">${opts.map((o) => `<span class="pill">${esc(o)}</span>`).join("")}</div>
    </div></div>`;
}

/** Photo editor: the picture large on the left with an effect, settings on the right. */
export function editorBody({ stage, settings = [], action = "Download", side = 168 }) {
  return `<div style="display:flex;gap:14px;height:100%;padding-bottom:28px">
    <div style="flex:1;position:relative;border-radius:12px;overflow:hidden;border:1px solid rgba(255,255,255,.1);background:#0A0A0F">${stage}</div>
    <div style="width:${side}px;display:flex;flex-direction:column;gap:8px">${settings
      .map((s) =>
        s.slider != null
          ? `<div class="field"><div class="l" style="display:flex;justify-content:space-between"><span>${esc(s.l)}</span><b style="color:#fff">${esc(s.v)}</b></div><div style="height:5px;border-radius:3px;background:rgba(255,255,255,.1);margin-top:7px;position:relative"><div style="width:${s.slider}%;height:100%;border-radius:3px;background:linear-gradient(90deg,${C.p1},${C.p2})"></div><div style="position:absolute;left:calc(${s.slider}% - 6px);top:-4px;width:13px;height:13px;border-radius:50%;background:#fff;box-shadow:0 0 0 3px rgba(168,85,247,.5)"></div></div></div>`
          : s.chips
            ? `<div><div class="l mu" style="font-size:10px;font-weight:600;margin-bottom:5px">${esc(s.l)}</div><div style="display:flex;gap:5px;flex-wrap:wrap">${s.chips.map((c, i) => `<span class="pill ${i === (s.on ?? 0) ? "p" : ""}" style="height:24px">${esc(c)}</span>`).join("")}</div></div>`
            : `<div class="field"><div class="l">${esc(s.l)}</div><div class="v" style="${s.tone ? `color:${toneColor(s.tone)}` : ""}">${esc(s.v)}</div></div>`,
      )
      .join("")}<div class="btn" style="margin-top:auto">↓ ${esc(action)}</div></div></div>`;
}

/** Before / after split of one picture, with labels and a handle. */
export function splitStage(before, after, { pos = 50, labels = ["Before", "After"] } = {}) {
  return `<div class="abs" style="inset:0">${after}</div>
    <div class="abs" style="inset:0;clip-path:inset(0 ${100 - pos}% 0 0)">${before}</div>
    <div class="abs" style="left:${pos}%;top:0;bottom:0;width:2px;margin-left:-1px;background:#fff;box-shadow:0 0 12px rgba(0,0,0,.5)"></div>
    <div class="abs" style="left:${pos}%;top:50%;width:30px;height:30px;margin:-15px 0 0 -15px;border-radius:50%;background:#fff;color:#18181B;display:grid;place-items:center;font-size:12px;font-weight:800;box-shadow:0 4px 14px rgba(0,0,0,.5)">⇆</div>
    <span class="pill abs" style="left:10px;top:10px;background:rgba(0,0,0,.6)">${esc(labels[0])}</span>
    <span class="pill p abs" style="right:10px;top:10px;background:rgba(76,29,149,.85)">${esc(labels[1])}</span>`;
}

export const img = (url, style = "", cls = "") => `<div class="photo ${cls}" style="position:absolute;inset:0;background-image:url('${url}');${style}"></div>`;

export { callout, moneyNum, inr, clip, pub, asset };
