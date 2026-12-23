/*
 * TEMPORARY diagnostic logging for LinkedIn Profile Makeover's job match. Logging only: nothing here changes a
 * result, a score or a charge, and every helper swallows its own errors. Console only (browser console, or the edge
 * function's own log on the server); nothing is sent anywhere.
 *
 * Switch it all off here. Remove this file and its calls once the job-match investigation is done.
 */
import { hasSkill, keywordMatch, normalise, otherWordsFor, readPost, shownInOtherWords, termFor, type KeywordMatch } from "./keywords.ts";
import { draftSkills, parseOriginalProfile, parseRewritten } from "./profile.ts";
import { draftAfterParts, draftMatchOptions, draftMatchText, evidenceText, scoreDraft, scoreOriginal } from "./score.ts";
import { isNearCopy, section } from "./text.ts";

// Off by default: turn on only for an investigation, and never ship it on to main.
export const DEBUG_JOBMATCH = false;

type Where = "browser" | "server" | "node";
const g = globalThis as unknown as { Deno?: unknown; window?: unknown; JOBMATCH_DEBUG_NODE?: boolean };
export const WHERE: Where = g.Deno ? "server" : g.window ? "browser" : "node";
/** Under Node (the unit tests) only when a script asks for it, so the test output stays readable. */
const on = () => DEBUG_JOBMATCH && (WHERE !== "node" || !!g.JOBMATCH_DEBUG_NODE);

/** One line: [JOBMATCH-DEBUG] <stage> (<where>) <JSON>. */
export function jmLog(stage: string, data: unknown): void {
  if (!on()) return;
  try {
    console.log(`[JOBMATCH-DEBUG] ${stage} (${WHERE}) ${typeof data === "string" ? data : JSON.stringify(data, null, 2)}`);
  } catch (e) {
    console.log(`[JOBMATCH-DEBUG] ${stage} (${WHERE}) <could not log: ${String(e)}>`);
  }
}
export const jmEnabled = on;

/** Runs a logging block only when logging is on; never throws. */
export function jmTry(stage: string, fn: () => void): void {
  if (!on()) return;
  try {
    fn();
  } catch (e) {
    jmLog(stage, { loggingError: String(e) });
  }
}

const head = (s: string | undefined, n = 200) => (s ?? "").slice(0, n);
const src = (label: string, text: string | undefined, included: boolean) => ({ source: label, length: (text ?? "").length, first200: head(text), includedInEvidence: included });

/** The education section of a pasted profile (as the evidence would see it), if it has one. */
function educationOf(profile: string): string {
  const m = profile.match(/^\s*education\s*:?\s*$([\s\S]*?)(?=^\s*(?:skills|experience|about|certifications?|licenses?|projects|languages|honors?|awards?|volunteering)\s*:?\s*$|$(?![\s\S]))/im);
  return m ? m[1].trim() : "";
}

interface KwInfo {
  id: string;
  name: string;
  term?: ReturnType<typeof termFor>;
}

