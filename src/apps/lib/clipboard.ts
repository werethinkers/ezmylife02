/* The copy helper every app screen uses: a synchronous <textarea> copy first (keeps working when the
 * async Clipboard API is blocked, e.g. Android Chrome after a tab opens), then the Clipboard API. */
export { copyTextToClipboard } from "../google-business/lib/clipboard";
