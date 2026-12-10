# Ezyourlife

Vite + React + Tailwind + shadcn, Supabase backend, synced with Lovable. Live at https://ezyourlife.com.

- **The 2,000-app launch plan, the progress table and how changes go live are in `docs/launch-plan.md`. Read it before any launch work.**
- Never message the Lovable agent or use anything that spends Lovable credits. Changes go through this repo.
- A push to `main` does not go live by itself. See "How changes go live" in the plan.
- Admin runbook (developer branches and preview sites, making a change, releasing with the database and Vercel): `docs/admin-runbook.md`.
- Branches: branch from `staging`, open the PR into `staging`, never push to another work's branch. All of it reaches `main` in one PR. Exception: when Vijay explicitly asks for a change to go to `main`, it may be merged or pushed to `main` directly (merge staging back afterwards so the train stays in sync). Read `docs/branching.md`.
- Adding apps: one file per vertical in `src/data/catalog/`, `src/apps/defs/`, `supabase/functions/_shared/appSpecs/` and `src/apps/prices/`, plus one line in each folder's `groups.ts` (`index.ts` for the catalogue). New pages go in `src/featureRoutes.tsx`, not `src/App.tsx`. A new public page also gets one entry in `src/lib/seo/pages.ts` (`docs/seo.md`). Then `npm run check:apps` and `npm run gen:catalog -- <vertical>`. To show an app in extra places (home shelves, the moving strip, /creators, /list-your-app), give its catalogue row `placements: [...]` from `src/data/placements.ts`; it then appears there by itself.
- Install with `npm install --no-package-lock` (the lock file is stale; Lovable builds with bun).
- Look and wording: `docs/design.md` and `docs/instant-products.md`.
- iOS app (a shell around the live site; code that must differ in the app uses `src/lib/nativeApp.ts`): `docs/ios-app.md`.
- Apps from outside developers (`/developer`, ids `dev-*`, sandboxed): `docs/developer-apps.md`.
- Stop and ask before touching payment, wallet or credit-charging code, the price or name of a live app, or deleting data.
