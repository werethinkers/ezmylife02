// Mock Interview Coach: a model answer never tells a story the person didn't (batch 7, Dec 31 2026). Told only to
// use [your example], the summary still wrote a first-person conflict story for someone who gave none. The answers
// with no story in them are found here, named in the prompt, and the model answers checked against them.
// No imports, so the tests run it under Node as well as Deno.

export const MOCK_INTERVIEW_APP = "mock-interview-coach";
type Msg = { role: "user" | "assistant"; content: string };

/** A question that asks for something that happened ("Tell me about a time…"), not for knowledge or an opinion. */
const ASKS_STORY = /\b(?:a time|an? (?:situation|instance|example|occasion|incident)|disagree\w*|conflict|challeng\w*|mistake|fail(?:ed|ure)?|difficult|tough|proud\w*|achievement|when (?:have )?you|kab|udaharan|example dijiye)\b|उदाहरण|जब आप|चुनौती/i;
const PAST = "(?:\\w{2,}ed|led|built|made|ran|took|had|was|were|went|got|found|gave|told|won|wrote|held|met|brought|kept|sat|spoke|chose|began|saw|set)";
/** "I disagreed with…", "my manager wanted…", "maine kiya tha". */
const NARRATIVE = new RegExp(`\\b(?:I|we|my (?:team|manager|lead|colleague|boss))\\b(?:\\s+\\w+){0,2}?\\s+${PAST}\\b|\\b(?:maine|humne)\\b.*\\b(?:kiya|kiye|tha|thi|the|hua)\\b|मैंने|हमने`, "i");
const count = (s: string) => s.split(/\s+/).filter(Boolean).length;

export const hasStory = (answer: string) => count(answer) >= 20 && NARRATIVE.test(answer);

/** The coach's questions that asked for a story and got none. */
export function questionsWithoutStory(history: Msg[]): string[] {
  const out: string[] = [];
  history.forEach((m, i) => {
    const q = history[i - 1];
    if (m.role !== "user" || q?.role !== "assistant" || !ASKS_STORY.test(q.content) || hasStory(m.content)) return;
    const asked = q.content.replace(/\s+/g, " ").match(/[^.!?।]*[?？]/g)?.pop() ?? q.content;
    out.push(asked.trim().slice(0, 200));
  });
  return out;
}

const STAR = "[the situation], [who disagreed] or [who was involved], [what you did], [result]";

export function storyFacts(history: Msg[]): string {
  const none = questionsWithoutStory(history);
  if (!none.length) return "";
  return `\n\nThe person gave no story for these questions:\n${none.map((q) => `- "${q}"`).join("\n")}\nThe model answer to each of them is a STAR template with blanks, never a finished story: Situation: ${STAR.split(", ")[0]}; who: [who disagreed]; Action: [what you did]; Result: [result]. For example: "In [the situation], [who disagreed] wanted something different. I [what you did], and [result]." Around the blanks, say only how to tell it. Do not write a first-person event of your own, even as an example.`;
}

const keywords = (s: string) => new Set((s.toLowerCase().match(/[\p{L}]{4,}/gu) ?? []).filter((w) => !/^(?:about|time|tell|when|with|your|have|that|this|what|where|answer|model|question|describe|example)$/.test(w)));

/** Model answers that tell a story, with no blanks, for a question the person gave no story to. */
export function storyProblems(md: string, history: Msg[]): string[] {
  const none = questionsWithoutStory(history);
  if (!none.length) return [];
  const from = md.search(/^#{1,3}[ \t]+[^\n]*model answers?/im);
  if (from < 0) return [];
  const body = md.slice(from).replace(/^[^\n]*\n/, "");
  const end = body.search(/^##?[ \t]+/m);
  const section = end < 0 ? body : body.slice(0, end);
  const told = history.filter((m, i) => m.role === "assistant" && history[i + 1]?.role === "user" && hasStory(history[i + 1].content)).map((m) => m.content);
  const overlap = (block: Set<string>, q: string) => [...keywords(q)].filter((w) => block.has(w)).length;
  // One block per model answer: each starts at a ### heading, a numbered line or a bold line.
  const blocks = section.split(/\n(?=\s*(?:#{3,6}\s|\d+[.)]\s|\*\*))/).reduce<string[]>((acc, b) => {
    // A bold label inside an answer ("**Model answer:**") belongs to the question above it.
    if (acc.length && /^\s*\*\*\s*(?:model|better|stronger|situation|task|action|result|why|answer|your)/i.test(b)) acc[acc.length - 1] += `\n${b}`;
    else acc.push(b);
    return acc;
  }, []);
  return blocks.flatMap((b) => {
    if (!NARRATIVE.test(b) || (b.match(/\[[^\]\n]{3,}\](?!\()/g) ?? []).length >= 2) return [];
    const k = keywords(b);
    const best = Math.max(...none.map((q) => overlap(k, q)));
    // An answer to a question they did tell a story for is theirs to retell.
    if (told.some((q) => overlap(k, q) > best) || (told.length > 0 && best === 0)) return [];
    const title = b.trim().split("\n")[0].replace(/[#*]/g, "").trim().slice(0, 80);
    return [`the model answer "${title}" tells a story the person never gave: write it as a STAR template with the blanks ${STAR}`];
  });
}
