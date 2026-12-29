// Virasat: the keepsake's first-person voice stays gender-neutral unless the storyteller's own answers show it.
// Dev-site bug report, batch 4 follow-up (Dec 29 2026): with no name and no gender given, the book was written in a
// feminine voice ("yaad karti hoon", "naam kar rahi hoon"). The prompt already asked for neutral forms, so the
// book is checked here too: gendered first-person forms the answers never used send it back once.
// No imports, so the tests run it under Node as well as Deno.

/** Romanized Hindi first-person forms that show gender: "karti hoon", "raha hoon", "main gaya tha". */
const SELF_FORMS = [
  /\b[a-z]*(?:t[aiī]|rah[aiī]|gay[aiī]|chuk[aiī]|sak[aiī])\s+(?:hoon|hun|hu|hoo)\b/gi,
  /\b(?:main|mai)\s+(?:[a-z]+\s+){0,4}?(?:[a-z]*(?:t[ai]|rah[ai]|gay[ai]|chuk[ai]|sak[ai])|chala|chali|aaya|aayi|gaya|gayi)\s+(?:tha|thi)\b/gi,
];

/** The gendered first-person phrases in a text, each once, as written. */
export function genderedSelfForms(text: string): string[] {
  const found = new Set<string>();
  for (const re of SELF_FORMS) for (const m of text.matchAll(re)) found.add(m[0]);
  return [...found];
}

/** What to tell the model when the book uses gendered forms the answers never did; "" when the voice is fine. */
export function voiceProblem(book: string, answers: string): string {
  if (genderedSelfForms(answers).length) return "";
  const forms = genderedSelfForms(book);
  if (!forms.length) return "";
  return `The storyteller never said whether they are a man or a woman, but the keepsake uses gendered first-person forms: ${forms.slice(0, 8).map((f) => `"${f}"`).join(", ")}. Write the whole keepsake again with gender-neutral forms only ("mujhe yaad aata hai", "maine socha", "yeh tumhare naam hai", "mera mann karta hai"), never "karta/karti hoon", "raha/rahi hoon" or "main gaya/gayi tha". Change nothing else.`;
}
