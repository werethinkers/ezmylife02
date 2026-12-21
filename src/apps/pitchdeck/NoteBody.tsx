import { parseNoteBlocks } from "../../../supabase/functions/_shared/pitchDeck";

/**
 * A speaker note or visual idea. Plain sentences are paragraphs; if the text holds a Markdown table (older decks do),
 * it is drawn as a small table instead of showing raw "| --- |" characters.
 */
export function NoteBody({ text, className }: { text: string; className?: string }) {
  const blocks = parseNoteBlocks(text);
  return (
    <div className={className}>
      {blocks.map((b, i) =>
        b.t === "p" ? (
          <p key={i} className={i ? "mt-1.5" : undefined}>
            {b.text}
          </p>
        ) : (
          <div key={i} className="my-2 max-w-full overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr>
                  {b.head.map((h, k) => (
                    <th key={k} className="px-2 py-1 font-bold" style={{ borderBottom: "1.5px solid color-mix(in srgb, currentColor 35%, transparent)" }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {b.rows.map((r, ri) => (
                  <tr key={ri}>
                    {r.map((c, ci) => (
                      <td key={ci} className="px-2 py-1 align-top" style={{ borderBottom: "1px solid color-mix(in srgb, currentColor 15%, transparent)" }}>
                        {c}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ),
      )}
    </div>
  );
}
