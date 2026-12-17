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
 * A keyword counts as "in the profile" only when the profile's own words contain it.
 */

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
  missing: Keyword[];
}

export interface MatchOptions {
  /** A keyword counts only if this text has it too (a rewritten draft is checked against the original
   *  profile, so a rewrite never earns points for a skill the person didn't have). */
  alsoIn?: string;
  /** Never counted as in the profile (e.g. the draft's own "Missing / Suggested Skills"). */
  exclude?: string[];
}

/** A word's base form, so "roadmaps" matches "roadmap" and "stakeholders" matches "stakeholder". */
const stem = (w: string) => (w.length > 3 && /[^su]s$/.test(w) && !/(ss|is|us)$/.test(w) ? w.slice(0, -1) : w);

/** Slash terms that are one thing; any other slash separates two words ("Agile/Scrum"). */
const SLASH_TERMS = /^(a\/b|ci\/cd|ui\/ux|tcp\/ip|i\/o)$/;

/** Lower case, whole words, singular; keeps tech tokens like node.js, c++, c#, a/b, ci/cd, p&l. */
export function normalise(text: string): string {
  return ` ${text
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9+#./&\s-]/g, " ")
    .replace(/(^|\s)[-–—]+|[-–—]+(\s|$)/g, " ")
    .replace(/-/g, " ")
    // A dot or slash that ends a word is punctuation ("…in SQL.", "and/ or"); inside a token it is kept (node.js, a/b).
    .replace(/[./](?![a-z0-9])/g, " ")
    .split(/\s+/)
    .flatMap((w) => (w.includes("/") && !SLASH_TERMS.test(w) ? w.split("/") : [w]))
    .filter(Boolean)
    .map(stem)
    .join(" ")} `;
}
const has = (norm: string, phrase: string) => norm.includes(` ${phrase} `);

/** Skills and terms recruiters search for, each with only the variants that mean exactly the same thing. */
const DICTIONARY: [string, ...string[]][] = [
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
  ["Playwright"], ["Postman"], ["System design"], ["Data structures"], ["Algorithms"],
  // Product and design
  ["Product management", "product manager"], ["Product strategy"], ["Product roadmap", "roadmap", "product roadmaps"], ["Product discovery"], ["User research"],
  ["A/B testing", "ab testing", "a/b test", "split testing", "experimentation"], ["Go-to-market", "go to market", "gtm"], ["PRDs", "prd", "product requirement"],
  ["Requirements gathering", "requirement document"], ["Agile", "agile methodology"], ["Scrum"], ["Kanban"], ["Sprint planning", "sprint"],
  ["JIRA"], ["Confluence"], ["Figma"], ["UX", "user experience"], ["UI", "user interface"], ["Wireframing", "wireframe"], ["Prototyping", "prototype"],
  ["Design systems", "design system"], ["OKRs", "okr"], ["KPIs", "kpi", "metrics"], ["Funnel analysis", "funnel"], ["Retention"], ["Growth marketing", "growth hacking"],
  // Domain
  ["Payments", "payment"], ["UPI"], ["Fintech"], ["Lending", "loans"], ["Banking"], ["KYC"], ["Risk management"], ["Fraud"], ["Compliance", "regulatory"],
  ["Subscriptions", "subscription"], ["E-commerce", "ecommerce"], ["SaaS"], ["B2B"], ["B2C"], ["Marketplace"], ["Healthcare"], ["EdTech"],
  // Business, marketing, sales, finance, people
  ["Stakeholder management", "stakeholder", "stakeholders"], ["Cross-functional collaboration", "cross functional", "cross-functional"], ["Leadership", "led team", "team lead"],
  ["Mentoring", "mentor", "coaching"], ["Communication", "communication skills"], ["Problem solving"], ["Project management"], ["Program management"],
  ["Budgeting", "budget"], ["Forecasting", "forecast"], ["P&L", "p and l", "profit and loss"], ["Financial modelling", "financial modeling"], ["Accounting"],
  ["GST"], ["Taxation", "tax"], ["Audit"], ["Tally"], ["SAP"], ["Salesforce"], ["HubSpot"], ["CRM"], ["Lead generation"], ["B2B sales", "enterprise sales"],
  ["Account management"], ["Negotiation"], ["Customer success"], ["Customer support"], ["SEO"], ["SEM", "google ads"], ["Performance marketing"],
  ["Content marketing", "content strategy"], ["Social media", "social media marketing"], ["Email marketing"], ["Google Analytics", "ga4"], ["Brand management", "branding"],
  ["Recruitment", "recruiting", "talent acquisition"], ["Onboarding"], ["Operations", "ops"], ["Supply chain"], ["Vendor management"],
];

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
/** The taxonomy, longest form first: a longer term ("REST APIs", "SQL Server") claims its words before a shorter one
 *  inside it ("APIs", "SQL") can. */
