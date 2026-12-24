/*
 * A job post made readable before its keywords are read. An imported LinkedIn post often arrives as one block, its
 * headings and bullets run together ("coding standards andComplete tasks", "in Node.js.Analyzing"), with a company
 * introduction in front and equal-opportunity, security and contact text behind. Read as it is, every phrase in it looks
 * like a requirement. This puts the lines back, names the sections the way keywords.ts knows them, and drops the text
 * that never asks for a skill. A short post written by hand passes through unchanged.
 */

/** A line longer than this may be a post that lost its line breaks. */
const LONG_LINE = 400;
/** …and is one when a sentence is stuck to the next ("Node.js.Analyzing logs") or bullets stand inside the line; without
 *  either it is a paragraph somebody wrote. */
const GLUED = /[a-z)]{2}[.!?;:][A-Z][a-z]+\s|(?:[•●▪].*){3}/;
/** A post longer than this carries a company introduction and closing text, whatever its layout. */
const LONG_POST = 1500;

type Kind = "REQ" | "DUTY" | "SKIP" | "TEXT";
const NAME: Record<Kind, string> = { REQ: "Requirements", DUTY: "Responsibilities", SKIP: "About us", TEXT: "" };

const LEVEL = "(?:(?:basic|minimum|preferred|required|desired|key|additional|essential|technical|core|other)\\s+)";
/** The headings job posts use, by what follows them. */
const SECTION: [Kind, string][] = [
  ["REQ", `${LEVEL}*(?:job\\s+)?(?:qualifications?|requirements?|skills|competencies)(?:\\s*(?:and|&|/)\\s*(?:experience|qualifications?|requirements?|skills|competencies))*`],
  ["REQ", "(?:all\\s+)?about\\s+you|who\\s+you\\s+are|what\\s+you(?:['’]ll|\\s+will)?\\s+(?:need|bring|have)|what\\s+we(?:['’]re|\\s+are)\\s+looking\\s+for|you(?:['’]ll|\\s+will)?\\s+(?:need|bring|have)|your\\s+(?:profile|skills|qualifications|experience|background)|your\\s+success\\s+is\\s+grounded\\s+in|must[- ]haves?|nice[- ]to[- ]haves?|good[- ]to[- ]haves?|(?:tech(?:nical|nology)?\\s+)?stack|desired\\s+candidate\\s+profile"],
  ["DUTY", "(?:key\\s+|main\\s+|primary\\s+|your\\s+|core\\s+|job\\s+)?(?:responsibilities|duties|accountabilities)|roles?\\s*(?:and|&)\\s*responsibilities|what\\s+you(?:['’]ll|\\s+will)?\\s+(?:do|be\\s+doing)|you(?:['’]ll|\\s+will)\\s+make\\s+a\\s+difference\\s+by|(?:the|your)\\s+role|role|job\\s+(?:description|summary)|essential\\s+functions|day[- ]to[- ]day|your\\s+impact"],
  ["SKIP", "about\\s+(?:us|the\\s+(?:company|team|organi[sz]ation))|who\\s+we\\s+are|our\\s+(?:purpose|mission|vision|values|culture|story|company|commitment)|(?:benefits|perks)(?:\\s*(?:and|&)\\s*(?:benefits|perks))?|what\\s+(?:we\\s+offer|you(?:['’]ll|\\s+will)?\\s+(?:gain|get|receive))|we\\s+offer|why\\s+(?:join|work)(?:\\s+(?:with|for))?\\s+us|what['’]s\\s+in\\s+it\\s+for\\s+you|(?:our\\s+|the\\s+)?(?:hiring|interview|selection|recruitment)\\s+process|(?:compensation|salary)(?:\\s*(?:and|&)\\s*(?:benefits|perks))?|pay\\s+range|how\\s+to\\s+apply|equal\\s+(?:employment\\s+)?opportunity(?:\\s+(?:employer|statement))?|eeo(?:\\s+statement)?|diversity(?:\\s*(?:,|and|&)\\s*(?:equity|inclusion))*|corporate\\s+security\\s+responsibility"],
  ["TEXT", "title\\s+and\\s+summary|overview|summary|position|job\\s+title"],
];
const ANY = SECTION.map(([, s]) => s).join("|");
const kindOf = (heading: string): Kind | null => SECTION.find(([, s]) => new RegExp(`^(?:${s})$`, "i").test(heading.trim()))?.[0] ?? null;
/** A heading alone on its line ("**Preferred Qualifications:**"). */
const headingOf = (line: string): Kind | null => (/^\s*[-•●▪]\s/.test(line) ? null : kindOf(line.replace(/^[\s#*_]+|[\s*_:–—-]+$/g, "")));
const LABELLED = new RegExp(`(^|[\\s.!?)])(${ANY})\\s*:(?=\\s|$|[A-Z\\d•])`, "gi");
const LABELLED_LINE = new RegExp(`^(\\s*\\**)(${ANY})\\s*\\**\\s*:`, "i");
const RUN_IN = new RegExp(`(^|[\\s.!?)])(${ANY})(?=\\s|$)`, "gi");
/** A long line that is a whole post: glued, or with two or more labelled sections inside it. */
const runTogether = (line: string) => line.length > LONG_LINE && (GLUED.test(line) || (line.match(LABELLED) ?? []).filter((m) => /^[\s.!?)]*[A-Z]/.test(m)).length >= 2);
/** Marks a heading put on its own line, so it is known from the text around it. */
const MARK = "\u0001";
/** A line with the headings run into it on lines of their own: with a colon anywhere ("Basic Qualifications: 5+ years"),
 *  or without one when it starts with a capital and a bullet, a number or a new sentence follows ("All About You •
 *  Strong", "Job Description Provides"). One word alone ("Role", "Skills") only at the start of a sentence. */
function splitHeadings(line: string): string[] {
  const own = (before: string, heading: string) => `${before}\n${MARK}${heading}\n`;
  return line
    .replace(LABELLED, (all, before: string, heading: string) => (/^[A-Z]/.test(heading) ? own(before, heading) : all))
    .split("\n")
    .flatMap((part) =>
      part.startsWith(MARK)
        ? [part]
        : part
            .replace(RUN_IN, (all: string, before: string, heading: string, at: number) => {
              const starts = !part.slice(0, at + before.length).trim() || /[.!?)]\s*$/.test(part.slice(0, at + before.length));
              const next = part.slice(at + all.length);
              // "…MBA preferred Perks" before a bullet: the next list's heading, unlike "Strong Communication Skills".
              const last = !next.trim() && /[a-z]\s*$/.test(part.slice(0, at + before.length)) && !/[A-Z]\S*\s*$/.test(part.slice(0, at + before.length));
              return /^[A-Z]/.test(heading) && (starts || last || /\s/.test(heading)) && /^\s*(?:$|[•●▪]|\d|[A-Z][a-z])/.test(next) ? own(before, heading) : all;
            })
            .split("\n"),
    );
}

/** Text that never asks for a skill, wherever it stands: equal-opportunity and security notices, addresses, greetings. */
const NOTICE =
  /equal[- ](?:employment[- ])?opportunit|discriminat|regardless of|without regard to|protected veteran|national origin|gender identity|sexual orientation|genetic information|reasonable accommodation|affirmative action|employment decisions|diversity of the communit|dedicated to equality|background check|security (?:policies and practices|violation|trainings?)|confidentiality and integrity of|(?:https?:\/\/|www\.)\S+|\S+@\S+\.\S+|\b(?:hello|hi|dear)\s+[A-Z]\w+\s*[!,]|\b(?:since|founded in|established in)\s+(?:1[89]|20)\d\d\b|\b\d+\+?\s+countries\b|\b(?:interested candidates|(?:share|send|submit) (?:your|their) (?:updated )?(?:cv|resume)|immediate joiners?|working days|contact (?:hr|us)\b|follow us|apply (?:now|today)|click (?:here|apply)|find out more|learn more about)\b/i;
/** Where the list of what the job needs is over and the company talks about itself again. */
const CLOSING =
  /^(?:we(?:['’]re| are)\s+(?:an?\s|proud|dedicated|committed)|join us|come (?:and )?join|create a better|this (?:role|position|job) is (?:based|located)|bring your|help us shape|if you (?:need|require)|benefits include|(?:the )?(?:salary|pay|compensation)\b|ready to\b|does (?:this|that) sound)/i;
/** "We are Northwind.", "At Northwind, we believe…". */
const COMPANY = /^(?:We(?:['’]re| are)\s+[A-Z]|At\s+[A-Z][\w&-]+(?:\s+[A-Z][\w&-]+)*,)/;
/** The import's own line of facts ("Pune, India · Hybrid · Full time · Mid senior level"): where and how, not what. */
const FACTS = /\b(?:full[- ]?time|part[- ]?time|contract|internship|temporary|on[- ]?site|hybrid|remote|entry level|associate|mid[- ]senior level|director|executive)\b/i;
const factsLine = (line: string) => line.length < 200 && line.split(" · ").length >= 2 && !/[.!?]$/.test(line.trim()) && line.split(" · ").some((x) => FACTS.test(x) && x.trim().split(/\s+/).length <= 3);

/** Words a requirement starts with, glued to the end of the one before ("platformsExperience with"). */
const STARTS = "Experience|Experienced|Strong|Knowledge|Ability|Excellent|Proficien\\w+|Familiarity|Understanding|Bachelor|Minimum|Preferred|Hands|Good|Solid|Demonstrated|Must|Responsib\\w+|Requirements?|Qualifications?";

/** The line breaks an import lost: before bullets, after a sentence stuck to the next one, inside glued words. */
const unglue = (line: string) =>
  line
    .replace(/\s*[•●▪]\s*/g, "\n• ")
    .replace(/([.;:])\s+\d{1,2}[.)]\s+(?=[A-Z])/g, "$1\n• ")
    .replace(/([a-z\d)]{2}|[A-Z]{2})([.!?;:])(?=[A-Z][A-Za-z]+[\s-]|\d+\s*(?:[-–]\s*\d+\s*)?\+?\s*(?:years?|yrs?)\b)(?!(?:NET|JS|IO)\b)/gi, (all, end: string, mark: string, at: number, whole: string) => (/[A-Z\d]/.test(whole[at + all.length] ?? "") ? `${end}${mark}\n` : all))
    .replace(/\b(and|or|the|with)(?=[A-Z][a-z]{2,}\b)/g, "$1 ")
    .replace(new RegExp(`([a-z)])(?=(?:${STARTS})\\b)`, "g"), "$1\n");

const SENTENCES = /(?:[^.!?]|[.!?](?!\s|$)|(?<=\b(?:e\.g|i\.e|etc|vs))\.)+(?:[.!?]+|$)/g;

/** "platforms e.g. Splunk or Grafana", "platforms (e.g. Splunk)" → "platforms (Splunk or Grafana)": the examples are what
 *  the post asks for (see CATEGORY_EXAMPLE in keywords.ts). */
const examples = (s: string) => s.replace(/\(\s*(?:e\.g\.?|for example|such as),?\s+/gi, "(").replace(/\s+e\.g\.?,?\s+([^().;]+?)(?=[.;]|$)/gi, " ($1)");

export interface TidyPost {
  text: string;
  /** Long or run together: only what its requirements ask for is a keyword, not every phrase it uses. */
  strict: boolean;
}

export function tidyPost(post: string): TidyPost {
  const lines = post.split("\n").filter((l) => !factsLine(l));
  const strict = post.length > LONG_POST || lines.some(runTogether);
  if (!strict) return { text: lines.join("\n"), strict };
  const out: string[] = [];
  let kind: Kind = "TEXT";
  const broken = lines.flatMap((l) => {
    if (l.length > LONG_LINE) return unglue(l).split("\n").flatMap(splitHeadings);
    const label = l.match(LABELLED_LINE);
    return label ? [MARK + label[2], l.slice(label[0].length).replace(/^\s*\**/, "")] : [l];
  });
  const bulleted = lines.some((l) => /^\s*[-*•●▪◦–]\s/.test(l));
  // A short line on its own among bullet lists is a heading, even one this file doesn't know ("Life at Fernleaf"): the
  // list under it is not the one before it.
  const unknownHeading = (l: string) => bulleted && !/^[-*•●▪◦–]\s/.test(l) && /^[A-Z]/.test(l) && l.length <= 60 && l.split(/\s+/).length <= 7 && !/[.!?;,]$/.test(l);
  for (const raw of broken) {
    const line = raw.trim();
    if (!line) continue;
    const heading = line.startsWith(MARK) ? kindOf(line.slice(1)) : headingOf(line);
    if (heading) {
      if (heading !== kind) out.push("", NAME[heading]);
      kind = heading;
      continue;
    }
    if (unknownHeading(line)) {
      out.push("", line);
      kind = "TEXT";
      continue;
    }
    const bullet = /^[-*•●▪◦–]\s/.test(line);
    for (const s of line.replace(/^[-*•●▪◦–]\s+/, "").match(SENTENCES) ?? [line]) {
      const text = examples(s.trim());
      if (!text || text === ":" || NOTICE.test(text)) continue;
      if (!bullet && kind !== "SKIP" && kind !== "TEXT" && (CLOSING.test(text) || COMPANY.test(text))) {
        kind = "SKIP";
        out.push("", NAME.SKIP);
      }
      if (kind !== "SKIP") out.push(kind === "TEXT" ? text : `- ${text.replace(/^:\s*/, "")}`);
    }
  }
  return { text: out.join("\n").trim(), strict };
}
