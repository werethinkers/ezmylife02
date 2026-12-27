// Is the customer's business name spelled exactly as they typed it? Dev-site bug report, Dec 27 2026 (batch 4):
// a Campaign Manager flyer for "Kesar" was headed "KERSAR". A result that leaves the name out or misspells it
// is sent back once. No imports, so the tests run it under Node as well as Deno.

/** Letters added, dropped, changed or swapped to get from a to b; stops counting after 2. */
function distance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 3;
  let prev2: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(row[j - 1] + 1, prev[j] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], prev2[j - 2] + 1);
    }
    prev2 = prev;
    prev = row;
  }
  return prev[b.length];
}

const plain = (s: string) => s.toLowerCase().replace(/[*_`#]/g, "").replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim();
const words = (s: string) => s.match(/[\p{L}\p{N}]+/gu) ?? [];
/** "Sweet" for "Sweets" is an ordinary word, not a misspelt name. */
const wordForm = (a: string, b: string) => a === `${b}s` || b === `${a}s` || a === `${b}es` || b === `${a}es`;

/** How the text gets the name wrong, as an instruction for one rewrite; [] when it is right or no name was given. */
export function nameProblems(text: string, name: unknown): string[] {
  const n = typeof name === "string" ? name.trim() : "";
  if (n.length < 2) return [];
  const problems: string[] = [];
  if (!plain(text).includes(plain(n))) problems.push(`the business name "${n}" never appears exactly as given`);
  const right = words(n).map((w) => w.toLowerCase());
  // Only the name's first word is compared: the later ones ("Sweets", "Traders") are ordinary words.
  const first = right[0];
  if (first && first.length >= 5) {
    const wrong = new Set(
      words(text).filter((w) => {
        const l = w.toLowerCase();
        return /^\p{Lu}/u.test(w) && l[0] === first[0] && !right.includes(l) && !wordForm(l, first) && distance(l, first) === 1;
      }),
    );
    if (wrong.size) problems.push(`"${[...wrong].slice(0, 3).join('", "')}" is a misspelling of "${words(n)[0]}"`);
  }
  return problems;
}
