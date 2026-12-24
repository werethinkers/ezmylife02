/*
 * Job Post Keyword Match for LinkedIn Profile Makeover: which skills and terms 1–3 target job posts ask
 * for, which of them the profile already shows, and which are missing (ranked by how many posts ask).
 * Deterministic and local (no AI, no credits).
 *
 * Keywords come from (1) a curated list of skills, each with only the variants that mean exactly the
 * same thing (MySQL, PostgreSQL and SQL are three different keywords); (2) the skill lists a post spells
 * out ("Requirements: Go, MySQL, gRPC, Rust, Jenkins"), so a skill the list doesn't know is never
 * dropped; (3) acronyms and mixed-case tech names (NPCI, gRPC, LiveView); (4) phrases two or more posts
 * share. Matching is by whole words only, so "MySQL" never matches "SQL". Short names that are also
 * English or single letters (Go, C, R) count only when written as a name in a list or as "Golang".
 * A keyword counts as "in the profile" only when the profile's own words contain it; a rewritten draft is also checked
 * against evidence (`alsoIn`), which may show it in other words (see EVIDENCE).
 */

import { tidyPost } from "./jobpost.ts";
import { cleanPaste } from "./text.ts";

export interface Keyword {
  /** Normalised form, used as the id. */
  id: string;
  /** How it is shown, e.g. "A/B testing". */
  name: string;
  /** How many of the job posts mention it. */
  posts: number;
  inProfile: boolean;
}

export interface KeywordMatch {
  /** Job posts that had text. */
  posts: number;
  /** 0–100, each keyword weighted by how many posts mention it; never 100 while anything is missing.
   *  Null when the posts gave fewer than 2 recognisable keywords (see tooFew). */
  percent: number | null;
  /** Fewer than 2 keywords found: say "add more detail to the job post" rather than show a number. */
  tooFew: boolean;
  matched: Keyword[];
  /** Not in the profile text at all. */
  missing: Keyword[];
  /** In the profile text, but not counted: with `alsoIn`, a keyword the rewrite uses that the person's own words don't
   *  have (e.g. a domain taken from their target role), or one of the draft's own suggested skills. Never "missing" (it
   *  is in the draft) and never matched (nothing they wrote backs it). Empty without `alsoIn` / `exclude`. */
  unverified: Keyword[];
  /** With `alsoIn`: keywords the evidence backs that the text doesn't count yet (not in it, or only as a suggested
   *  skill). Empty: the text already uses every job keyword it can honestly claim, and what is left needs skills the
   *  person would have to confirm. Undefined without `alsoIn`. */
  addable?: Keyword[];
  /** Requirements a post lists that can't be read as a keyword ("5+ years of teaching in a CBSE school"): shown as
   *  "check these yourself" and counted as not matched, so the percentage never leaves them out. */
  unread: { text: string; posts: number }[];
}

export interface MatchOptions {
  /** A keyword counts only if this text has it too (a rewritten draft is checked against the original
   *  profile, so a rewrite never earns points for a skill the person didn't have). */
  alsoIn?: string;
  /** Never counted as in the profile (e.g. the draft's own "Missing / Suggested Skills"). */
  exclude?: string[];
}

/**
 * Word families that share one lemma: every form of a skill or an activity ("analyse", "analysis", "analytical" →
 * "analytics"; "freelancer" → "freelance"; "nurturing" → "nurture"; "led" → "lead"). Only forms that mean the same
 * thing: "leadership" is not "lead" (a sales lead), and "manager" (a title) is not "management".
 */
const FAMILIES: [string, string[]][] = [
  ["analytics", ["analytic", "analytics", "analytical", "analyse", "analyze", "analysed", "analyzed", "analyses", "analysing", "analyzing", "analysis"]],
  ["statistics", ["statistic", "statistics", "statistical"]],
  ["optimize", ["optimize", "optimizes", "optimized", "optimizing", "optimization", "optimizations"]],
  ["nurture", ["nurture", "nurtures", "nurtured", "nurturing"]],
  ["freelance", ["freelance", "freelancer", "freelancers", "freelancing", "freelanced"]],
  ["manage", ["manage", "manages", "managed", "managing", "management"]],
  ["lead", ["lead", "leads", "led", "leading"]],
  ["enterprise", ["enterprise", "enterprises"]],
  ["mentor", ["mentor", "mentors", "mentored", "mentoring", "mentorship"]],
  ["coach", ["coach", "coaches", "coached", "coaching"]],
  ["communicate", ["communicate", "communicates", "communicated", "communicating", "communication", "communications"]],
  ["automate", ["automate", "automates", "automated", "automating", "automation"]],
  ["generate", ["generate", "generates", "generated", "generating", "generation"]],
  ["report", ["report", "reports", "reported", "reporting"]],
  ["improve", ["improve", "improves", "improved", "improving", "improvement", "improvements"]],
  ["budget", ["budget", "budgets", "budgeting", "budgeted"]],
  ["plan", ["plan", "plans", "planned", "planning"]],
  ["conversion", ["conversion", "conversions", "convert", "converts", "converted", "converting"]],
  ["collaborate", ["collaborate", "collaborates", "collaborated", "collaborating", "collaboration"]],
  ["recruit", ["recruit", "recruits", "recruited", "recruiting", "recruitment"]],
  ["negotiate", ["negotiate", "negotiates", "negotiated", "negotiating", "negotiation", "negotiations"]],
  ["forecast", ["forecast", "forecasts", "forecasted", "forecasting"]],
  ["test", ["test", "tests", "tested", "testing"]],
];
const FAMILY: Record<string, string> = Object.fromEntries(FAMILIES.flatMap(([lemma, words]) => words.map((w) => [w, lemma])));
/** Words that end in "s" but are not plurals, never cut ("SaaS" is not "saa", "Kubernetes" is not "kubernete"). */
const KEEP = new Set(["saas", "paas", "iaas", "daas", "kubernetes", "devops", "mlops", "gitops", "finops", "revops", "dataops", "sysops", "news", "status", "bias", "canvas", "atlas", "alias", "corpus", "series", "species"]);
/** British and American spellings are one word ("optimised" ↔ "optimized", "visualisation" ↔ "visualization"). */
const ISE = /^([a-z]{3,})is(e|ed|es|ing|ation|ations|er|ers)$/;
/** …but not words where "-ise" is part of the word itself ("enterprise", "expertise", "advertising", "franchise"). */
const ISE_KEEP = /^(?:enterpr|expert|exerc|franch|prem|prom|comprom|surpr|advert|merchand|rev|superv|telev|dev|compr|otherw|likew|clockw|parad|conc|prec|dem|disgu|improv|cru)is/;
/**
 * Tool and domain names that are never lemmatised, whatever their spelling looks like ("Node.js" is not a plural, "AWS"
 * is not "aw"). Lower case, one written word each; multi-word names ("Tailwind CSS", "Google Analytics") by their words.
 */
export const PROTECTED = new Set([
  "saas", "b2b", "b2c", "ci/cd", "node.js", "next.js", "fastapi", "langchain", "langgraph", "crewai", "supabase", "postgresql", "typescript",
  "tailwind", "css", "faiss", "pypdf", "hubspot", "google", "analytics", "kubernetes", "aws", "gcp",
]);
/** A word's lemma: its family's lemma, else singular ("agencies" → "agency", "roadmaps" → "roadmap"). Protected names
 *  and dotted tech tokens ("react.js", "vue.js") stay as written. */
export function lemma(word: string): string {
  if (KEEP.has(word) || PROTECTED.has(word) || /[a-z0-9]\.[a-z]/.test(word)) return word;
  // Acronym plurals that end in "is" ("APIs", "KPIs") are plurals, unlike "analysis" or "basis".
  if (/^(?:api|kpi|gui|ui)s$/.test(word)) return word.slice(0, -1);
  const w = ISE_KEEP.test(word) ? word : word.replace(ISE, "$1iz$2");
  if (FAMILY[w]) return FAMILY[w];
  if (w.length >= 5 && w.endsWith("ies")) return `${w.slice(0, -3)}y`;
  return w.length > 3 && /[^su]s$/.test(w) && !/(ss|is|us)$/.test(w) ? w.slice(0, -1) : w;
}
/** "Fin-tech", "fin tech" and "FinTech" are one word, as are the other "-tech" sectors. */
const TECH_SECTOR = / (fin|ed|health|reg|prop|insur|agri|legal|clean|food|ad|mar|hr|gov) tech(?= )/g;

/** Slash terms that are one thing; any other slash separates two words ("Agile/Scrum"). */
const SLASH_TERMS = /^(a\/b|ci\/cd|ui\/ux|tcp\/ip|i\/o)$/;

