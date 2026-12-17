/* Checks for LinkedIn Profile Makeover's local helpers: job-post keyword match, profile parser,
 * Before/After role matching and the profile checker. Run: npm run test:linkedin */

import assert from "node:assert/strict";
import { keywordMatch } from "./keywordMatch";
import { matchRoles, parseOriginalProfile, parseRewritten } from "./linkedinSections";
import { partsFromDraft, partsFromText, scoreDraft, scoreProfile } from "./profileScore";
import { flagshipCareers } from "../defs/flagship-careers";

let passed = 0;
const failed: string[] = [];
function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`ok ${name}`);
  } catch (e) {
    failed.push(name);
    console.log(`FAIL ${name}\n     ${(e as Error).message.split("\n").join("\n     ")}`);
  }
}
const names = (ks: { name: string }[]) => ks.map((k) => k.name);

// ─── 1. Job-post keyword match ───

const JD_BACKEND = `Backend Engineer (Bengaluru)
Requirements: Go, MySQL, gRPC, Rust, Jenkins, PostgreSQL. You will design APIs and services.`;
const PROFILE_BACKEND = `Ravi Kumar
Backend Engineer
Skills: Go, PostgreSQL, SQL`;

test("1. JD Go/MySQL/gRPC/Rust/Jenkins/PostgreSQL vs profile Go/PostgreSQL/SQL", () => {
  const m = keywordMatch([JD_BACKEND], PROFILE_BACKEND);
  assert.ok(m && m.percent !== null, "expected a match result");
  for (const k of ["Go", "PostgreSQL"]) assert.ok(names(m.matched).includes(k), `matched should include ${k}: ${names(m.matched)}`);
  for (const k of ["MySQL", "gRPC", "Rust", "Jenkins"]) assert.ok(names(m.missing).includes(k), `missing should include ${k}: ${names(m.missing)}`);
  assert.ok(!names(m.matched).includes("MySQL"), "MySQL must not match on SQL");
  assert.ok(m.percent < 100, `match must be under 100%, got ${m.percent}`);
});

test("1b. MySQL never matches a profile that only says SQL", () => {
  const m = keywordMatch(["Must have: MySQL, Redis, Docker and Kubernetes experience."], "Skills: SQL, Excel")!;
  assert.ok(names(m.missing).includes("MySQL"), `missing: ${names(m.missing)}`);
  assert.ok(!names(m.matched).includes("MySQL"));
});

test("1c. English 'go' is not the Go language", () => {
  const m = keywordMatch(["We go above and beyond. You will go live with go-to-market plans, Kafka and Docker."], "Skills: Kafka")!;
  assert.ok(!names([...m.matched, ...m.missing]).includes("Go"), `found Go in ${names([...m.matched, ...m.missing])}`);
});

test("1d. Golang counts as Go; C++ and C# stay separate tokens", () => {
  const m = keywordMatch(["Stack: Golang, C++, C#, Python and AWS."], "I write Go and C++ every day.")!;
  assert.ok(names(m.matched).includes("Go") && names(m.matched).includes("C++"), `matched: ${names(m.matched)}`);
  assert.ok(names(m.missing).includes("C#"), `missing: ${names(m.missing)}`);
});

test("1e. never 100% while anything is missing", () => {
  const m = keywordMatch(["Requirements: Python, SQL, Airflow, dbt, Snowflake"], "Skills: Python, SQL, Airflow, Snowflake")!;
  assert.ok(m.missing.length > 0 && (m.percent ?? 100) < 100, `percent ${m.percent}, missing ${names(m.missing)}`);
});

test("1f. a job post with too little detail says so instead of a fake 100%", () => {
  const m = keywordMatch(["We are hiring a great person to join our friendly team soon."], "Skills: Go")!;
  assert.ok(m.tooFew && m.percent === null, `tooFew ${m.tooFew}, percent ${m.percent}`);
});

test("1g. skill lists in a post are read even for terms the dictionary doesn't know", () => {
  const m = keywordMatch(["Tech stack: Elixir, Phoenix, LiveView, Oban"], "Skills: Elixir")!;
  assert.deepEqual(names(m.matched), ["Elixir"]);
  for (const k of ["Phoenix", "LiveView", "Oban"]) assert.ok(names(m.missing).includes(k), `missing: ${names(m.missing)}`);
});

