/*
 * LinkedIn Profile Makeover for a profile without work experience (a student or fresher with projects), and the
 * checks every profile gets on its own text before anything is rewritten:
 *   - profileIssues: typos in their skills and stack lines, tools their headline or About claim that no project, role or
 *     certificate shows, and basics they are missing (no Experience entry, no Featured links, projects without links);
 *   - aboutSimilarity: whether the "rewritten" About is really new (contractions expanded is not a rewrite);
 *   - groundProjects: their projects rewritten in their own facts only, each with its real Tech Stack line;
 *   - noExperienceAdvice: 2–3 lines on how to get experience, from what their profile lacks (advice, never a claim);
 *   - skillUnion: every skill they listed (typos fixed) and every Tech Stack term, never dropped by the rewrite.
 * Deterministic and shared by the browser and the flagship-app server function, like ./finalize.ts.
 */
import { distance } from "fastest-levenshtein";
import { PROTECTED, TERMS, hasSkill, isTechTerm, keywordMatch, lemma, normalise, termFor, termsIn } from "./keywords.ts";
import { experienceMode, isSkillName, matchRoles, parseOriginalProfile, parseProjects, readProjects, stackSkill, type ExperienceMode, type Project, type ProjectRewrite } from "./profile.ts";
import { buildEvidenceText } from "./score.ts";
import { insertSectionBefore, items, removeSection, replaceSection, section } from "./text.ts";

export { readProjects, type ProjectRewrite };

export interface FresherSources {
  profileText: string;
  impactAnswers: string[];
  jobPosts: string[];
  target?: string;
}

const listOf = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

// ─── About: really rewritten? ───

/** Over this, the "new" About is the old one with a few words changed: it is asked for once more, then flagged. */
export const ABOUT_SIMILAR = 0.85;
export const ABOUT_WARNING = "About barely changed";

