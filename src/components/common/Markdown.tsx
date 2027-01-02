import { Children, isValidElement, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";
import { plainMaths } from "../../../supabase/functions/_shared/plainMaths";

/**
 * Renders AI or user Markdown safely: raw HTML is never rendered, and links only open
 * http(s), mailto, tel or in-site paths.
 */
export function safeHref(href?: string): string | undefined {
  if (!href) return undefined;
  const h = href.trim();
  if (/^(https?:|mailto:|tel:)/i.test(h) || h.startsWith("/") || h.startsWith("#")) return h;
  return undefined;
}

/** The plain text inside rendered Markdown children. */
const textOf = (n: ReactNode): string =>
  Children.toArray(n)
    .map((c) => (typeof c === "string" || typeof c === "number" ? String(c) : isValidElement(c) ? textOf((c.props as { children?: ReactNode }).children) : ""))
    .join("");

/** A table cell holding an amount or a figure ("−₹50,000", "₹1,70,560", "12.5%"). */
const FIGURE = /^[\s(−\-+]*(₹|rs\.?|inr|\$)?\s*[\d,]+(\.\d+)?\s*(%|x|×|cr|lakh|k)?\)?$/i;

export function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div
      className={cn(
        "prose prose-sm max-w-none dark:prose-invert prose-p:my-2 prose-headings:mt-4 prose-headings:mb-2 prose-li:my-0.5 prose-pre:whitespace-pre-wrap prose-code:before:content-none prose-code:after:content-none prose-table:text-xs",
        className,
      )}
    >
      <ReactMarkdown
        skipHtml
        remarkPlugins={[remarkGfm]}
        components={{
          // "- [ ] item" checklists (e.g. "To complete"): the checkbox is the marker, so no bullet next to it.
          ul: ({ node, className, ...props }) => <ul {...props} className={cn(className, className?.includes("contains-task-list") && "list-none pl-0")} />,
          li: ({ node, className, ...props }) => <li {...props} className={cn(className, className?.includes("task-list-item") && "list-none pl-0 [&>input]:mr-2 [&>input]:align-middle")} />,
          a: ({ href, children: c }) => {
            const safe = safeHref(href);
            if (!safe) return <span>{c}</span>;
            const external = /^https?:/i.test(safe);
            return (
              <a
                href={safe}
                className="text-primary underline underline-offset-2 hover:text-primary/80"
                {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              >
                {c}
              </a>
            );
          },
          // Figures stay on one line ("−₹6,05,000" never splits after the sign); text cells wrap.
          td: ({ node, children: c, className, ...props }) => (
            <td {...props} className={cn(className, FIGURE.test(textOf(c).trim()) && "whitespace-nowrap")}>
              {c}
            </td>
          ),
          // A "> " quote is a highlighted callout (a report's verdict), as in the PDF's tinted box.
          blockquote: ({ children: c }) => (
            <div className="not-prose my-3 rounded-xl border border-amber-300/70 border-l-4 border-l-amber-500 bg-amber-50 px-4 py-3 text-sm leading-relaxed text-zinc-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-50 [&_p]:my-0.5 [&_strong]:font-bold">
              {c}
            </div>
          ),
          // Wide tables scroll sideways on phones instead of stretching the page.
          table: ({ children: c }) => (
            <div className="overflow-x-auto">
              <table>{c}</table>
            </div>
          ),
        }}
      >
        {/* Nothing here draws LaTeX: maths the AI wrote as $…$ is shown as plain text. */}
        {typeof children === "string" ? plainMaths(children) : children}
      </ReactMarkdown>
    </div>
  );
}

export default Markdown;