/** The keyword list as keywordMatch builds it (same readPost, same order), with each keyword's taxonomy term. */
function keywordsOf(posts: string[]): KwInfo[] {
  const out = new Map<string, KwInfo>();
  for (const p of posts.map((x) => x.trim()).filter((x) => x.length >= 20).slice(0, 3)) {
    for (const [id, k] of readPost(p).keywords) if (!out.has(id)) out.set(id, { id, name: k.name, term: k.term as KwInfo["term"] });
  }
  return [...out.values()];
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const around = (raw: string, at: number, len: number) => raw.slice(Math.max(0, at - 50), Math.min(raw.length, at + len + 50)).replace(/\s+/g, " ").trim();

/**
 * How one keyword fares against one text, with the same test keywordMatch uses (taxonomy keyword: hasSkill; any other:
 * the normalised words), plus the rule that made it match and where in the text:
 *   exact    – the keyword's own words, as written (any case)
 *   synonym  – one of its listed variants ("experimentation" for A/B testing), as written
 *   stem     – only after normalising (plural, analyse ↔ analytics, -ise ↔ -ize, fin tech ↔ fintech)
 *   name-rule – a short or everyday-word name found by its special rule (Go, R, Excel, React)
 *   none     – not found
 */
function explain(k: KwInfo, raw: string): { matched: boolean; rule: string; via?: string; snippet?: string } {
  const norm = normalise(raw);
  const matched = k.term ? hasSkill(raw, k.name, norm) : norm.includes(` ${k.id} `);
  if (!matched) return { matched: false, rule: "none" };
  const forms = k.term ? k.term.forms : [k.id];
  const own = normalise(k.name).trim();
  const lower = raw.toLowerCase().replace(/[’']/g, "");
  for (const f of forms) {
    const re = new RegExp(`(^|[^a-z0-9])${esc(f).replace(/ /g, "[\\s-]+")}(?=$|[^a-z0-9])`);
    const m = lower.match(re);
    if (m && m.index !== undefined) return { matched: true, rule: f === own ? "exact" : "synonym", via: f, snippet: around(raw, m.index, m[0].length) };
  }
  if (k.term && (k.term as { inProfile?: unknown }).inProfile) return { matched: true, rule: "name-rule", via: k.name, snippet: around(raw, Math.max(0, lower.indexOf(k.name.toLowerCase())), k.name.length) };
  const hit = forms.find((f) => norm.includes(` ${f} `)) ?? forms[0];
  const first = hit.split(" ")[0];
  const at = lower.search(new RegExp(`(^|[^a-z0-9])${esc(first.slice(0, Math.max(3, Math.min(first.length, 5))))}`));
  return { matched: true, rule: hit === own ? "stem" : "stem+synonym", via: hit, snippet: at >= 0 ? around(raw, at, first.length) : undefined };
}

const names = (ks: { name: string }[] | undefined) => (ks ?? []).map((k) => k.name);

function summary(m: KeywordMatch | null) {
  if (!m) return null;
  return { percent: m.percent, tooFew: m.tooFew, matched: names(m.matched), missing: names(m.missing), unverified: names(m.unverified), addable: m.addable ? names(m.addable) : undefined, unread: m.unread };
}

/** STAGE extract + evidence + match-original, for the inputs one side (browser or server) has. */
export function logInputs(where: string, i: { posts: string[]; originalText: string; baselineText?: string; facts: string[]; target: string }): void {
  jmTry("STAGE extract", () => {
    const t = Date.now();
    const posts = i.posts.filter((p) => p.trim());
    jmLog("STAGE extract", {
      ranIn: where,
      posts: posts.map((p, n) => ({ post: n + 1, rawLength: p.length, readByMatcher: p.trim().length >= 20 && n < 3 })),
      keywords: keywordsOf(posts).map((k) => ({ keyword: k.name, id: k.id, from: k.term ? "taxonomy" : "post wording (requirement item / acronym / name)", variants: k.term?.forms })),
      unread: posts.flatMap((p) => readPost(p).unread),
      ms: Date.now() - t,
    });
  });
  jmTry("STAGE evidence", () => {
    const evidence = i.originalText.trim() ? evidenceText(i.originalText, i.facts.join("\n"), i.target) : "";
    jmLog("STAGE evidence", {
      ranIn: where,
      rule: "One evidence for everything (evidenceText in score.ts): original profile (Education included) + the three numbers answers + target role, with instruction-like lines taken out. The original's match reads it, a draft keyword counts only if it has it (or shows it in other words), and verifySkills / the prompt's keyword lists use it too.",
      sources: [
        src("original profile text", i.originalText, !!i.originalText.trim()),
        src("target role field", i.target, !!i.originalText.trim() && !!i.target.trim()),
        src("numbers: What did you build or own?", i.facts[0], !!i.originalText.trim() && !!i.facts[0]?.trim()),
        src("numbers: How many users / customers / team members?", i.facts[1], !!i.originalText.trim() && !!i.facts[1]?.trim()),
        src("numbers: What measurable result did you get?", i.facts[2], !!i.originalText.trim() && !!i.facts[2]?.trim()),
        { ...src("education section (inside the original profile text)", educationOf(i.originalText), !!educationOf(i.originalText)), note: "part of the profile text; also added to the draft's side, since a makeover never rewrites it" },
        { ...src("job post text", i.posts.join("\n\n"), false), note: "never part of the evidence" },
      ],
      baselineTextDiffersFromEvidenceProfile: i.baselineText !== undefined && i.baselineText !== i.originalText,
      baselineText: i.baselineText !== undefined && i.baselineText !== i.originalText ? { length: i.baselineText.length, first200: head(i.baselineText) } : undefined,
      evidenceLength: evidence.length,
      evidenceFull: evidence,
    });
  });
  jmTry("STAGE match-original", () => {
    const t = Date.now();
    const base = i.baselineText ?? evidenceText(i.originalText, i.facts.join("\n"), i.target);
    const m = keywordMatch(i.posts, base);
    const rows = keywordsOf(i.posts).map((k) => ({ keyword: k.name, ...explain(k, base) }));
    jmLog("STAGE match-original", {
      ranIn: where,
      matchedAgainst: i.baselineText !== undefined ? "baselineText (what the Job match card shows as 'Original profile')" : "the evidence: original profile + numbers answers + target role",
      perKeyword: rows,
      totalMatched: m?.matched.length ?? 0,
      totalKeywords: rows.length,
      unreadRequirements: m?.unread.length ?? 0,
      percent: m?.percent ?? null,
      percentRule: "matched (weighted by posts) / (all keywords + unread requirements); capped at 99 while anything is missing",
      ms: Date.now() - t,
    });
  });
}

/** STAGE match-draft + final for a finished (or edited) draft, as the result page and the score compute it. */
export function logDraft(where: string, i: { md: string; posts: string[]; originalText: string; baselineText?: string; facts: string[]; target: string; scoredPosts?: string[] }): void {
  jmTry("STAGE match-draft", () => {
    const t = Date.now();
    const parts = draftAfterParts(i.md, i.originalText);
    const rew = parseRewritten(i.md);
    const text = draftMatchText(i.md, i.originalText, i.facts.join("\n"), i.target);
    const opts = draftMatchOptions(i.md, i.originalText, i.facts.join("\n"), i.target);
    const m = keywordMatch(i.posts, text, opts);
    const excluded = new Set(opts.exclude.map((x) => normalise(x.replace(/\s*\(.*?\)\s*/g, " ")).trim()).filter(Boolean));
    const evidence = opts.alsoIn ?? "";
    const evNorm = normalise(evidence);
    const rows = keywordsOf(i.posts).map((k) => {
      const d = explain(k, text);
      const e = opts.alsoIn === undefined ? { matched: true, rule: "no original given: draft alone" } : explain(k, evidence);
      const other = opts.alsoIn !== undefined && !e.matched && shownInOtherWords(k.id, evNorm) ? otherWordsFor(k.id, evNorm) : undefined;
      const isExcluded = excluded.has(k.id) || excluded.has(normalise(k.name).trim()) || !!k.term?.forms.some((f) => excluded.has(f));
      const counted = names(m?.matched).includes(k.name);
      const reason = counted
        ? "counted"
        : !d.matched
          ? "missing: not in the draft text"
          : isExcluded
            ? "in the draft, not counted: it is one of the draft's 'Learn, or add only if true' skills (excluded)"
            : "in the draft, not counted: no evidence in original profile + numbers + target role";
      return {
        keyword: k.name,
        inDraft: d.matched,
        draftRule: d.rule,
        draftVia: d.via,
        draftSnippet: d.snippet,
        evidenceSupported: e.matched || !!other,
        evidenceRule: other ? "other-words" : e.rule,
        evidenceVia: other ?? (e as { via?: string }).via,
        evidenceSnippet: (e as { snippet?: string }).snippet,
        excludedAsLearnSkill: isExcluded,
        counted,
        reason,
      };
    });
    jmLog("STAGE match-draft", {
      ranIn: where,
      draftFields: {
        headlineUsedForScore: parts.headline ?? null,
        otherHeadlineOptions: rew.headlines.slice(1),
        about: parts.about ?? null,
        experience: parts.roles.map((r) => ({ role: r.heading, bullets: r.text })),
        skillsCounted: parts.skills,
        skillsCountedNote: "draft's Verified Skills + the skills their original profile already lists",
        learnSkillsExcluded: opts.exclude,
      },
      exactTextMatcherReceived: text,
      perKeyword: rows,
      percent: m?.percent ?? null,
      ms: Date.now() - t,
    });
  });
  jmTry("STAGE final", () => {
    const base = keywordMatch(i.posts, i.baselineText ?? evidenceText(i.originalText, i.facts.join("\n"), i.target));
    const m = keywordMatch(i.posts, draftMatchText(i.md, i.originalText, i.facts.join("\n"), i.target), draftMatchOptions(i.md, i.originalText, i.facts.join("\n"), i.target));
    const scorePosts = i.scoredPosts ?? i.posts;
    const before = i.originalText.trim() ? scoreOriginal(i.originalText, scorePosts, i.target, i.facts.join("\n")) : null;
    const after = scoreDraft(i.md, scorePosts, i.originalText, i.facts.join("\n"), i.target);
    jmLog("STAGE final", {
      ranIn: where,
      jobMatchCard: { originalPercent: base?.percent ?? null, draftPercent: m?.percent ?? null, line: `Original profile: ${base?.percent}% → Rewritten draft: ${m?.percent}%` },
      matched: names(m?.matched),
      missing: names(m?.missing),
      inYourDraftNotInYourOriginal: names(m?.unverified),
      evidencedButNotUsed: m?.addable ? names(m.addable) : undefined,
      learnOrAddOnlyIfTrue: draftSkills(i.md).suggested,
      verifiedSkills: draftSkills(i.md).verified,
      scoreCard: {
        before: before?.total ?? null,
        after: after.score.total,
        skillsAreaBefore: before?.areas.find((a) => a.key === "skills")?.notes,
        skillsAreaAfter: after.score.areas.find((a) => a.key === "skills")?.notes,
        postsUsed: scorePosts.length,
      },
      originalMatch: summary(base),
      draftMatch: summary(m),
    });
  });
}

/** STAGE generation-raw: the model's text, split the way the checks read it. */
export function logRaw(stage: string, where: string, md: string, extra: Record<string, unknown> = {}): void {
  jmTry(stage, () => {
    const r = parseRewritten(md);
    const skills = draftSkills(md);
    jmLog(stage, {
      ranIn: where,
      ...extra,
      headlineOptions: r.headlines,
      about: r.about,
      experience: r.roles.map((x) => ({ role: x.heading, bullets: x.text })),
      verifiedSkills: skills.verified,
      learnSkills: skills.suggested,
      fullLength: md.length,
      full: md,
    });
  });
}

/** Lines of a markdown text, for before/after diffs. */
const linesOf = (s: string) => s.split("\n").map((l) => l.trim()).filter(Boolean);

/** STAGE validator for one deterministic step: what it removed and added (an added line that is one of their own
 *  original lines is marked as a fallback to the original). */
export function logStep(name: string, before: string, after: string, original: string, checks: string): void {
  jmTry("STAGE validator", () => {
    if (before === after) return jmLog("STAGE validator", { ranIn: WHERE, check: name, what: checks, result: "pass (no change)" });
    const a = new Set(linesOf(before));
    const b = new Set(linesOf(after));
    const own = new Set(linesOf(original).map((l) => l.replace(/^[-*•▪●◦]\s*|^\d+[.)]\s*/, "").toLowerCase()));
    const bare = (l: string) => l.replace(/^[-*•▪●◦]\s*|^\d+[.)]\s*/, "").toLowerCase();
    const added = [...b].filter((l) => !a.has(l));
    jmLog("STAGE validator", {
      ranIn: WHERE,
      check: name,
      what: checks,
      result: "changed text",
      removed: [...a].filter((l) => !b.has(l)),
      added: added.map((l) => (own.has(bare(l)) ? `FALLBACK-TO-ORIGINAL: ${l}` : l)),
    });
  });
}

/** Runs one deterministic step and logs what it changed. Returns exactly what the step returns. */
export function jmStep(name: string, checks: string, input: string, original: string, fn: (s: string) => string): string {
  const out = fn(input);
  if (on()) logStep(name, input, out, original, checks);
  return out;
}

/** FALLBACK-TO-ORIGINAL check on a finished draft: which parts are still the person's own text. */
export function logFallbackCheck(where: string, md: string, profileText: string): void {
  jmTry("STAGE validator", () => {
    const o = parseOriginalProfile(profileText);
    const r = parseRewritten(md);
    const key = (s: string | undefined) => normalise(s ?? "").trim();
    const found: string[] = [];
    if (o?.headline) r.headlines.forEach((h, i) => (key(h) === key(o.headline) || isNearCopy(h, o.headline!)) && found.push(`FALLBACK-TO-ORIGINAL headline option ${i + 1}: equals the original headline ("${h}")`));
    if (o?.about && r.about && (key(r.about) === key(o.about) || isNearCopy(r.about, o.about))) found.push(`FALLBACK-TO-ORIGINAL About: equals the original About ("${head(r.about, 120)}…")`);
    const ownBullets = new Set((o?.roles ?? []).flatMap((x) => linesOf(x.text)).map((l) => key(l.replace(/^[-*•▪●◦]\s*/, ""))));
    for (const role of r.roles) {
      const bullets = linesOf(role.text).map((l) => l.replace(/^[-*•▪●◦]\s*/, ""));
      const same = bullets.filter((b) => ownBullets.has(key(b.replace(/\s*\(\[add [^\]]*\]\)\s*$/i, ""))));
      if (same.length) found.push(`FALLBACK-TO-ORIGINAL ${role.heading}: ${same.length}/${bullets.length} bullets are the original wording: ${JSON.stringify(same)}`);
    }
    const ownSkills = new Set((o?.skills ?? []).map(key));
    const verified = draftSkills(md).verified;
    if (verified.length && verified.every((s) => ownSkills.has(key(s))) && verified.length === ownSkills.size) found.push("FALLBACK-TO-ORIGINAL Verified Skills: exactly the original skills list");
    jmLog("STAGE validator", { ranIn: where, check: "fallback-to-original (final draft vs original profile)", aboutSectionPresentInDraft: !!section(md, "About section").trim(), result: found.length ? found : "none: no part equals the original" });
  });
}
