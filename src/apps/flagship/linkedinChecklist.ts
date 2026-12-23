import { draftSkills, parseOriginalProfile, parseRewritten, skillsChange } from "./linkedinSections";
import { readIssues, readProjects } from "../../../supabase/functions/_shared/linkedin/fresher.ts";

/*
 * The "Apply to LinkedIn" checklist's steps, worked out from a finished report (no React, so the tests can read it).
 * A profile with no work experience gets one "Update Projects" step per rewritten project instead of Experience steps,
 * and every issue in the report's "## Fix on LinkedIn" section becomes a step of its own in a "Fix on LinkedIn" block.
 */

export interface ChecklistStep {
  id: string;
  title: string;
  path: string[];
  /** "fix": a typo, a claim with no proof or a missing basic to put right on LinkedIn itself. */
  group: "update" | "fix";
}

const slug = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);

export function checklistSteps(text: string, sourceText?: string): ChecklistStep[] {
  const roles = parseRewritten(text).roles;
  const projects = readProjects(text);
  // The skills step only when there is something to do: a skill their profile doesn't list yet, or a new top 3 to pin.
  const skillsTodo = skillsChange(parseOriginalProfile(sourceText)?.skills ?? [], draftSkills(text).verified);
  const update: Omit<ChecklistStep, "group">[] = [
    { id: "headline", title: "Update Headline", path: ["LinkedIn Profile", "Pencil icon (top right of intro card)", "Headline", "Paste & Save"] },
    { id: "about", title: "Update About", path: ["Profile", "About section", "Pencil icon (or Add profile section → Core → Add about)", "Paste & Save"] },
    // One per rewritten role; none when the result has no Experience section (a profile with no work experience).
    ...roles.map((r, i) => ({
      id: `role-${i}-${slug(r.heading)}`,
      title: `Update Experience: ${r.heading}`,
      path: ["Profile", "Experience", "Pencil icon on this role", "Description", "Paste & Save"],
    })),
    // Their projects, rewritten: shown for every profile that has them (the only "experience" a fresher has).
    ...projects.map((p, i) => ({
      id: `project-${i}-${slug(p.name)}`,
      title: `Update Projects: ${p.name}`,
      path: ["Profile", "Projects", "Pencil icon on this project", "Description (and Skills: its Tech Stack)", "Paste & Save"],
    })),
    ...(skillsTodo === "add"
      ? [{ id: "skills", title: "Add Skills", path: ["Profile", "Skills section", "+ icon", "Add each verified skill"] }]
      : skillsTodo === "pin"
        ? [{ id: "skills", title: "Update Top Skills: your new top 3", path: ["Profile", "About section", "Pencil icon", "Top skills", "Add the 3 skills to pin", "Save"] }]
        : []),
    {
      id: "url",
      title: "Verify Custom URL & Contact Info",
      path: ["Profile", "Public profile & URL (top right)", "Pencil next to your custom URL", "Save", "Back on your profile: Contact info (under your name)", "Pencil", "Check email, phone & website"],
    },
  ];
  // "<what is wrong>: <how to fix it>" or "<sentence>. <fix>" as the report writes them: the problem is the title.
  const fixes = readIssues(text).map((line, i) => {
    const m = line.match(/^(.*?(?:[.!?]|:))\s+(.+)$/);
    return { id: `fix-${i}-${slug(line)}`, title: (m ? m[1] : line).replace(/:$/, ""), path: [m ? m[2] : "Fix this on your LinkedIn profile"] };
  });
  return [...update.map((s) => ({ ...s, group: "update" as const })), ...fixes.map((s) => ({ ...s, group: "fix" as const }))];
}
