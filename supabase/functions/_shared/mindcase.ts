// Mindcase Web Data API: the only endpoints supabase/functions/mindcase-proxy may call, the exact
// params it sends to each (checked against the live schema, GET /v1/data/{group}/{slug}, before a run),
// how a caller's input becomes those params, and how the rows that come back become profile text and
// job posts. Pure code: no Deno globals, no network, no key. The browser uses the URL checks and types.
//
// Schemas read on 22 Dec 2026:
//   linkedin/profiles  URL mode takes only `queries` (profile URLs). It has no row cap of its own
//                      (`maxProfiles` belongs to Search mode), so the cap is one URL per run.
//                      $0.004 per profile.
//   linkedin/jobs      `jobTitles` (string, required), `locations` (string), `company` (array),
//                      `maxResults`, `sortBy`. There is no lookup by job URL: a LinkedIn job link is read
//                      for its title, company and id, and the search result with that id is kept.
//                      $0.001 per job + $0.001 per search.
//   google-maps/places `keywords` + `location` (search), `maxResults`, `maxImages` (0: no photos, which
//                      cost extra). $0.004 per place. Rows carry rating, review count, opening hours and
//                      Google's review highlights (`reviewKeywords`), but no review text.
//   google-maps/reviews `urls` (one place URL, a string), `maxReviews`, `sortBy` (mostRelevant).
//                      $0.00025 per review. Reviewer names and photos are dropped here.
//   india-funding/companies, india-funding/rounds  Mindcase's own datasets of Indian venture-funded
//                      startups and their rounds: free ($0 per row). `sector`, `status`, dates, `maxResults`.
//   similarweb/traffic `domains` (array, required), `maxResults`. $0.002 per domain.
// Checked and not used: linkedin/companies and linkedin/company-employees (people's profiles, not market
// data), facebook/ads (needs each brand's Facebook page URL; ad creatives say little about market size).

export type MindcaseEndpoint =
  | "linkedin/profiles"
  | "linkedin/jobs"
  | "google-maps/places"
  | "google-maps/reviews"
  | "india-funding/companies"
  | "india-funding/rounds"
  | "similarweb/traffic";

/** Every endpoint the proxy will call: the params it may send (nothing else is ever forwarded) and the most rows kept. */
export const MINDCASE_ENDPOINTS: Record<MindcaseEndpoint, { params: readonly string[]; maxRows: number }> = {
  "linkedin/profiles": { params: ["queries"], maxRows: 1 },
  "linkedin/jobs": { params: ["jobTitles", "locations", "company", "maxResults", "sortBy"], maxRows: 3 },
  "google-maps/places": { params: ["keywords", "location", "maxResults", "maxImages"], maxRows: 5 },
  "google-maps/reviews": { params: ["urls", "maxReviews", "sortBy"], maxRows: 5 },
  "india-funding/companies": { params: ["sector", "status", "lastRoundFrom", "maxResults"], maxRows: 5 },
  "india-funding/rounds": { params: ["sector", "fromDate", "maxResults"], maxRows: 5 },
  "similarweb/traffic": { params: ["domains", "maxResults"], maxRows: 3 },
};

/** What the browser may ask for: one of these endpoints, or "market" (India Funding companies and rounds for a
 *  sector, plus website traffic for up to 3 competitors), which the proxy runs as one live fetch. */
export type ProxyRequest = "linkedin/profiles" | "linkedin/jobs" | "google-maps/places" | "google-maps/reviews" | "market";
export const PROXY_REQUESTS: readonly ProxyRequest[] = ["linkedin/profiles", "linkedin/jobs", "google-maps/places", "google-maps/reviews", "market"];
const isProxyRequest = (v: unknown): v is ProxyRequest => typeof v === "string" && (PROXY_REQUESTS as readonly string[]).includes(v);

// ───────────────────────────── LinkedIn URLs ─────────────────────────────

// linkedin.com, www., m., and country hosts such as in.linkedin.com.
const LINKEDIN_HOST = /^(?:(?:www|m|[a-z]{2})\.)?linkedin\.com$/i;

function parseUrl(raw: string): URL | null {
  let s = raw.trim();
  if (!s || s.length > 400 || /\s/.test(s)) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = `https://${s.replace(/^\/+/, "")}`;
  try {
    const u = new URL(s);
    if ((u.protocol !== "https:" && u.protocol !== "http:") || u.username || u.password || u.port) return null;
    return LINKEDIN_HOST.test(u.hostname) ? u : null;
  } catch {
    return null;
  }
}

/**
 * A LinkedIn profile link (linkedin.com/in/<handle>, with or without https, www, a country host,
 * a trailing slash, query or extra path) as one canonical URL: https://www.linkedin.com/in/<handle>,
 * handle lower-cased. Anything else, including company, job and post links, is null.
 */
export function linkedinProfileUrl(raw: string): string | null {
  const u = parseUrl(raw);
  const m = u?.pathname.match(/^\/in\/([^/]+)(?:\/.*)?$/);
  if (!m) return null;
  let handle: string;
  try {
    handle = decodeURIComponent(m[1]).normalize("NFC").toLowerCase();
  } catch {
    return null;
  }
  // Handles are 3–100 letters (any script), digits, hyphens or underscores.
  if (!/^[\p{L}\p{N}_-]{3,100}$/u.test(handle)) return null;
  return `https://www.linkedin.com/in/${encodeURIComponent(handle)}`;
}

export interface LinkedInJobLink {
  jobId: string;
  /** From the link's slug ("senior-product-manager-at-razorpay-4012345678"); absent for bare /jobs/view/<id> links. */
  title?: string;
  company?: string;
}

