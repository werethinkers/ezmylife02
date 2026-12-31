import { Children, Fragment, cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * A heading whose words rise into place one after another when it scrolls into view (MotionLayer marks it seen).
 * A child with the `grad-text` class moves as one phrase, so its gradient runs across all its words.
 */
export function Kinetic({ as: Tag = "h2", id, className, children }: { as?: "h1" | "h2" | "h3"; id?: string; className?: string; children: ReactNode }) {
  let n = 0;
  const rise = (content: ReactNode, key: string, words = 1) => {
    const delay = Math.min(n * 42, 420);
    n += words;
    return (
      <span key={key} className="word-clip">
        <span className="word-rise" style={{ transitionDelay: `${delay}ms` }}>
          {content}
        </span>
      </span>
    );
  };
  const walk = (node: ReactNode, path: string): ReactNode => {
    if (typeof node === "string" || typeof node === "number") {
      return String(node)
        .split(/(\s+)/)
        .filter(Boolean)
        .map((part, i) => (/^\s+$/.test(part) ? " " : rise(part, `${path}-${i}`)));
    }
    if (!isValidElement(node)) return node;
    const el = node as ReactElement<{ className?: string; children?: ReactNode }>;
    if (el.type !== Fragment && el.props.className?.includes("grad-text")) return rise(el, path, 2);
    if (!el.props.children) return el;
    return cloneElement(el, { key: path }, Children.map(el.props.children, (c, i) => <Fragment key={i}>{walk(c, `${path}-${i}`)}</Fragment>));
  };
  return (
    <Tag id={id} className={cn("heading-kinetic", className)}>
      {Children.toArray(children).map((c, i) => (
        <Fragment key={i}>{walk(c, String(i))}</Fragment>
      ))}
    </Tag>
  );
}
