// Coding Interview Coach: a slip the model makes in sample solutions, mended in code.
// Dev-site bug report, batch 4 follow-up (Dec 29 2026): the "optimal" level-order traversal read
// `if node.left: queue.append(node.val)`, pushing the value instead of the child, so the loop breaks on the
// next pop. A guard on a child that then appends the parent's value is always this slip; the child goes in.
// No imports, so the tests run it under Node as well as Deno.

export const CODING_COACH_APP = "coding-interview-coach";

/** `if node.left: queue.append(node.val)` -> `queue.append(node.left)`, in Python, JS, Java, C++ and Go shapes. */
export function fixChildAppend(md: string): string {
  return md.replace(
    /(\bif\s*\(?\s*(\w+)(\.|->)(left|right)\b(?:\s*(?:!=|is not)\s*(?:None|null|nullptr|nil))?\s*\)?\s*[:{]?\s*\n?\s*\w+(?:\.|->)(?:append|push|push_back|add|offer|enqueue)\s*\(\s*)\2(\.|->)(?:val|value|data)\b/g,
    (_m, head: string, node: string, arrow: string, side: string) => `${head}${node}${arrow}${side}`,
  );
}

/**
 * A heading the model ran into the middle of a line ("...first question? ## Next steps") shows as raw "##" in
 * the chat (Case Interview Coach, retest Dec 29). It is moved to a line of its own; code blocks are left alone.
 */
export function headingsOnTheirOwnLine(md: string): string {
  return md
    .split(/(```[\s\S]*?```)/g)
    .map((part, i) => (i % 2 ? part : part.replace(/([^\n#])[ \t]+(#{2,6}[ \t]+[A-Z])/g, "$1\n\n$2")))
    .join("");
}
