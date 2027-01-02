// Figures worked out in code for the plan and analyse apps whose maths the model got wrong (dev-site bug report,
// batch 5, Dec 29 2026). Each calculator returns fixed facts for the prompt, or "" when the form can't be read.
import { DEBT_APP, debtFacts } from "./debtPlan.ts";
import { FESTIVE_APP, festivalFacts } from "./festivalDates.ts";
import { FRANCHISE_APP, franchiseFacts } from "./franchiseFacts.ts";
import { FREELANCER_APP, freelancerFacts } from "./freelancerFacts.ts";
import { FUND_COST_APP, fundCostFacts } from "./fundCost.ts";
import { GST_RECON_APP, gstReconFacts } from "./gstRecon.ts";
import { HEALTH_CHECK_APP, healthFacts } from "./healthScore.ts";
import { HOME_BUYING_APP, homeFacts } from "./homeBuying.ts";
import { LABOUR_AUDIT_APP, labourFacts } from "./labourGaps.ts";
import { LIFE_PLAN_APP, lifeFacts } from "./lifePlan.ts";
import { PORTFOLIO_APP, portfolioFacts } from "./portfolioFacts.ts";
import { PRODUCT_IDEA_APP, productFacts } from "./productIdea.ts";
import { RETIREMENT_APP, retirementFacts } from "./retirementFacts.ts";
import { RETURNS_APP, returnFacts } from "./returnFacts.ts";
import { SPEAKING_APP, speechFacts } from "./speechFacts.ts";

type Inputs = Record<string, unknown> | undefined;

const CALCULATORS: Record<string, (inputs: Inputs, context: string, today: Date) => string> = {
  [DEBT_APP]: (i, _c, d) => debtFacts(i, d),
  [FESTIVE_APP]: (i, _c, d) => festivalFacts(i, d),
  [FRANCHISE_APP]: (i) => franchiseFacts(i),
  [FREELANCER_APP]: (i) => freelancerFacts(i),
  [FUND_COST_APP]: (i, c) => fundCostFacts(i, c),
  [GST_RECON_APP]: (_i, c) => gstReconFacts(c),
  [HEALTH_CHECK_APP]: (i) => healthFacts(i),
  [HOME_BUYING_APP]: (i) => homeFacts(i),
  [LABOUR_AUDIT_APP]: (i) => labourFacts(i),
  [LIFE_PLAN_APP]: (i, _c, d) => lifeFacts(i, d),
  [PORTFOLIO_APP]: (_i, c) => portfolioFacts(c),
  [PRODUCT_IDEA_APP]: (i) => productFacts(i),
  [RETIREMENT_APP]: (i) => retirementFacts(i),
  [RETURNS_APP]: (i, c) => returnFacts(i, c),
  [SPEAKING_APP]: (i, c) => speechFacts(i, c),
};

export const hasPlanFacts = (toolId: string) => toolId in CALCULATORS;

/** The fixed figures for this app's prompt; "" for other apps or when nothing could be worked out. */
export function planFacts(toolId: string, inputs: Inputs, context = "", today = new Date()): string {
  const calc = CALCULATORS[toolId];
  if (!calc) return "";
  try {
    return calc(inputs, context, today);
  } catch (e) {
    // A form the calculator can't read is left to the model, as before, rather than failing the run.
    console.error(`[planFacts] ${toolId}:`, e);
    return "";
  }
}
