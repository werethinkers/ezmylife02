// LinkedIn Profile Makeover on the server: the person's own text for the checks, and everything that runs after
// the model answers (fact-check pass, skills, score). The logic itself is shared with the browser
// (../_shared/linkedin/finalize.ts), so the report and the app's "Check again" use the same code.
import { chat, type ChatMessage } from "../_shared/llm.ts";
import { IMPACT_LABELS, finalizeDeterministic, finalizeMakeover, readShownScores, type Finalised, type MakeoverSources } from "../_shared/linkedin/finalize.ts";
import { draftSkills } from "../_shared/linkedin/profile.ts";
// TEMPORARY job-match diagnostics (logging only; switch: DEBUG_JOBMATCH in jobmatchDebug.ts).
import { jmLog, logDraft } from "../_shared/linkedin/jobmatchDebug.ts";

export { CLAIM_LABEL, LINKEDIN_APP, NO_CLAIM_LABEL, ZERO_SCORE_ERROR, aboutFacts, dateFacts, jobPostKeywordFacts, linkedinInputRejection, numberMapFacts, projectFacts } from "../_shared/linkedin/finalize.ts";

const MAX_PROFILE = 120_000;
const MAX_POST = 8_000;
/** The fact-check pass may take this long before the first draft is kept (generation itself takes ~30–90 s). */
const FACT_CHECK_MS = 40_000;

/**
 * What the checks are made against. The app sends the exact profile text and job posts it scores with
 * (body.linkedin), so the report's score equals "Check again"; other callers (the public API) fall back to the
 * documents sent as context. Impact answers come from the form values, by label.
 */
export function linkedinSources(linkedin: unknown, context: string, inputs: unknown): MakeoverSources {
  const li = (linkedin && typeof linkedin === "object" ? linkedin : {}) as { profile_text?: unknown; job_posts?: unknown };
  const values = (inputs && typeof inputs === "object" ? inputs : {}) as Record<string, unknown>;
  return {
    profileText: typeof li.profile_text === "string" ? li.profile_text.slice(0, MAX_PROFILE) : context,
    impactAnswers: IMPACT_LABELS.map((l) => (typeof values[l] === "string" ? (values[l] as string).slice(0, 1000) : "")),
    jobPosts: (Array.isArray(li.job_posts) ? li.job_posts : []).filter((p): p is string => typeof p === "string").slice(0, 3).map((p) => p.slice(0, MAX_POST)),
    today: new Date().toISOString().slice(0, 10),
    target: typeof values["Target role or audience"] === "string" ? (values["Target role or audience"] as string).slice(0, 300) : "",
  };
}

/** The finished makeover and its skills as plain JSON arrays, so a caller never has to read them out of the text. */
export interface LinkedinResult {
  md: string;
  /** Skills found in the person's own profile, most relevant to the target role first. */
  verifiedSkills: string[];
  /** Skills to learn, or add only if true. Names only; each one stays whole, including a bracketed example. */
  suggestedSkills: string[];
  /** The draft's "after these changes" score as written in the report (null when it has none). */
  afterTotal: number | null;
  /** "none" when the profile has no job, internship, freelance or contract role: no Experience section, Projects instead. */
  experienceMode?: Finalised["experienceMode"];
  /** Each project rewritten from its own facts (also in the report as "## Projects rewrites"). */
  projects?: Finalised["projects"];
  /** "none" mode: 2–3 lines on how to get experience (also "## Build experience"). */
  noExperienceAdvice?: string[];
  /** Typos, claims without proof and missing basics to fix on LinkedIn (also "## Fix on LinkedIn"). */
  profileIssues?: Finalised["profileIssues"];
  /** Things the checks could not fix, such as "About barely changed". */
  warnings?: string[];
}

/** The report fields beyond the text, the same on every path. */
const extras = (done: Finalised) => ({
  experienceMode: done.experienceMode,
  projects: done.projects,
  noExperienceAdvice: done.noExperienceAdvice,
  profileIssues: done.profileIssues,
  warnings: done.warnings,
});

/** The finished result after the fact-check pass, the skills check and the score. Never fails the paid run: if
 *  anything here throws, the deterministic steps alone are tried, and failing that the model's text is returned. */
export async function linkedinFinal(draft: string, src: MakeoverSources, opts: { model?: string; images: string[] }): Promise<LinkedinResult> {
  const started = Date.now();
  try {
    const done = await finalizeMakeover(draft, src, {
      chat: (messages, o) => chat(messages as ChatMessage[], o),
      model: opts.model,
      timeoutMs: FACT_CHECK_MS,
      images: opts.images,
    });
    console.log(
      JSON.stringify({
        app: "linkedin-profile-makeover",
        factChecked: done.factChecked,
        skillsChecked: done.skillsChecked,
        verified: done.verifiedSkills.length,
        movedOrSuggested: done.suggestedSkills.length,
        score: [done.before?.total ?? null, done.after.total],
        experienceMode: done.experienceMode,
        projects: done.projects.length,
        issues: done.profileIssues.length,
        warnings: done.warnings,
        ms: Date.now() - started,
      }),
    );
    logDraft("server (flagship-app, finished report as sent to the browser)", { md: done.md, posts: src.jobPosts, originalText: src.profileText, facts: src.impactAnswers, target: src.target ?? "" });
    return { md: done.md, verifiedSkills: done.verifiedSkills, suggestedSkills: done.suggestedSkills.map((s) => s.name), afterTotal: done.after.total, ...extras(done) };
  } catch (e) {
    console.error("linkedin finalize failed, deterministic only:", e);
    jmLog("STAGE validator", { ranIn: "server (flagship-app)", check: "finalizeMakeover", result: "threw: model passes skipped, deterministic checks only", error: String(e) });
    try {
      const done = finalizeDeterministic(draft, src);
      return { md: done.md, verifiedSkills: done.verifiedSkills, suggestedSkills: done.suggestedSkills.map((s) => s.name), afterTotal: done.after.total, ...extras(done) };
    } catch (e2) {
      jmLog("STAGE validator", { ranIn: "server (flagship-app)", check: "finalizeDeterministic", result: "threw: the model's raw text is returned unchecked", error: String(e2) });
      const skills = draftSkills(draft);
      return { md: draft, verifiedSkills: skills.verified, suggestedSkills: skills.suggested, afterTotal: readShownScores(draft).after?.total ?? null };
    }
  }
}
