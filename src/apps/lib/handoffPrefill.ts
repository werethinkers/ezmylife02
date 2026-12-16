/*
 * "Use in…" → what the next app fills in. A handoff (./handoff.ts) carries a result and what it was
 * made from; this turns it into the destination's own form values, paste-box text and picture picks.
 * Pairs that need more than "put the text in the paste box" get their own mapping below.
 */
import type { Field } from "../types";
import type { Handoff } from "./handoff";
import { LINKEDIN_APP, items, profileHeadline, profileName, section, subsection } from "../flagship/linkedin";

export interface Prefill {
  /** Form values by field key: only keys the destination has, and only valid options for selects. */
  values: Record<string, string>;
  /** For the destination's paste box. */
  text?: string;
  /** Studio apps: the pictures to pre-pick, by variant key. */
  variants?: string[];
  /** Shown in the banner: what the person still has to add, e.g. "the job description". */
  stillNeeded?: string;
}

const MAX_TEXT = 20_000;
const join = (...parts: (string | false | undefined)[]) => parts.filter((p) => p && p.trim()).join("\n\n").trim().slice(0, MAX_TEXT);

/** Keeps only values the destination can take: its own keys, a select's own options, a chips field's own chips. */
function fit(fields: Field[], raw: Record<string, string | undefined>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of fields) {
    const v = raw[f.key]?.trim();
    if (!v || f.type === "rows") continue;
    const opts = f.options;
    if (f.type === "select" && opts && !opts.includes(v)) continue;
    if (f.type === "chips" && opts) {
      const ok = v.split("|").filter((c) => opts.includes(c));
      if (ok.length) out[f.key] = ok.join("|");
      continue;
    }
    out[f.key] = v.slice(0, 6000);
  }
  return out;
}

/** What a LinkedIn Profile Makeover result says, read once for every destination. */
function readLinkedIn(h: Handoff) {
  const result = h.text;
  const profile = h.input?.text?.trim() ?? "";
  const goal = h.input?.values?.goal?.trim() ?? "";
  const target = h.input?.values?.target?.trim() ?? "";
  const name = profileName(result, profile);
  const headline = profileHeadline(profile);
  const firstRole = section(result, "Experience rewrites").match(/^###\s+(.+)$/m)?.[1].replace(/\*\*/g, "").trim();
  // "Product Manager at Kiranpay Technologies | Payments and UPI" → "Product Manager at Kiranpay Technologies".
  const profession = (headline?.split("|")[0] ?? firstRole?.split(/\s[—–-]\s|,\s(?=[A-Z][a-z]+\s*\()/)[0] ?? "").trim();
  const skillsText = section(result, "Skills");
  const skills = items(subsection(skillsText, "From your profile") || skillsText.split(/^###\s+Suggested/m)[0])
    .flatMap((s) => s.split(/,\s*/))
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 15);
  return {
    profile,
    goal,
    target,
    name,
    profession,
    headlines: items(section(result, "Headlines")).slice(0, 5),
    about: section(result, "About section").trim(),
    experience: section(result, "Experience rewrites").trim(),
    skills,
  };
}

/** LinkedIn goals → Personal Brand Builder's own goal options. */
const BRAND_GOAL: Record<string, string> = {
  "Get hired": "Get a better job",
  "Get clients": "Win clients",
  "Build thought leadership": "Build an audience",
  "Recruit talent": "Grow my company's brand",
  "Raise funds": "Raise money",
};

function fromLinkedIn(h: Handoff, toolId: string, fields: Field[]): Prefill | null {
  const li = readLinkedIn(h);
  const asGiven = li.profile && `### My LinkedIn profile (as I gave it)\n${li.profile}`;
  switch (toolId) {
    case "resume-studio":
      return {
        values: fit(fields, { target: li.target }),
        text: join(
          asGiven,
          li.about && `### Rewritten summary (LinkedIn Profile Makeover)\n${li.about}`,
          li.experience && `### Rewritten experience bullets (LinkedIn Profile Makeover)\n${li.experience.replace(/^###\s+/gm, "#### ")}`,
          li.skills.length > 0 && `### Skills\n${li.skills.join(", ")}`,
        ),
        stillNeeded: "the job description you are applying for",
      };
    case "personal-brand-builder":
      return {
        values: fit(fields, {
          name: [li.name, li.profession].filter(Boolean).join(", "),
          goal: BRAND_GOAL[li.goal],
          knownFor: li.target,
          platforms: "LinkedIn",
        }),
        text: join(
          asGiven,
          li.headlines.length > 0 && `### Headline options (LinkedIn Profile Makeover)\n${li.headlines.map((x) => `- ${x}`).join("\n")}`,
          li.about && `### About positioning (LinkedIn Profile Makeover)\n${li.about}`,
        ),
        stillNeeded: li.target ? undefined : "what you want to be known for",
      };
    case "ai-headshot-studio":
      return {
        values: fit(fields, { profession: li.profession || li.target }),
        // A LinkedIn photo: the LinkedIn-friendly and corporate looks.
        variants: ["linkedin", "corporate"],
        stillNeeded: "your selfie and attire style",
      };
    case "job-hunt-command-centre":
      return {
        values: fit(fields, { want: li.target }),
        text: join(
          li.about && `### My profile summary\n${li.about}`,
          li.skills.length > 0 && `### My skills\n${li.skills.join(", ")}`,
          asGiven,
        ),
        stillNeeded: "the job posts you are tracking",
      };
    default:
      return null;
  }
}

/**
 * What a destination app fills in from a handoff. Without a mapping for the pair: form values the
 * handoff carries (the website guide's) fill matching fields; otherwise the result goes in the paste box.
 * (The guide's `text` is the person's request, not a document, so it is never pasted.)
 */
export function prefillFrom(h: Handoff, toolId: string, fields: Field[]): Prefill {
  const own = h.from === LINKEDIN_APP ? fromLinkedIn(h, toolId, fields) : null;
  if (own) return own;
  if (h.values && Object.keys(h.values).length) return { values: fit(fields, h.values) };
  return { values: {}, text: h.text.slice(0, MAX_TEXT) };
}
