/** The three slow colour lights behind a page. Its parent needs the .ez-page class (src/editorial.css). */
export function Aurora() {
  return (
    <div className="aurora-wrap" aria-hidden>
      <div className="aurora-blob blob-1" />
      <div className="aurora-blob blob-2" />
      <div className="aurora-blob blob-3" />
    </div>
  );
}
