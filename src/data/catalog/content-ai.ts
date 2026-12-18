import type { ToolEntry } from "../toolsDatabase";

// New apps in src/apps/defs/content-ai.tsx that need a catalogue row of their own
// (cognimap and advance-ai-bot predate the launch and already have one in ../toolsDatabase.ts).
export const contentAiTools: ToolEntry[] = [
  { id: "rephrase", name: "Rephrase", description: "Rewrite a message as a tweet, more confident, more casual, or just cleaner writing. Powers the EZYOURLIFE keyboard's Rephrase tab.", category: "Popular", toolType: ["AI & Automation", "Content Tools"], source: "featured", isLive: true },
];
