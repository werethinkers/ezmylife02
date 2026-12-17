/* Checks for LinkedIn Profile Makeover's local helpers: job-post keyword match, profile parser,
 * Before/After role matching and the profile checker. Run: npm run test:linkedin */

import assert from "node:assert/strict";
import { keywordMatch } from "./keywordMatch";
import { matchRoles, parseOriginalProfile, parseRewritten } from "./linkedinSections";
import { partsFromDraft, partsFromText, scoreDraft, scoreProfile } from "./profileScore";
import { flagshipCareers } from "../defs/flagship-careers";
import { parseScore } from "../output/score";
import { draftSkills, profileDetail } from "./linkedinSections";
import { hasSkill as hasSkillIn, postKeywords } from "./keywordMatch";
import {
  IMPACT_LABELS,
  LINKEDIN_APP,
  durationOf,
  factCheckMessages,
  finalizeDeterministic,
  finalizeMakeover,
  readShownScores,
  type FcMessage,
  type MakeoverSources,
} from "../../../supabase/functions/_shared/linkedin/finalize.ts";

let passed = 0;
const failed: string[] = [];
const queue: [string, () => void | Promise<void>][] = [];
function test(name: string, fn: () => void | Promise<void>) {
  queue.push([name, fn]);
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


// ─── 5. After the model answers: skills, score, fact-check (supabase/functions/_shared/linkedin/finalize.ts) ───

const PROFILE_5 = `Ravi Kumar
Backend Engineer | Go, PostgreSQL
About: I build REST APIs in Go for payment teams.
Experience
Software Engineer at Acme Payments (Mar 2024 – Present)
- Wrote unit tests
- Built REST APIs in Go for 40 merchants
Skills: Go, PostgreSQL, SQL`;
const FAKE_11 = ["Kafka", "AWS", "Java", "Spring Boot", "Docker", "Kubernetes", "Redis", "gRPC", "Microservices", "Jenkins", "Terraform"];
const LLM_5 = `# LinkedIn Profile Makeover: Ravi Kumar
## Profile Score
**Profile Score: 88 / 100**
| Area | Score | Why |
|---|---|---|
| Headline | 25 / 25 | great |
## Quick wins
- Add Kafka to your headline to reach 88/100 on your profile score
## Headlines (5)
1. Backend Engineer | Go, PostgreSQL | Payment APIs
## About section
I build REST APIs in Go for payment teams. Over the past year I authore our API docs.
## Experience rewrites
### Software Engineer, Acme Payments (Mar 2024 – Present)
- Wrote unit tests and built integration test suites for zero-regression deployments
- Built REST APIs in Go for 40 merchants
## Skills
### Verified Skills (from your profile — ready to add to LinkedIn)
- Go, PostgreSQL, SQL, REST APIs, ${FAKE_11.join(", ")}
### Missing / Suggested Skills (learn or add ONLY if true)
## First 10 posts
1. How I scored 92/100 on our API reliability review
## Next steps
- Add all 15 skills to your LinkedIn profile
- Ask a colleague for a recommendation
`;
const SRC_5: MakeoverSources = { profileText: PROFILE_5, impactAnswers: ["", "", ""], jobPosts: [], today: "2026-12-17" };

test("5. LLM lists 15 skills (4 real + 11 fake): only the 4 stay verified, all 11 move to 'Learn, or add only if true'", () => {
  const done = finalizeDeterministic(LLM_5, SRC_5);
  assert.deepEqual(done.verifiedSkills, ["Go", "PostgreSQL", "SQL", "REST APIs"]);
  assert.deepEqual(done.suggestedSkills.map((x) => x.name).sort(), [...FAKE_11].sort());
  assert.deepEqual(draftSkills(done.md).verified, ["Go", "PostgreSQL", "SQL", "REST APIs"], "the Copy list reads the rebuilt section");
  assert.ok(/### Learn, or add only if true\n- Kafka/.test(done.md), "suggested heading and list");
  const steps = done.md.split("## Next steps")[1];
  assert.ok(/your 4 verified skills/.test(steps) && !/15 skills/.test(steps), `next steps: ${steps}`);
});

test("5b. safe aliases verify a skill: Postgres ↔ PostgreSQL, Golang ↔ Go, JS ↔ JavaScript; impact answers count", () => {
  const md = LLM_5.replace(/- Go, PostgreSQL, SQL, REST APIs, .*$/m, "- PostgreSQL, Go, JavaScript, Kafka, Kubernetes");
  const done = finalizeDeterministic(md, { ...SRC_5, profileText: "Ravi Kumar\nBackend Engineer\nSkills: Postgres, Golang, JS", impactAnswers: ["Ran our Kafka cluster", "", ""] });
  assert.deepEqual(done.verifiedSkills, ["PostgreSQL", "Go", "JavaScript", "Kafka"]);
  assert.deepEqual(done.suggestedSkills.map((x) => x.name), ["Kubernetes"]);
});

test("5c. the impact-answer labels match the app's form", () => {
  const def = flagshipCareers[LINKEDIN_APP] as unknown as { fields: { key: string; label: string }[] };
  assert.deepEqual(["built", "scale", "result"].map((k) => def.fields.find((f) => f.key === k)?.label), IMPACT_LABELS);
});

test("6. JD 'Must have Go, kafka redis, scale REST APIs, CI/CD' → clean atomic keywords, no junk, CI/CD whole", () => {
  const jd = "Must have Go, kafka redis, scale REST APIs, CI/CD";
  const got = [...postKeywords(jd).values()].map((k) => k.name).sort();
  assert.deepEqual(got, ["CI/CD", "Go", "Kafka", "REST APIs", "Redis"]);
  const m = keywordMatch([jd + ". We ship fast."], "Skills: Go")!;
  const all = names([...m.matched, ...m.missing]);
  for (const junk of ["CI", "CD", "APIs", "REST", "Must have Go", "scale REST APIs", "kafka redis"]) assert.ok(!all.includes(junk), `junk "${junk}" in ${all}`);
});

test("7. the report's draft score is exactly the 'Check again' score (and its now-score the checker's)", () => {
  for (const jobPosts of [[], [JD_BACKEND]]) {
    const done = finalizeDeterministic(LLM_5, { ...SRC_5, jobPosts });
    const shown = readShownScores(done.md);
    const check = scoreDraft(done.md, jobPosts, PROFILE_5).score;
    assert.equal(shown.after?.total, check.total, `report ${shown.after?.total} vs check again ${check.total}`);
    assert.deepEqual(shown.after?.parts.map((p) => p.value), check.areas.map((a) => a.value));
    const now = scoreProfile(partsFromText(PROFILE_5), keywordMatch(jobPosts, PROFILE_5));
    assert.equal(shown.before?.total, now.total);
    const card = parseScore(LINKEDIN_APP, done.md)!;
    assert.equal(card.total, now.total, "score card and PDF show the same now-score");
    assert.equal(card.after, check.total, "PDF and WhatsApp show the same after-score");
    assert.ok(!/88 \/ 100|88\/100/.test(done.md.replace(/\*\*\d+ \/ 100\*\* after/, "")) || check.total === 88, "the model's 88 is gone");
    assert.ok(/scored 92\/100 on our API reliability review/.test(done.md), "a real number in a post idea is untouched");
    assert.ok(new RegExp(`reach ${check.total}/100`).test(done.md), "the model's predicted score now says the checker's after-score");
  }
});

// ─── 8. The fact-check pass, with a stand-in model ───

const CHECKED_REPLY = `## Headlines (5)
1. Backend Engineer | Go, PostgreSQL | Payment APIs
## About section
I build REST APIs in Go for payment teams. Over 2 years 10 months at Acme Payments I authored our API docs.
## Experience rewrites
### Software Engineer, Acme Payments (Mar 2024 – Present)
- Wrote unit tests
- Built REST APIs in Go for 40 merchants`;

test("8. the fact-check reply replaces Headlines, About and Experience only; the prompt has the date and durations", async () => {
  let sent: FcMessage[] = [];
  const done = await finalizeMakeover(LLM_5, SRC_5, {
    chat: async (m) => {
      sent = m;
      return CHECKED_REPLY;
    },
    timeoutMs: 2000,
  });
  assert.deepEqual(done.factChecked, ["Headlines (5)", "About section", "Experience rewrites"]);
  assert.ok(!/integration test suites|zero-regression|authore\b/i.test(done.md), "invented claims and the typo are gone");
  assert.ok(/1\. How I scored 92\/100/.test(done.md), "other sections untouched");
  const prompt = JSON.stringify(sent);
  assert.ok(prompt.includes("Today's date: 2026-12-17") && prompt.includes("2 years 10 months"), "date and duration sent");
  assert.ok(prompt.includes("Wrote unit tests") && prompt.includes("integration test suites"), "source and draft sent");
  assert.ok(!prompt.includes("First 10 posts"), "only the three sections are sent for checking");
});

test("8b. a slow, failing or malformed fact-check keeps the first draft, and the code checks still run", async () => {
  const never = await finalizeMakeover(LLM_5, SRC_5, { chat: () => new Promise<string>(() => {}), timeoutMs: 30 });
  assert.deepEqual(never.factChecked, []);
  assert.ok(/zero-regression/.test(never.md) && /### Learn, or add only if true/.test(never.md) && readShownScores(never.md).after, "first draft kept, skills and score still done");
  const broken = await finalizeMakeover(LLM_5, SRC_5, { chat: async () => { throw new Error("gateway 500"); }, timeoutMs: 1000 });
  assert.deepEqual(broken.factChecked, []);
  const dropped = await finalizeMakeover(LLM_5, SRC_5, { chat: async () => CHECKED_REPLY.replace(/### Software Engineer[\s\S]*$/, "- Wrote unit tests"), timeoutMs: 1000 });
  assert.deepEqual(dropped.factChecked, ["Headlines (5)", "About section"], "a reply that loses a role keeps the original experience");
});

test("8c. durations count both end months, as LinkedIn does", () => {
  assert.equal(durationOf("Software Engineer (Mar 2024 – Present)", "2026-12-17")?.label, "2 years 10 months");
  assert.equal(durationOf("Jul 2019 – Mar 2022", "2026-12-17")?.label, "2 years 9 months");
  assert.equal(durationOf("2022 – Present", "2026-12-17")?.label, "about 4 years");
  assert.equal(durationOf("Intern (2023)", "2026-12-17"), null);
  assert.ok(factCheckMessages(LLM_5, SRC_5)[1].content.toString().includes("Software Engineer at Acme Payments (Mar 2024 – Present): 2 years 10 months so far"));
});

// ─── 9–13. QA round: any profession, notes, thin profiles, keyword spam, English words and "not required" ───

const TEACHER_JD = "Requirements: lesson planning, classroom management, parent communication, phonics, CBSE curriculum, child safeguarding.";
const TEACHER = "Priya Sharma\nPrimary Teacher\nSkills: lesson planning, parent communication";

test("9. a teaching job: all 6 requirements read, lesson planning and parent communication matched", () => {
  const m = keywordMatch([TEACHER_JD], TEACHER)!;
  const all = names([...m.matched, ...m.missing]).map((n) => n.toLowerCase()).sort();
  assert.deepEqual(all, ["cbse curriculum", "child safeguarding", "classroom management", "lesson planning", "parent communication", "phonics"]);
  assert.deepEqual(names(m.matched).map((n) => n.toLowerCase()).sort(), ["lesson planning", "parent communication"]);
  assert.equal(m.percent, 33);
  assert.ok(!names([...m.matched, ...m.missing]).some((n) => n === "Communication" || n === "CBSE"), "no half-read words beside the full requirements");
});

test("9b. bullet lists under a heading, any profession; a requirement that can't be read is reported and counted", () => {
  const nurse = keywordMatch(["Qualifications:\n- Patient care\n- IV administration\n- Wound dressing\n\nWe offer great benefits."], "Skills: patient care, wound dressing")!;
  assert.deepEqual(names(nurse.missing), ["IV administration"]);
  assert.equal(nurse.matched.length, 2);
  const m = keywordMatch(["Requirements: lesson planning, phonics, 5+ years of teaching in a CBSE-affiliated primary school."], "Skills: lesson planning, phonics")!;
  assert.deepEqual(m.unread.map((u) => u.text), ["5+ years of teaching in a CBSE-affiliated primary school"]);
  assert.ok(m.percent !== null && m.percent < 100, `the unread requirement must count: ${m.percent}`);
});

test("10. a '*Note' line is never a skill, in the server's lists or in the Copy / save / 'Use in' list", () => {
  const md = `# X
## Skills
### Verified Skills (from your profile — ready to add to LinkedIn)
- Go
- PostgreSQL
*Note: these come from your profile.*
_Tip: add them in this order._
### Learn, or add only if true
- Kafka
Note — learn these before adding them.
`;
  const done = finalizeDeterministic(md, { ...SRC_5, profileText: "Ravi\nBackend Developer\nSkills: Go, PostgreSQL. Note: open to work." });
  assert.deepEqual(done.verifiedSkills, ["Go", "PostgreSQL"]);
  assert.deepEqual(done.suggestedSkills.map((x) => x.name), ["Kafka"]);
  assert.deepEqual(draftSkills(md), { verified: ["Go", "PostgreSQL"], suggested: ["Kafka"] });
  assert.ok(!/^- \*?Note/m.test(done.md.split("## Skills")[1]), "no note in the rebuilt skills lists");
});

const THIN = "Ravi Kumar\nBackend Developer\nSkills: Go, PostgreSQL";

test("11. a thin profile (name, title, skills) gets no Experience section and is flagged before charging", () => {
  assert.equal(profileDetail(THIN).thin, true);
  const md = LLM_5.replace("## Experience rewrites", "## Experience rewrites\n### Backend Developer\n- Designed scalable Go services\n- Optimised PostgreSQL queries\n- Led code reviews\n### Old");
  const done = finalizeDeterministic(md, { ...SRC_5, profileText: THIN });
  assert.ok(!/## Experience rewrites/.test(done.md), "no Experience section");
  assert.ok(!/Designed scalable Go services/.test(done.md));
  const sample = (flagshipCareers[LINKEDIN_APP] as unknown as { upload: { sample: string } }).upload.sample;
  assert.equal(profileDetail(sample).thin, false);
  assert.ok(/## Experience rewrites/.test(finalizeDeterministic(LLM_5, SRC_5).md), "a profile with roles keeps it");
  assert.equal(profileDetail("Ravi Kumar\nBackend Developer\nAbout: I build payment APIs in Go for small merchants and care about reliability.").thin, false, "an About is enough to go on");
});

const SPAM = `Ravi Kumar
Python Developer | Python, SQL, AWS, Docker, Python, SQL
About: Python, SQL, AWS, Docker, Kubernetes, React, Node.js, Python, SQL, AWS, Docker, Kubernetes, React, Node.js, Excel, Tableau, Power BI, Java, Python, SQL, AWS
Experience
Python Developer, Acme (2020 – Present)
- Python, SQL, AWS, Docker, Kubernetes, 5 years, 100%
- Python, SQL, AWS, Docker, Kubernetes, React, Node.js
Skills: Python, SQL, AWS, Docker, Kubernetes, React, Node.js, Excel, Tableau, Power BI, Java, python, sql`;

test("12. keyword spam scores low, repeats count once, junk scores 0, real profiles keep their score", () => {
  const spam = scoreProfile(partsFromText(SPAM));
  assert.ok(spam.total < 40, `spam scored ${spam.total}`);
  assert.equal(spam.areas.find((a) => a.key === "experience")!.value, 0, "no experience points for keyword lines");
  assert.equal(spam.areas.find((a) => a.key === "about")!.value, 0, "a keyword-list About earns nothing");
  assert.equal(scoreProfile(partsFromText("asdf qwer zxcv uiop")).total, 0);
  const once = scoreProfile({ roles: [], skills: ["Python", "SQL"] }).total;
  assert.equal(scoreProfile({ roles: [], skills: ["Python", "python", "SQL", "sql", "Python"] }).total, once, "repeated skills count once");
  const real = scoreProfile(partsFromText(PROFILE_5));
  assert.ok(real.areas.find((a) => a.key === "experience")!.value > 0 && real.total > spam.total + 15, `real ${real.total} vs spam ${spam.total}`);
});

test("13. English words aren't tools: 'excel at', 'react quickly', 'Swift action' — but real mentions still count", () => {
  const jd = (t: string) => [...postKeywords(t).values()].map((k) => k.name);
  const english = jd("You excel at teamwork and react quickly to incidents. Swift action matters. Requirements: SQL, Tableau.");
  for (const n of ["Excel", "React", "Swift"]) assert.ok(!english.includes(n), `${n} in ${english}`);
  const real = jd("Advanced Excel skills. Stack: React, Node.js, Swift.");
  for (const n of ["Excel", "React", "Swift"]) assert.ok(real.includes(n), `${n} missing from ${real}`);
  assert.ok(jd("Skills: excel, tally, accounting").includes("Excel"), "lower case inside a list still counts");
  assert.ok(hasSkillIn("Tools: Excel, Tally", "Excel") && !hasSkillIn("I excel at client work", "Excel"), "same rule on the profile side");
  assert.ok(!jd("Requirements: React Native, Redux.").includes("React"), "React Native is counted as React Native only");
});

test("13b. 'No Java experience required. We do not use PHP.' never lists Java or PHP; 'not' only drops its own clause", () => {
  const got = [...postKeywords("No Java experience required. We do not use PHP. Requirements: Python, SQL, Docker.").values()].map((k) => k.name);
  assert.ok(!got.includes("Java") && !got.includes("PHP"), `got ${got}`);
  assert.deepEqual(got.sort(), ["Docker", "Python", "SQL"]);
  const m = keywordMatch(["Must have Go, not Java. Kafka isn't needed."], "Skills: Go")!;
  assert.ok(names([...m.matched, ...m.missing]).includes("Go") && !names([...m.matched, ...m.missing]).some((n) => n === "Java" || n === "Kafka"));
});

(async () => {
  for (const [name, fn] of queue) {
    try {
      await fn();
      passed++;
      console.log(`ok ${name}`);
    } catch (e) {
      failed.push(name);
      console.log(`FAIL ${name}\n     ${(e as Error).message.split("\n").join("\n     ")}`);
    }
  }
  console.log(`\n${passed} passed, ${failed.length} failed`);
  if (failed.length) process.exit(1);
})();
