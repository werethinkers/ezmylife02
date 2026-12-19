// Minimal shadcn/ui "field" primitives (Field, FieldLabel, FieldDescription…) used by some 21st.dev components.
import * as React from "react";
import { cn } from "@/lib/utils";
import { Label } from "@/components/ui/label";

type DivProps = React.HTMLAttributes<HTMLDivElement> & { orientation?: "vertical" | "horizontal" | "responsive"; "data-invalid"?: boolean };
export const Field = React.forwardRef<HTMLDivElement, DivProps>(({ className, orientation = "vertical", ...props }, ref) => (
  <div ref={ref} role="group" data-orientation={orientation} className={cn("group/field flex w-full gap-2", orientation === "horizontal" ? "flex-row items-center" : "flex-col", className)} {...props} />
));
Field.displayName = "Field";
export const FieldGroup = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("flex w-full flex-col gap-5", className)} {...props} />
));
FieldGroup.displayName = "FieldGroup";
export const FieldContent = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("flex flex-1 flex-col gap-1 leading-snug", className)} {...props} />
));
FieldContent.displayName = "FieldContent";
export const FieldLabel = React.forwardRef<React.ElementRef<typeof Label>, React.ComponentPropsWithoutRef<typeof Label>>(({ className, ...props }, ref) => (
  <Label ref={ref} className={cn("flex w-fit items-center gap-2 text-sm font-medium leading-snug", className)} {...props} />
));
FieldLabel.displayName = "FieldLabel";
export const FieldTitle = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("flex w-fit items-center gap-2 text-sm font-medium leading-snug", className)} {...props} />
));
FieldTitle.displayName = "FieldTitle";
export const FieldDescription = React.forwardRef<HTMLParagraphElement, React.HTMLAttributes<HTMLParagraphElement>>(({ className, ...props }, ref) => (
  <p ref={ref} className={cn("text-sm leading-normal text-muted-foreground", className)} {...props} />
));
FieldDescription.displayName = "FieldDescription";
export function FieldError({ className, children, errors, ...props }: React.HTMLAttributes<HTMLDivElement> & { errors?: Array<{ message?: string } | undefined> }) {
  const content = children ?? errors?.filter(Boolean).map((e) => e?.message).join(", ");
  if (!content) return null;
  return <div role="alert" className={cn("text-sm text-destructive", className)} {...props}>{content}</div>;
}
export const FieldSet = React.forwardRef<HTMLFieldSetElement, React.FieldsetHTMLAttributes<HTMLFieldSetElement>>(({ className, ...props }, ref) => (
  <fieldset ref={ref} className={cn("flex flex-col gap-4", className)} {...props} />
));
FieldSet.displayName = "FieldSet";
export const FieldLegend = React.forwardRef<HTMLLegendElement, React.HTMLAttributes<HTMLLegendElement> & { variant?: "legend" | "label" }>(({ className, variant, ...props }, ref) => (
  <legend ref={ref} data-variant={variant} className={cn("mb-2 font-medium", variant === "label" ? "text-sm" : "text-base", className)} {...props} />
));
FieldLegend.displayName = "FieldLegend";
export function FieldSeparator({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("relative my-1 flex items-center gap-3 text-sm text-muted-foreground", className)} {...props}>
      <span className="h-px flex-1 bg-border" />
      {children}
      {children ? <span className="h-px flex-1 bg-border" /> : null}
    </div>
  );
}
