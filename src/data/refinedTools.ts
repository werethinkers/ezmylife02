import { STUDIO_IDS } from "@/data/studios";

// Bespoke tools that get the refined chrome without being a Studio or a document-generator —
// each one special-cased because it isn't picked up by STUDIO_IDS or by `engine === "doc"`.
// "emi-calculator" is its own "custom" engine app; "tool-1" is still a plain native tool (free,
// no credit gate) with its own refined screen — see src/components/tools/InvoiceGeneratorRefined.tsx.
export const REFINED_CUSTOM_IDS = new Set(["emi-calculator", "tool-1"]);

/**
 * Tool pages drawn in the refined (black) chrome: Studios, document generators and the two above.
 * The tool page (src/pages/ToolViewer.tsx) and the page builder (scripts/prerender-apps.mjs, for the
 * first-paint colour) both use this, so they always agree.
 */
export const hasRefinedChrome = (toolId: string, engine?: string) =>
  STUDIO_IDS.has(toolId) || REFINED_CUSTOM_IDS.has(toolId) || engine === "doc";
