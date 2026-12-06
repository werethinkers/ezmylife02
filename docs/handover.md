# Handover: the Sumit release, and how to ship new work

Written 7 Dec 2026 so that any developer, or another Claude, can pick up this work without asking
again. Part 1 is the state of the release that just went live. Part 2 is the standard procedure
for every future change. Part 3 is the rules that always apply.

Quick facts:

| What | Where |
|---|---|
| Code | GitHub `werethinkers/ezmylife02` |
| Website | https://ezyourlife.com, hosted on **Vercel**. A push to `main` deploys it automatically. |
| Backend | **Supabase** project `cmwnjexfpcfpoeyemxhb` (name "ezmylife02", region ap-southeast-2). The old project `vrsadzjyugbusfazdgyi` is dead. |
| Lovable | **Not used any more.** There is no "Publish in Lovable" step. Older docs that mention it are out of date. |
| Database work | Through the **Supabase connector** in Claude (execute_sql, apply_migration, list/get edge functions, query_logs), or by Abhi in the Supabase dashboard SQL editor. |
| Who says "go" | Abhi, the owner. Nothing goes into `main` without his explicit word. |

---

## Part 1: The Sumit release (main at `bd8f2a6`, then `49dc20d`)

### 1.1 Where things stand

- Sumit (commits as `Sumit-dev1`) works on the branch `sumit-developer`, which started from `staging`.
  His branch deploys to https://development.ezyourlife.com for preview.
- On 6 Dec 2026 his branch was merged with `main` and pushed to `main` and `staging` as commit
  **`bd8f2a6`** ("Merge Sumit's sumit-developer branch into main, with database fixes").
- A follow-up commit **`49dc20d`** changed how the Mail Brain schedule signs in (see 1.5).
- Right now `main` and `staging` point at the same commit (`49dc20d`).
- Size: 236 files changed, about 13,200 lines added and 3,900 removed.

### 1.2 What Sumit changed

- **New site design.** New `src/components/modern/` set (header, footer, cards, hero spotlight,
  design feed, theme, metrics strip, share button), new mobile dock and support button, new fonts
  (Inter and Space Grotesk in `public/fonts/`), new logo and favicon, and business-type pictures in
  `public/business-types/`. Home, Explore, Studios, Tools, About, Auth, Credits, PromoPage and the
  Quick Look panel were redesigned.
- **Invoice generator** (`src/components/tools/InvoiceGeneratorRefined.tsx`) and **EMI calculator**
  (`src/apps/custom/EmiCalculator.tsx`) redesigned.
- **Brand Identity Studio** outputs: logo concepts, brand board, mockups, palette, typography,
  asset pack, bilingual output, and editing or regenerating one section at a time
  (`src/apps/output/`).
- **Google Business Kit setup** rebuilt (`src/apps/google-business/`), with a new function
  `fetch-gbp-details` that reads a Google Business profile.
- **Mail Brain auto-replies** (Mail Desk). A schedule drafts replies every 5 minutes; a person
  approves each one before anything is sent. New functions `run-mail-brain-tasks` and
  `send-mail-brain-reply`. Read the comment at the top of `run-mail-brain-tasks/index.ts` and
  `docs/mail-desk.md`.
- **AI face generator** moved onto the shared image engine (`ai-app`), priced like the image
  creator: 31 credits, counted as an image.
- **Paid runs can no longer be charged twice.** The browser sends a `request_id` with each paid
  run, and the database refuses a second run with the same id for the same person
  (`supabase/functions/_shared/billing.ts`, migration `20261126120000_tool_run_idempotency.sql`).
- Flagship-app engines (DocApp, PlanApp, StudioApp), the app shell (Fields, OutputPanel, NextApps,
  WorkspaceCard) and the MCP server code were updated. `_shared/llm.ts` `image()` gained an
  `aspectRatio` argument.

### 1.3 How the merge was done

