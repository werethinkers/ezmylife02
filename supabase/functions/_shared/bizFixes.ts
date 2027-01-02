// Checks and small repairs for the ai-app business documents (batch 7, Dec 31 2026).
import { nameProblems } from "./nameCheck.ts";
import { rupeeAmounts } from "./outputGuard.ts";
import { PAYROLL_APP } from "./payroll.ts";
import { payrollProblems } from "./payrollReport.ts";
import { rupees } from "./planMoney.ts";
import { DAY_MONTH, dayMonth } from "./textTables.ts";

type Inputs = Record<string, unknown> | undefined;

// ---- Loyalty Program (tool-17) ----------------------------------------------------------------------------------
// The tier table gave VIP 1.0x and the text 1.2x, and the SMS said "every bill of ₹400+", a rule set nowhere else.

const plain = (s: string) => s.replace(/\*\*|__/g, "").replace(/\([^)]*\)/g, "").trim();
const MULTIPLIER = /(?<![\d,.])(\d(?:\.\d+)?)\s?[x×](?![\s]*\d|[a-z])/gi;

/** Extra points make a reward cost more, not less: reward cost = cost × multiplier ÷ spend. The cost was divided by the
 *  multiplier, so the top tier looked cheapest (B7 follow-up, Jan 1 2027). */
function rewardCostProblems(md: string): string[] {
  const rows = md.split("\n").filter((l) => /^\s*\|.*\|\s*$/.test(l)).map((l) => l.trim().split("|").slice(1, -1).map(plain));
  const seen: { reward: string; times: number; pct: number }[] = [];
  let head: string[] = [];
  for (const r of rows) {
    if (r.some((c) => /reward cost|% of sales|cost %|cost as/i.test(c)) && !r.some((c) => /\d\s*%/.test(c))) { head = r; continue; }
    if (!head.length || r.length !== head.length) { if (!r.every((c) => /^:?-{2,}:?$/.test(c))) head = []; continue; }
    const pctAt = head.findIndex((h) => /reward cost|% of sales|cost %|cost as/i.test(h));
    const pcts = [...r[pctAt].matchAll(/(\d+(?:\.\d+)?)\s*%/g)];
    const times = r.join(" | ").match(/(?<![\d,.])(\d(?:\.\d+)?)\s?[x×](?!\d)/i);
    const rewardAt = head.findIndex((h) => /^reward(?! cost)|item/i.test(h));
    if (pcts.length && times) seen.push({ reward: rewardAt >= 0 ? r[rewardAt].toLowerCase() : "", times: +times[1], pct: +pcts[pcts.length - 1][1] });
  }
  for (const a of seen)
    for (const b of seen)
      if (a.reward === b.reward && b.times > a.times && b.pct < a.pct) return [`the reward cost of the ${b.times}x tier (${b.pct}%) is shown below the ${a.times}x tier (${a.pct}%): extra points make a reward cost more. Work it out as cost to you × multiplier ÷ spend, so the ${b.times}x tier is ${+((a.pct / a.times) * b.times).toFixed(2)}%, and correct what the text says about it`];
  return [];
}

/** The messages went out "starting 8 January" for a public launch on 15 January. */
function launchDateProblems(md: string): string[] {
  const at = md.search(/^#{1,6}[^\n]*(?:messages?|whatsapp|sms)\b/im);
  if (at < 0) return [];
  const day = new RegExp(DAY_MONTH, "gi");
  const launch = new Set(
    md.slice(0, at).split("\n").filter((l) => /(?:public|full|official|customer|grand)\s+launch|launch (?:day|date)|goes live|go live/i.test(l) && !/soft|staff|train|pilot|test/i.test(l)).flatMap((l) => (l.match(day) ?? []).map(dayMonth)),
  );
  if (!launch.size) return [];
  for (const m of md.slice(at).matchAll(new RegExp(`\\b(?:start(?:s|ing)?|from|launch(?:es|ing)?|begin(?:s|ning)?|live)\\s+(?:on\\s+|from\\s+)?(${DAY_MONTH})`, "gi")))
    if (!launch.has(dayMonth(m[1]))) return [`a launch message says "${m[0]}" but the public launch is on ${[...launch].join(" / ")}: use the public launch date in every message to customers`];
  return [];
}

export function loyaltyProblems(md: string, inputs: Inputs): string[] {
  const problems: string[] = [];
  const lines = md.split("\n");
  const isRow = (l: string) => /^\s*\|.*\|\s*$/.test(l);
  const cellsOf = (l: string) => l.trim().split("|").slice(1, -1).map(plain);
  const tiers = new Set<string>();
  lines.forEach((l, i) => {
    if (!isRow(l) || (i > 0 && isRow(lines[i - 1])) || !/^(?:tier|level)s?\b/i.test(cellsOf(l)[0] ?? "")) return;
    for (let r = i + 1; r < lines.length && isRow(lines[r]); r++) {
      const name = cellsOf(lines[r])[0] ?? "";
      if (/[\p{L}]{3}/u.test(name) && name.length <= 30) tiers.add(name);
    }
  });
  if (tiers.size) {
    const names = [...tiers].sort((a, b) => b.length - a.length);
    const split = new RegExp(`(${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "i");
    const seen = new Map<string, Set<number>>();
    for (const l of lines) {
      const parts = l.split(split);
      for (let i = 1; i < parts.length; i += 2)
        for (const m of (parts[i + 1] ?? "").matchAll(MULTIPLIER)) {
          const k = parts[i].toLowerCase();
          seen.set(k, (seen.get(k) ?? new Set()).add(+m[1]));
        }
    }
    for (const [name, v] of seen) if (v.size > 1) problems.push(`the ${name} tier has ${[...v].map((n) => `${n}x`).join(" and ")} points in different places: use one multiplier for it in the tier table, the reward-cost table, the text and every message`);
  }

  problems.push(...rewardCostProblems(md), ...launchDateProblems(md));

  // A minimum bill in a message that the programme's own rules never set.
  const start = md.search(/^#{1,6}[^\n]*(?:messages?|whatsapp|sms)\b/im);
  if (start > 0) {
    const average = rupees(inputs?.["Average bill (₹)"]);
    const rules = rupeeAmounts(md.slice(0, start)).map((a) => a.value);
    for (const m of md.slice(start).matchAll(/\b(?:bills?|purchases?|orders?|visits?)\s+(?:of|over|above|worth)\s+((?:₹|Rs\.?)\s?[\d,]*\d)\s*(\+|or more|and above|& above)?/gi)) {
      const v = rupees(m[1]);
      if (v !== null && (v === average || !rules.includes(v))) {
        problems.push(`a launch message says "${m[0].trim()}", a minimum bill the programme rules don't set: state the earning rule exactly as in the rules (points per ₹ spent)`);
        break;
      }
    }
  }
  return problems;
}

