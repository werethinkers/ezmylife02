// Meet Nudge host profile checks (retest B016).
import assert from "node:assert/strict";
import { hostProfileProblems, normaliseUrl } from "./contactChecks";
assert.equal(normaliseUrl("not a url"), null);
assert.equal(normaliseUrl("example.com"), "https://example.com");
assert.equal(normaliseUrl("https://acme.in/about"), "https://acme.in/about");
assert.equal(normaliseUrl("javascript:alert(1)"), null);
const bad = hostProfileProblems({ business_url: "not a url", linkedin_url: "https://example.com/me", email: "john@", phone: "123" });
assert.deepEqual(Object.keys(bad.errors).sort(), ["business_url", "email", "linkedin_url", "phone"]);
const good = hostProfileProblems({ business_url: "acme.in", linkedin_url: "linkedin.com/in/priya", email: "p@acme.in", phone: "+91 98765 43210" });
assert.deepEqual(good.errors, {});
assert.equal(good.fixed.business_url, "https://acme.in");
assert.equal(good.fixed.linkedin_url, "https://linkedin.com/in/priya");
assert.deepEqual(hostProfileProblems({}).errors, {}, "blank is fine");
console.log("contact checks ok");