test("1h. regression: fintech PM posts still match what the profile really says", () => {
  const sample = (flagshipCareers["linkedin-profile-makeover"] as unknown as { upload: { sample: string } }).upload.sample;
  const m = keywordMatch(
    [
      "Senior PM, Payments. Own the UPI roadmap, run A/B testing, write PRDs, partner with NPCI. Requirements: SQL, stakeholder management, KYC and compliance.",
      "PM, Lending & Payments. Build the product roadmap, run user research, define OKRs. Use SQL and Tableau. UPI, NPCI and KYC flows. JIRA, A/B testing.",
    ],
    sample,
  )!;
  for (const k of ["UPI", "SQL", "A/B testing", "JIRA", "User research", "Product roadmap"]) assert.ok(names(m.matched).includes(k), `matched: ${names(m.matched)}`);
  for (const k of ["NPCI", "KYC", "Tableau", "OKRs"]) assert.ok(names(m.missing).includes(k), `missing: ${names(m.missing)}`);
  assert.ok(!names([...m.matched, ...m.missing]).some((n) => /^(Bengaluru|Pune|We|Use|Build|Own)$/.test(n)), `noise: ${names(m.missing)}`);
});

// ─── 2. Inline headings ───

const INLINE = `Ravi Kumar
Headline: Backend Engineer | Go, PostgreSQL
About: Backend engineer building APIs for payments at scale. I care about reliability and clear on-call runbooks.
Experience: Software Engineer at Acme Payments (Jan 2023 – Present)
- Built REST APIs in Go for 40 merchants
Skills: Go, PostgreSQL, SQL`;

test("2. single-line 'About: …' is parsed and scores above 0", () => {
  const p = parseOriginalProfile(INLINE)!;
  assert.ok(p.about?.startsWith("Backend engineer building APIs"), `about: ${p.about}`);
  assert.equal(p.headline, "Backend Engineer | Go, PostgreSQL");
  assert.deepEqual(p.skills, ["Go", "PostgreSQL", "SQL"]);
  assert.equal(p.roles.length, 1, `roles: ${JSON.stringify(p.roles)}`);
  const about = scoreProfile(partsFromText(INLINE)).areas.find((a) => a.key === "about")!;
  assert.ok(about.value > 0, `About scored ${about.value}`);
});

test("2b. 'Summary — …' and 'About - …' separators, any case", () => {
  assert.ok(parseOriginalProfile("Ravi Kumar\nSUMMARY — I build data pipelines.")!.about?.startsWith("I build data pipelines"));
  assert.ok(parseOriginalProfile("Ravi Kumar\nabout - I build data pipelines.")!.about?.startsWith("I build data pipelines"));
});

test("2c. a sentence that merely starts with 'About' is not a heading", () => {
  const p = parseOriginalProfile("Ravi Kumar\nBackend Engineer\n\nAbout\nAbout 5 years in payments: I build APIs.")!;
  assert.ok(p.about?.startsWith("About 5 years in payments"), `about: ${p.about}`);
});

// ─── 3. Experience roles, Before & After ───

const REWRITTEN_ROLES = `## Experience rewrites
### Software Engineer, Acme Corp (Jan 2024 – Present)
- Built internal tools for [add number] teams

### Software Engineering Intern, Zeta Labs (May 2023 – Jul 2023)
- Wrote unit tests for the payments service
`;

function assertAllMatched(original: string, label: string) {
  const o = parseOriginalProfile(original)!;
  const r = parseRewritten(REWRITTEN_ROLES);
  const idx = matchRoles(r.roles, o.roles);
  assert.ok(idx.every((i) => i >= 0), `${label}: a role found no original (${JSON.stringify(idx)}; originals: ${JSON.stringify(o.roles.map((x) => x.heading))})`);
  assert.ok(o.roles[idx[1]].text.includes("Wrote unit tests") || o.roles[idx[1]].text.toLowerCase().includes("intern"), `${label}: intern matched the wrong role: ${o.roles[idx[1]].text}`);
  assert.notEqual(idx[0], idx[1], `${label}: two rewritten roles share one original`);
}

test("3. intern role appears in the Before column (roles without blank lines)", () => {
  assertAllMatched(
    `Priya Sharma
Software Engineer

Experience
Software Engineer at Acme Corp (Jan 2024 – Present)
- Built internal tools
Software Engineering Intern at Zeta Labs (May 2023 – Jul 2023)
- Wrote unit tests`,
    "Title at Company",
  );
});

