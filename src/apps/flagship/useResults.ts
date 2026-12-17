import { useCallback, useEffect, useRef, useState } from "react";
import { useAppStore, uid } from "../lib/store";
import { addHistory, type HistoryItem } from "../shell/HistoryList";
import { withEditedOutput } from "./editedResult";

/** How long typing pauses before an edit is saved (and then synced to the account). */
const EDIT_SAVE_MS = 400;

/** Saved results for a flagship app (synced to the account when signed in) and the one on screen. */
export function useResults(toolId: string) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const store = useAppStore<{ history: HistoryItem[]; savedAt?: number; draft?: any }>(toolId, { history: [] });
  const [output, setOutput] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);
  const pendingEdit = useRef<{ id: string; text: string } | null>(null);
  const editTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const save = (title: string, text: string, inputs?: any, id = activeId ?? uid()) => {
    const item: HistoryItem = { id, at: Date.now(), title: title.slice(0, 60), output: text, inputs };
    // A new version replaces any edit still waiting to be saved.
    if (editTimer.current) clearTimeout(editTimer.current);
    pendingEdit.current = null;
    setOutput(text);
    setActiveId(id);
    store.update((d) => ({ history: addHistory(d.history, item) }));
    requestAnimationFrame(() => document.getElementById(`${toolId}-output`)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  // The person's own edits to a result are saved into that result, so Recent (and a reload) shows the edited text.
  const update = store.update;
  const flushEdit = useCallback(() => {
    if (editTimer.current) clearTimeout(editTimer.current);
    editTimer.current = null;
    const e = pendingEdit.current;
    pendingEdit.current = null;
    if (e) update((d) => ({ history: withEditedOutput(d.history, e.id, e.text) }));
  }, [update]);
  const edit = (text: string) => {
    setOutput(text);
    if (!activeId) return;
    pendingEdit.current = { id: activeId, text };
    if (editTimer.current) clearTimeout(editTimer.current);
    editTimer.current = setTimeout(flushEdit, EDIT_SAVE_MS);
  };
  // Leaving the page or the app right after typing still saves the last edit.
  useEffect(() => {
    window.addEventListener("pagehide", flushEdit);
    return () => {
      window.removeEventListener("pagehide", flushEdit);
      flushEdit();
    };
  }, [flushEdit]);
  const open = (h: HistoryItem) => {
    flushEdit();
    setOutput(h.output);
    setActiveId(h.id);
  };
  const remove = (id: string) => {
    store.update((d) => ({ history: (d.history ?? []).filter((h) => h.id !== id) }));
    if (id === activeId) {
      setOutput("");
      setActiveId(null);
    }
  };
  const reset = () => {
    setOutput("");
    setActiveId(null);
  };
  // The unfinished form, so leaving mid-way (by accident or on purpose) doesn't lose it: saved the
  // same way as everything else here — on this device straight away, to the account once signed in.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const saveDraft = (draft: any) => store.update(() => ({ draft }));
  const clearDraft = () => store.update(() => ({ draft: undefined }));
  return {
    store,
    history: store.data.history ?? [],
    output,
    setOutput,
    /** Shows an edit and saves it into the result it was made on. */
    edit,
    activeId,
    save,
    open,
    remove,
    reset,
    newId: uid,
    draft: store.data.draft,
    saveDraft,
    clearDraft,
  };
}