- Where `main` and Sumit's branch disagreed, Sumit's redesigned **Home**, **PromoPage** and
  **QuickLookPanel** were kept. They replaced `main`'s 20 Nov "Play-style" app page and the
  Browse-by-category section.
- In `_shared/llm.ts`, `image()` keeps both Sumit's `aspectRatio` and `main`'s `skipGateway`.
  `furniture-studio` was updated to the new argument order.
- Also fixed in the merge: a type error in `NextApps` (pinned suggestions had no `why`),
  `index.html` and the developer guide pointing at the dead Supabase project, and `supabase/.temp`
  (CLI cache) is no longer tracked.

### 1.4 Database changes

Four migration files came with the release. What happened to each on the live database:

| File | What it does | Live state |
|---|---|---|
| `20261125120000_mail_desk_auto_tasks.sql` | Tables for Mail Brain tasks and their logs | Sumit had already set Mail Brain up live. Check it (1.7). |
| `20261125120100_mail_desk_auto_tasks_cron.sql` | Schedules `run-mail-brain-tasks` every 5 minutes | Sumit had turned it on with a placeholder `<project-ref>` in the address, so it failed every 5 minutes. Address fixed on 6–7 Dec. |
| `20261126120000_tool_run_idempotency.sql` | `start_tool_run(_uid, _tool_id, _request_id)`, the double-charge fix | **Applied, with a change** (below). |
| `20261202133000_ai_face_generator_pricing.sql` | Sets `ai-face-generator` to 31 credits, ₹3.80, image | Check it (1.7). |

**The charging function.** Sumit's first version of the idempotency migration replaced
`start_tool_run` with an old body, which would have dropped promo credits, the 4-free-image limit
and the 1-credit minimum. The merged file keeps all three, adds the `request_id` check, and keeps
execute revoked from `PUBLIC` and `anon` (only the service role, through `billing.ts`, calls it).

On the live database the old two-argument function was **renamed, not deleted**, to
`start_tool_run_before_20261126` (no grants), and the new three-argument function was created.
The reason: Supabase asks for an approval for any `DROP`, and that approval card cannot be shown in
a Claude project thread, so the request just times out. **Do not re-run the repo file as it is**
(it still has `DROP FUNCTION IF EXISTS public.start_tool_run(uuid, text)`); the work is done.
The renamed old function can be dropped later from the Supabase dashboard once Abhi is happy.

### 1.5 Mail Brain schedule and the secret

- History: the cron migration expected Abhi to copy the **service role key** into Supabase Vault
  as `mail_brain_cron_service_role`. That was never done, so the schedule was turned away.
- Commit `49dc20d` removed the need for the key. Migration `20261207000000_mail_brain_cron_token.sql`
  makes a **random token inside the database** (Vault secret `mail_brain_cron_token`), points the
  cron job at it, and adds `mail_brain_cron_token_ok()` (service role only), which
  `run-mail-brain-tasks` uses to check the token. Its commit message says it is already applied
  to the live database. The service role key still works as a caller, but nobody needs to store it.
- **Never write the service role key into any file, commit, PR, chat message or SQL file.** If a
  step ever needs it, Abhi enters it himself in the Supabase dashboard. Claude must not handle it.
- If the token route is ever undone, the old manual step was:
  `select vault.create_secret('<service role key>', 'mail_brain_cron_service_role');`
  run by Abhi in the dashboard SQL editor. With the token route it is not needed.

### 1.6 Functions

- **Supabase edge functions deploy by themselves from `main`.** On 6 Dec a push at about 23:0x UTC
  was live at 23:07. After the release the live functions were the new code, with 51 calls and no
  errors at the time of checking.
- Because of that, **any SQL that new function code depends on must be applied before, or right
  after, the push to `main`.** This release showed why: the new `billing.ts` sends `_request_id`,
  which the old `start_tool_run` rejects, so paid runs could fail until the SQL was applied.
