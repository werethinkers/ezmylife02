/*
 * A real Word document (.docx, Office Open XML) from an AI result's Markdown, built in the browser.
 * It reads the Markdown with the same parser as the PDFs (../output/markdown.ts), so Word and PDF
 * agree on headings, lists, tick lists, tables and quotes, and uses Word's own styles (Title,
 * Heading 1/2, List Paragraph) so the navigation pane and table of contents work.
 * Loaded on demand (see downloadWord in ./files.ts): JSZip stays out of the main bundle.
 */
import JSZip from "jszip";
import { markdownToBlocks } from "../output/markdown";
import type { PdfBlock } from "../output/types";

const W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const R_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
/** A4 with 2 cm margins, in twentieths of a point. */
const PAGE = { w: 11906, h: 16838, margin: 1134 };
const TEXT_WIDTH = PAGE.w - 2 * PAGE.margin;

/** XML-escaped, with characters XML 1.0 forbids removed (they make Word refuse the file). */
const x = (s: string) =>
  s
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

interface RunStyle {
  b?: boolean;
  i?: boolean;
  code?: boolean;
}

function run(text: string, st: RunStyle = {}): string {
  if (!text) return "";
  // Word wants run properties in schema order: rFonts, then b, then i.
  const props = [st.code && '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>', st.b && "<w:b/>", st.i && "<w:i/>"].filter(Boolean).join("");
  // Line breaks inside a paragraph (addresses, wrapped lines) stay as breaks.
  return text
    .split("\n")
    .map((part, i) => `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ""}${i ? "<w:br/>" : ""}<w:t xml:space="preserve">${x(part)}</w:t></w:r>`)
    .join("");
}

/** Markdown inline marks → Word runs: **bold**, *italic*, `code`, [text](link) as "text (link)".
 *  (No lookbehind in the pattern: older iOS Safari cannot parse it.) */
function runs(text: string, base: RunStyle = {}): string {
  const out: string[] = [];
  const re = /\*\*(.+?)\*\*|__(.+?)__|\*(?!\s)([^*\n]+?)\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    out.push(run(text.slice(last, m.index), base));
    if (m[1] ?? m[2]) out.push(runs(m[1] ?? m[2], { ...base, b: true }));
    else if (m[3]) out.push(runs(m[3], { ...base, i: true }));
    else if (m[4]) out.push(run(m[4], { ...base, code: true }));
    else out.push(run(`${m[5]} (${m[6]})`, base));
    last = (m.index ?? 0) + m[0].length;
  }
  out.push(run(text.slice(last), base));
  return out.join("");
}

const para = (content: string, pPr = "") => `<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ""}${content}</w:p>`;
const styled = (style: string, content: string, extra = "") => para(content, `<w:pStyle w:val="${style}"/>${extra}`);