/** A LinkedIn job link (/jobs/view/<slug-id> or any /jobs/… link with ?currentJobId=<id>), or null. */
export function linkedinJobUrl(raw: string): LinkedInJobLink | null {
  const u = parseUrl(raw);
  if (!u) return null;
  const current = u.searchParams.get("currentJobId");
  if (/^\/jobs(\/|$)/.test(u.pathname) && current && /^\d{6,20}$/.test(current)) return { jobId: current };
  const m = u.pathname.match(/^\/jobs\/view\/(?:([^/]*?)-)?(\d{6,20})\/?$/);
  if (!m) return null;
  const out: LinkedInJobLink = { jobId: m[2] };
  let slug = "";
  try {
    slug = decodeURIComponent(m[1] ?? "").toLowerCase();
  } catch {
    slug = "";
  }
  if (slug) {
    const at = slug.lastIndexOf("-at-");
    const title = (at > 0 ? slug.slice(0, at) : slug).replace(/-+/g, " ").trim();
    const company = at > 0 ? slug.slice(at + 4).replace(/-+/g, " ").trim() : "";
    if (title) out.title = title.slice(0, 100);
    if (company) out.company = company.slice(0, 80);
  }
  return out;
}

// ───────────────────────────── a caller's request → one run ─────────────────────────────

export interface RunPlan {
  endpoint: MindcaseEndpoint;
  /** Exactly what is sent as `params`. Built here from checked input; caller params are never forwarded. */
  params: Record<string, unknown>;
  /** linkedin/jobs from a job link: keep only the row with this job id. */
  jobId?: string;
}

export interface PlanError {
  error: "unknown_endpoint" | "invalid_url" | "invalid_input";
  message: string;
}

export interface MarketPlan {
  sector: string;
  companies: RunPlan;
  rounds: RunPlan;
  /** Competitor websites the person named (up to 3). None: the funded companies' own websites are used. */
  domains: string[];
}

export const PROFILE_URL_HELP = "Enter a LinkedIn profile link like https://linkedin.com/in/username.";
export const JOB_INPUT_HELP = "Enter a job title (for example: Product manager) or a LinkedIn job link.";