- Functions changed in this release: `ai-app`, `api`, `bulk-generate-promo-pages`,
  `bulk-generate-tool-art`, `content-generator`, `dev-app-run`, `flagship-app`,
  `furniture-studio`, `generate-promo-page`, `mail-desk`, `mcp`, `notebook-ai`,
  `personalized-tools`, `promptmaster-ai`, `regenerate-tool-demo`, `scan-business-card`,
  `smart-assistant`, `startup-analyser`, `tools-chat`, `virasat-ai`, and the shared code in
  `_shared/` (`ai.ts`, `billing.ts`, `llm.ts`, `mailDesk.ts`, `mcpServer.ts`, `appSpecs/`).
- New functions: `fetch-gbp-details`, `run-mail-brain-tasks`, `send-mail-brain-reply`. All three
  have `verify_jwt = false` in `supabase/config.toml`; they check the caller themselves.

### 1.7 Checks still outstanding

These have not been confirmed. The SQL below only reads; run it with the Supabase connector's
`execute_sql`, or Abhi can paste it into the dashboard SQL editor.

1. **Mail Brain schedule now succeeds.** Expect recent rows with status `succeeded`:
   ```sql
   select status, return_message, start_time from cron.job_run_details
   where jobid = (select jobid from cron.job where jobname = 'mail-brain-run-tasks')
   order by start_time desc limit 5;
   ```
   Also check the function's own logs (`query_logs`, service `edge-function`) for 200 answers from
   `run-mail-brain-tasks`, not 401.
2. **Token is in place** (shows the name only, never the value):
   ```sql
   select name, created_at from vault.secrets where name in ('mail_brain_cron_token', 'mail_brain_cron_service_role');
   ```
3. **Charging function is the new one:**
   ```sql
   select p.oid::regprocedure from pg_proc p where p.proname like 'start_tool_run%';
   ```
   Expect `start_tool_run(uuid,text,text)` and `start_tool_run_before_20261126(uuid,text)`.
4. **Face generator price:**
   ```sql
   select tool_id, credit_cost, cost_inr, is_image from tool_pricing where tool_id = 'ai-face-generator';
   ```
   Expect 31, 3.80, true. If missing, the migration file is safe to apply as it is.
5. **Mail Brain tables exist:** `mail_desk_auto_tasks` and `mail_desk_task_logs` (`list_tables`).
6. **Real use on the live site** (Abhi, on laptop and phone): one paid AI app run charges once,
   promo credits still apply, a free account still gets at most 4 free images, the new Home,
   Explore and Quick Look pages look right, the invoice generator and EMI calculator work,
   Google Business Kit setup finds a business, and a Mail Brain draft appears for review and sends
   only after approval.
7. Optional clean-up later, with Abhi's yes: drop `start_tool_run_before_20261126` from the
   dashboard.

---

## Part 2: Standard procedure for new work

Use this every time, for a developer or a Claude.

### 2.1 Which branch

- **Start from the newest `main`.** Today `staging` is the same as `main`, so either is the same
  code. If `staging` is ahead of `main` later, start from `staging` instead, so your work sits on
  everything already waiting to release.
- **Open the pull request into `staging`.** Never into `main`. The open `staging` → `main` release
  PR is the one path to `main`, and Abhi says when it merges.
- **Two ways to set up your branch:**
  - **A new branch per piece of work (default).** Name it after the work, for example
    `fix-invoice-total`. Nothing else is on it, so it is easy to review.
  - **Abhi's own branch, `abhijay`, when Abhi asks to work there.** It already exists and is out of
    date: last changed 25 Nov 2026, 37 commits behind `main`, with 16 of its own commits that are
    not on `main` (an AppShowcase card and row, a CategoryBrowser rewrite). Bring it up to date by
    **merging `main` into it**. Do not reset or force-push it, which would throw away those 16
    commits. If Abhi wants a clean start instead, ask him first whether those commits can go.
  - Never push to `sumit-developer` or any other person's or thread's branch.

### 2.2 Steps

