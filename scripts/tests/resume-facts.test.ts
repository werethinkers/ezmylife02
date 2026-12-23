// Resume Studio years of experience (fresh run Dec 23, 2026: F006).
import assert from "node:assert/strict";
import { experienceSection, resumeExperience, resumeExperienceFacts } from "../../supabase/functions/_shared/resumeFacts.ts";

const RESUME = `Priya Nair
Data Analyst | priya@example.com

## Experience
**Data Analyst**, Swiggy, Bengaluru | Jan 2023 – Present
- Built Power BI dashboards
**Junior Analyst**, Mu Sigma | Jul 2020 – Dec 2022
- SQL reports

## Education
B.Tech, NIT Calicut, Aug 2016 – May 2020`;

const e = resumeExperience(RESUME, "2026-12-23")!;
assert.equal(e.label, "6 years 6 months"); // Jul 2020 to Dec 2026 counted inclusively, no gap
assert.equal(e.from, "Jul 2020");
assert.ok(!experienceSection(RESUME).includes("NIT Calicut"), "education dates are not experience");
assert.ok(resumeExperienceFacts(RESUME, "2026-12-23").includes("6 years 6 months as of 2026-12-23"));
// A gap between roles is not counted; overlapping roles count once.
const GAP = "Experience\nA, Mar 2018 - Feb 2019\nB, Mar 2021 to Present\nC, 06/2022 - 12/2023\nSkills\nSQL";
assert.equal(resumeExperience(GAP, "2026-03-01")!.label, "6 years 1 month"); // 12 months + 61 months
assert.equal(resumeExperienceFacts("No dates here", "2026-12-23"), "");
console.log("resume-facts: all tests pass");
