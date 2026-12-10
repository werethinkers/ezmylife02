import type { CatalogTool } from "@/hooks/useToolsCatalog";
import { categoriesOf } from "@/data/goals";

/*
 * Matches a problem typed in plain words (English or Hinglish) to the apps in the live catalogue.
 * Runs in the browser on every key press, with no AI call and no cost, so the home page can show
 * the answer while you type. Words people use are widened to the words app names use.
 */

const WIDEN: Record<string, string[]> = {
  bill: ["invoice", "bill", "gst"],
  bills: ["invoice", "bill", "gst"],
  invoice: ["invoice", "bill"],
  gst: ["gst", "invoice", "tax"],
  tax: ["tax", "gst", "itr"],
  hisab: ["ledger", "accounts", "expense", "khata"],
  hisaab: ["ledger", "accounts", "expense", "khata"],
  khata: ["ledger", "khata", "udhaar", "accounts"],
  udhaar: ["udhaar", "dues", "ledger", "reminder"],
  udhar: ["udhaar", "dues", "ledger", "reminder"],
  paisa: ["payment", "money", "expense"],
  salary: ["salary", "payslip", "payroll", "staff"],
  staff: ["staff", "attendance", "salary"],
  naukri: ["resume", "job", "interview"],
  job: ["resume", "job", "cover letter", "interview"],
  resume: ["resume", "cv", "biodata"],
  cv: ["resume", "cv"],
  biodata: ["biodata", "marriage", "resume"],
  photo: ["photo", "picture", "image"],
  passport: ["passport", "photo", "id photo"],
  background: ["background", "remove"],
  logo: ["logo", "brand"],
  post: ["post", "caption", "social", "instagram"],
  instagram: ["instagram", "caption", "post", "reel"],
  caption: ["caption", "post", "instagram"],
  whatsapp: ["whatsapp", "message", "reminder"],
  customer: ["customer", "lead", "review", "message"],
  customers: ["customer", "lead", "review", "message"],
  grahak: ["customer", "lead", "message"],
  dukaan: ["shop", "store", "website", "catalogue"],
  dukan: ["shop", "store", "website", "catalogue"],
  shop: ["shop", "store", "catalogue", "website"],
  website: ["website", "site", "page"],
  menu: ["menu", "restaurant", "qr"],
  card: ["card", "visiting", "invite"],
  shaadi: ["wedding", "invite", "marriage", "biodata"],
  wedding: ["wedding", "invite"],
  invite: ["invite", "invitation", "card"],
  rent: ["rent", "agreement", "lease"],
  agreement: ["agreement", "contract"],
  contract: ["contract", "agreement"],
  notice: ["notice", "legal"],
  legal: ["legal", "notice", "contract"],
  loan: ["loan", "emi"],
  emi: ["emi", "loan"],
  plan: ["plan", "business plan", "planner"],
  startup: ["startup", "business plan", "pitch"],
  study: ["study", "notes", "exam", "quiz"],
  padhai: ["study", "notes", "exam"],
  exam: ["exam", "quiz", "study"],
  pdf: ["pdf", "document"],
  translate: ["translate", "hindi", "english"],
  hindi: ["hindi", "translate"],
  quotation: ["quotation", "quote", "estimate"],
  quote: ["quotation", "quote", "estimate"],
  stock: ["stock", "inventory"],
  inventory: ["inventory", "stock"],
  review: ["review", "reply", "google"],
  google: ["google", "business", "review"],
  offer: ["offer letter", "offer"],
};

const STOP = new Set(["a", "an", "the", "for", "my", "me", "i", "to", "of", "and", "in", "on", "is", "it", "need", "want", "make", "banana", "chahiye", "hai", "ka", "ki", "ke", "ko", "mera", "meri", "mere", "se", "aur", "with", "how", "do", "can", "you", "please"]);

export function problemWords(text: string): string[] {
  const raw = text.toLowerCase().replace(/[^\p{L}\p{M}\p{N} ]/gu, " ").split(/\s+/).filter((w) => w.length > 1 && !STOP.has(w));
  const out = new Set<string>();
  raw.forEach((w) => {
    out.add(w);
    (WIDEN[w] ?? []).forEach((x) => out.add(x));
    if (w.endsWith("s") && w.length > 3) out.add(w.slice(0, -1));
  });
  return [...out];
}

/** The best apps for a problem, best first. Name hits count most, then categories, then the description. */
export function matchProblem(text: string, tools: CatalogTool[], limit = 3): CatalogTool[] {
  const words = problemWords(text);
  if (!words.length) return [];
  return tools
    .map((t, i) => {
      const name = t.name.toLowerCase();
      const cats = categoriesOf(t).join(" ").toLowerCase();
      const desc = `${t.description ?? ""} ${(t.tool_types ?? []).join(" ")}`.toLowerCase();
      let score = 0;
      words.forEach((w) => {
        if (name.includes(w)) score += 6;
        if (cats.includes(w)) score += 2;
        if (desc.includes(w)) score += 1;
      });
      return { t, i, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, limit)
    .map((x) => x.t);
}

/** Problems the hero routes by itself while nobody is typing. */
export const EXAMPLE_PROBLEMS = [
  "GST bill for my bakery",
  "passport photo for a visa",
  "salary slips for 4 staff",
  "Instagram post for Diwali sale",
  "rent agreement for my shop",
  "resume for my first job",
];
