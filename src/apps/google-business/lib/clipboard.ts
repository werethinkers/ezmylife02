/** Synchronous hidden-<textarea> copy via document.execCommand("copy"). Works without clipboard permission and
 *  while the page is not focused; returns whether the browser accepted the command. */
function execCommandCopy(text: string): boolean {
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.setAttribute("aria-hidden", "true");
  textarea.style.position = "fixed";
  textarea.style.top = "0";
  textarea.style.left = "0";
  textarea.style.width = "1px";
  textarea.style.height = "1px";
  textarea.style.opacity = "0";
  textarea.style.pointerEvents = "none";
  // Inside an open dialog the textarea must live in the dialog: its focus trap hands focus straight back to the
  // dialog, which would stop the textarea from being selected and make the copy fail.
  const host = document.querySelector<HTMLElement>("[role='dialog'][data-state='open'], [role='alertdialog'][data-state='open']") ?? document.body;
  host.appendChild(textarea);

  const selection = document.getSelection();
  const selectedRange = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
  const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;

  let ok = false;
  try {
    textarea.focus({ preventScroll: true });
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  } finally {
    textarea.remove();
    if (selectedRange && selection) {
      selection.removeAllRanges();
      selection.addRange(selectedRange);
    }
    // Give focus back so a keyboard user (or an open menu) is not left stranded on <body>.
    try {
      previouslyFocused?.focus({ preventScroll: true });
    } catch {
      /* element is gone */
    }
  }
  return ok;
}

/**
 * Copies text to the clipboard and says whether it worked.
 *
 * Both routes are started synchronously, inside the click that asked for the copy (browsers only allow a copy
 * while that gesture is "live", and Android Chrome loses it after the first await): navigator.clipboard.writeText
 * first, then the hidden-textarea execCommand copy as its backup. It counts as copied if EITHER worked, so a
 * blocked or unfocused Clipboard API (which rejects even though the person did nothing wrong) never produces a
 * false "Copy failed" message when the fallback has already put the text on the clipboard.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text || !text.trim() || typeof window === "undefined" || typeof document === "undefined") return false;

  // 1. Clipboard API, called synchronously (not awaited yet) so it still has the user gesture.
  let apiCopy: Promise<void> | null = null;
  if (navigator.clipboard?.writeText && window.isSecureContext) {
    try {
      apiCopy = navigator.clipboard.writeText(text);
      apiCopy.catch(() => {}); // handled below; stops an "unhandled rejection" if the fallback wins first
    } catch {
      apiCopy = null;
    }
  }

  // 2. Fallback, also synchronous.
  const fallbackCopied = execCommandCopy(text);

  if (apiCopy) {
    try {
      await apiCopy;
      return true;
    } catch {
      return fallbackCopied;
    }
  }
  return fallbackCopied;
}
