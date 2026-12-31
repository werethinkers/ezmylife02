import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full border border-transparent text-sm font-bold ring-offset-background transition-[transform,box-shadow,background-color,border-color] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "fx-sheen bg-pinkCta text-black shadow-[0_10px_24px_-10px_rgba(244,114,208,0.65)] hover:-translate-y-0.5 hover:bg-pink-hover active:translate-y-0",
        destructive:
          "bg-destructive text-destructive-foreground hover:-translate-y-0.5 hover:opacity-90 active:translate-y-0",
        outline:
          "border-black/15 bg-card text-foreground hover:-translate-y-0.5 hover:border-black/30 active:translate-y-0 dark:border-white/15 dark:hover:border-white/30",
        secondary: "bg-black/[0.06] text-foreground hover:bg-limePill hover:text-black dark:bg-white/10 dark:hover:bg-limePill dark:hover:text-black",
        ghost: "hover:bg-foreground/5",
        link: "text-foreground underline underline-offset-4 decoration-2 hover:decoration-pink",
      },
      size: {
        default: "h-11 px-5 py-2",
        sm: "h-9 px-3.5 text-[13px]",
        lg: "h-12 px-7 text-base",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
