# AGENTS.md

- Backend functions get AI only through `supabase/functions/_shared/ai.ts` (`aiFetch`, `AI`, `getAiKey`) or `_shared/llm.ts` (`chat`, `image`); never read `GEMINI_API_KEY_*` or call a model URL directly. Why: one place handles the project's own Gemini keys (the Lovable AI gateway is no longer used, Dec 2026), so new apps added via GitHub work without key setup. `npm run check:apps` enforces it.