test("3b. short one-line entries and 'Company — Title' formats", () => {
  assertAllMatched("Priya Sharma\nSoftware Engineer\n\nExperience\nAcme Corp — Software Engineer\nZeta Labs — Intern", "Company — Title, no dates");
  assertAllMatched("Priya Sharma\nSoftware Engineer\nExperience: Software Engineer, Acme Corp (2024)\nIntern, Zeta Labs (2023)", "inline Experience heading");
});

test("3c. a role with no original still says so (no forced pairing on a shared city)", () => {
  const o = parseOriginalProfile("Neha K\nPM\n\nExperience\nProduct Manager, Kiranpay, Pune (2022 – Present)\n- Led UPI AutoPay")!;
  const r = parseRewritten("## Experience rewrites\n### Product Manager, Kiranpay, Pune (2022 – Present)\n- Led UPI AutoPay\n\n### Business Analyst, Ledgerline, Pune (2019 – 2022)\n- Built dashboards");
  assert.deepEqual(matchRoles(r.roles, o.roles), [0, -1]);
});

// ─── 4. Suggested skills never count ───

const ORIGINAL_4 = `Ravi Kumar
Backend Engineer | Go, PostgreSQL
About: I build APIs in Go for payment teams.
Experience
Software Engineer at Acme Payments (2023 – Present)
- Built REST APIs in Go
Skills: Go, PostgreSQL, SQL`;

const draft = (extra: string, about = "I build APIs in Go for payment teams, with PostgreSQL underneath.") => `# LinkedIn Profile Makeover: Ravi Kumar
## Headlines (5)
1. Backend Engineer | Go, PostgreSQL | Payment APIs
## About section
${about}
## Experience rewrites
### Software Engineer, Acme Payments (2023 – Present)
- Built REST APIs in Go for [add number] payment flows
## Skills
### Verified Skills (from your profile — ready to add to LinkedIn)
- Go, PostgreSQL, SQL
${extra}`;
const SUGGESTED = "\n### Missing / Suggested Skills (learn or add ONLY if true)\n- MySQL\n- gRPC\n- Rust\n- Jenkins\n- Kafka";

test("4. a Missing / Suggested Skills block never raises the score or the job-post match", () => {
  const without = scoreDraft(draft(""), [JD_BACKEND], ORIGINAL_4);
  const withBlock = scoreDraft(draft(SUGGESTED), [JD_BACKEND], ORIGINAL_4);
  assert.equal(withBlock.score.total, without.score.total, `score ${without.score.total} → ${withBlock.score.total}`);
  assert.equal(withBlock.match?.percent, without.match?.percent, `match ${without.match?.percent} → ${withBlock.match?.percent}`);
  assert.deepEqual(partsFromDraft(draft(SUGGESTED)).skills, ["Go", "PostgreSQL", "SQL"]);
});

test("4b. a suggested skill slipped into About or Experience still doesn't count", () => {
  const honest = scoreDraft(draft(SUGGESTED), [JD_BACKEND], ORIGINAL_4);
  const padded = scoreDraft(draft(SUGGESTED, "I build APIs in Go and use MySQL, gRPC, Rust and Jenkins in my projects."), [JD_BACKEND], ORIGINAL_4);
  assert.ok(!names(padded.match!.matched).some((n) => ["MySQL", "gRPC", "Rust", "Jenkins"].includes(n)), `matched: ${names(padded.match!.matched)}`);
  for (const k of ["MySQL", "gRPC", "Rust", "Jenkins"]) assert.ok(names(padded.match!.missing).includes(k), `${k} should stay missing: ${names(padded.match!.missing)}`);
  assert.equal(padded.score.total, honest.score.total, `score ${honest.score.total} → ${padded.score.total}`);
  assert.equal(padded.match?.percent, honest.match?.percent);
});

test("4c. older results with '### From your profile' / '### Suggested Additions' read the same way", () => {
  const old = draft("").replace("### Verified Skills (from your profile — ready to add to LinkedIn)", "### From your profile") + "\n### Suggested Additions (add only if accurate)\n- Kafka";
  assert.deepEqual(partsFromDraft(old).skills, ["Go", "PostgreSQL", "SQL"]);
});

console.log(`\n${passed} passed, ${failed.length} failed`);
if (failed.length) process.exit(1);
