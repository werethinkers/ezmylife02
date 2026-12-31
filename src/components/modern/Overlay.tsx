import type { ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useOverlayTheme } from "./theme";
import { FOCUS_RING } from "./styles";

/*
 * The two shapes every overlay takes: a panel that slides in from the right, and a box that pops up in the middle.
 * Both are Radix dialogs (focus stays inside, Esc and a tap outside close them) and carry the page's theme with them.
 * Give each one a <OverlayTitle> so screen readers can name it.
 */

export const OverlayTitle = Dialog.Title;

const BACKDROP = "fixed inset-0 z-[70] backdrop-blur-[2px] motion-safe:data-[state=open]:animate-in motion-safe:data-[state=open]:fade-in-0";
// The panel itself carries the "dark" class, which `dark:` (it looks for a parent) does not see: hence `[&.dark]:`.
const SURFACE = "border-black/10 bg-white text-foreground shadow-2xl focus:outline-none [&.dark]:border-white/10 [&.dark]:bg-surfaceDark";

export const CLOSE_BTN = cn(
  "flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/[0.06] transition hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/20",
  FOCUS_RING,
);

/** The round × button. Place it in the panel's own top row. */
export function OverlayClose({ label = "Close", className }: { label?: string; className?: string }) {
  return (
    <Dialog.Close aria-label={label} className={cn(CLOSE_BTN, className)}>
      <X className="h-4 w-4" aria-hidden />
    </Dialog.Close>
  );
}

export function SidePanel({ open, onOpenChange, children, className }: { open: boolean; onOpenChange: (open: boolean) => void; children: ReactNode; className?: string }) {
  const theme = useOverlayTheme();
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={cn(BACKDROP, "bg-black/45")} />
        <Dialog.Content
          aria-describedby={undefined}
          className={cn(theme, SURFACE, "drawer-slide fixed bottom-0 right-0 top-0 z-[70] flex w-full flex-col justify-between overflow-y-auto border-l", className)}
          style={{ paddingTop: "max(1.25rem, env(safe-area-inset-top))", paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" }}
        >
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function PopModal({
  open,
  onOpenChange,
  children,
  className,
  top = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
  className?: string;
  /** Near the top of the screen instead of the middle (search). */
  top?: boolean;
}) {
  const theme = useOverlayTheme();
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={cn(BACKDROP, "flex justify-center overflow-y-auto bg-black/55 px-4", top ? "items-start pb-6 pt-[10vh]" : "items-center py-6")}>
          <Dialog.Content aria-describedby={undefined} className={cn(theme, SURFACE, "modal-pop relative my-auto w-full rounded-3xl border", top && "my-0", className)}>
            {children}
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
