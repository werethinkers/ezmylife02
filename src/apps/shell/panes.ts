/*
 * How an app tells its page (src/pages/ToolViewer.tsx) where it is, without either importing the other.
 * An app marks its own elements and the page reads the marks:
 *   data-pane="edit" | "preview"  the form column and the result column (phones show one at a time)
 *   data-busy                     a full run is going on (the page moves to the preview)
 *   data-output-ready             there is a result to look at (step 2 of the bar)
 *   data-export                   copy, download and share buttons (using one is step 3)
 */
export type Pane = "edit" | "preview";
export const PANE_EVENT = "ez:tool-pane";

/** Brings one side of the split to the front on a phone; on a wide screen both are always there. */
export const showPane = (pane: Pane) => window.dispatchEvent(new CustomEvent<Pane>(PANE_EVENT, { detail: pane }));