export const TERMS: Term[] = [
  ...DICTIONARY.map(([name, ...alts]) => ({ name, forms: [...new Set([name, ...alts].map((f) => normalise(f).trim()))].filter(Boolean) })),
  SHORT("Go", /\bgolang\b/i),
  SHORT("C"),
  SHORT("R"),
].sort((a, b) => Math.max(...b.forms.map((f) => f.length)) - Math.max(...a.forms.map((f) => f.length)));

/** The taxonomy term a skill name belongs to, by any of its exact variants ("Postgres" → PostgreSQL). */
export function termFor(skill: string): Term | undefined {
  const n = normalise(skill.replace(/\s*\(.*?\)\s*/g, " ")).trim();
  return TERMS.find((t) => t.forms.includes(n) || normalise(t.name).trim() === n);
}

/** Whether the person's own text has a skill: its taxonomy variants as whole words, else the exact words. */
export function hasSkill(raw: string, skill: string, norm = normalise(raw)): boolean {
  const t = termFor(skill);
  if (t) return t.inProfile ? t.inProfile(raw) : t.forms.some((f) => has(norm, f));
  const n = normalise(skill.replace(/\s*\(.*?\)\s*/g, " ")).trim();
  return !!n && has(norm, n);
}

/** Acronyms that are not skills. */
const NOT_ACRONYM = new Set(
  "I II III IV VI VII VIII IX XI XII A AN THE AND OR OF TO IN ON AT BY US USA UK UAE CTC LPA JD EOE NA ETA FAQ ASAP WFH WFO IST PM AM CEO CTO CFO COO VP SVP HQ INR USD YOE YRS MBA BTECH BE MCA BCA IIT IIM NIT PVT LTD LLP INC".split(" "),
);
/** Words that are job-ad filler, never a skill on their own. */
const FILLER = new Set(
  ("a an the and or of to in on at by for with from as is are be will must should can may our we you your their this that these those it its into " +
    "experience year years work working team teams ability strong excellent good great skill skills knowledge role job company candidate candidates responsibilities " +
    "requirements required preferred plus etc including understanding opportunity apply join looking ideal environment fast paced least minimum degree " +
    "bachelor bachelors master masters hands on proven track record well using use based new across within level senior junior mid other others day days have").split(" "),
);
/** Capitalised words a list can start with that are plain English, not skills ("Design, build and ship…"). */
const PLAIN = new Set(
  ("design build ship own lead drive manage work develop deliver create support define run write use plan test maintain improve collaborate communicate ensure " +
    "help learn mentor review analyse analyze partner engineering business customers customer users user data services systems tools product products features " +
    "feature teams team people clients client stakeholders quality performance security scalability reliability ownership excellence bonus benefits salary " +
    "insurance leave remote hybrid onsite office location responsibilities requirements qualifications skills experience nice scale must").split(" "),
);
/** Places a post may list ("Bengaluru, Pune, Mumbai") that are not keywords. */
const PLACES = new Set(
  "india bengaluru bangalore mumbai pune delhi new gurugram gurgaon noida hyderabad chennai kolkata ahmedabad indore jaipur kochi chandigarh lucknow remote hybrid onsite usa uk singapore dubai".split(" "),
);
/** Requirement wording in front of a skill in a list item ("Must have Go", "scale REST APIs", "proficient in SQL"). */
const LEAD_IN =
  /^(?:(?:must[- ]have|nice[- ]to[- ]have|good[- ]to[- ]have|required|preferred|bonus|plus|strong|solid|good|excellent|deep|proven|hands[- ]on|working|basic|advanced|expert|proficient|proficiency|experience[d]?|knowledge|expertise|familiarity|exposure|understanding|ability|scale|scaling|build|building|design|designing|develop|developing|maintain|maintaining|use|using|run|running|write|writing|own|owning|ship|shipping|with|in|of|on|to|and|at|a|an|the)\s+)+/i;