```bash
# 1. Get the code (shallow is fine)
git clone --depth 1 https://github.com/werethinkers/ezmylife02
cd ezmylife02
git fetch --depth=50 origin main staging

# 2a. New branch from main (default)
git checkout -b <short-name> origin/main

# 2b. OR Abhi's branch, brought up to date with main
git fetch --depth=100 origin abhijay
git checkout -b abhijay origin/abhijay
git merge origin/main          # fix any conflicts, then commit the merge

# 3. Install (the lock file is stale; do not regenerate it)
npm install --no-package-lock

# 4. Make the change. Follow CLAUDE.md and docs/branching.md for where new apps,
#    pages and engines go. Database changes go in a NEW file in supabase/migrations/
#    with a fresh timestamp. Never edit an existing migration.

# 5. Build and test (the same as the PR checks, plus the extra checks)
npm run build
npm run check:apps
npm run check:seo           # checks every public page has its static HTML and SEO entry
npm run test:business       # when touching src/business/
npm run lint                # optional; fix what your change introduced

# 6. Commit and push
git add <files>
git commit -m "Short description of the change"
git push -u origin <short-name>       # or: git push origin abhijay
```

7. **Open the PR** on GitHub with **base `staging`**, as a draft while working and "Ready for
   review" when done. Describe what changed and why, and list any SQL or function changes and the
   order they must go live in. Assign `werethinkers`. The Checks workflow runs the build and
   `check:apps` on the PR.
8. The **Merge train** Action brings ready PRs into `staging` and names any that conflict. If yours
   is skipped, merge `staging` into your branch, fix the conflict there and push.
9. **Do not merge into `main`.** When Abhi says go, the release PR (`staging` → `main`) is merged
   with a merge commit, not a squash.

### 2.3 Going live

There is no Lovable step. When the release PR merges into `main`:

| Part | How it goes live |
|---|---|
| Website | Vercel deploys `main` by itself within a minute or two. |
| Edge functions | Deploy by themselves from `main` (checked 6 Dec 2026). Confirm with the connector's `list_edge_functions` or the logs. |
| Database SQL | **Not automatic.** Apply each new migration with the Supabase connector (`apply_migration` or `execute_sql`), with Abhi's go-ahead, **before or right after** the push to `main` if function code depends on it. |

Database rules:

- Avoid `DROP` in live SQL. Supabase's approval for destructive SQL cannot be shown in a Claude
  project thread and times out. Rename instead (as with `start_tool_run_before_20261126`), or ask
  Abhi to run that one statement in the dashboard.
- Never put a secret (service role key, API keys) in a file, commit, PR or message. Abhi enters
  secrets himself in the dashboard.
- Ask before touching payments, wallet or credit-charging code, the price or name of a live app,
  or deleting data.

### 2.4 Testing limits

The cloud environment Claude runs in may block ezyourlife.com and the Supabase host, so Claude may
not be able to load live pages. In that case Abhi tests on the live site, and Claude checks the
results in the database and function logs through the Supabase connector.

---

## Part 3: Rules that always apply

1. **Nothing goes into `main` except on Abhi's explicit word.** Abhi also decides when the release
   PR merges. (CLAUDE.md's "direct to main" exception names Vijay; in this project, treat only
   Abhi's explicit word as permission.) The one standing exception, from Abhi on 17 Nov 2026: iPhone
   app, Siri and keyboard changes may go straight to `main` because he tests them through
   TestFlight. Website work still goes through `staging`.
2. **Never push to another thread's or person's branch** (for example `sumit-developer`). Push only
   to your own branch, or to `abhijay` when Abhi asks.
3. **Internal labels never appear on the website.** Words like "complex", "flagship" and "hero"
   are for us only. They must not appear on app pages, badges, section names, URLs or SEO text.
   No script checks this today, so search your change before pushing, for example
   `git diff origin/main -- src public index.html | grep -iE '^\+.*\b(complex|flagship|hero)\b'`,
   and make sure any hit is a code name, not text a visitor can see.
4. Database SQL is applied to the live database separately, through the Supabase connector, and
   only with Abhi's go-ahead.
5. Do not use Lovable or anything that spends Lovable credits.
