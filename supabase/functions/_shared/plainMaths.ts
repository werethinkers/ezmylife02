// LaTeX in a result shown as plain maths. Nothing on the site draws LaTeX, so "$\text{Future cost} = 18 \times
// 1.08^{12}$" reached the customer as raw code (Case Interview Coach, Child Education Fund Planner; dev-site
// bug report, Dec 27 2026, batch 4). Used by the server on every flagship result and coach reply, and by the
// shared Markdown renderer for results saved earlier. Dollar amounts ("$5 and $10") and code are left alone.
// No imports, so the site, the tests (Node) and the functions (Deno) can all use it.

const SYMBOL: Record<string, string> = {
  times: "×", div: "÷", cdot: "·", ast: "×", pm: "±", mp: "∓",
  le: "≤", leq: "≤", ge: "≥", geq: "≥", lt: "<", gt: ">", ne: "≠", neq: "≠", approx: "≈", sim: "~", equiv: "≡",
  to: "→", rightarrow: "→", Rightarrow: "⇒", implies: "⇒", leftarrow: "←", therefore: "∴",
  infty: "∞", sum: "Σ", prod: "Π", Delta: "Δ", delta: "δ", alpha: "α", beta: "β", theta: "θ", lambda: "λ", mu: "μ", pi: "π", sigma: "σ", epsilon: "ε", Theta: "Θ", Omega: "Ω",
  ldots: "…", cdots: "…", dots: "…", lfloor: "⌊", rfloor: "⌋", lceil: "⌈", rceil: "⌉", in: "∈", cup: "∪", cap: "∩",
  log: "log", ln: "ln", max: "max", min: "min", exp: "exp", quad: " ", qquad: " ",
};
/** Commands that are only ever LaTeX, so they are converted even outside $…$. Short ones that could be part of a
 *  Windows path or an escape ("\to", "\in", "\ne") are converted only inside maths. */
const ANYWHERE = /\\(times|div|cdot|leq|geq|neq|approx|infty|rightarrow|Rightarrow|implies|therefore|ldots|cdots|quad|qquad)(?![a-zA-Z])/g;

const WRAPPER = /\\(?:text|textbf|textit|textrm|mathrm|mathbf|mathit|mathsf|operatorname|boxed|mbox)\s*\{([^{}]*)\}/g;
const FRACTION = /\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g;

/** Brackets round part of a fraction or a power unless it is one number or word. */
const group = (s: string) => {
  const t = s.trim();
  return /^[\p{L}\p{N}₹.,%]+$/u.test(t) || /^\([^()]*\)$/.test(t) ? t : `(${t})`;
};

/** \text{…}, \frac{…}{…} and \sqrt{…}, innermost first. */
function unwrap(s: string): string {
  for (let i = 0; i < 6; i++) {
    const next = s
      .replace(WRAPPER, "$1")
      .replace(/\\sqrt\s*\{([^{}]*)\}/g, (_, a) => `√${group(a)}`)
      .replace(FRACTION, (_, a, b) => `${group(a)} ÷ ${group(b)}`);
    if (next === s) return s;
    s = next;
  }
  return s;
}

/** The inside of one piece of maths. */
function plain(tex: string): string {
  return unwrap(tex.replace(/[\^_]\{([^{}]*)\}/g, (m, a) => (/\\/.test(a) ? m : `${m[0]}${group(a)}`)))
    .replace(/\\(?:left|right|big|Big|bigg|displaystyle|limits)(?![a-zA-Z])\s*/g, "")
    .replace(/\\([a-zA-Z]+)/g, (_, c) => SYMBOL[c] ?? c)
    .replace(/[\^_]\{([^{}]*)\}/g, (m, a) => `${m[0]}${group(a)}`)
    .replace(/\\\\/g, " ")
    .replace(/\\([%$₹#&_{}])/g, "$1")
    .replace(/\\[,;:! ]/g, " ")
    .replace(/[{}]/g, "")
    .replace(/\s*\*\s*/g, " × ")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

/** Is the text between two $ signs maths, or two dollar amounts with words between them? */
function isMaths(inner: string): boolean {
  if (/\\[a-zA-Z]+|\\[%₹]|[\^_]\{/.test(inner)) return true;
  if (/^\s|\s$/.test(inner) || inner.length > 80) return false;
  if (/^[A-Za-z]$/.test(inner)) return true;
  // "O(n)", "x = 5", "2 + 3 = 5", "n^2"; not "5 to $10" or "US and AU".
  return /^[A-Za-z(]/.test(inner) ? /[=^()+×<>]/.test(inner) : /=/.test(inner);
}

const CODE = /(```[\s\S]*?(?:```|$)|`[^`\n]*`)/g;

export function plainMaths(md: string): string {
  if (!md || !/\\[a-zA-Z([]|\$/.test(md)) return md;
  return md
    .split(CODE)
    .map((part, i) =>
      i % 2
        ? part
        : unwrap(
            part
              .replace(/\$\$([\s\S]{1,1500}?)\$\$/g, (_, a) => plain(a.replace(/\n/g, " ")))
              .replace(/\\\[([\s\S]{1,1500}?)\\\]/g, (_, a) => plain(a.replace(/\n/g, " ")))
              .replace(/\\\(([^\n]{1,400}?)\\\)/g, (_, a) => plain(a))
              // A closing $ is never followed by a digit ("$5-$10"), as in other Markdown tools.
              .replace(/(?<![\\$\w])\$(?!\$)((?:\\\$|[^$\n]){1,400}?)(?<!\\)\$(?![\d$])/g, (m, a) => (isMaths(a) ? plain(a) : m)),
          ).replace(ANYWHERE, (_, c) => SYMBOL[c]),
    )
    .join("");
}
