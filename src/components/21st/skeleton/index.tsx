// Adapted from 21st.dev: Skeleton — https://21st.dev/@shadcn/components/skeleton
// Source code by its author on 21st.dev; imports and Tailwind classes adjusted for this app.
import { cn } from "@/lib/utils"

function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("animate-pulse rounded-md bg-muted", className)}
      {...props}
    />
  )
}

export { Skeleton }
