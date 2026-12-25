import type { ComponentPropsWithoutRef, ElementType, ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Page width and side padding. The header, every page section and the footer use it, so their edges line up.
 * Up to 1920px wide, so big desktop screens are filled instead of getting empty strips down both sides; long text
 * keeps its own readable width inside (max-w-2xl / max-w-3xl). Below 1280px the padding is the same as before.
 */
export const CONTAINER_CLASS = "mx-auto w-full max-w-[1920px] px-4 sm:px-6 lg:px-8 xl:px-12 2xl:px-16";

type ContainerProps<T extends ElementType> = {
  /** The element to draw, so a page keeps its landmarks (main, section, header). Default: div. */
  as?: T;
  className?: string;
  children?: ReactNode;
} & Omit<ComponentPropsWithoutRef<T>, "as" | "className" | "children">;

export function Container<T extends ElementType = "div">({ as, className, children, ...rest }: ContainerProps<T>) {
  const Tag: ElementType = as ?? "div";
  return (
    <Tag className={cn(CONTAINER_CLASS, className)} {...rest}>
      {children}
    </Tag>
  );
}
