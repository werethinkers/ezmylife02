import * as React from "react";
import { DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

/*
 * The result toolbar's pop-up menus (Save, Email, Use in…, More). They open over the result card, which can be
 * dark or light and has other content behind it, so they use one fully opaque dark surface of their own instead
 * of the theme's popover colour (which let the card show through and left dark text on a dark background).
 * Contrast: zinc-100 on zinc-900 is about 16:1; the hovered/focused row, zinc-50 on zinc-700, is about 10:1;
 * the small heading, zinc-300 on zinc-900, is about 11:1.
 */
export const DarkMenuContent = React.forwardRef<
  React.ElementRef<typeof DropdownMenuContent>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuContent>
>(({ className, ...props }, ref) => (
  <DropdownMenuContent ref={ref} className={cn("z-50 border border-zinc-700 bg-zinc-900 text-zinc-100 shadow-xl", className)} {...props} />
));
DarkMenuContent.displayName = "DarkMenuContent";

export const DarkMenuItem = React.forwardRef<
  React.ElementRef<typeof DropdownMenuItem>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuItem>
>(({ className, ...props }, ref) => (
  <DropdownMenuItem
    ref={ref}
    className={cn(
      "cursor-pointer text-zinc-100 focus:bg-zinc-700 focus:text-zinc-50 data-[highlighted]:bg-zinc-700 data-[highlighted]:text-zinc-50",
      className,
    )}
    {...props}
  />
));
DarkMenuItem.displayName = "DarkMenuItem";

export const DarkMenuLabel = React.forwardRef<
  React.ElementRef<typeof DropdownMenuLabel>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuLabel>
>(({ className, ...props }, ref) => <DropdownMenuLabel ref={ref} className={cn("text-zinc-300", className)} {...props} />);
DarkMenuLabel.displayName = "DarkMenuLabel";

export const DarkMenuSeparator = React.forwardRef<
  React.ElementRef<typeof DropdownMenuSeparator>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuSeparator>
>(({ className, ...props }, ref) => <DropdownMenuSeparator ref={ref} className={cn("bg-zinc-700", className)} {...props} />);
DarkMenuSeparator.displayName = "DarkMenuSeparator";