/** …and after it ("Kafka is a plus", "SQL (must)", "Docker experience"). */
const LEAD_OUT = /\s+(?:is|are)\s+(?:a\s+)?(?:plus|preferred|bonus|must|nice to have|good to have)\b.*$|\s*\(.*?\)\s*$|\s+(?:etc|experience|skills?|knowledge|expertise)\.?$/i;
/** A name a recruiter would search for on its own: capitalised, mixed case, an acronym or with tech marks. */
const looksLikeName = (w: string) => /^[A-Z][A-Za-z0-9.+#-]*$|^[a-z]+[A-Z][A-Za-z0-9]*$|[+#]|^\.[a-z]/.test(w) && !PLAIN.has(w.toLowerCase()) && !FILLER.has(w.toLowerCase()) && !PLACES.has(w.toLowerCase());

/** Words of a post with every taxonomy match blanked out, longest first, and the terms found (strict for short names). */
function taxonomyIn(raw: string): { terms: Term[]; rest: string } {
  let norm = normalise(raw);
  const terms: Term[] = [];
  for (const t of TERMS) {
    if (t.inPost) {
      if (t.inPost(raw)) terms.push(t);
      continue;
    }
    const hit = t.forms.filter((f) => has(norm, f));
    if (!hit.length) continue;
    terms.push(t);
    for (const f of hit) norm = norm.split(` ${f} `).join(" \u0000 ");
  }
  return { terms, rest: norm };
}

/** Acronyms (NPCI), compounds (CI/CD, UI/UX) and mixed-case tech names (gRPC, LiveView) the taxonomy doesn't know.
 *  An acronym that is part of a term already found ("REST" in "REST APIs", "CI" in "CI/CD") is not a keyword of its own. */
function namedTerms(post: string, found: Term[]): Map<string, string> {
  const out = new Map<string, string>();
  const claimed = new Set(found.flatMap((t) => t.forms.flatMap((f) => [f, ...f.split(/[\s/&]+/)])));
  const add = (w: string) => {
    const id = normalise(w).trim();
    if (!id || claimed.has(id) || NOT_ACRONYM.has(w) || PLACES.has(w.toLowerCase()) || termFor(w)) return;
    if (id.split(/[/&]/).every((part) => claimed.has(part))) return;
    out.set(id, w);
  };
  for (const m of post.matchAll(/\b[A-Z][A-Z0-9&]{1,6}(?:\/[A-Z][A-Z0-9&]{0,6})*\b/g)) add(m[0]);
  for (const m of post.matchAll(/\b(?:[a-z]+[A-Z][A-Za-z0-9]*|[A-Z][a-z0-9]+[A-Z][A-Za-z0-9]*)\b/g)) add(m[0]);
  for (const m of post.matchAll(/\b[a-z0-9]+(?:\.[a-z]{2,4}|\+\+|#)(?![a-z0-9])/gi)) if (!/^\d/.test(m[0]) && !/\.(com|in|org|io|co)$/i.test(m[0])) add(m[0]);
  return out;
}

/** The skills a post's lists spell out ("Requirements: Go, MySQL, gRPC, Rust, Jenkins") that the taxonomy doesn't
 *  know. Each item loses its requirement wording first; an item made of known skills ("kafka redis") adds nothing
 *  new (the taxonomy found them); anything else is kept only when it is one name-like word ("Rust", "LiveView"). */
function listTerms(post: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const line of post.split(/\n|\.\s+/)) {
    let seg = line.includes(":") ? line.slice(line.indexOf(":") + 1) : line;
    // Keep one-thing slash terms (A/B, CI/CD) together while splitting the list on "/".
    seg = seg.replace(/\b(a\/b|ci\/cd|ui\/ux|tcp\/ip)\b/gi, (m) => m.replace("/", "∕"));
    const parts = seg.split(/\s*(?:,|;|\/|\||•|·|\band\b|\bor\b|\s&\s)\s*/).filter((p) => p.trim());
    if (parts.length < 3) continue;
    for (const part of parts) {
      const item = part.replace(/∕/g, "/").replace(/^[\s"'“(]+|[\s"'”).!?]+$/g, "").replace(LEAD_IN, "").replace(LEAD_OUT, "").trim();
      if (!item || /^\d/.test(item) || termFor(item)) continue;
      const words = item.split(/\s+/);
      // Every word a known skill (or filler): the taxonomy already has them, each on its own.
      if (words.every((w) => termFor(w) || FILLER.has(w.toLowerCase()) || PLAIN.has(w.toLowerCase()))) continue;
      if (words.length === 1 && item.length >= 2 && item.length <= 30 && looksLikeName(item)) out.set(normalise(item).trim(), item);
    }
  }
  return out;
}

/** The keywords one job post asks for, as id → display name: taxonomy terms, then list items and named terms. */
export function postKeywords(post: string): Map<string, { name: string; term?: Term }> {
  const { terms } = taxonomyIn(post);
  const out = new Map<string, { name: string; term?: Term }>();
  for (const t of terms) out.set(t.forms[0], { name: t.name, term: t });
  for (const [id, name] of [...listTerms(post), ...namedTerms(post, terms)]) if (!out.has(id)) out.set(id, { name });
  return out;
}

/** The keywords 1–3 job posts ask for, matched against the profile text. Null when no post has text. */
export function keywordMatch(jobPosts: string[], profileText: string, opts: MatchOptions = {}): KeywordMatch | null {
  const posts = jobPosts.map((p) => p.trim()).filter((p) => p.length >= 20).slice(0, 3);
  if (!posts.length) return null;
  const profile = { raw: profileText, norm: normalise(profileText) };
  const also = opts.alsoIn !== undefined ? { raw: opts.alsoIn, norm: normalise(opts.alsoIn) } : null;
  const excluded = new Set((opts.exclude ?? []).map((x) => normalise(x.replace(/\s*\(.*?\)\s*/g, " ")).trim()).filter(Boolean));
  const keywords = new Map<string, { name: string; posts: number; term?: Term }>();
  for (const p of posts) {
    for (const [id, k] of postKeywords(p)) {
      const had = keywords.get(id);
      keywords.set(id, { name: had?.name ?? k.name, term: k.term, posts: (had?.posts ?? 0) + 1 });
    }
  }
  const inText = (id: string, k: { name: string; term?: Term }, t: { raw: string; norm: string }) => (k.term ? hasSkill(t.raw, k.name, t.norm) : has(t.norm, id));
  const isExcluded = (id: string, k: { name: string; term?: Term }) => excluded.has(id) || excluded.has(normalise(k.name).trim()) || !!k.term?.forms.some((f) => excluded.has(f));
  const all: Keyword[] = [...keywords].map(([id, k]) => ({
    id,
    name: k.name,
    posts: k.posts,
    inProfile: inText(id, k, profile) && (!also || inText(id, k, also)) && !isExcluded(id, k),
  }));
  const rank = (a: Keyword, b: Keyword) => b.posts - a.posts || a.name.localeCompare(b.name);
  const weight = (ks: Keyword[]) => ks.reduce((n, k) => n + k.posts, 0);
  const matched = all.filter((k) => k.inProfile).sort(rank);
  const missing = all.filter((k) => !k.inProfile).sort(rank);
  if (all.length < 2) return { posts: posts.length, percent: null, tooFew: true, matched, missing };
  const raw = Math.round((weight(matched) / weight(all)) * 100);
  return { posts: posts.length, percent: missing.length ? Math.min(raw, 99) : raw, tooFew: false, matched, missing };
}
