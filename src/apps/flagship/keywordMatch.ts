/*
 * Job Post Keyword Match for LinkedIn Profile Makeover: which skills and terms 1–3 target job posts ask
 * for, which of them the profile already shows, and which are missing (ranked by how many posts ask).
 * Deterministic and local (no AI, no credits): a curated list of skills with their common variants,
 * plus acronyms and phrases taken from the posts themselves. A keyword counts as "in the profile" only
 * when the profile's own words contain it, so nothing is claimed for the person.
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
  /** 0–100, each keyword weighted by how many posts mention it. */
  percent: number;
  matched: Keyword[];
  missing: Keyword[];
}

/** A word's base form, so "roadmaps" matches "roadmap" and "stakeholders" matches "stakeholder". */
const stem = (w: string) => (w.length > 3 && /[^su]s$/.test(w) && !/(ss|is|us)$/.test(w) ? w.slice(0, -1) : w);

/** Lower case; keeps tech tokens like node.js, c++, c#, a/b, ci/cd, p&l; words singular. */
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
    .filter(Boolean)
    .map(stem)
    .join(" ")} `;
}
const has = (norm: string, phrase: string) => norm.includes(` ${phrase} `);

/** Skills and terms recruiters search for, each with the variants that mean the same thing. */
const DICTIONARY: [string, ...string[]][] = [
  // Engineering and data
  ["Python"], ["SQL", "mysql", "postgresql", "postgres"], ["Java"], ["JavaScript", "js"], ["TypeScript"], ["React", "react.js", "reactjs"],
  ["Node.js", "nodejs", "node"], ["Go (Golang)", "golang"], ["C++"], ["C#"], [".NET", "dotnet", "asp.net"], ["Kotlin"], ["Swift"], ["Flutter"], ["Android"], ["iOS"],
  ["HTML"], ["CSS"], ["REST APIs", "rest api", "restful"], ["APIs", "api"], ["GraphQL"], ["Microservices", "microservice"], ["AWS", "amazon web services"],
  ["Azure"], ["GCP", "google cloud"], ["Docker"], ["Kubernetes", "k8s"], ["CI/CD", "cicd", "ci cd"], ["Git", "github", "gitlab"], ["Linux"], ["Terraform"],
  ["Spark", "apache spark", "pyspark"], ["Kafka"], ["Airflow"], ["Snowflake"], ["MongoDB"], ["Redis"], ["Machine learning", "ml"], ["Deep learning"],
  ["NLP", "natural language processing"], ["Generative AI", "genai", "llm", "llms"], ["Data analysis", "data analytics"], ["Data visualisation", "data visualization"],
  ["Statistics", "statistical analysis"], ["Excel", "ms excel", "advanced excel"], ["Power BI", "powerbi"], ["Tableau"], ["Looker"], ["Dashboards", "dashboard"],
  ["ETL"], ["Unit testing", "unit test"], ["Test automation", "automation testing"], ["System design"], ["Data structures"],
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

interface Term {
  name: string;
  forms: string[];
}
const TERMS: Term[] = DICTIONARY.map(([name, ...alts]) => ({ name, forms: [...new Set([name, ...alts].map((f) => normalise(f).trim()))].filter(Boolean) }));

/** Acronyms that are not skills. */
const NOT_ACRONYM = new Set(
  "I II III IV VI VII VIII IX XI XII A AN THE AND OR OF TO IN ON AT BY US USA UK UAE CTC LPA JD EOE NA ETA FAQ ASAP WFH WFO IST PM AM CEO CTO CFO COO VP SVP HQ INR USD YOE YRS MBA BTECH BE MCA BCA IIT IIM NIT PVT LTD LLP INC".split(" "),
);
/** Words that make a phrase generic job-ad filler rather than a skill. */
const FILLER = new Set(
  ("a an the and or of to in on at by for with from as is are be will must should can may our we you your their this that these those it its into " +
    "experience year years work working team teams ability strong excellent good great skill skills knowledge role job company candidate candidates responsibilities " +
    "requirements required preferred plus etc including understanding opportunity apply join looking ideal environment fast paced paced least minimum degree " +
    "bachelor bachelors master masters hands on proven track record well using use based new across within level senior junior mid other others day days").split(" "),
);

/** Acronyms (e.g. "NPCI") and tech tokens (e.g. "next.js") in a post, with how they were written. */
function rawTerms(post: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of post.matchAll(/\b[A-Z][A-Z0-9&]{1,6}\b/g)) if (!NOT_ACRONYM.has(m[0])) out.set(normalise(m[0]).trim(), m[0]);
  for (const m of post.matchAll(/\b[a-z0-9]+(?:\.[a-z]{2,4}|\+\+|#)(?![a-z0-9])/gi)) if (!/^\d/.test(m[0]) && !/\.(com|in|org|io|co)$/i.test(m[0])) out.set(normalise(m[0]).trim(), m[0]);
  return out;
}

/** Two-word phrases a post uses, without filler at either end (e.g. "payment gateway"). */
function phrases(post: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const sentence of post.split(/[\n.;:!?•·|()]+/)) {
    const words = sentence.split(/[\s,/]+/).filter(Boolean);
    for (let i = 0; i + 1 < words.length; i++) {
      const pair = [words[i], words[i + 1]];
      if (pair.some((w) => !/^[a-z][a-z-]{2,}$/i.test(w) || FILLER.has(w.toLowerCase()))) continue;
      out.set(normalise(pair.join(" ")).trim(), pair.join(" ").toLowerCase());
    }
  }
  return out;
}

/** The keywords 1–3 job posts ask for, matched against the profile text. Null when no post has text. */
export function keywordMatch(jobPosts: string[], profileText: string): KeywordMatch | null {
  const posts = jobPosts.map((p) => p.trim()).filter((p) => p.length >= 20).slice(0, 3);
  if (!posts.length) return null;
  const normPosts = posts.map(normalise);
  const profile = normalise(profileText);
  const found = new Map<string, { name: string; posts: number; inProfile: boolean }>();
  const covered: string[] = [];

  // 1. Known skills and terms, by any of their variants.
  for (const t of TERMS) {
    const n = normPosts.filter((p) => t.forms.some((f) => has(p, f))).length;
    if (!n) continue;
    found.set(t.forms[0], { name: t.name, posts: n, inProfile: t.forms.some((f) => has(profile, f)) });
    covered.push(...t.forms);
  }
  const known = (id: string) => covered.some((f) => f === id || ` ${id} `.includes(` ${f} `) || ` ${f} `.includes(` ${id} `));

  // 2. Acronyms and tech tokens the posts use that the list doesn't know (e.g. "NPCI", "next.js").
  const counts = new Map<string, { name: string; posts: number }>();
  posts.forEach((p) => {
    for (const [id, name] of rawTerms(p)) if (!known(id)) counts.set(id, { name: counts.get(id)?.name ?? name, posts: (counts.get(id)?.posts ?? 0) + 1 });
  });
  // 3. Phrases that two or more posts share (one post's wording alone is too noisy to call a keyword).
  if (posts.length >= 2) {
    const shared = new Map<string, { name: string; posts: number }>();
    posts.forEach((p) => {
      for (const [id, name] of phrases(p)) if (!known(id)) shared.set(id, { name: shared.get(id)?.name ?? name, posts: (shared.get(id)?.posts ?? 0) + 1 });
    });
    [...shared].filter(([, v]) => v.posts >= 2).sort((a, b) => b[1].posts - a[1].posts).slice(0, 12).forEach(([id, v]) => counts.set(id, v));
  }
  for (const [id, v] of counts) if (!found.has(id)) found.set(id, { ...v, inProfile: has(profile, id) });

  const all: Keyword[] = [...found].map(([id, v]) => ({ id, ...v }));
  const rank = (a: Keyword, b: Keyword) => b.posts - a.posts || a.name.localeCompare(b.name);
  const weight = (ks: Keyword[]) => ks.reduce((n, k) => n + k.posts, 0);
  const matched = all.filter((k) => k.inProfile).sort(rank);
  const missing = all.filter((k) => !k.inProfile).sort(rank);
  const total = weight(all);
  return { posts: posts.length, percent: total ? Math.round((weight(matched) / total) * 100) : 0, matched, missing };
}