/** Removes control characters and runs of spaces, and caps the length. */
export function cleanText(v: unknown, max: number): string {
  if (typeof v !== "string") return "";
  // eslint-disable-next-line no-control-regex
  return v.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

/** A website as a bare lower-case hostname ("https://www.Zepto.com/x" → "zepto.com"), or "". */
export function hostname(raw: unknown): string {
  const s = cleanText(raw, 200).toLowerCase();
  if (!s) return "";
  try {
    const host = new URL(/^[a-z][a-z0-9+.-]*:\/\//.test(s) ? s : `https://${s}`).hostname.replace(/^www\./, "");
    return /^(?=.{4,100}$)[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(host) && /\.[a-z]{2,}$/.test(host) ? host : "";
  } catch {
    return "";
  }
}

/** A Google place id (ChIJ…), as Places returns it. */
const PLACE_ID = /^[A-Za-z0-9_-]{10,200}$/;

const yyyymm = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
const monthsAgo = (now: Date, n: number) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - n, 1));

export const PLACES_HELP = "Enter your business name and city.";
export const MARKET_HELP = "Enter your sector, for example Fintech, Agritech or Health Tech.";

/** Website traffic for up to 3 competitor sites. */
export const trafficPlan = (domains: string[]): RunPlan => {
  const list = [...new Set(domains.map(hostname).filter(Boolean))].slice(0, MINDCASE_ENDPOINTS["similarweb/traffic"].maxRows);
  return { endpoint: "similarweb/traffic", params: { domains: list, maxResults: list.length } };
};

/**
 * Turns the body the browser sent into one Mindcase run with capped rows ({ plan }), the market bundle
 * ({ market }), or says what is wrong with it. `now` dates the market look-back windows.
 */
export function planRun(body: unknown, now = new Date()): { plan: RunPlan } | { market: MarketPlan } | PlanError {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  if (!isProxyRequest(b.endpoint)) return { error: "unknown_endpoint", message: "That import isn't available." };

  if (b.endpoint === "google-maps/places") {
    const name = cleanText(b.query, 100);
    const city = cleanText(b.city, 80);
    if (name.length < 2 || !/[\p{L}\p{N}]/u.test(name) || city.length < 2 || !/\p{L}/u.test(city)) return { error: "invalid_input", message: PLACES_HELP };
    const limit = Math.max(1, Math.min(MINDCASE_ENDPOINTS["google-maps/places"].maxRows, Math.floor(Number(b.limit) || 1)));
    return { plan: { endpoint: "google-maps/places", params: { keywords: name, location: city, maxResults: limit, maxImages: 0 } } };
  }

  if (b.endpoint === "google-maps/reviews") {
    const placeId = typeof b.placeId === "string" && PLACE_ID.test(b.placeId) ? b.placeId : "";
    const name = cleanText(b.name, 100);
    if (!placeId || !name) return { error: "invalid_input", message: "Pick a business first." };
    // The place URL is built here from its id, never taken from the browser.
    const url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}&query_place_id=${placeId}`;
    return { plan: { endpoint: "google-maps/reviews", params: { urls: url, maxReviews: MINDCASE_ENDPOINTS["google-maps/reviews"].maxRows, sortBy: "mostRelevant" } } };
  }

  if (b.endpoint === "market") {
    const sector = cleanText(b.sector, 60);
    if (sector.length < 2 || !/\p{L}/u.test(sector)) return { error: "invalid_input", message: MARKET_HELP };
    const given = (Array.isArray(b.competitors) ? b.competitors : typeof b.competitors === "string" ? b.competitors.split(/[,\n]/) : []).slice(0, 10);
    const domains = [...new Set(given.map(hostname).filter(Boolean))].slice(0, 3);
    const cap = MINDCASE_ENDPOINTS["india-funding/companies"].maxRows;
    return {
      market: {
        sector,
        // Live companies with a round in the last 3 years, and the sector's rounds from the last 18 months (newest first).
        companies: { endpoint: "india-funding/companies", params: { sector, status: "live", lastRoundFrom: String(now.getUTCFullYear() - 3), maxResults: cap } },
        rounds: { endpoint: "india-funding/rounds", params: { sector, fromDate: yyyymm(monthsAgo(now, 18)), maxResults: MINDCASE_ENDPOINTS["india-funding/rounds"].maxRows } },
        domains,
      },
    };
  }

  if (b.endpoint === "linkedin/profiles") {
    const url = typeof b.url === "string" ? linkedinProfileUrl(b.url) : null;
    if (!url) return { error: "invalid_url", message: PROFILE_URL_HELP };
    return { plan: { endpoint: b.endpoint, params: { queries: [url] } } };
  }

  // linkedin/jobs: a job link, or a title search (with an optional location), 1–3 jobs.
  const cap = MINDCASE_ENDPOINTS["linkedin/jobs"].maxRows;
  const limit = Math.max(1, Math.min(cap, Math.floor(Number(b.limit) || cap)));
  const link = typeof b.url === "string" && b.url.trim() ? linkedinJobUrl(b.url) : null;
  if (typeof b.url === "string" && b.url.trim()) {
    if (!link) return { error: "invalid_url", message: "Enter a LinkedIn job link like https://www.linkedin.com/jobs/view/…, or type the job title." };
    if (!link.title) {
      return { error: "invalid_url", message: "That job link has no job title in it. Type the job title instead, or paste the job post text." };
    }
    return {
      plan: {
        endpoint: "linkedin/jobs",
        // The same search the link's page came from; the row with the link's id is the one kept.
        params: { jobTitles: link.title, ...(link.company ? { company: [link.company] } : {}), maxResults: cap, sortBy: "relevance" },
        jobId: link.jobId,
      },
    };
  }
  const query = cleanText(b.query, 100);
  if (query.length < 2 || !/\p{L}/u.test(query)) return { error: "invalid_input", message: JOB_INPUT_HELP };
  const location = cleanText(b.location, 80);
  return {
    plan: { endpoint: "linkedin/jobs", params: { jobTitles: query, ...(location ? { locations: location } : {}), maxResults: limit, sortBy: "relevance" } },
  };
}

/** The cache key text for a plan: the endpoint and its params with sorted keys, lower-cased (the same search typed differently is one entry). */
export function planKey(plan: RunPlan): string {
  const sorted = Object.keys(plan.params)
    .sort()
    .map((k) => [k, plan.params[k]]);
  return `${plan.endpoint}\u0000${JSON.stringify(sorted).toLowerCase()}${plan.jobId ? `\u0000${plan.jobId}` : ""}`;
}

/** A param the plan sends that the live schema doesn't list, a required one it leaves out, or a retired API. Null when it all matches. */
export function schemaProblem(plan: RunPlan, schema: unknown): string | null {
  const s = (schema && typeof schema === "object" ? schema : {}) as { parameters?: unknown; retired?: unknown; deprecated?: unknown };
  if (s.retired === true) return `${plan.endpoint} is retired`;
  const raw = s.parameters;
  const defs: Record<string, { required?: boolean }> = {};
  if (Array.isArray(raw)) {
    for (const p of raw) if (p && typeof p === "object" && typeof (p as { key?: unknown }).key === "string") defs[(p as { key: string }).key] = p as { required?: boolean };
  } else if (raw && typeof raw === "object") {
    Object.assign(defs, raw);
  } else {
    return `${plan.endpoint} schema has no parameters`;
  }
  for (const k of Object.keys(plan.params)) if (!Object.prototype.hasOwnProperty.call(defs, k)) return `${plan.endpoint} no longer takes "${k}"`;
  for (const [k, d] of Object.entries(defs)) if (d?.required === true && !(k in plan.params)) return `${plan.endpoint} now requires "${k}"`;
  return null;
}

// ───────────────────────────── rows → profile text and job posts ─────────────────────────────

export interface ImportedRole {
  title: string;
  company: string;
  location: string;
  start: string;
  end: string;
  description: string;
}

export interface ImportedSchool {
  school: string;
  degree: string;
  field: string;
  start: string;
  end: string;
}

export interface ImportedCredential {
  title: string;
  issuer: string;
  date: string;
}

/** The parts of a LinkedIn profile the makeover reads. Photos, follower counts and contact details are dropped. */
export interface ImportedProfile {
  url: string;
  name: string;
  headline: string;
  about: string;
  location: string;
  city: string;
  experience: ImportedRole[];
  education: ImportedSchool[];
  skills: string[];
  certifications: ImportedCredential[];
  projects: { title: string; description: string }[];
  awards: ImportedCredential[];
  languages: string[];
}

export interface ImportedJob {
  id: string;
  title: string;
  company: string;
  location: string;
  url: string;
  workplace: string;
  employment: string;
  level: string;
  posted: string;
  description: string;
  /** The post as one block of text, ready for a job post box. */
  text: string;
}

const PROFILE_TEXT_MAX = 20_000;
const JOB_TEXT_MAX = 8_000;

/** A string field (numbers become text), without control characters other than line breaks. */
function str(v: unknown, max = 5000): string {
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  if (typeof v !== "string") return "";
  return (
    v
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, " ")
      .replace(/\r\n?/g, "\n")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
      .slice(0, max)
  );
}
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === "object") : []);
const first = (o: Record<string, unknown>, ...keys: string[]) => keys.map((k) => str(o[k], 300)).find(Boolean) ?? "";
const join = (parts: string[], sep = ", ") => parts.filter(Boolean).join(sep);

/** One row of linkedin/profiles, cut down to what the makeover reads. */
export function profileFromRow(row: unknown, fallbackUrl = ""): ImportedProfile {
  const r = (row && typeof row === "object" ? row : {}) as Record<string, unknown>;
  const city = str(r.city, 100);
  return {
    url: str(r.profileUrl, 300) || fallbackUrl,
    name: join([str(r.firstName, 100), str(r.lastName, 100)], " "),
    headline: str(r.headline, 400),
    about: str(r.about, 4000),
    location: join([city, str(r.state, 100), str(r.country, 100)]),
    city,
    experience: list(r.experience)
      .map((e) => ({
        title: first(e, "position", "title"),
        company: first(e, "companyName", "company"),
        location: first(e, "location"),
        start: first(e, "startDate"),
        end: first(e, "endDate"),
        description: str(e.description, 3000),
      }))
      .filter((e) => e.title || e.company)
      .slice(0, 30),
    education: list(r.education)
      .map((e) => ({ school: first(e, "schoolName", "school"), degree: first(e, "degree"), field: first(e, "fieldOfStudy"), start: first(e, "startDate"), end: first(e, "endDate") }))
      .filter((e) => e.school || e.degree)
      .slice(0, 10),
    skills: [...new Set(list(r.skills).map((s) => first(s, "name", "title")).filter(Boolean))].slice(0, 100),
    certifications: list(r.certifications)
      .map((c) => ({ title: first(c, "title", "name"), issuer: first(c, "issuedBy", "authority"), date: first(c, "issuedAt") }))
      .filter((c) => c.title)
      .slice(0, 20),
    projects: list(r.projects)
      .map((p) => ({ title: first(p, "title", "name"), description: str(p.description, 1500) }))
      .filter((p) => p.title)
      .slice(0, 15),
    awards: list(r.honorsAndAwards)
      .map((a) => ({ title: first(a, "title", "name"), issuer: first(a, "issuedBy", "issuer"), date: first(a, "issuedAt", "date") }))
      .filter((a) => a.title)
      .slice(0, 15),
    languages: [...new Set(list(r.languages).map((l) => first(l, "name")).filter(Boolean))].slice(0, 15),
  };
}

/** True when a profile has something the makeover can work with (not just a name). */
export const profileHasContent = (p: ImportedProfile) => !!(p.headline || p.about || p.experience.length || p.skills.length);

const dates = (start: string, end: string) => (start && end ? `${start} – ${end}` : start ? `from ${start}` : end ? `until ${end}` : "");
const bullets = (text: string) =>
  text
    .split("\n")
    .map((l) => l.replace(/^\s*(?:[-–•*·▪●]+\s*)/, "").trim())
    .filter(Boolean)
    .map((l) => `- ${l}`);

/** The profile as text, laid out like LinkedIn's own PDF export (and the example profile), for the paste box. */
export function profileText(p: ImportedProfile): string {
  const out: string[] = [];
  const section = (title: string, lines: string[]) => {
    if (!lines.length) return;
    out.push("", title, ...lines);
  };
  if (p.name) out.push(p.name);
  if (p.headline) out.push(p.headline);
  if (p.location) out.push(p.location);
  section("About", p.about ? [p.about] : []);
  section(
    "Experience",
    p.experience.flatMap((e, i) => {
      const when = dates(e.start, e.end);
      const head = join([e.title, e.company, e.location]) + (when ? ` (${when})` : "");
      return [...(i ? [""] : []), head, ...bullets(e.description)];
    }),
  );
  section("Skills", p.skills.length ? [p.skills.join(", ")] : []);
  section(
    "Education",
    p.education.map((e) => {
      const when = dates(e.start, e.end);
      return join([e.degree && e.field ? `${e.degree} in ${e.field}` : e.degree || e.field, e.school]) + (when ? ` (${when})` : "");
    }),
  );
  section(
    "Licenses & certifications",
    p.certifications.map((c) => join([c.title, c.issuer]) + (c.date ? ` (${c.date})` : "")),
  );
  section(
    "Projects",
    p.projects.flatMap((x) => [x.title, ...bullets(x.description)]),
  );
  section(
    "Honors & awards",
    p.awards.map((a) => join([a.title, a.issuer]) + (a.date ? ` (${a.date})` : "")),
  );
  section("Languages", p.languages.length ? [p.languages.join(", ")] : []);
  return out.join("\n").trim().slice(0, PROFILE_TEXT_MAX);
}

/** "full_time" → "Full time", "remote" → "Remote". */
const label = (v: string) => (v ? (v[0].toUpperCase() + v.slice(1)).replace(/_/g, " ") : "");

/** One row of linkedin/jobs as a job post. */
export function jobFromRow(row: unknown): ImportedJob {
  const r = (row && typeof row === "object" ? row : {}) as Record<string, unknown>;
  const job = {
    id: str(r.jobId, 40),
    title: str(r.jobTitle, 200),
    company: str(r.companyName, 200),
    location: join([str(r.city, 100), str(r.state, 100), str(r.country, 100)]),
    url: str(r.jobUrl, 400),
    workplace: label(str(r.workplaceType, 40)),
    employment: label(str(r.employmentType, 40)),
    level: label(str(r.experienceLevel, 60)),
    posted: str(r.posted, 60),
    description: str(r.description, JOB_TEXT_MAX),
  };
  const head = join([job.title, job.company], " — ");
  const meta = join([job.location, job.workplace, job.employment, job.level], " · ");
  const text = [head, meta, "", job.description].filter((l, i) => i === 2 || l).join("\n").trim().slice(0, JOB_TEXT_MAX);
  return { ...job, text };
}

export interface ProfileImportResult {
  profile: ImportedProfile;
  text: string;
}

export interface JobsImportResult {
  jobs: ImportedJob[];
}

/** A business found on Google Maps, cut down to what the forms fill in. */
export interface ImportedPlace {
  placeId: string;
  name: string;
  category: string;
  categories: string[];
  address: string;
  /** Neighbourhood or locality ("Vijay Nagar"), when Google gives one. */
  area: string;
  city: string;
  state: string;
  postalCode: string;
  phone: string;
  website: string;
  mapsUrl: string;
  rating: number | null;
  reviewCount: number | null;
  /** Day → hours as Google shows them ("Monday" → "9 AM to 6 PM", "Closed"). */
  hours: Record<string, string>;
  /** What reviewers mention most (Google's review highlights), with how often. */
  highlights: { keyword: string; count: number }[];
  description: string;
  closed: boolean;
}

/** One Google review: the stars and the words only (no reviewer name or photo). */
export interface ImportedReview {
  stars: number | null;
  text: string;
  date: string;
}

export interface FundedCompany {
  name: string;
  sector: string;
  subSector: string;
  founded: number | null;
  status: string;
  totalRaisedUsd: number | null;
  lastRoundStage: string;
  lastRoundDate: string;
  website: string;
  leadInvestors: string[];
  description: string;
}

export interface FundingRound {
  company: string;
  date: string;
  stage: string;
  amountUsd: number | null;
  investors: string[];
  sector: string;
}

export interface SiteTraffic {
  domain: string;
  monthlyVisits: number | null;
  month: string;
  globalRank: number | null;
  topCountry: string;
  /** Share of visits from India, 0–1, when Similarweb lists it. */
  indiaShare: number | null;
}

/** "Fetch live competitor / market data": real rows, kept with the date they were fetched. */
export interface MarketData {
  sector: string;
  fetchedAt: string;
  companies: FundedCompany[];
  rounds: FundingRound[];
  traffic: SiteTraffic[];
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() && Number.isFinite(Number(v)) ? Number(v) : null);
const strs = (v: unknown, n: number, max = 80) => (Array.isArray(v) ? v.map((x) => str(x, max)).filter(Boolean).slice(0, n) : []);

export function placeFromRow(row: unknown): ImportedPlace {
  const r = (row && typeof row === "object" ? row : {}) as Record<string, unknown>;
  const hours: Record<string, string> = {};
  if (r.openingHours && typeof r.openingHours === "object" && !Array.isArray(r.openingHours)) {
    for (const [day, h] of Object.entries(r.openingHours as Record<string, unknown>).slice(0, 7)) {
      const v = str(h, 80).replace(/\u202f/g, " ");
      if (day && v) hours[str(day, 20)] = v;
    }
  }
  return {
    placeId: str(r.placeId, 200),
    name: str(r.businessName, 120),
    category: str(r.category, 80),
    categories: strs(r.allCategories, 6),
    address: str(r.address, 250),
    area: str(r.neighborhood, 80),
    city: str(r.city, 80),
    state: str(r.state, 80),
    postalCode: str(r.postalCode, 20),
    phone: str(r.phone, 30) || str(r.formattedPhone, 30),
    website: str(r.website, 300),
    mapsUrl: str(r.placeUrl, 400),
    rating: num(r.rating),
    reviewCount: num(r.reviews),
    hours,
    highlights: list(r.reviewKeywords)
      .map((k) => ({ keyword: str(k.keyword, 60), count: num(k.count) ?? 0 }))
      .filter((k) => k.keyword)
      .slice(0, 8),
    description: str(r.description, 500),
    closed: r.permanentlyClosed === true,
  };
}

export function reviewFromRow(row: unknown): ImportedReview {
  const r = (row && typeof row === "object" ? row : {}) as Record<string, unknown>;
  return { stars: num(r.stars), text: str(r.translatedText, 600) || str(r.reviewText, 600), date: str(r.postedAt, 40) };
}

export function companyFromRow(row: unknown): FundedCompany {
  const r = (row && typeof row === "object" ? row : {}) as Record<string, unknown>;
  return {
    name: str(r.company, 120),
    sector: str(r.sector, 60),
    subSector: str(r.subSector, 80),
    founded: num(r.foundedYear),
    status: str(r.status, 20),
    totalRaisedUsd: num(r.totalRaisedUsd),
    lastRoundStage: str(r.lastRoundStage, 40),
    lastRoundDate: str(r.lastRoundDate, 20),
    website: hostname(r.website),
    leadInvestors: strs(r.leadInvestors, 3),
    description: cleanText(r.description, 300),
  };
}

export function roundFromRow(row: unknown): FundingRound {
  const r = (row && typeof row === "object" ? row : {}) as Record<string, unknown>;
  const lead = strs(r.leadInvestors, 3);
  return {
    company: str(r.company, 120),
    date: str(r.date, 20),
    stage: str(r.stage, 40),
    amountUsd: num(r.amountUsd),
    investors: lead.length ? lead : strs(r.investors, 3),
    sector: str(r.sector, 60),
  };
}

export function trafficFromRow(row: unknown): SiteTraffic {
  const r = (row && typeof row === "object" ? row : {}) as Record<string, unknown>;
  const india = list(r.topCountries).find((c) => c.countryCode === "IN" || c.country === "India");
  return {
    domain: hostname(r.domain),
    monthlyVisits: num(r.monthlyVisits) ?? lastMonthVisits(r.visitsByMonth),
    month: str(r.snapshotMonth, 20).slice(0, 7),
    globalRank: num(r.globalRank),
    topCountry: str(r.topCountry, 40),
    indiaShare: india ? num(india.share) : null,
  };
}

function lastMonthVisits(v: unknown): number | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const months = Object.keys(v).sort();
  return months.length ? num((v as Record<string, unknown>)[months[months.length - 1]]) : null;
}

export type ShapedRows =
  | ProfileImportResult
  | JobsImportResult
  | { places: ImportedPlace[] }
  | { reviews: ImportedReview[] }
  | { companies: FundedCompany[] }
  | { rounds: FundingRound[] }
  | { traffic: SiteTraffic[] };

/**
 * The rows of a finished run as what the browser gets, or null when nothing usable came back
 * (no profile at that URL, no jobs for that search, no business, not the job the link points to).
 * Never more rows than the endpoint's cap, whatever came back.
 */
export function shapeRows(plan: RunPlan, rows: unknown): ShapedRows | null {
  const data = Array.isArray(rows) ? rows : [];
  const cap = Math.min(MINDCASE_ENDPOINTS[plan.endpoint].maxRows, Number(plan.params.maxResults ?? plan.params.maxReviews) || MINDCASE_ENDPOINTS[plan.endpoint].maxRows);
  switch (plan.endpoint) {
    case "linkedin/profiles": {
      const profile = profileFromRow(data[0], String((plan.params.queries as string[])[0] ?? ""));
      return profileHasContent(profile) ? { profile, text: profileText(profile) } : null;
    }
    case "linkedin/jobs": {
      let jobs = data.map(jobFromRow).filter((j) => j.title && (j.description || j.company));
      if (plan.jobId) jobs = jobs.filter((j) => j.id === plan.jobId);
      jobs = jobs.slice(0, cap);
      return jobs.length ? { jobs } : null;
    }
    case "google-maps/places": {
      const places = data.map(placeFromRow).filter((p) => p.name && p.placeId && !p.closed).slice(0, cap);
      return places.length ? { places } : null;
    }
    case "google-maps/reviews": {
      const reviews = data.map(reviewFromRow).filter((r) => r.text.length >= 15).slice(0, cap);
      return reviews.length ? { reviews } : null;
    }
    case "india-funding/companies": {
      const companies = data.map(companyFromRow).filter((c) => c.name).slice(0, cap);
      return companies.length ? { companies } : null;
    }
    case "india-funding/rounds": {
      const rounds = data.map(roundFromRow).filter((r) => r.company && r.date).slice(0, cap);
      return rounds.length ? { rounds } : null;
    }
    case "similarweb/traffic": {
      const traffic = data.map(trafficFromRow).filter((t) => t.domain && t.monthlyVisits != null).slice(0, cap);
      return traffic.length ? { traffic } : null;
    }
  }
}

// ───────────────────────────── live market data in a prompt ─────────────────────────────

const usd = (n: number | null) =>
  n == null ? "undisclosed" : n >= 1e9 ? `US$${(n / 1e9).toFixed(1)}B` : n >= 1e6 ? `US$${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `US$${Math.round(n / 1e3)}K` : `US$${n}`;
const count = (n: number | null) => (n == null ? "–" : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(Math.round(n)));
const cell = (v: unknown) => String(v ?? "").replace(/[|\s]+/g, " ").trim() || "–";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2026-11" or "2026-11-01" → "Nov 2026"; anything else as given. */
export const monthLabel = (v: string) => {
  const m = /^(\d{4})-(\d{2})/.exec(v);
  return m && +m[2] >= 1 && +m[2] <= 12 ? `${MONTHS[+m[2] - 1]} ${m[1]}` : v;
};
export const fetchedLabel = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};

/**
 * Live market data as the browser sent it back (it travels with the form), checked again: the same caps
 * and field lengths as when it was fetched, numbers only where numbers belong. Null when there is none.
 */
export function cleanMarketData(raw: unknown, now = new Date()): MarketData | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const at = new Date(typeof r.fetchedAt === "string" ? r.fetchedAt : "");
  // Fetched in the last 30 days (a deck made from older rows should fetch again), never in the future.
  if (Number.isNaN(at.getTime()) || at.getTime() > now.getTime() + 3_600_000 || now.getTime() - at.getTime() > 30 * 86_400_000) return null;
  const data: MarketData = {
    sector: cleanText(r.sector, 60),
    fetchedAt: at.toISOString(),
    companies: list(r.companies)
      .slice(0, MINDCASE_ENDPOINTS["india-funding/companies"].maxRows)
      .map((c) => ({
        name: cleanText(c.name, 120),
        sector: cleanText(c.sector, 60),
        subSector: cleanText(c.subSector, 80),
        founded: num(c.founded),
        status: cleanText(c.status, 20),
        totalRaisedUsd: num(c.totalRaisedUsd),
        lastRoundStage: cleanText(c.lastRoundStage, 40),
        lastRoundDate: cleanText(c.lastRoundDate, 20),
        website: hostname(c.website),
        leadInvestors: strs(c.leadInvestors, 3).map((x) => cleanText(x, 80)),
        description: cleanText(c.description, 300),
      }))
      .filter((c) => c.name),
    rounds: list(r.rounds)
      .slice(0, MINDCASE_ENDPOINTS["india-funding/rounds"].maxRows)
      .map((x) => ({ company: cleanText(x.company, 120), date: cleanText(x.date, 20), stage: cleanText(x.stage, 40), amountUsd: num(x.amountUsd), investors: strs(x.investors, 3).map((i) => cleanText(i, 80)), sector: cleanText(x.sector, 60) }))
      .filter((x) => x.company && x.date),
    traffic: list(r.traffic)
      .slice(0, MINDCASE_ENDPOINTS["similarweb/traffic"].maxRows)
      .map((t) => ({ domain: hostname(t.domain), monthlyVisits: num(t.monthlyVisits), month: cleanText(t.month, 10), globalRank: num(t.globalRank), topCountry: cleanText(t.topCountry, 40), indiaShare: num(t.indiaShare) }))
      .filter((t) => t.domain && t.monthlyVisits != null),
  };
  return data.companies.length || data.rounds.length || data.traffic.length ? data : null;
}

/** The source tag for figures from this data, as the report must print it. */
export const liveTag = (source: "India Funding" | "Similarweb", month: string) => `(live data: ${source}, ${month})`;

/**
 * Live market data as a prompt block: the rows as tables, what each source is, and how the report must use
 * and label them (as live data, apart from the model's own estimates).
 */
export function marketFacts(data: MarketData | null): string {
  if (!data) return "";
  const fetched = fetchedLabel(data.fetchedAt);
  const fetchedMonth = monthLabel(data.fetchedAt.slice(0, 7));
  const out: string[] = [
    `LIVE DATA, fetched on ${fetched} through Mindcase (real records, not estimates):`,
    "- India Funding: Mindcase's dataset of venture funding rounds raised by Indian startups.",
    "- Similarweb: website traffic estimates.",
    "Rules for this live data:",
    "0. These rows count as sourced facts for this report, alongside what the customer typed. They are the only sourced figures you have: anything else stays an estimate.",
    "1. Use it in the competition and market sections. Quote names and figures exactly as given here. Never add figures for these companies that are not here, and never turn them into new claims (no growth rates or market shares worked out from them unless you show the working and label the result as your estimate).",
    `2. Put the source right after every figure taken from it: ${liveTag("India Funding", fetchedMonth)} or ${liveTag("Similarweb", "<the month shown>")}. Keep your own numbers labelled as estimates, separate from live data.`,
    "3. A company listed here is a funded company in the same sector, not necessarily a direct competitor. Say how close each one is to this business, and say so when you cannot tell from its description.",
  ];
  if (data.companies.length) {
    out.push(
      "",
      `Funded Indian companies in the sector "${data.sector}" (India Funding, live companies with a round in the last 3 years):`,
      "| Company | What it does | Sub-sector | Founded | Total raised | Last round | Lead investors | Website |",
      "|---|---|---|---|---|---|---|---|",
      ...data.companies.map((c) =>
        `| ${[c.name, c.description, c.subSector || c.sector, c.founded ?? "", usd(c.totalRaisedUsd), [c.lastRoundStage, monthLabel(c.lastRoundDate)].filter(Boolean).join(", "), c.leadInvestors.join(", "), c.website].map(cell).join(" | ")} |`,
      ),
    );
  }
  if (data.rounds.length) {
    out.push(
      "",
      `Latest funding rounds in "${data.sector}" (India Funding, last 18 months, newest first):`,
      "| Month | Company | Stage | Amount | Investors |",
      "|---|---|---|---|---|",
      ...data.rounds.map((x) => `| ${[monthLabel(x.date), x.company, x.stage, usd(x.amountUsd), x.investors.join(", ")].map(cell).join(" | ")} |`),
    );
  }
  if (data.traffic.length) {
    out.push(
      "",
      "Competitor website traffic (Similarweb estimates):",
      "| Website | Visits per month | Month | Global rank | Top country | Share of visits from India |",
      "|---|---|---|---|---|---|",
      ...data.traffic.map((t) => `| ${[t.domain, count(t.monthlyVisits), monthLabel(t.month), t.globalRank ?? "", t.topCountry, t.indiaShare == null ? "" : `${Math.round(t.indiaShare * 100)}%`].map(cell).join(" | ")} |`),
    );
  }
  return out.join("\n");
}

// ───────────────────────────── errors ─────────────────────────────

export type FailureKind = "not_configured" | "unavailable" | "invalid" | "not_found" | "rate_limited" | "daily_limit" | "busy" | "pending";

export interface ProxyFailure {
  status: number;
  error: FailureKind;
  message: string;
  /** Seconds before trying again is worth it. */
  retry_after?: number;
  /** For the function log only: what Mindcase said. Never sent to the browser. */
  log?: string;
}

type Source = "linkedin" | "maps" | "market";
const sourceOf = (e: MindcaseEndpoint | ProxyRequest): Source => (e.startsWith("linkedin/") ? "linkedin" : e.startsWith("google-maps/") ? "maps" : "market");
const WORDS: Record<Source, { what: string; who: string; still: string }> = {
  linkedin: { what: "LinkedIn import", who: "LinkedIn", still: "Still fetching from LinkedIn…" },
  maps: { what: "Google Maps search", who: "Google Maps", still: "Still searching Google Maps…" },
  market: { what: "Live market data", who: "The live data source", still: "Still fetching live data…" },
};
const INSTEAD: Record<string, string> = {
  "linkedin/profiles": "paste your profile text below instead",
  "linkedin/jobs": "paste the job post text instead",
  "google-maps/places": "fill in your details by hand instead",
  "google-maps/reviews": "add reviews by hand instead",
};
const NOT_FOUND: Record<string, string> = {
  "linkedin/profiles": "We couldn't find a public profile at that link. Check the link, or",
  "linkedin/jobs": "We couldn't find that job. Try a different job title, or",
  "google-maps/places": "We couldn't find that business on Google Maps. Check the name and city, or",
  "google-maps/reviews": "We couldn't find reviews with text for that business, so",
};
const INVALID: Record<string, string> = {
  "linkedin/profiles": "Couldn't fetch that URL",
  "linkedin/jobs": "Couldn't fetch those jobs",
  "google-maps/places": "Couldn't search Google Maps for that",
  "google-maps/reviews": "Couldn't fetch the reviews",
};

/** The person-facing message for each failure, per endpoint. Every one says how to carry on without the data. */
export function failure(kind: FailureKind, endpoint: MindcaseEndpoint | ProxyRequest, extra: { retryAfter?: number; limit?: number; log?: string } = {}): ProxyFailure {
  const src = sourceOf(endpoint);
  const w = WORDS[src];
  const instead = INSTEAD[endpoint] ?? "carry on without it: your report will label its own figures as estimates";
  const Instead = instead[0].toUpperCase() + instead.slice(1);
  const wait = extra.retryAfter && extra.retryAfter > 0 ? Math.ceil(extra.retryAfter) : undefined;
  const base = { log: extra.log, ...(wait ? { retry_after: wait } : {}) };
  switch (kind) {
    case "not_configured":
    case "unavailable":
      return { ...base, status: 503, error: kind, message: `${w.what} isn't available right now. ${Instead}.` };
    case "invalid":
      return { ...base, status: 422, error: kind, message: `${INVALID[endpoint] ?? "Couldn't fetch live data for that"}—${instead}.` };
    case "not_found":
      return {
        ...base,
        status: 404,
        error: kind,
        message: NOT_FOUND[endpoint]
          ? `${NOT_FOUND[endpoint]} ${instead}.`
          : "We found no live data for that sector. Try a broader one (for example Fintech, Ecommerce or Health Tech), or carry on without it.",
      };
    case "rate_limited":
      return { ...base, status: 429, error: kind, message: `Too many requests right now. Try again in ${wait && wait > 60 ? "a few minutes" : "a minute"}, or ${instead}.` };
    case "daily_limit":
      return { ...base, status: 429, error: kind, message: `You've used today's ${extra.limit ?? ""} live fetches. ${Instead}, or try again tomorrow.`.replace("  ", " ") };
    case "busy":
      return { ...base, status: 502, error: kind, message: `${w.who} didn't answer in time. Try again in a minute, or ${instead}.` };
    case "pending":
      return { ...base, status: 202, error: kind, message: w.still, retry_after: wait ?? 4 };
  }
}

const KEY_CODES = new Set(["missing_api_key", "invalid_api_key", "revoked_api_key", "expired_api_key", "unauthorized", "forbidden"]);
const BALANCE_CODES = new Set(["insufficient_balance", "funded_balance_required", "rejected_balance", "balance_unavailable"]);
const INPUT_CODES = new Set(["invalid_params", "bad_request", "invalid_input", "target_not_found", "location_unsupported", "request_rejected", "idempotency_key_reused", "invalid_idempotency_key"]);

interface MindcaseErrorBody {
  error?: { code?: string; message?: string; retryable?: boolean; details?: { retry_after_seconds?: number } } | string;
  status?: string;
  error_code?: string;
  retryable?: boolean;
  stop_message?: string;
}

/** A Mindcase HTTP error (non-2xx) as a failure. `retryAfter` is the Retry-After header, if any. */
export function failureFromHttp(endpoint: MindcaseEndpoint, status: number, body: unknown, retryAfter?: number): ProxyFailure {
  const b = (body && typeof body === "object" ? body : {}) as MindcaseErrorBody;
  const err = typeof b.error === "object" && b.error ? b.error : {};
  const code = err.code ?? (typeof b.error === "string" ? b.error : "");
  const log = `mindcase ${endpoint} HTTP ${status} ${code} ${err.message ?? ""}`.trim();
  const after = retryAfter ?? err.details?.retry_after_seconds;
  if (status === 401 || status === 403 || KEY_CODES.has(code)) return failure("not_configured", endpoint, { log });
  if (status === 402 || BALANCE_CODES.has(code)) return failure("unavailable", endpoint, { log });
  if (status === 429) return failure("rate_limited", endpoint, { log, retryAfter: after });
  if (status === 404 || status === 410) return failure(code === "agent_not_found" || code === "agent_retired" || status === 410 ? "unavailable" : "not_found", endpoint, { log });
  if (status === 409 && code === "idempotency_in_progress") return failure("pending", endpoint, { log, retryAfter: after });
  if (status === 422 || status === 400 || status === 413 || INPUT_CODES.has(code)) return failure("invalid", endpoint, { log });
  return failure("busy", endpoint, { log, retryAfter: after });
}

/** A finished job (HTTP 200) that did not complete, as a failure. */
export function failureFromJob(endpoint: MindcaseEndpoint, job: unknown): ProxyFailure {
  const j = (job && typeof job === "object" ? job : {}) as MindcaseErrorBody;
  const code = j.error_code ?? (typeof j.error === "object" ? j.error?.code : j.error) ?? "";
  const log = `mindcase ${endpoint} job ${j.status ?? "?"} ${code} ${j.stop_message ?? ""}`.trim();
  if (j.status === "rejected_balance" || BALANCE_CODES.has(code)) return failure("unavailable", endpoint, { log });
  if (code === "agent_retired") return failure("unavailable", endpoint, { log });
  if (code === "target_not_found") return failure("not_found", endpoint, { log });
  if (INPUT_CODES.has(code)) return failure("invalid", endpoint, { log });
  return failure("busy", endpoint, { log });
}

/** Mindcase's job statuses: still going, or finished one way or another. */
export const PENDING_STATUSES = new Set(["queued", "running"]);