/** Lists: bullets share one numbering; each numbered list gets its own, so it starts again at 1. */
class Numbering {
  private lists: number[] = [];
  /** numId for a new numbered list. */
  next(): number {
    const id = 2 + this.lists.length;
    this.lists.push(id);
    return id;
  }
  xml(): string {
    const lvl = (fmt: "bullet" | "decimal") =>
      `<w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${fmt === "bullet" ? "•" : "%1."}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr>${
        fmt === "bullet" ? '<w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/></w:rPr>' : ""
      }</w:lvl>`;
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:numbering xmlns:w="${W_NS}"><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="singleLevel"/>${lvl("bullet")}</w:abstractNum><w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="singleLevel"/>${lvl("decimal")}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>${this.lists
      .map((id) => `<w:num w:numId="${id}"><w:abstractNumId w:val="1"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>`)
      .join("")}</w:numbering>`;
  }
}

function table(head: string[], rows: string[][], foot?: string[]): string {
  const n = Math.max(head.length, ...rows.map((r) => r.length), foot?.length ?? 0, 1);
  const colW = Math.floor(TEXT_WIDTH / n);
  const border = (side: string) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="9A9A9A"/>`;
  const cell = (text: string, bold: boolean, fill?: string) =>
    `<w:tc><w:tcPr><w:tcW w:w="${colW}" w:type="dxa"/>${fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : ""}</w:tcPr>${para(runs(text, { b: bold }), '<w:spacing w:before="40" w:after="40"/>')}</w:tc>`;
  const row = (cells: string[], bold: boolean, header = false, fill?: string) =>
    `<w:tr>${header ? "<w:trPr><w:tblHeader/></w:trPr>" : ""}${Array.from({ length: n }, (_, i) => cell(cells[i] ?? "", bold, fill)).join("")}</w:tr>`;
  return `<w:tbl><w:tblPr><w:tblW w:w="${colW * n}" w:type="dxa"/><w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map(border).join("")}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar><w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr><w:tblGrid>${Array.from({ length: n }, () => `<w:gridCol w:w="${colW}"/>`).join("")}</w:tblGrid>${row(head, true, true, "F3EBDD")}${rows.map((r) => row(r, false)).join("")}${foot ? row(foot, true) : ""}</w:tbl>${para("")}`;
}

function blockXml(b: PdfBlock, num: Numbering): string {
  switch (b.t) {
    case "h":
      return styled(b.level === 1 ? "Heading1" : b.level === 2 ? "Heading1" : "Heading2", runs(b.text));
    case "p":
      return styled("Normal", runs(b.text));
    case "ul":
      return b.items.map((it) => styled("ListParagraph", runs(it), '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>')).join("");
    case "ol": {
      const id = num.next();
      return b.items.map((it) => styled("ListParagraph", runs(it), `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${id}"/></w:numPr>`)).join("");
    }
    case "check":
      return b.items.map((it) => styled("ListParagraph", run("☐ ") + runs(it), '<w:ind w:left="720" w:hanging="360"/>')).join("");
    case "table":
      return table(b.head, b.rows, b.foot);
    case "box":
      return b.blocks.map((inner) => (inner.t === "p" ? styled("Quote", runs(inner.text)) : blockXml(inner, num))).join("");
    case "code":
      return b.text.split("\n").map((l) => para(run(l, { code: true }), '<w:shd w:val="clear" w:color="auto" w:fill="F6F3EC"/><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/>')).join("") + para("");
    case "hr":
      return para("", '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="111111"/></w:pBdr>');
    case "note":
      return styled("Normal", runs(b.text, { i: true }));
    case "kv":
      return table(["", ""], b.rows.map(([k, v]) => [k, v]));
    default:
      return "";
  }
}

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="${W_NS}">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Mangal"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="en-IN"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="240"/></w:pPr><w:rPr><w:b/><w:sz w:val="40"/><w:szCs w:val="40"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:pBdr><w:bottom w:val="single" w:sz="8" w:space="2" w:color="111111"/></w:pBdr><w:spacing w:before="320" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="30"/><w:szCs w:val="30"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="200" w:after="80"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="60"/><w:ind w:left="720"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="111111"/></w:pBdr><w:ind w:left="567"/></w:pPr><w:rPr><w:i/></w:rPr></w:style>
</w:styles>`;

/** The result as a .docx file. `title` is the document's title property (shown in Word's Info pane). */
export async function markdownToDocx(md: string, title = "Document"): Promise<Blob> {
  const { title: heading, blocks } = markdownToBlocks(md);
  const num = new Numbering();
  const body = [heading ? styled("Title", runs(heading)) : "", ...blocks.map((b) => blockXml(b, num))].join("");
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="${W_NS}" xmlns:r="${R_NS}"><w:body>${body || para("")}<w:sectPr><w:pgSz w:w="${PAGE.w}" w:h="${PAGE.h}"/><w:pgMar w:top="${PAGE.margin}" w:right="${PAGE.margin}" w:bottom="${PAGE.margin}" w:left="${PAGE.margin}" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const now = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

  // No folder entries ("word/", "_rels/"): Office's own files don't have them.
  const zip = new JSZip();
  const add = (path: string, data: string) => zip.file(path, data, { createFolders: false });
  add(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`,
  );
  add(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`,
  );
  add(
    "word/_rels/document.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/></Relationships>`,
  );
  add("word/document.xml", document);
  add("word/styles.xml", STYLES);
  add("word/numbering.xml", num.xml());
  add(
    "docProps/core.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${x(title)}</dc:title><dc:creator>EZYOURLIFE</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`,
  );
  add(
    "docProps/app.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>EZYOURLIFE</Application></Properties>`,
  );
  return zip.generateAsync({ type: "blob", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", compression: "DEFLATE" });
}
