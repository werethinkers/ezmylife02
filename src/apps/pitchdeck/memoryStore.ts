// An in-memory stand-in for the Postgres tables behind `pitch-share`: used by the tests and the browser checks.
import type { DeckRow, ShareStore } from "../../../supabase/functions/_shared/pitchShare";

export class MemoryStore implements ShareStore {
  rows: DeckRow[] = [];
  events: { deckId: string; viewId: string; slide: number }[] = [];
  failures: { shareId: string; who: string; at: number }[] = [];
  clock = () => Date.now();
  private n = 0;

  async findByShareId(shareId: string) {
    return this.rows.find((r) => r.share_id === shareId) ?? null;
  }
  async findByRef(userId: string, ref: string) {
    return this.rows.find((r) => r.user_id === userId && r.deck_ref === ref) ?? null;
  }
  async countByUser(userId: string) {
    return this.rows.filter((r) => r.user_id === userId).length;
  }
  async insert(row: Omit<DeckRow, "id" | "updated_at">) {
    const full: DeckRow = { ...row, id: `00000000-0000-4000-8000-${String(++this.n).padStart(12, "0")}`, updated_at: new Date(this.clock()).toISOString() };
    this.rows.push(full);
    return full;
  }
  async update(id: string, patch: Partial<Omit<DeckRow, "id">>) {
    const row = this.rows.find((r) => r.id === id)!;
    Object.assign(row, patch, { updated_at: new Date(this.clock()).toISOString() });
    return row;
  }
  async recordEvent(deckId: string, viewId: string, slide: number) {
    if (!this.events.some((e) => e.deckId === deckId && e.viewId === viewId && e.slide === slide)) this.events.push({ deckId, viewId, slide });
  }
  async recentFailures(shareId: string, who: string, sinceMs: number) {
    return this.failures.filter((f) => f.shareId === shareId && f.who === who && f.at >= sinceMs).length;
  }
  async recordFailure(shareId: string, who: string) {
    this.failures.push({ shareId, who, at: this.clock() });
  }
  /** What the owner's stats query returns: viewers per slide (0 = opened). */
  stats(deckId: string) {
    const out: Record<number, number> = {};
    for (const e of this.events.filter((x) => x.deckId === deckId)) out[e.slide] = (out[e.slide] ?? 0) + 1;
    return out;
  }
}
