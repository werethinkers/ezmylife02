// Virasat: the tidied answer is only the person's own words (dev-site re-test, Dec 27 2026). Runs the real
// virasat-ai handler with the model's reply scripted, plus the clean-up helper on its own.
import { served } from "./denoShim";
import "../../supabase/functions/virasat-ai/index.ts";
import { cleanRefined } from "../../supabase/functions/_shared/refineCleanup.ts";
import { genderedSelfForms, voiceProblem } from "../../supabase/functions/_shared/virasatVoice.ts";

let failed = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  if (got !== want) {
    failed++;
    console.error(`FAIL ${name}\n  got:  ${JSON.stringify(got)}\n  want: ${JSON.stringify(want)}`);
  } else console.log(`ok   ${name}`);
};

const RAW = "Mera bachpan Nashik ke paas ek gaon mein beeta. Hum nadi ke kinare aam ke pedon par chadhte the, aur raat ko dadi kahaniyan sunati thi.";
const LIVE = "Here is the refined narrative, keeping the warmth and nostalgia of a father's voice:";
eq("live preface, same line", cleanRefined(`${LIVE} ${RAW}`, RAW), RAW);
eq("live preface, own line, quoted", cleanRefined(`${LIVE}\n\n"${RAW}"`, RAW), RAW);
eq("bold preface", cleanRefined(`**Refined version:**\n${RAW}`, RAW), RAW);
eq("Sure! preface", cleanRefined(`Sure! Here's the cleaned-up text:\n${RAW}`, RAW), RAW);
eq("Hinglish preface", cleanRefined(`Yeh raha refined text: ${RAW}`, RAW), RAW);
eq("clean answer untouched", cleanRefined(RAW, RAW), RAW);
eq("their own opening kept", cleanRefined("Here is where I grew up: a village near Nashik.", "here is where i grew up a village near nashik"), "Here is where I grew up: a village near Nashik.");
eq("their own words about a text kept", cleanRefined("This is the answer my father gave: work hard.", "umm this is the answer my father gave work hard"), "This is the answer my father gave: work hard.");
eq("speech inside the answer kept", cleanRefined('"Padh lo", dadi kehti thi, "phir khelo"', "padh lo dadi kehti thi phir khelo"), '"Padh lo", dadi kehti thi, "phir khelo"');
eq("only a preface falls back to what was said", cleanRefined("Here is the refined text:", RAW), RAW);

// The real handler, with the sign-in, database and Gemini answered here.
const prompts: string[] = [];
let reply = "";
/** Replies taken in turn before falling back to `reply`. */
const queue: string[] = [];
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  if (url.endsWith("/auth/v1/user")) return ok({ id: "user-1" });
  if (url.includes("/rpc/start_tool_run")) return ok({ ok: true, run_id: "run-1", credits_required: 10 });
  if (url.includes("/rpc/complete_tool_run")) return ok({ ok: true, charged: 10 });
  if (url.includes("generativelanguage.googleapis.com")) {
    prompts.push(String(init?.body));
    const r = queue.length ? queue.shift()! : reply;
    return ok({ candidates: [{ content: { parts: r ? [{ text: r }] : [] } }] });
  }
  return ok([]);
}) as typeof fetch;
const call = async (body: Record<string, unknown>) => {
  const res = await served.handler!(new Request("https://fn.test/virasat-ai", { method: "POST", headers: { Authorization: "Bearer t", "Content-Type": "application/json" }, body: JSON.stringify({ request_id: "r1", ...body }) }));
  return (await res.json()) as { text?: string };
};

async function main() {
  reply = `${LIVE} ${RAW}`;
  eq("handler strips the preface", (await call({ action: "refine", text: RAW })).text, RAW);
  reply = "";
  const q = (await call({ action: "nextQuestion", history: [{ role: "user", text: RAW }] })).text ?? "";
  eq("fallback question names no relation", q.length > 10 && !/papa|father|mummy/i.test(q), true);
  eq("interview prompt is not written for fathers", !/fathers|son\/daughter/i.test(prompts.at(-1) ?? "fathers"), true);
  reply = "# Virasat";
  eq("book comes back", (await call({ action: "book", history: [{ role: "user", text: RAW }] })).text, "# Virasat");
  eq("book prompt asks for a gender-neutral voice", (prompts.at(-1) ?? "").includes("GENDER-NEUTRAL VOICE"), true);

  // Batch 4 follow-up (Dec 29 2026): no name and no gender given, and the book came back in a feminine voice.
  const FEM = "# Virasat\n\nMain aaj bhi woh din yaad karti hoon. Yeh sab tumhare naam kar rahi hoon.";
  const NEUTRAL = "# Virasat\n\nMujhe aaj bhi woh din yaad aata hai. Yeh sab tumhare naam hai.";
  eq("feminine and masculine self-forms found", genderedSelfForms(`${FEM} Main school jaata tha.`).join("|"), "karti hoon|rahi hoon|Main school jaata tha");
  eq("neutral forms and others' verbs pass", genderedSelfForms(`${NEUTRAL} Dadi kahaniyan sunati thi. Mera mann karta hai.`).length, 0);
  eq("a voice the answers show is kept", voiceProblem(FEM, "Main roz mandir jaati thi"), "");
  const before = prompts.length;
  queue.push(FEM, NEUTRAL);
  eq("a gendered book with neutral answers is redone once", (await call({ action: "book", history: [{ role: "user", text: RAW }] })).text, NEUTRAL);
  eq("the redo names the forms", prompts.length - before === 2 && (prompts.at(-1) ?? "").includes("gendered first-person forms"), true);
  eq("Dil se may not add scenes", (prompts.at(-1) ?? "").includes("never add an event, scene"), true);
  if (failed) {
    console.error(`\n${failed} failed`);
    process.exit(1);
  }
  console.log("\nall virasat-refine checks passed");
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
