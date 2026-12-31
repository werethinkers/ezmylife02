import type { ComponentPropsWithoutRef, ElementType, ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Page width and side padding. The header, every page section and the footer use it, so their edges line up:
 * 1440px at most, padding included, with long text keeping its own readable width inside.
 */
export const CONTAINER_CLASS = "mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-8";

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
