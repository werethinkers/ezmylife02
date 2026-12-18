/*
 * A light clean-up for AI-written Markdown, run once when a result arrives: puts back the space the model
 * sometimes drops next to bold or italic text ("like**IFFCO**" and "like IFFCO**ones**" would otherwise read
 * "likeIFFCO" once the markers are gone) and between a lowercase word and an all-capitals name glued onto it
 * ("likeIFFCO" -> "like IFFCO"). Code blocks, links and addresses are left alone.
 */
const SKIP = /(```[\s\S]*?```|`[^`\n]*`|\[[^\]\n]*\]\([^)\n]*\)|https?:\/\/\S+|[\w.+-]+@[\w-]+\.[\w.-]+)/g;

function tidyText(t: string): string {
  return (
    t
      // word directly before **bold** / __bold__ (an opening marker): "like**IFFCO**" -> "like **IFFCO**"
      .replace(/([\p{L}\p{N}])(\*\*[^\s*][^*\n]*?[^\s*]\*\*|\*\*[^\s*]\*\*)/gu, "$1 $2")
      // word directly after the closing marker: "**IFFCO**and" -> "**IFFCO** and"
      .replace(/(\*\*[^\s*][^*\n]*?[^\s*]\*\*|\*\*[^\s*]\*\*)([\p{L}\p{N}])/gu, "$1 $2")
      // lowercase word run into an all-caps name of 3+ letters: "likeIFFCO" -> "like IFFCO" (not iOS, macOS, mAh)
      .replace(/(\p{Ll}{2,})(?=\p{Lu}{3,}(?![\p{Ll}]))/gu, "$1 ")
  );
}

export function tidyMarkdown(md: string): string {
  if (!md) return md;
  // Split on the parts to protect; the odd entries are the protected ones.
  return md
    .split(SKIP)
    .map((part, i) => (i % 2 ? part : tidyText(part)))
    .join("");
}
