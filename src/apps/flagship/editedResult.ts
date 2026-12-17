/** The saved results with one result's text replaced by the person's edit. Its place in the list, title and inputs
 *  stay; an id that is not in the list changes nothing (the edit is on a result that was never saved). */
export function withEditedOutput<T extends { id: string; output: string }>(history: T[] | undefined, id: string, text: string): T[] {
  const list = history ?? [];
  if (!list.some((h) => h.id === id && h.output !== text)) return list;
  return list.map((h) => (h.id === id ? { ...h, output: text.slice(0, 60_000) } : h));
}