/** Lower-case words as written; keeps tech tokens like node.js, c++, c#, a/b, ci/cd, p&l. */
const wordsOf = (text: string) =>
  text
    .toLowerCase()
    .replace(/[’']/g, "")
    // "API(s)", "database(s)": the optional plural is the plural.
    .replace(/([a-z])\(s\)/g, "$1s")
    .replace(/[^a-z0-9+#./&\s-]/g, " ")
    .replace(/(^|\s)[-–—]+|[-–—]+(\s|$)/g, " ")
    .replace(/-/g, " ")
    // A dot or slash that ends a word is punctuation ("…in SQL.", "and/ or"); inside a token it is kept (node.js, a/b).
    .replace(/[./](?![a-z0-9])/g, " ")
    .split(/\s+/)
    .flatMap((w) => (w.includes("/") && !SLASH_TERMS.test(w) ? w.split("/") : [w]))
    .filter(Boolean);

/**
 * Phrases that are one term however they are written, applied to the lemmas (so plurals and spellings are already one):
 * "RESTful APIs" = "REST APIs", "retrieval-augmented generation" = "RAG", "vector DBs" = "vector database".
 */
const ALIASES: [RegExp, string][] = [
  [/ restful api /g, " rest api "],
  [/ retrieval augmented generate /g, " rag "],
  [/ vector dbs? /g, " vector database "],
];

/** Lower case, whole words, each as its lemma (see lemma); keeps tech tokens like node.js, c++, c#, a/b, ci/cd, p&l. */
export function normalise(text: string): string {
  const hit = NORMALISED.get(text);
  if (hit !== undefined) return hit;
  let out = ` ${wordsOf(text).map(lemma).join(" ")} `.replace(TECH_SECTOR, " $1tech");
  for (const [re, to] of ALIASES) out = out.replace(re, to).replace(re, to);
  // Short texts (skill names, keywords, list items) are normalised over and over: remembered, up to a few thousand.
  if (text.length <= 200) {
    if (NORMALISED.size > 4000) NORMALISED.clear();
    NORMALISED.set(text, out);
  }
  return out;
}
const NORMALISED = new Map<string, string>();
const has = (norm: string, phrase: string) => norm.includes(` ${phrase} `);

/**
 * Words in the person's own text that show a job keyword in other words, by keyword id (normalised phrases): evidence
 * that lets a rewrite name the keyword ("SQL dashboards on onboarding drop-offs" → Funnel analysis, "ran pricing
 * experiments" → A/B testing, "business analyst" → Analytical, "Google Ads budgets" → Performance marketing). Never a
 * match on their own: a recruiter searching
 * "funnel analysis" doesn't find "drop-offs", so the original profile isn't credited until the words are used.
 */
const EVIDENCE: Record<string, string[]> = Object.fromEntries(
  (
    [
      ["funnel analysis", ["drop off", "conversion funnel", "conversion rate"]],
      ["a/b testing", ["experiment", "experimented", "split test", "multivariate test"]],
      ["analytical", ["analyst", "dashboard"]],
      ["analytical skills", ["analyst", "dashboard"]],
      ["data analysis", ["analyst", "dashboard"]],
      // Paid ads work is performance marketing ("Manage Google Ads and LinkedIn Ads budgets").
      ["performance marketing", ["google ads", "linkedin ads", "facebook ads", "meta ads", "paid campaign", "paid search", "paid social", "ppc"]],
    ] as [string, string[]][]
  ).map(([id, hints]) => [normalise(id).trim(), hints.map((h) => normalise(h).trim())]),
);

// ─── Phrases matched by their content words ───

/** Joining words a phrase keyword can drop ("Lead nurturing in HubSpot" is lead + nurture + HubSpot). */
const STOP = new Set("in of for and with the a an to on at by from via using across into within or & per as".split(" "));
/** A word that implies another in the same sentence: nurture campaigns nurture leads; ads, SEO and campaigns are
 *  marketing ("Manage Google Ads budgets" → marketing budget; "Content and SEO" → content marketing). */
const IMPLIES: Record<string, string[]> = { nurture: ["lead"], ad: ["marketing"], ads: ["marketing"], seo: ["marketing"], sem: ["marketing"], ppc: ["marketing"], campaign: ["marketing"] };
/** An activity word a phrase keyword names, and the words that do it ("Improved landing pages by running A/B tests" →
 *  landing page optimisation). */
const DONE_BY: Record<string, string[]> = { optimize: ["improve", "a/b"] };

/** A list line ("Google Ads, LinkedIn Ads, SEO, HubSpot") is split into its items, not read as one sentence. */
const listLine = (s: string) => {
  const words = s.split(/\s+/).filter(Boolean).length;
  const seps = (s.match(/[,|;•·]/g) ?? []).length;
  return seps >= 2 && seps * 3 >= words;
};
interface Sentence {
  lemmas: Set<string>;
  written: Set<string>;
}
const SENTENCES = new Map<string, Sentence[]>();
/** A text as sentences (each bullet, sentence or list item): its lemmas and its words as written. */
function sentencesOf(raw: string): Sentence[] {
  const hit = SENTENCES.get(raw);
  if (hit) return hit;
  const out: Sentence[] = [];
  for (const line of raw.split(/\n+/)) {
    const bare = line.replace(/^\s*(?:[-*•●▪◦–]|\d+[.)])\s+/, "");
    const parts = listLine(bare) ? bare.split(/\s*[,;|•·]\s*/) : bare.split(/(?<=[.!?;])\s+|\s+[|·]\s+/);
    for (const p of parts) {
      const lemmas = normalise(p).trim().split(" ").filter(Boolean);
      if (lemmas.length) out.push({ lemmas: new Set(lemmas), written: new Set(wordsOf(p)) });
    }
  }
  if (SENTENCES.size > 64) SENTENCES.clear();
  SENTENCES.set(raw, out);
  return out;
}

/**
 * A phrase keyword (normalised) in a text by its content words: every one in the same sentence, bullet or list item,
 * at least one of them as written, the others as written, implied ("nurture" → lead) or done ("improved" → optimise).
 * "Lead nurturing in HubSpot" ← "Built email nurture campaigns in HubSpot". Single words are matched whole only.
 */
export function phraseIn(phrase: string, raw: string): boolean {
  const words = phrase.split(" ").filter((w) => w && !STOP.has(w));
  if (words.length < 2) return false;
  // "Lead generation", "lead nurturing": the sales lead, never "led" or "leading" (a team).
  const salesLead = words[0] === "lead";
  return sentencesOf(raw).some(({ lemmas, written }) => {
    const have = salesLead && !written.has("lead") && !written.has("leads") ? new Set([...lemmas].filter((w) => w !== "lead")) : lemmas;
    if (!words.some((w) => have.has(w))) return false;
    const implied = new Set([...have].flatMap((w) => IMPLIES[w] ?? []));
    return words.every((w) => have.has(w) || implied.has(w) || (DONE_BY[w] ?? []).some((x) => have.has(x)));
  });
}

/**
 * A job-post phrase (normalised) in a text by most of its content words: at least 60% of them in one sentence, bullet or
 * list item, at least one as written ("REST API design" ← "Built REST APIs"; "Computer Science degree" ← "Computer Science
 * graduate"). Two-word phrases need both words. Single words are matched whole only.
 */
export function overlapIn(phrase: string, raw: string): boolean {
  const words = phrase.split(" ").filter((w) => w && !STOP.has(w));
  if (words.length < 2) return false;
  const salesLead = words[0] === "lead";
  return sentencesOf(raw).some(({ lemmas, written }) => {
    const have = salesLead && !written.has("lead") && !written.has("leads") ? new Set([...lemmas].filter((w) => w !== "lead")) : lemmas;
    const implied = new Set([...have].flatMap((w) => IMPLIES[w] ?? []));
    const ok = words.filter((w) => have.has(w) || implied.has(w) || (DONE_BY[w] ?? []).some((x) => have.has(x)));
    return ok.some((w) => have.has(w)) && ok.length / words.length >= 0.6;
  });
}

/** Whether a text (normalised) shows a job keyword in its own other words (see EVIDENCE). */
export const shownInOtherWords = (id: string, norm: string): boolean => (EVIDENCE[id] ?? []).some((h) => has(norm, h));
/** The words that do (for the prompt: "Funnel analysis: their "drop off" work"). */
export const otherWordsFor = (id: string, norm: string): string | undefined => (EVIDENCE[id] ?? []).find((h) => has(norm, h));

/** Skills and terms recruiters search for, each with only the variants that mean exactly the same thing. */
const TECH_DICTIONARY: [string, ...string[]][] = [
  // Languages and frameworks
  ["Python"], ["SQL"], ["MySQL"], ["PostgreSQL", "postgres"], ["SQL Server", "mssql"], ["NoSQL"], ["Oracle"], ["Java"], ["JavaScript", "js"],
  ["TypeScript", "ts"], ["React", "react.js", "reactjs"], ["Next.js", "nextjs"], ["Vue", "vue.js", "vuejs"], ["Angular"], ["Svelte"], ["Redux"],
  ["Node.js", "nodejs"], ["Express", "express.js"], ["C++", "cpp"], ["C#", "csharp"], [".NET", "dotnet", "asp.net"], ["Rust"], ["Kotlin"], ["Swift"],
  ["Scala"], ["Ruby"], ["Ruby on Rails", "rails"], ["PHP"], ["Laravel"], ["Django"], ["Flask"], ["FastAPI"], ["Spring Boot"], ["Spring"], ["Elixir"],
  ["Haskell"], ["Perl"], ["Bash", "shell scripting"], ["PowerShell"], ["Flutter"], ["Dart"], ["React Native"], ["Android"], ["iOS"], ["HTML", "html5"],
  ["CSS", "css3"], ["Tailwind", "tailwind css"], ["jQuery"],
  // Backend, infra and data
  ["REST APIs", "rest api", "restful"], ["APIs", "api"], ["GraphQL"], ["gRPC"], ["Protobuf", "protocol buffers"], ["WebSockets", "websocket"],
  ["Microservices", "microservice"], ["AWS", "amazon web services"], ["Azure"], ["GCP", "google cloud"], ["Docker"], ["Kubernetes", "k8s"], ["Helm"],
  ["Terraform"], ["Ansible"], ["Jenkins"], ["GitHub Actions"], ["GitLab CI"], ["CircleCI"], ["CI/CD", "cicd", "ci cd"], ["Git"], ["GitHub"], ["GitLab"],
  ["Linux"], ["Nginx"], ["Prometheus"], ["Grafana"], ["Datadog"], ["Kafka", "apache kafka"], ["RabbitMQ"], ["Redis"], ["Elasticsearch"], ["Cassandra"],
  ["DynamoDB"], ["MongoDB"], ["BigQuery"], ["Redshift"], ["Snowflake"], ["Databricks"], ["dbt"], ["Airflow", "apache airflow"], ["Spark", "apache spark"],
  ["PySpark"], ["Hadoop"], ["Hive"], ["ETL"], ["Pandas"], ["NumPy"], ["scikit-learn", "sklearn"], ["TensorFlow"], ["PyTorch"], ["OAuth"], ["JWT"],
  ["AI", "artificial intelligence"], ["Machine learning", "ml"], ["Deep learning"], ["NLP", "natural language processing"],
  ["Generative AI", "genai", "llm", "llms"], ["Data analysis", "data analytics"], ["Data visualisation", "data visualization"],
  ["Statistics", "statistical analysis"], ["Excel", "ms excel", "advanced excel"], ["Power BI", "powerbi"], ["Tableau"], ["Looker"],
  ["Dashboards", "dashboard"], ["Unit testing", "unit test"], ["Test automation", "automation testing"], ["Selenium"], ["Cypress"], ["Jest"],
  ["Playwright"], ["Postman"], ["System design"], ["Data structures"], ["Algorithms"], ["Code review", "code reviews", "review pull request", "pull request review", "review code"],
  ["Authentication", "user authentication"],
  ["Splunk"], ["CloudFormation", "aws cloudformation"], ["Infrastructure as code", "iac"], ["Distributed systems", "distributed system"],
  ["Root cause analysis", "rca"], ["Incident management", "incident response", "incident resolution"], ["Load testing", "load test"], ["Integration testing", "integration test"],
  ["Functional testing"], ["Capacity planning"], ["Secure coding"], ["Data migration"], ["Data modelling", "data modeling", "data model"], ["Azure DevOps"],
  ["Dynamics 365", "d365", "microsoft dynamics 365", "dynamics 365 finance and operations", "d365 f&o"], ["X++"], ["Power Platform"], ["Power Apps", "powerapps"], ["Power Automate"],
  // AI engineering
  ["RAG", "retrieval augmented generation"], ["Vector databases", "vector database", "vector db", "vector store"], ["LangChain"], ["LangGraph"], ["CrewAI"],
  ["LlamaIndex"], ["Hugging Face", "huggingface"], ["OpenAI API", "openai"], ["Streamlit"], ["Supabase"], ["Firebase"], ["FAISS"], ["Pinecone"], ["Zod"],
];
const OTHER_DICTIONARY: [string, ...string[]][] = [
  // Product and design
  ["Product management", "product manager"], ["Product strategy"], ["Product roadmap", "roadmap", "product roadmaps"], ["Product discovery"], ["User research"],
  ["A/B testing", "ab testing", "a/b test", "split testing", "experimentation"], ["Go-to-market", "go to market", "gtm"], ["PRDs", "prd", "product requirement"],
  ["Requirements gathering", "requirement document"], ["Agile", "agile methodology"], ["Waterfall"], ["ERP"], ["Scrum"], ["Kanban"], ["Sprint planning", "sprint"],
  ["JIRA"], ["Confluence"], ["Figma"], ["UX", "user experience"], ["UI", "user interface"], ["Wireframing", "wireframe"], ["Prototyping", "prototype"],
  ["Design systems", "design system"], ["OKRs", "okr"], ["KPIs", "kpi", "metrics"], ["Funnel analysis", "funnel"], ["Retention"], ["Growth marketing", "growth hacking"],
  // Domain
  ["Payments", "payment"], ["UPI"], ["Fintech"], ["Lending", "loans"], ["Banking"], ["KYC"], ["Risk management"], ["Fraud"], ["Compliance", "regulatory"],
  ["Subscriptions", "subscription"], ["E-commerce", "ecommerce"], ["SaaS"], ["B2B"], ["B2C"], ["Marketplace"], ["Healthcare"], ["EdTech"],
  // Business, marketing, sales, finance, people
  ["Stakeholder management", "stakeholder", "stakeholders"], ["Cross-functional collaboration", "cross functional", "cross-functional"],
  ["Mentoring", "mentor", "coaching"], ["Communication", "communication skills"], ["Problem solving"], ["Project management"], ["Program management"],
  ["Budgeting", "budget"], ["Forecasting", "forecast"], ["P&L", "p and l", "profit and loss"], ["Financial modelling", "financial modeling"], ["Accounting"],
  ["GST"], ["TDS"], ["Bank reconciliation", "bank reconciliations"], ["Accounts payable"], ["Accounts receivable"], ["Cash flow"], ["MIS reporting", "mis report", "mis"], ["Taxation", "tax"], ["Audit"], ["Tally"], ["SAP"], ["Salesforce"], ["HubSpot"], ["CRM"], ["Lead generation"], ["B2B sales", "enterprise sales"],
  ["Account management"], ["Negotiation"], ["Customer success"], ["Customer support"], ["SEO"], ["SEM", "google ads"], ["Performance marketing"],
  ["Content marketing", "content strategy"], ["Social media", "social media marketing"], ["Email marketing"], ["Google Analytics", "ga4"], ["Brand management", "branding"],
  ["Recruitment", "recruiting", "talent acquisition"], ["Onboarding"], ["Operations", "ops"], ["Supply chain"], ["Vendor management"],
];
const DICTIONARY = [...TECH_DICTIONARY, ...OTHER_DICTIONARY];
const TECH_NAMES = new Set(TECH_DICTIONARY.map(([name]) => name));
/** A language, framework, tool, infrastructure, data or AI term (not a domain, business or soft skill). */
export const isTechTerm = (name: string): boolean => {
  const t = termFor(name);
  return !!t && TECH_NAMES.has(t.name);
};

/** Separators around a short name written as a name: start of line or a list mark before it, and a list mark,
 *  the end, or "and"/"or" + another name after it ("Go, MySQL", "Python or R", "C and C++"). */
const BEFORE = "(?:^|[\\s,;:(\\[|•·])";
const AFTER = "(?=[ \\t]*(?:$|[,;:)\\]|•·]|\\.(?:\\s|$)|\\s+(?:and|or|&)\\s+[A-Z0-9.]))";
const nameIn = (name: string) => new RegExp(`${BEFORE}${name.replace(/[+#]/g, "\\$&")}${AFTER}`, "m");

/**
 * A short name ("Go") in the person's own text: written with its capital as a word of its own, not "Go-to-market",
 * "Go live" or "Go to"; at the start of a sentence or line only when a list mark or the line end follows ("Go, SQL").
 */
function mentionedByName(raw: string, name: string): boolean {
  const re = new RegExp(`\\b${name}\\b`, "g");
  for (const m of raw.matchAll(re)) {
    const at = m.index ?? 0;
    const after = raw.slice(at + name.length, at + name.length + 12);
    if (/^[-+#]|^\s+(to|live|ahead|back|out|for|on|up)\b/i.test(after)) continue;
    const before = raw.slice(0, at);
    const sentenceStart = !before.trim() || /[.!?:]\s*$|\n\s*$/.test(before);
    if (!sentenceStart || /^\s*(?:$|[,;/|)•·]|\n)/.test(after)) return true;
  }
  return false;
}

/** Tools whose name is also an everyday English word ("excel at", "react quickly", "Swift action", "spark ideas"). */
const ENGLISH_WORDS = new Set(["excel", "react", "swift", "spark", "spring", "express", "flask", "ruby", "oracle", "rails", "angular", "helm", "jest", "dart", "postman", "hive", "go"]);
/** Words after a tool's name that show it is the tool ("Excel skills", "React developer", "Spark jobs"). */
const TOOL_CONTEXT =
  /^(?:v?\d{1,2}(?:\.\d+)*(?:\.x)?(?![\d.])|skills?|developers?|development|programming|engineers?|experience|knowledge|proficiency|expertise|apps?|applications?|code|framework|library|libraries|sheets?|spreadsheets?|formulas?|macros|vba|pivot|dashboards?|hooks|components?|models?|reports?|queries|jobs|streaming|data|pipelines?|ui|ios|certification|certified|stack|projects?)\b/i;

/**
 * An everyday word that is also a tool ("Excel", "React", "Swift") counts only when written as the tool: with its
 * capital and then a list mark, the end of the phrase or a word like "skills" or "developer" ("Advanced Excel skills",
 * "React, Node.js", "proficient in Excel."), or in lower case only inside a list ("Skills: excel, tally").
 * Never "excel at", "react quickly to incidents" or "Swift action".
 */
export function namedAsTool(raw: string, name: string): boolean {
  for (const m of raw.matchAll(new RegExp(`\\b${name}\\b`, "gi"))) {
    const at = m.index ?? 0;
    const before = raw.slice(0, at);
    const after = raw.slice(at + m[0].length);
    const next = after.match(/^[ \t]+([A-Za-z][\w.+#-]*)/)?.[1] ?? "";
    // Part of a longer tool name ("React Native", "Spring Boot"): that tool is counted instead.
    if (next && TERMS.some((t) => t.name.toLowerCase() !== name.toLowerCase() && t.forms.includes(normalise(`${name} ${next}`).trim()))) continue;
    const listAfter = /^[ \t]*(?:$|[,;)|•·/]|\.(?:\s|$)|\n)/.test(after) || /^[ \t]+(?:and|or|&)[ \t]+\S/.test(after);
    const listBefore = /(?:^|[,;:(|•·/\n]|\b(?:and|or|&))[ \t]*$/i.test(before);
    if (m[0] === name) {
      const sentenceStart = !before.trim() || /[.!?]\s*$|\n\s*$/.test(before);
      if (listAfter && (!sentenceStart || listBefore || /^[ \t]*[,;/|]/.test(after))) return true;
      if (TOOL_CONTEXT.test(after.trimStart())) return true;
    } else if (listBefore && listAfter) return true;
  }
  return false;
}

interface Term {
  name: string;
  forms: string[];
  /** For names that are also English words or single letters: how to find them in a job post (strictly) and in
   *  the person's own text (a little more loosely). */
  inPost?: (raw: string) => boolean;
  inProfile?: (raw: string) => boolean;
}
const SHORT = (name: string, alias?: RegExp): Term => ({
  name,
  forms: [name.toLowerCase(), ...(alias ? [alias.source.replace(/\\b/g, "")] : [])],
  inPost: (raw) => (alias ? alias.test(raw) : false) || nameIn(name).test(raw),
  inProfile: (raw) => (alias ? alias.test(raw) : false) || mentionedByName(raw, name),
});
/** A dictionary term; a variant that is also an English word ("react") is found only when written as the tool. */
function dictTerm([name, ...alts]: [string, ...string[]]): Term {
  const forms = [...new Set([name, ...alts].map((f) => normalise(f).trim()))].filter(Boolean);
  const english = forms.filter((f) => ENGLISH_WORDS.has(f));
  if (!english.length) return { name, forms };
  const plain = forms.filter((f) => !ENGLISH_WORDS.has(f));
  const display = (f: string) => ([name, ...alts].find((x) => x.toLowerCase() === f) ?? f.charAt(0).toUpperCase() + f.slice(1));
  const test = (raw: string) => plain.some((f) => has(normalise(raw), f)) || english.some((f) => namedAsTool(raw, display(f)));
  return { name, forms, inPost: test, inProfile: test };
}
/** People someone can lead. */
const PEOPLE = "team|teams|squads?|groups?|marketers?|engineers?|developers?|designers?|writers?|analysts?|people|reports|members|staff|freelancers?|associates|interns|executives|managers|reps|agents|nurses|teachers|volunteers|consultants|editors|sellers|salespeople";
/** Leading people: "led a team of 3 marketers", "managed 2 engineers", "team lead", "leadership". Never "lead
 *  generation", "led the launch" or "managed budgets". */
const LEADS = new RegExp(
  `\\bleadership\\b|\\bteam[ -]lead(?:er)?s?\\b|\\b(?:led|leading|leads?|headed|heading|heads?|managed|managing|manages?)(?:\\s+and\\s+(?:mentor(?:ed)?|coach(?:ed)?|grow|grew|managed?|develop(?:ed)?))?\\s+(?:a\\s+|an\\s+|the\\s+|my\\s+|our\\s+)?(?:(?:small\\s+|cross[- ]functional\\s+)?(?:team|group)\\s+of\\s+)?(?:\\d+\\s+|two\\s+|three\\s+|four\\s+|five\\s+|six\\s+|several\\s+)?(?:[a-z-]+\\s+)?(?:${PEOPLE})\\b`,
  "i",
);
/** "Lead Platform Engineer", "Head Nurse": a job title, not leading people. */
const LEAD_TITLE = /\b(?:Lead|LEAD|Head)\s+(?:[A-Z][\w/&-]*\s+){0,2}(?:Engineer|Developer|Designer|Writer|Analyst|Marketer|Consultant|Editor|Associate|Agent|Nurse|Teacher|Executive|Architect|Scientist)\b(?!s)/g;
const leadsPeople = (raw: string) => LEADS.test(raw.replace(LEAD_TITLE, " "));
const LEADERSHIP: Term = { name: "Leadership", forms: ["leadership", "team lead", "team leader"], inPost: leadsPeople, inProfile: leadsPeople };

/** The taxonomy, longest form first: a longer term ("REST APIs", "SQL Server") claims its words before a shorter one
 *  inside it ("APIs", "SQL") can. */
export const TERMS: Term[] = [
  ...DICTIONARY.map(dictTerm),
  LEADERSHIP,
  SHORT("Go", /\bgolang\b/i),
  SHORT("C"),
  SHORT("R"),
].sort((a, b) => Math.max(...b.forms.map((f) => f.length)) - Math.max(...a.forms.map((f) => f.length)));

/** The taxonomy term a skill name belongs to, by any of its exact variants ("Postgres" → PostgreSQL). */
export function termFor(skill: string): Term | undefined {
  const n = normalise(skill.replace(/\s*\(.*?\)\s*/g, " ")).trim();
  if (!TERM_INDEX) {
    // Built once: every variant and name, the first term in TERMS order winning (as a search through TERMS would).
    TERM_INDEX = new Map();
    for (const t of TERMS) for (const k of [...t.forms, normalise(t.name).trim()]) if (!TERM_INDEX.has(k)) TERM_INDEX.set(k, t);
  }
  return TERM_INDEX.get(n);
}
let TERM_INDEX: Map<string, Term> | null = null;

/**
 * A taxonomy term that is a skill or concept in plain words ("Content marketing", "Stakeholder management"), matched
 * by its content words; a named tool ("Google Analytics", "Power BI", "Spring Boot", "REST APIs") only as written.
 */
const CONCEPT_HEAD = /\s(?:marketing|management|analysis|research|strategy|collaboration|generation|sales|planning|success|support|modelling|discovery|gathering|testing)$/i;
const isConcept = (t: Term) => !t.inPost && !t.inProfile && CONCEPT_HEAD.test(t.name) && !/[A-Z]{2}|[a-z][A-Z]|\d/.test(t.name) && !t.name.split(/\s+/).slice(1).some((w) => /^[A-Z]/.test(w));

/** Whether the person's own text has a skill: its taxonomy variants as lemmas (a phrase skill by its content words in
 *  one sentence), else the skill's own words, the same way. */
export function hasSkill(raw: string, skill: string, norm = normalise(raw)): boolean {
  const t = termFor(skill);
  if (t) {
    if (t.inProfile) return t.inProfile(raw);
    return t.forms.some((f) => has(norm, f)) || (isConcept(t) && t.forms.some((f) => phraseIn(f, raw)));
  }
  const n = normalise(skill.replace(/\s*\(.*?\)\s*/g, " ")).trim();
  return !!n && (has(norm, n) || phraseIn(n, raw));
}

/** Acronyms that are not skills. */
const NOT_ACRONYM = new Set(
  "I II III IV VI VII VIII IX XI XII A AN THE AND OR OF TO IN ON AT BY US USA UK UAE CTC LPA JD EOE NA ETA FAQ ASAP WFH WFO IST PM AM CEO CTO CFO COO VP SVP HQ INR USD YOE YRS MBA BTECH BE MCA BCA IIT IIM NIT PVT LTD LLP INC APAC EMEA LATAM MENA ANZ GCC SEA".split(" "),
);
/** Words that are job-ad filler, never a skill on their own. */
const FILLER = new Set(
  ("a an the and or of to in on at by for with from as is are be will must should can may our we you your their this that these those it its into " +
    "experience year years work working team teams ability strong excellent good great skill skills knowledge role job company candidate candidates responsibilities " +
    "requirements required preferred plus etc including understanding opportunity apply join looking ideal environment fast paced least minimum degree " +
    "bachelor bachelors master masters hands on proven track record well using use based new across within level senior junior mid other others day days have similar equivalent ideally preferably").split(" "),
);
/** Capitalised words a list can start with that are plain English, not skills ("Design, build and ship…"). */
const PLAIN = new Set(
  ("design build ship own lead drive manage work develop deliver create support define run write use plan test maintain improve collaborate communicate ensure " +
    "help learn mentor review analyse analyze partner engineering business customers customer users user data services systems tools product products features " +
    "feature teams team people clients client stakeholders quality performance service security scalability reliability ownership excellence bonus benefits salary " +
    "insurance leave remote hybrid onsite office location responsibilities requirements qualifications skills experience nice scale must").split(" "),
);
/** Places a post may list ("Bengaluru, Pune, Mumbai") that are not keywords. */
const PLACES = new Set(
  ("india bengaluru bangalore mumbai pune delhi new gurugram gurgaon noida hyderabad chennai kolkata ahmedabad indore jaipur kochi chandigarh lucknow remote hybrid onsite usa uk singapore dubai " +
    "apac emea latam mena anz gcc sea asia europe africa americas global international").split(" "),
);
/** Requirement wording in front of a skill in a list item ("Must have Go", "scale REST APIs", "proficient in SQL"). */
const LEAD_IN =
  /^(?:(?:must[- ]have|nice[- ]to[- ]have|good[- ]to[- ]have|must|should|will|can|required|preferred|ideally|preferably|similar|bonus|plus|strong|solid|good|great|excellent|deep|proven|demonstrated|hands[- ]on|working|basic|advanced|expert|proficient|proficiency|experience[d]?|knowledge|knowledgeable|expertise|familiarity|familiar|exposure|understanding|ability|able|skilled|comfortable|confident|background|hold|holds|holding|possess|possesses|have|has|having|be|being|scale|scaling|build|building|design|designing|develop|developing|maintain|maintaining|use|using|run|running|write|writing|own|owning|ship|shipping|provide|providing|perform|performing|do|doing|administer|administering|assist|assisting|monitor|monitoring|manage|managing|handle|handling|prepare|preparing|conduct|conducting|support|supporting|coordinate|coordinating|document|documenting|follow|teach|teaching|plan|planning|deliver|delivering|track|tracking|train|training|ensure|ensuring|carry out|take|give|record|keep|define|defining|drive|driving|partner|partnering|collaborate|collaborating|liaise|liaising|related|relevant|well|efficient|efficiently|deploy|deploying|containeri[sz]e|containeri[sz]ing|integrate|integrating|them|it|this|these|those|with|in|of|on|to|and|at|a|an|the)\s+)+/i;
/** …and after it ("Kafka is a plus", "SQL (must)", "Docker experience", "SQL databases", "KYC flows"). */
const LEAD_OUT =
  /\s+(?:is|are)\s+(?:a\s+|an\s+)?(?:plus|preferred|bonus|must|required|essential|advantage|nice to have|good to have)\b.*$|\s+(?:preferred|required|desirable|desired|mandatory|essential|a plus|an advantage|nice to have|good to have|or similar|or equivalent|or related)$|\s*\(.*?\)\s*$|\s+(?:etc|experience|skills?|knowledge|expertise|databases?|tools|systems|frameworks?|platforms?|pipelines?|concepts|fundamentals|basics|principles|guidelines|flows|norms|processes|practices|standards|regulations|workflows)\.?$/i;
/** A name a recruiter would search for on its own: capitalised, mixed case, an acronym or with tech marks. */
const looksLikeName = (w: string) => /^[A-Z][A-Za-z0-9.+#-]*$|^[a-z]+[A-Z][A-Za-z0-9]*$|[+#]|^\.[a-z]/.test(w) && !PLAIN.has(w.toLowerCase()) && !FILLER.has(w.toLowerCase()) && !PLACES.has(w.toLowerCase());

/** "no", "not", "never", "without", "don't"…: a clause that says what a job does NOT need. */
const NEGATION = /\b(?:no|not|never|without|nor|neither|cannot|can't|don't|doesn't|won't|isn't|aren't|wasn't|needn't|shouldn't)\b|n['’]t\b/i;

/** The post without the clauses that rule something out ("No Java experience required.", "We do not use PHP"),
 *  so a tool named only to say it isn't needed never becomes a keyword. */
export function withoutNegated(post: string): string {
  return post
    .split("\n")
    .map((line) =>
      (line.match(/(?:[^.!?;]|[.!?;](?![\s]|$))+(?:[.!?;]+|$)/g) ?? [line])
        .map((sentence) =>
          sentence
            .split(",")
            .filter((clause) => !NEGATION.test(clause))
            .join(","),
        )
        .filter((sentence) => sentence.trim() && !/^[\s,]*$/.test(sentence))
        .join(""),
    )
    .join("\n");
}

/** What a heading starts: a list of what the job needs (REQ), of duties (DUTY), or of things that are never keywords
 *  (SKIP: benefits, perks, about us, how to apply). Matched with or without a colon. */
const HEADINGS: [RegExp, "REQ" | "DUTY" | "SKIP"][] = [
  [/^(?:requirements?|required|required skills?|skills required|skills|key skills|core skills|key requirements|essential skills|desired skills|must[- ]haves?|nice[- ]to[- ]haves?|good[- ]to[- ]have|qualifications?|preferred qualifications|eligibility|who you are|what you(?:['’]ll| will)? need|what we(?:['’]re| are) looking for|you (?:have|bring|need)|tech(?:nical)? stack|stack|tools(?: and technologies)?|technologies|competencies)$/i, "REQ"],
  [/^(?:responsibilities|key responsibilities|duties|key duties|what you(?:['’]ll| will)? do|your role|the role|role|day[- ]to[- ]day|job description|about the job)$/i, "DUTY"],
  [/^(?:benefits|perks|what we offer|we offer|why join us|about us|about the company|how to apply|compensation|salary|location|work location|job type)$/i, "SKIP"],
];
const headingKind = (text: string) => {
  const t = text.replace(/^[\s#*_•-]+|[\s*_:–—-]+$/g, "").trim();
  return HEADINGS.find(([re]) => re.test(t))?.[1] ?? null;
};
/** "Label: rest" on one line ("Requirements: a, b, c"), or "Must have a, b" without a colon. */
const INLINE_LABEL =
  /^\s*(?:[-*•]\s*)?\**\s*(?:(?:must[- ]haves?|must have|nice[- ]to[- ]haves?|good[- ]to[- ]have)\s*\**\s*[:\-–—]?\s*|([A-Za-z][A-Za-z '’-]{1,40}?)\s*\**\s*[:–—]\s*)(.*)$/;
const BULLET = /^\s*(?:[-*•●▪◦–]|\d+[.)])\s+/;
/** A sentence that says what the job needs ("We need a nurse with…", "good at…", "experience in…"). */
const NEEDS =
  /\b(?:need|needs|needed|require|requires|required|requirement|must|should|experience|experienced|knowledge|knowledgeable|skills?|skilled|good at|great at|familiar|familiarity|proficien\w*|expert|expertise|ability|able to|looking for|seeking|you have|you bring|hands[- ]on|background in|understanding of|qualified|certified|certification|competen\w*|comfortable with|strong)\b/i;
/** Words that end a sentence's lead-in, so its first list item starts after them ("a nurse with | patient care"). */
const CUT_BEFORE = /^(?:.*\s)?(?:with|in|of|at|including|includes|include|like|as|on|for|need|needs|want|wants|seeking|have|has|know|knows|about|:)\s+/i;
/** Words that start a sentence's trailing clause, cut from its last list item ("negotiation | to close deals"). */
const CUT_AFTER = /\s+(?:to|so that|so|that|which|who|in order|across|within|for)\s+.*$/i;
const PRONOUN = /\b(?:we|you|our|your|their|they|us|i|my|me|he|she|it|someone|somebody|anyone|anybody|everyone|person|people|individual|candidates?)\b/i;
const VERBISH = /\b(?:is|are|was|were|be|been|will|would|can|could|join|joining|offer|offers|based|located|apply)\b/i;
/** Personality words a job ad may list ("passionate, curious and driven"): never skill keywords. */
const SOFT = new Set(
  ("passionate curious driven motivated self-motivated energetic enthusiastic dynamic proactive hardworking hard-working dedicated reliable creative " +
    "detail-oriented organised organized flexible friendly confident punctual honest committed eager ambitious smart talented positive patient caring " +
    "independent self-starter adaptable responsible disciplined humble resilient").split(" "),
);
const PERKS = /\b(?:salary|benefits?|bonus|insurance|leave|pto|holidays?|perks?|culture|office|hours|flexible|remote|hybrid|ctc|lpa|stipend|allowance)\b/i;

/** "6+ years of", "3-5 yrs": how long, never part of the skill. */
const YEARS_OF = /^\d+\s*(?:\+|-\s*\d+)?\s*\+?\s*(?:years?|yrs?)(?:\s+of)?\s+/i;
/** A trailing clause that says where or how, never part of the skill ("demand generation | across SEO"). */
const TRAILING_CLAUSE = /\s+(?:across|within|so that|in order to|such as|including|e\.g\.?|like|using|via)\s+.*$/i;

/**
 * One list item as a skill term: requirement wording and qualifiers off ("6+ years of", "ideally", "strong knowledge of",
 * "hands-on", "preferred", "is a plus", "or similar"), trailing clauses cut ("across SEO"), "report X" read as "X
 * reporting" ("Report ROI" → "ROI reporting", "MBA preferred" → "MBA", "ideally in B2B SaaS" → "B2B SaaS").
 */
const cleanItem = (part: string) => {
  let item = part.replace(/\u2215/g, "/").replace(/^[\s"'“*_]+|[\s"'”.!?*_:]+$/g, "").replace(ITEM_LEAD, "");
  // A fragment cut out of a bracket ("SQL databases (PostgreSQL", "AWS)") loses its stray bracket; a balanced one
  // ("Python (3.x)") keeps it for LEAD_OUT to take off.
  if ((item.match(/\(/g) ?? []).length !== (item.match(/\)/g) ?? []).length) item = item.replace(/[()]/g, " ").replace(/\s+/g, " ").trim();
  item = item.replace(/^\(([^()]*)\)$/, "$1").trim();
  // "5+ years of teaching in a CBSE-affiliated primary school" is a requirement to check, not a skill: kept whole.
  const rest = item.replace(YEARS_OF, "");
  if (rest !== item && rest.replace(LEAD_OUT, "").split(/\s+/).length > 4) return item;
  // "Brand guidelines", "safety standards": without the second word nothing useful is left.
  if (/^[a-z]+\s+(?:guidelines|standards|regulations|principles|norms)$/i.test(item)) return item;
  // Wording comes off one piece at a time, and a known skill is kept the moment one shows ("vector databases" stays whole
  // rather than becoming "vector"; "review pull requests" is Code review).
  for (let i = 0; i < 2 && !termFor(item); i++) {
    for (const re of [YEARS_OF, LEAD_IN, TRAILING_CLAUSE, LEAD_OUT]) {
      if (termFor(item)) break;
      item = item.replace(re, "").replace(/[\s.]+$/, "").trim();
    }
  }
  return item.replace(/^report(?:ing)?\s+(?:on\s+)?(?!writing\b)(\S.{1,30})$/i, "$1 reporting").trim();
};

/** The start of an item that says how much or how they join in, never part of the skill: "at least one web framework",
 *  "any project", "take part in code reviews", "debug production issues". */
const ITEM_LEAD =
  /^(?:(?:(?:at\s+)?least\s+)?(?:one|two|three)\s+(?:or\s+more\s+)?(?:of\s+(?:the\s+)?)?|(?:at\s+)?least\s+|any\s+(?:of\s+(?:the\s+)?)?|some\s+|(?:take\s+|taking\s+)?part\s+in\s+|participat(?:e|es|ing)\s+in\s+|(?:debug|debugging|troubleshoot|troubleshooting|fix|fixing|resolve|resolving)\s+)+/i;

/** Words that never make a keyword on their own: generic nouns ("frameworks", "code", "queries") and qualifiers
 *  ("clean", "tested", "efficient"). "Clean, tested and well documented code" gives nothing; "database schemas" stays. */
const GENERIC = new Set(
  ("code codes field fields queries query pipeline pipelines platform platforms tool tools technology technologies framework frameworks library libraries " +
    "language languages solution solutions application applications app apps stack area areas domain domains concept concepts thing things " +
    "clean tested testable readable documented efficient scalable robust reliable maintainable secure fast good well high modern related relevant similar equivalent solid " +
    "stream streams discipline disciplines branch branches institute college university web project projects task tasks daily weekly standup standups stand-up stand-ups meeting meetings adapt urgency " +
    "them it this these those").split(" "),
);

/** An item that names a person or a team ("content team", "Senior Digital Marketing Manager"), never a skill. Freelancers
 *  and agencies are things someone works with, so they stay. */
const ROLE_ITEM =
  /\b(?:managers?|engineers?|developers?|executives?|designers?|analysts?|directors?|officers?|interns?|associates?|specialists?|consultants?|pms?|heads?|accountants?|teachers?|lecturers?|professors?|nurses?|doctors?|pharmacists?|lawyers?|advocates?|writers?|editors?|recruiters?|strategists?|architects?|scientists?|marketers?|administrators?|coordinators?|technicians?|programmers?|researchers?|trainers?|founders?|team|teams|members|staff|people|colleagues)$/i;

/** A keyword's words as written, joining words left out ("Lead nurturing in HubSpot" → lead, nurturing, hubspot). */
const writtenOf = (name: string) => wordsOf(name).filter((w) => !STOP.has(w));
/**
 * A keyword read as written ("Email", "LinkedIn", "ROI") whose words all sit inside a longer one the post also asks for
 * ("Email marketing", "LinkedIn Ads", "ROI reporting") is the same requirement: only the longer one is kept. Words are
 * compared as written, so "Analytical" is never folded into "Data analysis". Known skills and tools ("HubSpot" inside
 * "Lead nurturing in HubSpot") always stay.
 */
function withoutContained<K extends { name: string; term?: Term }>(keywords: Map<string, K>): Map<string, K> {
  const sets = [...keywords].map(([id, k]) => [id, new Set(writtenOf(k.name))] as const);
  for (const [id, words] of sets) {
    if (keywords.get(id)?.term || !words.size) continue;
    if (sets.some(([other, ow]) => other !== id && ow.size > words.size && [...words].every((w) => ow.has(w)))) keywords.delete(id);
  }
  return keywords;
}

const splitItems = (text: string) =>
  text
    .replace(/\b(a\/b|ci\/cd|ui\/ux|tcp\/ip)\b/gi, (m) => m.replace("/", "\u2215"))
    .split(/\s*(?:,|;|\/|\||•|·|\band\b|\bor\b|\s&\s)\s*/)
    .filter((p) => p.trim());

/** A list of skills inside an ordinary sentence: its items, the first one after the lead-in ("We need a nurse with")
 *  and the last one before any trailing clause ("…and negotiation to close deals"). */
function sentenceList(sentence: string): string[] {
  const parts = splitItems(sentence.replace(/[.!?]+\s*$/, ""));
  if (parts.length < 2) return parts.length === 1 ? [parts[0].replace(CUT_BEFORE, "")] : [];
  parts[0] = parts[0].replace(CUT_BEFORE, "");
  parts[parts.length - 1] = parts[parts.length - 1].replace(CUT_AFTER, "");
  return parts;
}

/** Two or more known skills joined by a preposition ("REST APIs in Python"): the taxonomy counts each on its own. */
const onlyKnownSkills = (item: string) => {
  const parts = item.split(/\s+(?:in|with|on|using|via)\s+/i);
  return parts.length > 1 && parts.every((x) => !!termFor(x));
};

/**
 * What a post asks for, in any profession, read from:
 *   - lists after a label, with or without a colon ("Requirements: a, b, c", "Must have Go, …"),
 *   - bullet lists (• - * or numbers), under a heading ("Requirements", "Required", "Responsibilities") or not,
 *   - ordinary sentences that say what the job needs ("We need a nurse with patient care, IV cannulation and …").
 * Requirement wording ("experience in", "knowledge of", "good at", "must hold", "provide") comes off each item. An item
 * that is a known skill ("REST APIs"), or made only of known skills ("kafka redis"), is left to the taxonomy so it is
 * counted once, on its own. Any other item of up to four words is a keyword as written ("cold calling", "IV
 * cannulation"). A longer item under a requirements heading can't be read as a keyword and is reported; elsewhere
 * (duties, prose) it is simply not a keyword. Benefits, perks and places never are.
 */
function requirementItems(post: string): { items: Map<string, string>; unread: string[] } {
  const items = new Map<string, string>();
  const unread: string[] = [];
  const take = (parts: string[], kind: "REQ" | "DUTY" | "NONE") => {
    for (const part of parts) {
      const item = cleanItem(part);
      if (!item || termFor(item) || ROLE_ITEM.test(item) || /[()]/.test(item.replace(/\([^()]*\)/g, ""))) continue;
      const words = item.split(/\s+/);
      // Things to deal with ("production issues", "bugs") are duties, not skills.
      if (onlyKnownSkills(item) || /\b(?:issues?|bugs?|problems?)$/i.test(item)) continue;
      if (words.every((w) => termFor(w) || FILLER.has(w.toLowerCase()) || PLAIN.has(w.toLowerCase()) || PLACES.has(w.toLowerCase()) || SOFT.has(w.toLowerCase()) || GENERIC.has(w.toLowerCase()))) continue;
      const readable = words.length <= 4 && item.length <= 40 && !/^\d/.test(item) && !PRONOUN.test(item) && !VERBISH.test(item) && !/[!?]/.test(item);
      if (readable && !PERKS.test(item) && !words.some((w) => PLACES.has(w.toLowerCase()))) items.set(normalise(item).trim(), item.charAt(0).toUpperCase() + item.slice(1));
      else if (kind === "REQ" && !PERKS.test(item)) unread.push(part.replace(/\u2215/g, "/").trim().replace(/[.;,]+$/, ""));
    }
  };
  let block: "REQ" | "DUTY" | "SKIP" | null = null;
  // A post written as one paragraph is read sentence by sentence, as if each sentence were a bullet: the same post as a
  // paragraph or as bullets gives the same keywords.
  const bulleted = post.split("\n").some((l) => BULLET.test(l));
  for (const line of post.split("\n")) {
    if (!line.trim()) continue;
    const bare = line.replace(BULLET, "");
    const heading = !BULLET.test(line) || bare.trim().split(/\s+/).length <= 4 ? headingKind(bare) : null;
    if (heading && bare.replace(/[\s*_:–—-]+$/, "").trim().split(/\s+/).length <= 5) {
      block = heading;
      continue;
    }
    if (BULLET.test(line)) {
      if (block === "SKIP") continue;
      // "Observability: Prometheus, Grafana": the label is not part of the first item.
      const listed = bare.replace(/^\**[A-Za-z][\w &/'’-]{1,40}?\**\s*:\**\s+(?=\S)/, "");
      for (const sentence of listed.match(/(?:[^.!?]|[.!?](?![\s]|$))+(?:[.!?]+|$)/g) ?? [listed]) take(sentenceList(sentence), block === "REQ" ? "REQ" : block === "DUTY" ? "DUTY" : "NONE");
      continue;
    }
    // A paragraph ends a bullet list. A skipped section (benefits, about us) stays skipped until a line with its own
    // label ("Requirements: …") starts something else.
    const wasSkip = block === "SKIP";
    block = null;
    for (const sentence of line.match(/(?:[^.!?]|[.!?](?![\s]|$))+(?:[.!?]+|$)/g) ?? [line]) {
      const m = sentence.match(INLINE_LABEL);
      const labelKind = m ? (m[1] ? headingKind(m[1]) : "REQ") : null;
      if (m && labelKind && labelKind !== "SKIP") {
        if (m[2].trim()) take(splitItems(m[2]).length > 1 ? sentenceList(m[2]) : [m[2]], labelKind === "REQ" ? "REQ" : "DUTY");
        else block = labelKind;
      } else if (m && labelKind === "SKIP") {
        block = "SKIP";
      } else if (wasSkip) {
        block = "SKIP";
      } else if (!bulleted || (NEEDS.test(sentence) && splitItems(sentence).length >= 2)) {
        take(sentenceList(sentence), "NONE");
      }
    }
  }
  return { items, unread };
}

/** Words of a post with every claimed phrase blanked out, then the taxonomy terms found, longest first. */
function taxonomyIn(raw: string, claimed: string[] = []): Term[] {
  let norm = normalise(raw);
  // A claimed requirement inside a longer known term ("Analytical" inside "data analysis", both read as "analytic")
  // never hides that term: the longer term is kept whole while the claimed ones are blanked.
  const kept = new Map<string, string>();
  for (const t of TERMS) {
    if (t.inPost) continue;
    for (const f of t.forms) {
      if (!f.includes(" ") || !has(norm, f) || !claimed.some((c) => c !== f && ` ${f} `.includes(` ${c} `))) continue;
      const key = f.replace(/ /g, "\u0001");
      norm = norm.split(` ${f} `).join(` ${key} `);
      kept.set(key, f);
    }
  }
  for (const c of claimed) norm = norm.split(` ${c} `).join(" \u0000 ");
  for (const [key, f] of kept) norm = norm.split(key).join(f);
  const terms: Term[] = [];
  for (const t of TERMS) {
    if (t.inPost) {
      // Short and everyday-word names are read from the text as written; skip any inside a claimed requirement.
      const masked = claimed.reduce((r, c) => r.replace(new RegExp(c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), " "), raw);
      if (t.inPost(masked)) terms.push(t);
      continue;
    }
    // Longest variant first: "tailwind css" is claimed whole, so its "css" is never left behind as a CSS skill.
    const hit = t.forms.filter((f) => has(norm, f)).sort((a, b) => b.length - a.length);
    if (!hit.length) continue;
    terms.push(t);
    for (const f of hit) norm = norm.split(` ${f} `).join(" \u0000 ");
  }
  return terms;
}

/** The known skills and tools a text names ("Go", "PostgreSQL"), for checking a rewrite against the person's words. */
export const termsIn = (text: string): string[] => taxonomyIn(text).map((t) => t.name);

/** Acronyms (NPCI), compounds (CI/CD, UI/UX) and mixed-case tech names (gRPC, LiveView) the taxonomy doesn't know.
 *  An acronym that is part of a term or requirement already found ("REST" in "REST APIs", "CBSE" in "CBSE
 *  curriculum") is not a keyword of its own. */
function namedTerms(post: string, found: Term[], claimed: string[]): Map<string, string> {
  const out = new Map<string, string>();
  const taken = new Set([...found.flatMap((t) => t.forms.flatMap((f) => [f, ...f.split(/[\s/&]+/)])), ...claimed.flatMap((c) => [c, ...c.split(/\s+/)])]);
  const add = (w: string) => {
    const id = normalise(w).trim();
    if (!id || taken.has(id) || NOT_ACRONYM.has(w) || PLACES.has(w.toLowerCase()) || termFor(w)) return;
    if (id.split(/[/&]/).every((part) => taken.has(part))) return;
    out.set(id, w);
  };
  for (const m of post.matchAll(/\b[A-Z][A-Z0-9&]{1,6}(?:\/[A-Z][A-Z0-9&]{0,6})*\b/g)) add(m[0]);
  for (const m of post.matchAll(/\b(?:[a-z]+[A-Z][A-Za-z0-9]*|[A-Z][a-z0-9]+[A-Z][A-Za-z0-9]*)\b/g)) add(m[0]);
  for (const m of post.matchAll(/\b[a-z0-9]+(?:\.[a-z]{2,4}|\+\+|#)(?![a-z0-9])/gi)) if (!/^\d/.test(m[0]) && !/\.(com|in|org|io|co)$/i.test(m[0])) add(m[0]);
  return out;
}

/** Name-like single words in an unlabelled list ("Elixir, Phoenix, LiveView"): plain prose lists ("Work with
 *  engineering, design and risk teams") give nothing. */
function proseListNames(post: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const line of post.split(/\n|\.\s+/)) {
    const seg = line.includes(":") ? line.slice(line.indexOf(":") + 1) : line;
    const parts = splitItems(seg);
    if (parts.length < 3) continue;
    for (const part of parts) {
      const item = cleanItem(part);
      if (!item || /^\d/.test(item) || termFor(item) || item.includes(" ")) continue;
      if (item.length >= 2 && item.length <= 30 && looksLikeName(item)) out.set(normalise(item).trim(), item);
    }
  }
  return out;
}

/** The keywords one job post asks for, as id → display name, and the requirements it lists that can't be read. */
/** An acronym a post spells out ("account based marketing (ABM)"): its long form, normalised, by acronym id. */
function spelledOut(post: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of post.matchAll(/((?:[A-Za-z][\w-]*\s+){1,6})\(([A-Z]{2,6})\)/g)) {
    const words = m[1].trim().split(/\s+/).flatMap((w) => w.split("-")).filter(Boolean);
    const n = m[2].length;
    for (let k = Math.min(words.length, n + 2); k >= 2; k--) {
      const tail = words.slice(-k);
      const initials = tail.filter((w) => !STOP.has(w.toLowerCase())).map((w) => w[0].toUpperCase()).join("");
      if (initials === m[2]) {
        out.set(normalise(m[2]).trim(), normalise(tail.join(" ")).trim());
        break;
      }
    }
  }
  return out;
}

/** A study field's short forms on a profile ("CSE" is Computer Science and Engineering). */
const FIELD_SHORT: Record<string, string[]> = {
  "computer science": ["cse", "cs", "computer science and engineering", "computer engineering"],
  "information technology": ["information systems", "b.tech it", "btech it"],
  "electronics and communication": ["ece"],
  hr: ["human resource", "human resources", "human resource management"],
  "human resource": ["hr"],
  "human resources": ["hr", "human resource"],
};
/** Degree names as job posts write them, and the other ways a profile writes the same one. Short forms that are English
 *  words ("BE", "BEd") count only with their dots. */
const DEGREE_NAMES: [RegExp, string[]][] = [
  [/^b\.?\s?tech$/i, ["b.tech", "btech", "b tech", "bachelor of technology"]],
  [/^m\.?\s?tech$/i, ["m.tech", "mtech", "m tech", "master of technology"]],
  [/^b\.\s?e\.?$|^BE$/, ["b.e", "bachelor of engineering"]],
  [/^m\.\s?e\.?$|^ME$/, ["m.e", "master of engineering"]],
  [/^b\.?\s?com$/i, ["b.com", "bcom", "bachelor of commerce"]],
  [/^m\.?\s?com$/i, ["m.com", "mcom", "master of commerce"]],
  [/^b\.?\s?sc$/i, ["b.sc", "bsc", "bachelor of science"]],
  [/^m\.?\s?sc$/i, ["m.sc", "msc", "master of science"]],
  [/^b\.?\s?ed$/i, ["b.ed", "bachelor of education"]],
  [/^m\.?\s?ed$/i, ["m.ed", "master of education"]],
  [/^bca$/i, ["bca", "bachelor of computer application"]],
  [/^mca$/i, ["mca", "master of computer application"]],
  [/^bba$/i, ["bba", "bachelor of business administration"]],
  [/^mba$/i, ["mba", "master of business administration"]],
  [/^pgdm$/i, ["pgdm", "post graduate diploma in management"]],
];
const ABBR = "(?:[BM]\\.?\\s?[Tt]ech|[BM]\\.\\s?E\\.?|[BM]\\.?\\s?Com|[BM]\\.?\\s?Sc|[BM]\\.?\\s?Ed|BE|ME|BCA|MCA|BBA|MBA|PGDM)(?![A-Za-z])";
const OR = "\\s*(?:,\\s*or\\b|,|/|\\bor\\b)\\s*";
const FIELD = "[A-Z][A-Za-z&]*(?:\\s+(?:and\\s+|&\\s+)?[A-Z][A-Za-z&]*){0,3}";
/** "or a related field", "or equivalent": how a post ends such a line. */
const OR_SIMILAR = `(?:${OR}(?:an?\\s+|any\\s+)?(?:other\\s+)?(?:related|relevant|equivalent|similar)(?:\\s+(?:field|discipline|stream|degree|qualification|subject|branch)s?)?)?`;
/** "Bachelor's degree in", "B.E./B.Tech in", "Graduate of", up to the first field. Never across "with 2 years of …". */
const DEGREE_START = new RegExp(
  `(?:${ABBR}${OR}){0,3}(?<![A-Za-z.])(?:[Bb]achelor(?:['’]?s)?|[Mm]aster(?:['’]?s)?|b\\.?\\s?tech|m\\.?\\s?tech|b\\.?\\s?sc|m\\.?\\s?sc|bca|mca|mba|${ABBR}|[Dd]egree|[Gg]raduate|DEGREE)(?![A-Za-z])(?:(?!\\b(?:with|and|experience|years?)\\b|\\d)[^\\n;,]){0,30}?\\b(?:in|of)\\s+(?=[A-Z])`,
);
const FIELD_AT = new RegExp(`^${FIELD}`);
const NEXT_FIELD = new RegExp(`^(${OR})(?!${ABBR})(${FIELD})`);
const SIMILAR_AT = new RegExp(`^${OR_SIMILAR}`);
/** A broad faculty that the real field follows: "Bachelor of Technology in Computer Science". */
const FACULTY = /^(?:Technology|Engineering|Science|Arts|Commerce|Philosophy|Business Administration)$/;
/** A known tool or language, never a field of study ("Accounting" and "Statistics" are known skills people also study). */
const isTool = (x: string) => !!termFor(x) && isTechTerm(termFor(x)!.name) && !/^(?:statistics|machine learning|data analy)/i.test(x);
/** The degree a line asks for: any of its fields ("Computer Science, Information Technology or a related field"), and the
 *  level when it names one that matters (an MBA). `text` is only the words that say so. */
function degreeAsked(line: string): { text: string; fields: string[]; level?: string } | null {
  const m = line.match(DEGREE_START);
  if (!m) return null;
  const from = m.index ?? 0;
  let at = from + m[0].length;
  const first = line.slice(at).match(FIELD_AT)?.[0];
  if (!first || isTool(first) || FILLER.has(first.toLowerCase())) return null;
  at += first.length;
  let field = first;
  const inField = FACULTY.test(first) ? line.slice(at).match(new RegExp(`^\\s+in\\s+(${FIELD})`)) : null;
  if (inField) {
    field = inField[1];
    at += inField[0].length;
  }
  const fields = [field];
  for (let n = line.slice(at).match(NEXT_FIELD); n && fields.length < 6; n = line.slice(at).match(NEXT_FIELD)) {
    // After a comma, another field only when the list goes on to an "or": "…Computer Science, Python, AWS" is a skills list.
    if (isTool(n[2]) || (!/or|\//.test(n[1]) && !/^[^.;\n]*\bor\b/.test(line.slice(at + n[0].length)))) break;
    fields.push(n[2]);
    at += n[0].length;
  }
  at += line.slice(at).match(SIMILAR_AT)?.[0].length ?? 0;
  return { text: line.slice(from, at), fields: fields.map((f) => f.replace(/\s+(?:or|and)$/i, "").trim()), level: /\bMBA\b/i.test(m[0]) ? "MBA" : /\bPGDM\b/.test(m[0]) ? "PGDM" : undefined };
}
/** "B.Com or M.Com", "BCA, B.Tech or equivalent", "MBA/PGDM": one requirement, met by any of them. */
const DEGREE_CHOICE = new RegExp(`(?<![A-Za-z.])${ABBR}(?:${OR}${ABBR})+${OR_SIMILAR}`);
const degreeForms = (name: string): string[] => DEGREE_NAMES.find(([re]) => re.test(name.trim()))?.[1] ?? [name];

const STUDY = /\b(?:[bm]\.?\s?tech|[bm]\.\s?e\b|[bm]\.?\s?sc|[bm]\.?\s?com|[bm]\.?\s?ed|bachelor(?:['’]?s)?|master(?:['’]?s)?|mba|pgdm|bba|bca|mca|ph\.?\s?d|diploma|degree|graduate|graduation|graduated|student|studying|studied|university|college|institute|academy)\b/i;
const STUDY_HEADING = /^\s*(?:[#*]+\s*)?education\s*:?\s*\**\s*$/i;
const OTHER_HEADING = /^\s*(?:[#*]+\s*)?(?:about|summary|headline|experience|work experience|skills|top skills|certifications?|licen[cs]es.*|projects|languages|hono(?:u)?rs.*|volunteer.*|courses|publications|patents|contact|recommendations|interests)\s*:?\s*\**\s*$/i;
const STUDIES = new Map<string, string>();
/** The lines of a text that are about studies, normalised: its Education section, and any line that names a degree or a
 *  college. */
function studiesIn(raw: string): string {
  const hit = STUDIES.get(raw);
  if (hit !== undefined) return hit;
  let inside = false;
  const out: string[] = [];
  for (const line of cleanPaste(raw).split("\n")) {
    if (STUDY_HEADING.test(line)) inside = true;
    else if (OTHER_HEADING.test(line)) inside = false;
    else if (inside || STUDY.test(line)) out.push(line);
  }
  if (STUDIES.size > 64) STUDIES.clear();
  const norm = normalise(out.join("\n"));
  STUDIES.set(raw, norm);
  return norm;
}
const fieldForms = (field: string): string[] => {
  const key = normalise(field === "IT" ? "Information Technology" : field).trim();
  return [key, ...(FIELD_SHORT[key] ?? []).map((x) => normalise(x).trim())];
};
/** Whether a text (their profile) holds a degree a line names: "B.Com degree", "Information Technology degree". Only its
 *  studies count: "marketing" in a job is not a marketing degree. */
export function holdsDegree(name: string, raw: string): boolean {
  if (!/\b(?:degree|graduate|graduation|bachelor|master)/i.test(name) && !new RegExp(`^${ABBR}$`).test(name.trim())) return false;
  const field = name.replace(/\b(?:a|an|the|degree|graduate|graduation|bachelor(?:['’]?s)?|master(?:['’]?s)?|in|of|or|related|field|equivalent)\b/gi, " ").replace(/\s+/g, " ").trim();
  if (!field) return false;
  const studies = studiesIn(raw);
  return [...degreeForms(field).map((x) => normalise(x).trim()), ...fieldForms(field)].some((x) => has(studies, x));
}
/** A category with its example in brackets ("SQL databases (PostgreSQL)", "cloud platforms (AWS)"): the example is the
 *  keyword, the category is not one of its own. */
const CATEGORY_EXAMPLE = /\b(?:[A-Za-z][\w-]*\s+){0,2}(?:platforms?|databases?|tools?|frameworks?|languages?|services?|systems?|stores?|clouds?|providers?)\s*\(([^()\n]+)\)/gi;
const COLLAB_NOUN = "(?:engineers?|managers?|teams?|stakeholders?|designers?|analysts?|developers?|departments?|colleagues|peers|leads?|leadership)";
/** "Collaborate with frontend engineers and product managers", "work with the product and frontend teams": who they
 *  work with, never a keyword (not "Frontend engineers", not "Product management"). */
const COLLABORATE = new RegExp(
  `\\b(?:collaborat\\w*|work(?:s|ing)?|partner(?:s|ing)?|liais\\w*|coordinat\\w*)\\s+(?:closely\\s+)?with\\s+(?:the\\s+|our\\s+|a\\s+)?(?:[\\w/-]+\\s+){0,3}?${COLLAB_NOUN}\\b(?:\\s*(?:,|and|&)\\s*(?:the\\s+)?(?:[\\w/-]+\\s+){0,3}?${COLLAB_NOUN}\\b)*`,
  "gi",
);

interface DegreeAsked {
  name: string;
  /** Its fields, or the degrees that will do. */
  alt: string[];
  /** An MBA asked for by name: the profile must hold one, in the field. */
  level?: string[];
}
/** A post with the parts that are never keywords taken out and the ones read a fixed way set aside: the degree it asks
 *  for (one keyword, met by any of its fields or levels), a category's bracketed example (the example alone) and who they
 *  work with. */
function preparePost(post: string): { text: string; degrees: Map<string, DegreeAsked> } {
  const degrees = new Map<string, DegreeAsked>();
  const norm = (x: string) => normalise(x).trim();
  // Only the degree leaves the line: "B.Tech in Computer Science with Python and AWS" still asks for Python and AWS.
  const lines = post.split("\n").map((line) => {
    let left = line;
    const asked = degreeAsked(left);
    if (asked) {
      const name = asked.level ? `${asked.level} in ${asked.fields[0]}` : `${asked.fields[0]} degree`;
      degrees.set(norm(name), { name, alt: asked.fields.flatMap(fieldForms), level: asked.level ? degreeForms(asked.level).map(norm) : undefined });
      left = left.replace(asked.text, " ");
    }
    const choice = left.match(DEGREE_CHOICE);
    if (choice) {
      const names = choice[0].match(new RegExp(ABBR, "g")) ?? [];
      const name = names.map((x) => x.trim()).join(" or ");
      degrees.set(norm(name), { name, alt: names.flatMap(degreeForms).map(norm) });
      left = left.replace(choice[0], " ");
    }
    if (left === line) return line;
    // What is left of a line that was only about the degree ("from a good institute", "required") is not a keyword.
    const rest = left.replace(/\b(?:from|a|an|the|any|good|reputed|recogni[sz]ed|institutes?|university|college|is|are|must|required|preferred|mandatory|with|and|or|full[- ]?time|regular)\b/gi, "");
    return /[A-Za-z]{2,}/.test(rest) ? left.replace(/^(\s*[-*•]\s*)[\s,;:]*(?:with|and|plus)?\s+/i, "$1") : "";
  });
  const text = lines
    .join("\n")
    .replace(CATEGORY_EXAMPLE, (all, inner: string) => (splitItems(inner).every((x) => termFor(x.trim())) ? inner : all))
    .replace(COLLABORATE, " ");
  return { text, degrees };
}

/** Where in a post a keyword is asked for: requirements weigh more than duties, duties more than anything else. */
const WEIGHT = { REQ: 3, DUTY: 2, NONE: 1 } as const;
function blocksOf(post: string): Record<keyof typeof WEIGHT, string> {
  const out = { REQ: [] as string[], DUTY: [] as string[], NONE: [] as string[] };
  let block: "REQ" | "DUTY" | "SKIP" | null = null;
  for (const line of post.split("\n")) {
    if (!line.trim()) continue;
    const bare = line.replace(BULLET, "");
    const heading = !BULLET.test(line) || bare.trim().split(/\s+/).length <= 4 ? headingKind(bare) : null;
    if (heading && bare.replace(/[\s*_:–—-]+$/, "").trim().split(/\s+/).length <= 5) {
      block = heading;
      continue;
    }
    const label = !BULLET.test(line) ? line.match(INLINE_LABEL) : null;
    const kind = label ? (label[1] ? headingKind(label[1]) : "REQ") : BULLET.test(line) ? block : null;
    if (!BULLET.test(line) && !label) block = null;
    if (kind !== "SKIP") out[kind ?? "NONE"].push(line);
  }
  return { REQ: out.REQ.join("\n"), DUTY: out.DUTY.join("\n"), NONE: out.NONE.join("\n") };
}

export interface PostKeyword {
  name: string;
  term?: Term;
  alt?: string[];
  /** A degree: met only by what their profile says they studied (and by an MBA only when it names one). */
  degree?: boolean;
  level?: string[];
  /** 3 when a requirements list asks for it, 2 a duties list, 1 elsewhere in the post. */
  weight?: number;
}

/** A keyword's content words as lemmas ("REST API design" → rest, api, design). */
const lemmasOf = (name: string) => normalise(name).trim().split(" ").filter((w) => w && !STOP.has(w));
const genericWord = (w: string) => STOP.has(w) || GENERIC.has(w) || FILLER.has(w) || PLAIN.has(w) || PRONOUN.test(w) || LEAD_IN.test(`${w} `);

/**
 * Two keywords where one's words are all inside the other's and the rest is only wording ("REST API design" and "REST
 * APIs"; "CI/CD pipelines" and "CI/CD") are one requirement: the one asked for in the weightier part of the post is kept
 * (requirements over duties), on a tie the shorter. "Lead nurturing in HubSpot" and "HubSpot" are two.
 */
function mergeSupersets(keywords: Map<string, PostKeyword>): Map<string, PostKeyword> {
  const list = [...keywords].map(([id, k]) => [id, new Set(lemmasOf(k.name))] as const);
  for (const [big, bw] of list) {
    // Only a phrase read from the post's wording takes in a shorter keyword: a known skill ("Data analysis") never
    // swallows another ("Analytical").
    if (!keywords.has(big) || keywords.get(big)!.term) continue;
    for (const [small, sw] of list) {
      if (big === small || !keywords.has(small) || !sw.size || sw.size >= bw.size || ![...sw].every((w) => bw.has(w))) continue;
      const rest = [...bw].filter((w) => !sw.has(w));
      if (!rest.every(genericWord)) continue;
      const B = keywords.get(big)!;
      const S = keywords.get(small)!;
      const keepBig = (B.weight ?? 1) > (S.weight ?? 1);
      const [drop, keep] = keepBig ? [small, B] : [big, S];
      keep.weight = Math.max(B.weight ?? 1, S.weight ?? 1);
      keywords.delete(drop);
      if (!keepBig) break;
    }
  }
  return keywords;
}

/** Fewer keywords than this from a long post, and its duties are read for more. */
const FEW_KEYWORDS = 12;
/** Written like a tool or a standard, not like a word: an acronym, mixed case, a digit or a tech mark ("gRPC", "D365"). */
const TOOL_NAME = /^\S*(?:[A-Z][A-Z\d&]|[a-z][A-Z]|[A-Za-z]\d|\+\+|#)\S*$/;

/** The keywords one job post asks for, as id → display name, and the requirements it lists that can't be read. */
export function readPost(post: string): { keywords: Map<string, PostKeyword>; unread: string[]; sectioned: boolean; strict: boolean } {
  const tidy = tidyPost(post);
  const { text, degrees } = preparePost(withoutNegated(tidy.text));
  const req = requirementItems(text);
  // In a long post a phrase around a known skill ("lead rigorous code reviews") is that skill, not a keyword of its own.
  if (tidy.strict) for (const [id, name] of [...req.items]) if (taxonomyIn(name).length) req.items.delete(id);
  const long = spelledOut(text);
  // A spelled-out acronym is one keyword (ABM), found in a profile by either form.
  for (const phrase of long.values()) req.items.delete(phrase);
  const claimed = [...req.items.keys(), ...long.values()];
  const terms = taxonomyIn(text, claimed);
  const keywords = new Map<string, PostKeyword>();
  for (const t of terms) keywords.set(t.forms[0], { name: t.name, term: t });
  for (const [id, name] of [...req.items, ...proseListNames(text), ...namedTerms(text, terms, claimed)]) if (!keywords.has(id)) keywords.set(id, { name, ...(long.has(id) ? { alt: [long.get(id)!] } : {}) });
  // Each part of the post read the same way as the whole (claimed phrases first, longer terms before shorter ones).
  const blocks = blocksOf(text);
  const parts = (["REQ", "DUTY", "NONE"] as const).map((b) => ({ b, raw: blocks[b], norm: normalise(blocks[b]), terms: new Set(taxonomyIn(blocks[b], claimed)) }));
  const inBlock = (id: string, k: PostKeyword, b: keyof typeof WEIGHT) => {
    const part = parts.find((x) => x.b === b)!;
    return k.term ? part.terms.has(k.term) : has(part.norm, id) || overlapIn(id, part.raw);
  };
  for (const [id, k] of keywords) k.weight = inBlock(id, k, "REQ") ? WEIGHT.REQ : inBlock(id, k, "DUTY") ? WEIGHT.DUTY : WEIGHT.NONE;
  // A long post is mostly prose about the company and the work: outside its requirements only known skills count, and
  // names of tools where the duties mention them. When that leaves few (a profession the skill list knows little about),
  // what the duties name counts too ("Handle bank reconciliation"), but never the duty itself ("Demonstrates care").
  if (tidy.strict && (blocks.REQ.trim() || blocks.DUTY.trim())) {
    const wording = [...keywords].filter(([, k]) => !k.term && k.weight !== WEIGHT.REQ && !(k.weight === WEIGHT.DUTY && TOOL_NAME.test(k.name)));
    const few = keywords.size - wording.length < FEW_KEYWORDS;
    const verbs = new Set(blocks.DUTY.split("\n").map((l) => l.replace(BULLET, "").trim().split(/\s+/)[0]?.toLowerCase()));
    for (const [id, k] of wording) if (!few || k.weight !== WEIGHT.DUTY || !/\s/.test(k.name) || verbs.has(k.name.split(/\s+/)[0].toLowerCase())) keywords.delete(id);
  }
  for (const [id, d] of degrees) keywords.set(id, { name: d.name, alt: d.alt, level: d.level, degree: true, weight: WEIGHT.REQ });
  return { keywords: mergeSupersets(withoutContained(keywords)), unread: req.unread, sectioned: !!(blocks.REQ.trim() || blocks.DUTY.trim()), strict: tidy.strict };
}

/** The keywords one job post asks for, as id → display name. */
export const postKeywords = (post: string) => readPost(post).keywords;

/** The most job keywords one match reads: past this the list is noise, not requirements. */
export const MAX_KEYWORDS = 25;

/** The keywords 1–3 job posts ask for, matched against the profile text. Null when no post has text. */
export function keywordMatch(jobPosts: string[], profileText: string, opts: MatchOptions = {}): KeywordMatch | null {
  const posts = jobPosts.map((p) => p.trim()).filter((p) => p.length >= 20).slice(0, 3);
  if (!posts.length) return null;
  const profile = { raw: profileText, norm: normalise(profileText) };
  const also = opts.alsoIn !== undefined ? { raw: opts.alsoIn, norm: normalise(opts.alsoIn) } : null;
  const excluded = new Set((opts.exclude ?? []).map((x) => normalise(x.replace(/\s*\(.*?\)\s*/g, " ")).trim()).filter(Boolean));
  const keywords = new Map<string, PostKeyword & { posts: number; weight: number; order: number }>();
  const unread = new Map<string, { text: string; posts: number }>();
  let limit = false;
  for (const p of posts) {
    const read = readPost(p);
    limit ||= read.sectioned || read.strict;
    let place = 0;
    for (const [id, k] of read.keywords) {
      const had = keywords.get(id);
      keywords.set(id, { name: had?.name ?? k.name, term: k.term, alt: had?.alt ?? k.alt, degree: k.degree, level: k.level, posts: (had?.posts ?? 0) + 1, weight: Math.max(had?.weight ?? 0, k.weight ?? 1), order: Math.min(had?.order ?? Infinity, place++) });
    }
    for (const u of new Set(read.unread)) {
      const key = normalise(u).trim();
      unread.set(key, { text: unread.get(key)?.text ?? u, posts: (unread.get(key)?.posts ?? 0) + 1 });
    }
  }
  withoutContained(keywords);
  // At most MAX_KEYWORDS: the ones most posts ask for first, then requirements over duties, then known skills over
  // phrases, then by their place in their own post (so the first post never crowds out the others). Only a short post
  // with no sections is left whole: every phrase in it was written as a requirement.
  if (limit && keywords.size > MAX_KEYWORDS) {
    const known = (k: PostKeyword) => (k.term || k.degree ? 1 : 0);
    const keep = new Set([...keywords].sort(([, a], [, b]) => b.posts - a.posts || b.weight - a.weight || known(b) - known(a) || a.order - b.order).slice(0, MAX_KEYWORDS).map(([id]) => id));
    for (const id of [...keywords.keys()]) if (!keep.has(id)) keywords.delete(id);
  }
  // A phrase that is not a known skill counts by most of its content words (see overlapIn), not only as written whole.
  const inText = (id: string, k: PostKeyword, t: { raw: string; norm: string }) =>
    k.degree ? (k.alt ?? []).some((x) => has(studiesIn(t.raw), x)) && (!k.level || k.level.some((x) => has(studiesIn(t.raw), x))) : k.term ? hasSkill(t.raw, k.name, t.norm) : [id, ...(k.alt ?? [])].some((x) => has(t.norm, x) || overlapIn(x, t.raw)) &&
    // "Forecast monthly sales" is not shown by "Grew monthly sales": the skill it names (forecasting) must be there.
    (has(t.norm, id) || !!k.alt || termsIn(k.name).every((n) => hasSkill(t.raw, n, t.norm)));
  const isExcluded = (id: string, k: PostKeyword) => excluded.has(id) || excluded.has(normalise(k.name).trim()) || !!k.term?.forms.some((f) => excluded.has(f));
  // Evidence for a keyword: the evidence text has it (any case, stem or spelling), or shows it in other words.
  const backed = (id: string, k: PostKeyword, t: { raw: string; norm: string }) => inText(id, k, t) || shownInOtherWords(id, t.norm);
  const all: (Keyword & { inText: boolean; backed: boolean })[] = [...keywords].map(([id, k]) => {
    const found = inText(id, k, profile);
    const ok = !also || backed(id, k, also);
    // The draft's own "Learn" list never overrules the original profile: a keyword the evidence shows ("Computer Science
    // degree" ← BTech in CSE) counts even when the draft lists it as something to learn.
    return { id, name: k.name, posts: k.posts, inText: found, backed: ok, inProfile: found && ok && (!!also || !isExcluded(id, k)) };
  });
  const rank = (a: Keyword, b: Keyword) => b.posts - a.posts || a.name.localeCompare(b.name);
  const weight = (ks: { posts: number }[]) => ks.reduce((n, k) => n + k.posts, 0);
  const plain = ({ inText: _t, backed: _b, ...k }: Keyword & { inText: boolean; backed: boolean }): Keyword => k;
  const matched = all.filter((k) => k.inProfile).sort(rank).map(plain);
  const missing = all.filter((k) => !k.inText).sort(rank).map(plain);
  const unverified = all.filter((k) => k.inText && !k.inProfile).sort(rank).map(plain);
  const addable = also ? all.filter((k) => !k.inProfile && k.backed).sort(rank).map(plain) : undefined;
  const unreadList = [...unread.values()];
  if (all.length < 2) return { posts: posts.length, percent: null, tooFew: true, matched, missing, unverified, addable, unread: unreadList };
  // Requirements that couldn't be read count as not matched (as do unverified keywords): the percentage never quietly
  // leaves them out.
  const raw = Math.round((weight(matched) / (weight(all) + weight(unreadList))) * 100);
  const gaps = missing.length || unverified.length || unreadList.length;
  return { posts: posts.length, percent: gaps ? Math.min(raw, 99) : raw, tooFew: false, matched, missing, unverified, addable, unread: unreadList };
}