// ---- Lead Magnet (tool-18) --------------------------------------------------------------------------------------
// The follow-ups were signed "Neha", guessed from the business name. The form asks for no person's name.

const PERSON = "([A-Z][a-z]+(?: [A-Z][a-z]+)?)";
const NOT_A_NAME = /^(?:Team|The|Your|Our|Customer|Support|Founder|Owner|Manager|Best|Warm|Kind|Regards|Thanks|Stay|See|Happy|Click|Get|Download|Reply|Visit)\b/;

/** "Regards,\nNeha", "Thanks, Neha". */
const CLOSING = new RegExp(`(\\b(?:[Rr]egards|[Ss]incerely|[Ww]armly|[Cc]heers|[Bb]est [Ww]ishes|[Bb]est|[Tt]hanks|[Tt]hank you|[Dd]hanyavaa?d),?[*_]*(?: |[ \\t]*\\\\?\\n[ \\t>]*(?:\\n[ \\t>]*)?)[*_]*)${PERSON}(?=[*_ \\t\\\\]*(?:$|\\n|,|\\|| from\\b))`, "g");

export function signWithBlank(md: string, inputs: Inputs): string {
  const business = String(inputs?.["Business"] ?? "").trim().toLowerCase();
  const swap = (all: string, before: string, name: string, offset: number, whole: string) => {
    const at = offset + before.length;
    const line = whole.slice(at).split("\n")[0].toLowerCase();
    // The business's own name is the right signature.
    if (NOT_A_NAME.test(name) || (business && line.startsWith(business))) return all;
    return `${before}[your name]`;
  };
  return md
    .replace(CLOSING, swap)
    .replace(new RegExp(`(^[ \\t>*_]*[—–][ \\t]*)${PERSON}(?=[*_ \\t]*(?:$|,|\\|))`, "gm"), swap)
    .replace(new RegExp(`(\\b(?:I['’]m|I am|My name is) )${PERSON}(?=(?: from\\b| at\\b| here\\b|, (?:from|founder|owner)))`, "g"), swap)
    .replace(new RegExp(`(\\b[Tt]his is )${PERSON}(?= (?:from|here|at)\\b)`, "g"), swap);
}

// ---- Customer Follow-up (tool-14) -------------------------------------------------------------------------------

/** "if you need any [reason]": the blank for a reason to act now dropped where "help" belongs. */
export const fixReasonBlank = (md: string): string =>
  md.replace(/\bfor any (?:other )?\[reason\]/gi, "for any reason").replace(/\bany (?:more |other |further )?\[reason\]/gi, "any help");

/** "Thankapan for downloading": a word the model garbled where "Thank you" belongs (Jan 1 2027; nothing in the app
 *  replaces text there). "Thanks for", "Thankful for" and "Thank Neha for" are left alone. */
export const fixThankYou = (md: string): string => md.replace(/\b([Tt])hank(?!s\b|ful|less|ed\b|ing\b|sgiving)[\p{Ll}\p{M}]{2,}(?=\s+for\b)/gu, "$1hank you");

/** Problems worth one rewrite. */
export function docProblems(toolId: string, text: string, inputs: Inputs, context = ""): string[] {
  if (toolId === PAYROLL_APP) return payrollProblems(text, context);
  // Campaign Manager is printed or sent under the business name, so its spelling is checked.
  if (toolId === "tool-16") {
    const name = inputs?.["Business name"];
    return nameProblems(text, name).map((p) => `${p}. Write the business name as "${String(name).trim()}" everywhere`);
  }
  if (toolId === "tool-17") return loyaltyProblems(text, inputs);
  return [];
}

/** Repairs that need no rewrite. */
export function fixDoc(toolId: string, text: string, inputs: Inputs): string {
  if (toolId === "tool-18") return signWithBlank(fixThankYou(text), inputs);
  if (toolId === "tool-14") return fixReasonBlank(text);
  return text;
}