const CONTRACTIONS: [RegExp, string][] = [
  [/\bcan't\b/g, "cannot"],
  [/\bwon't\b/g, "will not"],
  [/\bshan't\b/g, "shall not"],
  [/\b(\w+)n't\b/g, "$1 not"],
  [/\bi'm\b/g, "i am"],
  [/\b(\w+)'re\b/g, "$1 are"],
  [/\b(\w+)'ve\b/g, "$1 have"],
  [/\b(\w+)'ll\b/g, "$1 will"],
  [/\b(\w+)'d\b/g, "$1 would"],
  [/\b(it|that|there|here|what|who|he|she|this)'s\b/g, "$1 is"],
  [/\blet's\b/g, "let us"],
];

/** A text as compared for sameness: lower case, curly quotes straight, contractions written out, marks off. */
export function comparable(text: string): string {
  let t = text.toLowerCase().replace(/[’‘]/g, "'");
  for (const [re, to] of CONTRACTIONS) t = t.replace(re, to);
  return t
    .replace(/\[add [^\]]*\]/g, " ")
    .replace(/[^a-z0-9+#.\s]/g, " ")
    .replace(/\.(?=\s|$)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * How alike two About sections are, 0–1, after lower-casing and writing contractions out: the higher of the word
 * overlap (Jaccard) and the edit-distance ratio (fastest-levenshtein). "I'm" → "I am" alone scores ~1; the same sentences
 * reordered score high on words; a real rewrite with new proof points scores low on both.
 */
export function aboutSimilarity(a: string, b: string): number {
  const x = comparable(a);
  const y = comparable(b);
  if (!x || !y) return 0;
  const wx = new Set(x.split(" "));
  const wy = new Set(y.split(" "));
  const shared = [...wx].filter((w) => wy.has(w)).length;
  const jaccard = shared / (wx.size + wy.size - shared);
  const edit = 1 - distance(x, y) / Math.max(x.length, y.length);
  return Math.round(Math.max(jaccard, edit) * 1000) / 1000;
}

/** Proof points for an About that has to be written again: each project (name, what it did, its stack), else their
 *  roles' first lines. Their own words only. */
export function aboutProofPoints(src: Pick<FresherSources, "profileText">): string[] {
  const projects = parseProjects(src.profileText);
  if (projects.length) {
    return projects.slice(0, 3).map((p) => {
      const what = (p.bullets[0] ?? "").replace(/[.\s]+$/, "");
      const stack = p.stack.map((s) => fixTypos(s, typoMap(src))).join(", ");
      return `${p.name}${what ? `: ${what}` : ""}${stack ? ` (Tech Stack: ${stack})` : ""}`;
    });
  }
  const roles = parseOriginalProfile(src.profileText)?.roles ?? [];
  return roles.slice(0, 3).map((r) => {
    const first = r.text.split("\n").map((l) => l.replace(/^\s*[-*•]\s+/, "").trim()).find((l, i) => i > 0 && l.split(/\s+/).length >= 4) ?? "";
    return `${r.heading}${first ? `: ${first.replace(/[.\s]+$/, "")}` : ""}`;
  });
}

export const ABOUT_RETRY_SYSTEM = "You rewrite the About section of a LinkedIn profile. You use only the facts you are given and never add a tool, number, employer or result.";

/** The one extra request when the About came back almost unchanged. */
export function aboutRetryMessages(src: FresherSources, about: string, original: string): { role: "system" | "user"; content: string }[] {
  const proof = aboutProofPoints(src);
  const none = experienceMode(src.profileText) === "none";
  return [
    { role: "system", content: ABOUT_RETRY_SYSTEM },
    {
      role: "user",
      content: [
        `Your About is almost identical to the original; rewrite it with these proof points:\n${proof.map((p) => `- ${p}`).join("\n") || "- (their profile lists none: use what the original About says)"}`,
        src.target?.trim() ? `Target role: ${src.target.trim()}` : "",
        `Their original About:\n${original}`,
        `The About you wrote:\n${about}`,
        [
          "Write it again in first person, in this order:",
          `1. Who they are and the role they are aiming for${src.target?.trim() ? " (the target role above)" : ""}.`,
          "2. Two or three of the proof points above, each with the real tool names from its Tech Stack line.",
          "3. Their strengths and stack, only as the profile states them.",
          "4. A clear call to action (what they are open to and how to reach them).",
          none ? "Length: 600 to 1,200 characters." : "Length: at most 2,600 characters.",
          "Never only expand contractions or swap a few words: the opening and the structure must be new. Never add a tool, number, employer, title or result that is not in the proof points or the original About. Reply with the About text only, no heading.",
        ].join("\n"),
      ]
        .filter(Boolean)
        .join("\n\n"),
    },
  ];
}

/** The About text out of a retry reply (a heading or a "## About section" wrapper taken off). */
export function aboutFromReply(reply: string): string {
  const t = reply.replace(/\r\n?/g, "\n");
  const inSection = section(t, "About section").trim();
  const body = inSection || t;
  return body
    .split("\n")
    .filter((l) => !/^\s*#{1,6}\s/.test(l))
    .join("\n")
    .replace(/^\s*["“]|["”]\s*$/g, "")
    .trim();
}

// ─── Profile issues ───

export interface ProfileIssue {
  type: "typo" | "claim-without-proof" | "missing-basics";
  /** What is wrong, in a few words: "Genrative AI Agent (Skills)". */
  text: string;
  /** What to do on LinkedIn. */
  fix: string;
  /** Typos: as written, and the corrected form. */
  from?: string;
  to?: string;
}

/** Real names that look like typos of other words and must never be "corrected". */
const ALLOW = ["FastAPI", "LangGraph", "LangChain", "Supabase", "Zod", "FAISS", "PyPDF", "CrewAI", "Streamlit", "Tavily", "HuggingFace", "DuckDuckGo", "Next.js", "Node.js", "PostgreSQL", "TypeScript", "JavaScript"];
/** Real names one or two letters away from a word the vocabulary knows ("Unity" / "unit", "Preact" / "React"): never a typo. */
const REAL_WORDS = new Set((
  "analytic baking openapi postgres unity preact pytest scipy sympy numba julia keras celery scrapy angularjs vuex nuxt " +
  "gatsby remix astro deno drupal joomla magento shopify prisma kysely sequelize mongoose mariadb sqlite firestore " +
  "cockroachdb neo4j weaviate milvus qdrant chroma chromadb langfuse langsmith langflow llama gemini mistral claude " +
  "cohere ollama gradio pydantic poetry conda jupyter kaggle kubeflow mlflow dagster prefect airbyte fivetran splunk " +
  "kibana logstash grafana consul nomad packer pulumi vagrant ansible podman rancher istio traefik caddy apache tomcat " +
  "jboss gradle maven groovy clojure erlang fortran cobol solidity matlab simulink labview arduino canva notion sketch " +
  "invision framer webflow wordpress blender maya houdini unreal godot cocos phaser three.js swiftui jetpack xcode ionic " +
  "cordova capacitor electron tauri vercel netlify heroku render railway cloudflare fastly akamai twilio stripe razorpay " +
  "paytm segment mixpanel amplitude hotjar marketo pardot zoho odoo netsuite workday docusign trello asana monday slack " +
  "teams miro lucid visio opencv spacy gensim xgboost lightgbm catboost seaborn matplotlib plotly bokeh dash quarkus " +
  "micronaut hibernate junit mockito testng appium cucumber gherkin karate locust gatling jmeter sonarqube nexus " +
  "artifactory zookeeper flink storm samza druid presto trino athena glue lambda redshift aurora cobalt sprinklr buffer"
).split(" "));

/** Whether a word is written right in its own way, however close it sits to a known one: a real name; a variant the
 *  taxonomy lists ("Postgres", "NextJS"); or a known name with "JS" on it ("AngularJS", "ExpressJS"). The American or British
 *  spelling of a known word is handled in nearest(). */
function spelledRight(w: string, base: Map<string, string>): boolean {
  // Read as written: a plural ("TypeScripts") is not the taxonomy's own spelling of the tool.
  if (REAL_WORDS.has(w) || (lemma(w) === w && termFor(w))) return true;
  const js = w.match(/^(.{3,}?)\.?js$/)?.[1];
  return !!js && (base.has(js) || base.has(`${js}.js`) || !!termFor(js));
}
const oneL = (w: string) => w.replace(/ll(?=(?:ing|ed|er|ers|or|ors)$)/, "l");

/** Every word of every known name, lower case → as written. `base`: the taxonomy, the allow-list and the job posts'
 *  keywords; `stack`: the words of their own Tech Stack lines, known only once they are not a typo of a base word
 *  themselves ("TypeScripts" never vouches for itself). */
function vocabulary(src: Pick<FresherSources, "profileText" | "jobPosts">, projects: Project[]): { base: Map<string, string>; stack: Map<string, string> } {
  const add = (to: Map<string, string>) => (name: string) => {
    for (const w of name.split(/[\s/,()]+/)) {
      const k = w.toLowerCase().replace(/[^a-z0-9.+#-]/g, "");
      if (k.length >= 2 && !to.has(k)) to.set(k, w.replace(/[^A-Za-z0-9.+#-]/g, ""));
    }
  };
  const base = new Map<string, string>();
  for (const t of TERMS) add(base)(t.name);
  for (const n of ALLOW) add(base)(n);
  const m = keywordMatch(src.jobPosts, "");
  for (const k of [...(m?.matched ?? []), ...(m?.missing ?? [])]) add(base)(k.name);
  const stack = new Map<string, string>();
  for (const p of projects) for (const s of p.stack) add(stack)(stackSkill(s));
  for (const k of [...stack.keys()]) if (base.has(k) || nearest(k, base)) stack.delete(k);
  return { base, stack };
}

/** A tool's proper name ("TypeScript", "Node.js", "AWS"): a plural of it is a typo, not a plural. */
const properName = (display: string) => /[a-z][A-Z]|\.[a-z]|^[A-Z]{2,}$/.test(display) || PROTECTED.has(display.toLowerCase());

/** The known word a written word is a typo of, if any: within 1 edit (2 for words of 8+ letters), same first letter,
 *  not a real word itself, and not just a plural of an ordinary word ("Databases"). Base words first, then their stack's. */
function typoOf(word: string, vocab: { base: Map<string, string>; stack: Map<string, string> }): string | undefined {
  const w = word.toLowerCase();
  if (vocab.base.has(w) || ALLOW.some((a) => a.toLowerCase() === w) || spelledRight(w, vocab.base)) return undefined;
  const fromBase = nearest(w, vocab.base);
  if (fromBase || vocab.stack.has(w)) return fromBase;
  return nearest(w, vocab.stack);
}

function nearest(word: string, vocab: Map<string, string>): string | undefined {
  const w = word.toLowerCase();
  if (w.length < 5 || !/^[a-z]/.test(w) || vocab.has(w)) return undefined;
  const max = w.length >= 8 ? 2 : 1;
  let best: { k: string; d: number } | undefined;
  for (const k of vocab.keys()) {
    if (k[0] !== w[0] || Math.abs(k.length - w.length) > max) continue;
    const d = distance(w, k);
    if (d < 1 || d > max || (best && best.d <= d)) continue;
    const display = vocab.get(k)!;
    // Next to an ordinary word ("unit", "modelling", "lending"), only a letter missing or added inside the word is a typo:
    // a plural, the other spelling ("Modeling"), another ending ("Unity") or another letter ("Leading") is a word of its own.
    if (!properName(display) && (lemma(w) === lemma(k) || oneL(w) === oneL(k) || w.startsWith(k) || k.startsWith(w) || d !== Math.abs(k.length - w.length))) continue;
    best = { k, d };
  }
  return best ? vocab.get(best.k) : undefined;
}

/** "Genrative AI Agent" → "Generative AI Agent"; unchanged when nothing in it is a typo. */
export function fixTypos(entry: string, fixes: Map<string, string>): string {
  return entry.replace(/[A-Za-z][A-Za-z.+#-]*/g, (w) => fixes.get(w.toLowerCase()) ?? w);
}

/** Every misspelt word in their skills and stack lines → its correction ("genrative" → "Generative"). */
export function typoMap(src: Pick<FresherSources, "profileText"> & { jobPosts?: string[] }): Map<string, string> {
  const projects = parseProjects(src.profileText);
  const vocab = vocabulary({ profileText: src.profileText, jobPosts: src.jobPosts ?? [] }, projects);
  const out = new Map<string, string>();
  const entries = [...(parseOriginalProfile(src.profileText)?.skills ?? []), ...projects.flatMap((p) => p.stack)];
  for (const e of entries) {
    for (const w of e.match(/[A-Za-z][A-Za-z.+#-]*/g) ?? []) {
      const fix = typoOf(w.replace(/[.]+$/, ""), vocab);
      if (fix) out.set(w.toLowerCase(), fix);
    }
  }
  return out;
}

/** Tools that prove another: a React or Next.js app is HTML, CSS and JavaScript; TypeScript is JavaScript. */
const IMPLIED_BY: Record<string, string[]> = {
  html: ["React", "Next.js", "Vue", "Angular", "Svelte", "Tailwind", "CSS", "JavaScript", "TypeScript"],
  css: ["Tailwind", "React", "Next.js", "Vue", "Angular", "Svelte"],
  javascript: ["TypeScript", "React", "Next.js", "Node.js", "Vue", "Angular", "Svelte", "Express", "jQuery"],
  python: ["Django", "Flask", "FastAPI", "Pandas", "NumPy", "Streamlit", "LangChain", "LangGraph", "PyTorch", "TensorFlow", "scikit-learn", "PySpark"],
  react: ["Next.js", "React Native"],
  "node.js": ["Express", "Next.js"],
  sql: ["PostgreSQL", "MySQL", "SQL Server", "BigQuery", "Snowflake", "Supabase"],
  "generative ai": ["LangChain", "LangGraph", "CrewAI", "OpenAI API", "RAG", "LlamaIndex"],
  nlp: ["LangChain", "RAG", "Hugging Face"],
  ai: ["Generative AI", "Machine learning", "LangChain", "OpenAI API", "RAG"],
};
/** Soft skills and broad areas a headline may name: not tools a project has to show. */
const NOT_A_TOOL = /^(?:communication|problem solving|leadership|mentoring|stakeholder management|cross-functional collaboration|project management|program management|negotiation|operations|onboarding|retention|budgeting|forecasting|recruitment|ux|ui|ai)$/i;

/** Named business tools outside the tech list that a headline or About can claim. */
const BUSINESS_TOOLS = new Set(["JIRA", "Confluence", "Figma", "Tally", "SAP", "Salesforce", "HubSpot", "Google Analytics"]);

/** A tool or technology by name (never a soft skill, a domain or a business word): something a line can falsely claim. */
export const isNamedTool = (name: string): boolean => !NOT_A_TOOL.test(name) && (isTechTerm(name) || BUSINESS_TOOLS.has(name));
/** Whether a text shows a tool, by name or by another that proves it (React → JavaScript). */
export const toolProvenBy = (text: string, name: string): boolean => hasSkill(text, name) || (IMPLIED_BY[normalise(name).trim()] ?? []).some((x) => hasSkill(text, x));

/** The issues to fix on LinkedIn itself, worked out from their own text (see the file comment). */
export function profileIssues(src: Pick<FresherSources, "profileText"> & { jobPosts?: string[] }): ProfileIssue[] {
  const text = src.profileText ?? "";
  if (!text.trim()) return [];
  const p = parseOriginalProfile(text);
  const projects = parseProjects(text);
  const out: ProfileIssue[] = [];

  // (a) Typos in their skills and stack lines.
  const fixes = typoMap(src);
  const seen = new Set<string>();
  const where = [...(p?.skills ?? []).map((e) => ({ e, at: "Skills" })), ...projects.flatMap((pr) => pr.stack.map((e) => ({ e, at: `${pr.name} Tech Stack` })))];
  for (const { e, at } of where) {
    const to = fixTypos(e, fixes);
    if (to === e || seen.has(`${e}|${at}`)) continue;
    seen.add(`${e}|${at}`);
    out.push({ type: "typo", text: `"${e}" (${at})`, fix: `Correct the spelling on LinkedIn: "${e}" → "${to}".`, from: e, to });
  }

  // (b) Tools the headline or About name that no project, role or certificate shows.
  const roles = p?.roles ?? [];
  if (projects.length || roles.length) {
    // The certificates: the lines under their heading, up to a blank line or the next heading.
    const certs = (text.split(/^\s*(?:licen[cs]es\s*(?:&|and)\s*certifications|certifications?)\s*:?\s*$/im)[1] ?? "").replace(/^\s*\n/, "").split(/\n\s*\n/)[0];
    const proof = fixTypos([...projects.map((x) => x.text), ...roles.map((r) => `${r.heading}\n${r.text}`), certs].join("\n"), fixes);
    const claimed = new Map<string, string>();
    for (const n of termsIn(p?.headline ?? "")) claimed.set(n, "headline");
    for (const n of termsIn(p?.about ?? "")) if (!claimed.has(n)) claimed.set(n, "About");
    const shows = projects.length && roles.length ? "no project or role shows it" : projects.length ? "no project shows it" : "no role shows it";
    for (const [name, at] of claimed) {
      // Tools only: a domain or business word ("Payments", "B2B") is what they work in, not a claim a stack line proves.
      if (!isNamedTool(name) || toolProvenBy(proof, name)) continue;
      const fix = projects.length ? "Add a project or stack line that uses it, or remove it." : "Name it in the role where you used it, or remove it.";
      out.push({ type: "claim-without-proof", text: `${name} is in your ${at} but ${shows}.`, fix });
    }
  }

  // (c) Basics a profile like this needs.
  if (experienceMode(text) === "none") out.push({ type: "missing-basics", text: "No Experience entries.", fix: "Add any internship, freelance or contract work under Experience, even a short one." });
  if (projects.length && !/^\s*featured\s*:?\s*$/im.test(text)) out.push({ type: "missing-basics", text: "No Featured links.", fix: "Pin your best project to Featured with its live demo or GitHub link." });
  if (projects.length && !/https?:\/\/|github\.com|\bwww\./i.test(text)) out.push({ type: "missing-basics", text: "Your projects have no links.", fix: "Add the GitHub or live link to each project (Projects → Edit → Add media)." });
  return out;
}

/** The "## Fix on LinkedIn" section: one line per issue. */
export const renderIssues = (issues: ProfileIssue[]) => issues.map((i) => `- ${i.text}${/[.!?]$/.test(i.text) ? " " : ": "}${i.fix}`).join("\n");

/** The issues back out of a finished report's "## Fix on LinkedIn" section, for the result page. */
export function readIssues(md: string): string[] {
  return items(section(md.replace(/\r\n?/g, "\n"), "Fix on LinkedIn"));
}

// ─── Projects ───

const GAP = /\[add [^\]\n]*\]/i;
/** A metric a project can honestly have: users, documents, queries, latency, accuracy and the like. */
const METRIC = /\b(?:users?|documents?|queries|requests|latency|accuracy|answers?|links|bookmarks|reports?|searches|records|sources|pages|customers|people|downloads|uploads|messages|sessions|stars|visitors)\b/i;
/** First words that start a bullet with what they did ("Built", "Designed", "Set up"). */
const IRREGULAR = /^(?:built|wrote|led|ran|made|set|won|grew|took|drew|shipped|kept|began|chose|found|got|gave|put|read|sent|spent|taught|thought|understood|rewrote|rebuilt|undertook)\b/i;
export const leadsWithVerb = (b: string) => /^[A-Z]?[a-z]+ed\b/i.test(b.trim()) || IRREGULAR.test(b.trim());

/** What only carries a gap: the preposition before it ("for", "serving") and the unit after it ("users", "%"), when the
 *  phrase ends there. "for [add number] users" goes whole; in "from [add number] uploaded PDFs" only the gap does. */
const GAP_LEAD = "(?:by|to|for|of|with|across|from|at|in|on|over|reaching|serving|handling|cutting|saving|improving|reducing|increasing|growing|up to|about|around|nearly|almost)";
const GAP_UNIT = "(?:users|documents|queries|requests|links|bookmarks|people|customers|reports|ms|seconds|minutes|hours|percent|times)";
const GAP_END = "(?=\\s*(?:$|[,.;:)]|(?:and|or|but|in|on|at|while|when|with|by|to|for|from|across|over|within|after|before|during|per|using|via|through|so|that|which)\\b))";
const GAP_PHRASE = new RegExp(`(?:[,;]\\s*(?:${GAP_LEAD}\\s+)?|\\s*\\b${GAP_LEAD}\\s+)\\[add [^\\]\\n]*\\](?:\\s*%(?:\\s+of\\s+[^,.;:()]+?${GAP_END})?|\\+?(?:\\s+${GAP_UNIT}\\b)?${GAP_END})`, "gi");

/** A bullet without its "[add …]" gaps and the words that only carry them (" for [add number] users"). */
export function withoutGaps(b: string): string {
  return b
    .replace(/\s*\(\s*\[add [^\]\n]*\]\s*\)/gi, "")
    .replace(GAP_PHRASE, "")
    // A gap in front of words that stay ("from [add number] uploaded PDFs", "Created [add number] embeddings"): only the gap goes.
    .replace(/\s*\[add [^\]\n]*\](?:\s*%|\+)?/gi, "")
    .replace(/\s+([,.;])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .replace(/[,;\s]+$/, "")
    .trim();
}

/**
 * The Projects rewrites as the report ships them: one ### per project in their profile, in their order. Each keeps only
 * bullets that lead with a verb and pass `grounded` against that project's own text (no tool, number or result it does
 * not give); a project the model left out or got wrong falls back to its own verb-led sentences. At most one "[add …]"
 * gap per project, only on a bullet with a metric a project can have (users, documents, latency…) and no real number.
 * Each ends with its real Tech Stack line, typos fixed. No projects in the profile: no section.
 */
export function groundProjects(md: string, src: FresherSources, grounded: (bullet: string, facts: string) => boolean): { md: string; projects: ProjectRewrite[] } {
  const projects = parseProjects(src.profileText);
  if (!projects.length) return { md: /^##\s+\**Projects rewrites/im.test(md) ? removeSection(md, "Projects rewrites") : md, projects: [] };
  const fixes = typoMap(src);
  const written = readProjects(md);
  const pairs = matchRoles(
    projects.map((p) => ({ heading: p.name, text: p.text })),
    written.map((w) => ({ heading: w.name, text: w.bullets.join("\n") })),
  );
  const answers = src.impactAnswers.filter((a) => a?.trim()).join("\n");
  const out: ProjectRewrite[] = projects.map((p, i) => {
    const w = pairs[i] >= 0 ? written[pairs[i]] : undefined;
    const facts = [p.text, answers].filter(Boolean).join("\n");
    let bullets = (w?.bullets ?? []).filter((b) => leadsWithVerb(b) && grounded(b, facts));
    if (!bullets.length) bullets = p.bullets.filter(leadsWithVerb);
    if (!bullets.length) bullets = p.bullets.slice(0, 3);
    let gapUsed = false;
    bullets = bullets.map((b) => {
      if (!GAP.test(b)) return b;
      const keep = !gapUsed && METRIC.test(b) && !/(?<![A-Za-z])\d/.test(b.replace(/\[add [^\]\n]*\]/gi, ""));
      if (!keep) return withoutGaps(b);
      gapUsed = true;
      // The first gap stays; any other in the same bullet goes, with the words that only carry it.
      const m = b.match(GAP)!;
      const end = (m.index ?? 0) + m[0].length;
      const rest = b.slice(end);
      return `${b.slice(0, end)}${GAP.test(rest) ? withoutGaps(`\u0001${rest}`).replace("\u0001", "") : rest}`.replace(/\s{2,}/g, " ").trim();
    });
    return { name: p.name, dates: p.dates, bullets: bullets.filter(Boolean), stack: p.stack.map((s) => fixTypos(s, fixes)) };
  });
  const body = out
    .map((p) => [`### ${p.name}${p.dates ? ` (${p.dates})` : ""}`, ...p.bullets.map((b) => `- ${b}`), ...(p.stack.length ? [`Tech Stack: ${p.stack.join(", ")}`] : [])].join("\n"))
    .join("\n\n");
  const next = /^##\s+\**Projects rewrites/im.test(md)
    ? replaceSection(md, "Projects rewrites", body)
    : insertSectionBefore(md, ["Skills", "Featured section ideas", "First 10 posts", "Quick Visual Checks", "Next steps"], "Projects rewrites", body);
  return { md: next, projects: out };
}

/** For the prompt: their projects, and in "none" mode that there is no work experience to rewrite. Empty without projects. */
export function projectFacts(src: Pick<FresherSources, "profileText">): string {
  const projects = parseProjects(src.profileText);
  const none = experienceMode(src.profileText) === "none";
  const mode = none
    ? "Experience mode: none. The profile has no job, internship, freelance or contract work: leave out ## Experience rewrites, and never turn Education, a degree, a college or a project into a job."
    : "";
  if (!projects.length) return mode;
  const fixes = typoMap(src);
  return [
    mode,
    `Their projects (rewrite each one under ## Projects rewrites, in this order, from its own lines only):`,
    ...projects.map((p, i) => `${i + 1}. ${p.name}${p.dates ? ` (${p.dates})` : ""}${p.stack.length ? ` — Tech Stack: ${p.stack.map((s) => fixTypos(s, fixes)).join(", ")}` : ""}`),
  ]
    .filter(Boolean)
    .join("\n");
}

// ─── No work experience: how to get some ───

/**
 * 2–3 short lines on how to get experience, from what their profile lacks: an internship, freelance or contract role
 * first; a project that backs a tool their headline claims (FastAPI) or uses the job posts' tools they lack (Docker,
 * AWS); then open source in a tool they already use. Advice only: never a claim about them.
 */
export function noExperienceAdvice(src: FresherSources, issues: ProfileIssue[] = profileIssues(src)): string[] {
  const lines = ["Add an internship, freelance or contract role under Experience as soon as you have one; even a short one counts."];
  const claims = issues.filter((i) => i.type === "claim-without-proof").map((i) => i.text.split(" is in your ")[0]);
  const evidence = buildEvidenceText({ profileText: src.profileText, facts: src.impactAnswers.filter((a) => a?.trim()).join("\n"), target: src.target });
  const missing = (keywordMatch(src.jobPosts, evidence)?.missing ?? []).map((k) => k.name).filter((n) => DEPLOY.test(n));
  if (claims.length) lines.push(`Build one small project that uses ${listOf(claims.slice(0, 2))} and add it under Projects, so the ${claims.length === 1 ? "claim" : "claims"} in your profile ${claims.length === 1 ? "has" : "have"} proof.`);
  if (missing.length) lines.push(`Deploy one of your projects using ${listOf(missing.slice(0, 3))} (the job posts ask for ${missing.length === 1 ? "it" : "them"}) and put the live link in Featured.`);
  const stack = parseProjects(src.profileText).flatMap((p) => p.stack.map(stackSkill));
  const known = stack.find((s) => termFor(s) && !/^(?:git|python|html|css|javascript|typescript|react)$/i.test(s));
  if (lines.length < 3) lines.push(`Contribute a fix to an open-source project you already use${known ? ` (such as ${known})` : ""} and link the pull request in Featured.`);
  return lines.slice(0, 3);
}

/** Tools a deployed project shows: where it runs, how it ships, what it stores in. */
const DEPLOY = /^(?:docker|kubernetes|aws|gcp|azure|ci\/cd|github actions|gitlab ci|jenkins|terraform|postgresql|mysql|mongodb|redis|nginx|linux|firebase|supabase|vercel)$/i;

/** The "## Build experience" section's lines back out of a finished report. */
export const readAdvice = (md: string): string[] => items(section(md.replace(/\r\n?/g, "\n"), "Build experience"));

// ─── Skills: never fewer than they had ───

/** The most skills LinkedIn shows in the Skills list worth filling. */
export const MAX_SKILLS = 50;

/**
 * Their skills after the makeover: the verified ones, then every skill they already list (typos fixed), every term of
 * every Tech Stack line ("React 19" → React) and every tech term their own About names, repeats merged (by the
 * taxonomy, or by the words) and nothing from `notEvidenced` (the "Learn, or add only if true" list). An original skill
 * is never dropped unless it is a repeat or a typo that its corrected form replaces.
 */
export function skillUnion(verified: string[], src: Pick<FresherSources, "profileText"> & { jobPosts?: string[] }, notEvidenced: string[] = []): string[] {
  const fixes = typoMap(src);
  const p = parseOriginalProfile(src.profileText);
  // Only real skill names (never a sentence that sat in the skills line), and from the About only its tech terms
  // (languages, frameworks, tools, data, AI): a domain or business word there is not a skill they list.
  const own = (p?.skills ?? []).filter(isSkillName).map((s) => fixTypos(s, fixes));
  const stack = parseProjects(src.profileText).flatMap((x) => x.stack.map((s) => fixTypos(stackSkill(s), fixes))).filter(isSkillName);
  const about = termsIn(p?.about ?? "").filter(isTechTerm);
  // "React 19" beside "React" is one skill: a known tool is listed without its version. "Office 365" stays as written.
  const unversioned = (s: string) => (stackSkill(s) !== s && termFor(stackSkill(s)) ? stackSkill(s) : s);
  const key = (s: string) => {
    const t = termFor(s);
    return t ? `t:${t.name}` : normalise(s).replace(/\s+/g, "");
  };
  const blocked = new Set(notEvidenced.map((x) => key(unversioned(x))));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of [...verified.map((s) => fixTypos(s, fixes)), ...own, ...stack, ...about]) {
    const s = unversioned(raw.trim());
    const k = key(s);
    if (!s || !k || seen.has(k) || blocked.has(k)) continue;
    seen.add(k);
    out.push(s);
  }
  return out;
}

/** The report's projects / advice / issues / mode as the result page reads them from a finished report. */
export function reportExtras(md: string, profileText?: string): { experienceMode?: ExperienceMode; projects: ProjectRewrite[]; noExperienceAdvice: string[]; profileIssues: string[] } {
  return {
    experienceMode: profileText?.trim() ? experienceMode(profileText) : undefined,
    projects: readProjects(md),
    noExperienceAdvice: readAdvice(md),
    profileIssues: readIssues(md),
  };
}
