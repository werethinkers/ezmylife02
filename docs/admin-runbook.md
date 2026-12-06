# Admin runbook: branches, preview sites and releases

How code for ezyourlife.com is organised, how to give a developer their own branch and preview
site, how to make and test a change, and how to release it with the database and Vercel steps.
A designed PDF copy is in `docs/admin-runbook.pdf` (regenerate it when this file changes).
Written so that an admin, a developer or another Claude can follow it from start to finish with
nothing else to go on.

## 1. The setup

| Part | What it is | How a change reaches it |
|---|---|---|
| Code | GitHub `werethinkers/ezmylife02` | Push and pull requests |
| Live website | https://ezyourlife.com on **Vercel** (team `rethinkers`, project `ezmylife02`), production branch `main` | Vercel builds and deploys every push to `main`, in a minute or two |
| Preview sites | Vercel builds **every other branch** too: `ezmylife02-git-<branch>-rethinkers.vercel.app`, plus any custom domain linked to a branch (for example https://development.ezyourlife.com) | Every push to that branch |
| Edge functions | `supabase/functions/` in Supabase project **`cmwnjexfpcfpoeyemxhb`** (name "ezmylife02", region ap-southeast-2) | **Deploy by themselves from `main`** (seen live within minutes of a push) |
| Database | The same Supabase project. Migration files in `supabase/migrations/` | **Not automatic.** Applied by hand through the Supabase connector in Claude, or by an admin in the Supabase dashboard SQL editor |
| Lovable | **Not used.** There is no Publish step. Older docs that mention Lovable are out of date. | |

Important: **every branch and preview site uses the same live database.** The Supabase keys are
in the committed `.env`, so a preview build talks to production data. A table or row created
while testing a preview is real.

Who decides: **Abhi (owner) gives the go-ahead for anything that reaches `main`, and for any SQL
on the live database.**

## 2. Branch map

```
main  ◄──── release (only on Abhi's word) ──── staging ◄── PRs ── feature branches (one per piece of work)
  │                                               ▲   ◄── PRs ── developer branches (one per developer, e.g. sumit-developer)
  │                                               │   ◄── PRs ── abhijay (Abhi's own branch)
  └──── Merge train Action ───────────────────────┘   brings main and ready PRs into staging
```

| Branch | Who pushes | Purpose |
|---|---|---|
| `main` | Only the release step, on Abhi's word | What is live |
| `staging` | The Merge train, and the release step | Everything waiting to go live |
| `<name>-developer` (e.g. `sumit-developer`) | Only that developer | A developer's long-running branch with its own preview site |
| `abhijay` | Abhi, or a Claude when Abhi asks | Abhi's own branch |
| `<short-name>` (e.g. `fix-invoice-total`) | Whoever made it | One piece of work, usually by a Claude thread |

Nobody pushes to someone else's branch.

## 3. Give a new developer a branch and a preview site

Example: a developer called Riya gets `riya-developer` and https://riya.ezyourlife.com.
Replace the names as needed.

### 3.1 GitHub access

1. Get the developer's GitHub username.
2. Invite them with write access: GitHub → `werethinkers/ezmylife02` → Settings → Collaborators →
   Add people → role **Write**. Or from a terminal:
   ```bash
   gh api repos/werethinkers/ezmylife02/collaborators/<github-username> -X PUT -f permission=push
   ```
3. Protect `main` and `staging` so only a pull request can change them (once, if not done already):
   GitHub → Settings → Branches → Add rule → branch name `main` → tick "Require a pull request
   before merging" → Save. Same again for `staging`. (Admins can still push the release.)

### 3.2 Create the branch

Start from `staging`, which holds `main` plus everything waiting to release:

```bash
git fetch origin staging
git checkout -b riya-developer origin/staging
git push -u origin riya-developer
```

Or on GitHub: Code → branch menu → type `riya-developer` → "Create branch from staging".

### 3.3 Connect it to its own web address on Vercel

1. Vercel → team **rethinkers** → project **ezmylife02** → **Settings → Domains → Add Domain**.
2. Type `riya.ezyourlife.com` and add it.
3. Open the new domain's **Edit**, set **Git Branch** to `riya-developer`, and save. (This is how
   `development.ezyourlife.com` is tied to `sumit-developer`: a domain on the same project, linked
   to that branch instead of to production.)
4. Vercel then shows a **DNS record** to add, normally a `CNAME` named `riya` pointing at
   `cname.vercel-dns.com` (use exactly what Vercel shows). Add it wherever the DNS for
   `ezyourlife.com` is managed (the registrar or DNS host for the domain).
5. Wait until Vercel shows the domain as **Valid Configuration** (usually minutes, up to an hour).
   HTTPS is set up by Vercel automatically.
6. Push any commit to `riya-developer`. Within about a minute the site at
   https://riya.ezyourlife.com shows it. The branch's plain preview address also works:
   `ezmylife02-git-riya-developer-rethinkers.vercel.app`.

No environment variables need adding: the branch builds with the same settings and `.env` as
production, so it uses the live database (see section 1).

### 3.4 Database access (only if the developer needs it)

Supabase → project `cmwnjexfpcfpoeyemxhb` → **Settings → Team → Invite** → their email → role
**Developer**. Tell them: every table change also goes in a new file in `supabase/migrations/`,
and nothing destructive (DROP, DELETE of real data) without Abhi's yes.

### 3.5 What to tell the developer

- Work only on `riya-developer`. Push often; the preview site updates on each push.
- When something is ready, open a pull request **`riya-developer` → `staging`**.
- Keep up to date by merging `staging` into the branch (`git fetch origin staging && git merge origin/staging`).
- Follow `CLAUDE.md` and `docs/branching.md` for where new apps and pages go.

## 4. Make a change (developer, Abhi or Claude)

### 4.1 Pick the branch

- **New piece of work (default):** a new branch from the newest `staging` (or `main`; they are
  the same right after a release).
- **Abhi's own branch:** `abhijay`. Bring it up to date by **merging** `main` into it. Never
  reset or force-push it: it can hold commits that are not on `main` yet. If Abhi wants a clean
  start, ask him first whether those commits can be thrown away.
- **A developer's branch:** only that developer works there.

### 4.2 Steps

```bash
# 1. Get the code
git clone --depth 1 https://github.com/werethinkers/ezmylife02
cd ezmylife02
git fetch --depth=50 origin main staging

# 2a. New branch
git checkout -b <short-name> origin/staging
# 2b. OR Abhi's branch, brought up to date
git fetch --depth=100 origin abhijay
git checkout -b abhijay origin/abhijay
git merge origin/main            # fix any conflicts, then commit

# 3. Install (the lock file is stale; do not regenerate it)
npm install --no-package-lock

# 4. Make the change (see CLAUDE.md and docs/branching.md for where things go).
#    Database changes: a NEW file in supabase/migrations/ named <YYYYMMDDHHMMSS>_<what>.sql.
#    Never edit a migration that already exists.

# 5. Build and check (the PR checks run the first two)
npm run build
npm run check:apps
npm run check:seo              # public pages have their static HTML and SEO entry
npm run test:business          # when touching src/business/
npm run lint                   # optional; fix what your change added

# 6. Commit and push
git add <files>
git commit -m "What changed, in plain words"
git push -u origin <branch>
```

7. Open a pull request on GitHub with **base `staging`** (draft while working, "Ready for
   review" when done). In the description say what changed, and list **any SQL files and
   function changes, and the order they must go live in**. Assign `werethinkers`.
8. Check the change on the branch's Vercel preview (the link appears in the PR's Vercel comment).
9. The **Merge train** Action merges ready PRs into `staging` and names any that conflict. If
   yours is skipped, merge `staging` into your branch, fix the conflict, push.

## 5. Release to the live site

Only when Abhi says go. There are two ways in.

**A. The normal way (everything is in `staging`):** merge the open `staging` → `main` release PR
with a **merge commit** (not squash). Then do steps 5.3 to 5.7.

**B. Releasing a developer's branch directly** (how the December 2026 release was done). Use when
Abhi asks for a developer's branch to go live as it is. Steps 5.1 to 5.7.

### 5.1 Review before merging

1. Fetch and read what the branch changes:
   ```bash
   git fetch --depth=200 origin main staging <dev-branch>
   git log --oneline origin/main..origin/<dev-branch>
   git diff --stat origin/main...origin/<dev-branch>
   ```
2. **Read every new file in `supabase/migrations/` line by line.** Look for:
   - A function body copied from an old version. Compare with the newest earlier migration for the
     same function, so no later fix is lost (for `start_tool_run`: promo credits, the 4-free-image
     limit, the 1-credit minimum, execute revoked from `PUBLIC` and `anon`).
   - Placeholders such as `<project-ref>`; the live ref is `cmwnjexfpcfpoeyemxhb`.
   - The dead old project `vrsadzjyugbusfazdgyi` anywhere in the code.
   - `DROP`, `DELETE`, `TRUNCATE`, or any secret written into the SQL.
   Fix problems on the merge, in the same commit or a follow-up.
3. Note which edge functions changed (`git diff --stat origin/main...origin/<dev-branch> -- supabase/functions`)
   and whether their new code needs new SQL (a new column, a new function argument). That decides
   the order in 5.3.

### 5.2 Merge and test

```bash
git checkout -b release origin/main
git merge --no-ff origin/<dev-branch> -m "Merge <dev-branch> into main"
# Conflicts: decide file by file. Where the developer redesigned a page, usually keep theirs;
# where main has a fix the branch lacks, keep both. Say what was chosen in the commit message.
npm install --no-package-lock
npm run build && npm run check:apps && npm run check:seo
```

### 5.3 Database, then push (order matters)

Edge functions go live by themselves a few minutes after the push to `main`. So:

1. **If new function code depends on new SQL, apply that SQL first** (or within minutes of the
   push). Otherwise live calls fail in between.
2. Apply each new migration file, oldest timestamp first, with the Supabase connector
   (`apply_migration`, or `execute_sql` for re-runnable SQL). Ask Abhi before each one.
3. **Avoid `DROP` in live SQL.** Supabase asks for an approval for destructive SQL, and that
   approval cannot be shown inside a Claude project thread, so it just times out. Instead
   **rename** the old object (for example
   `ALTER FUNCTION public.start_tool_run(uuid, text) RENAME TO start_tool_run_before_20261126;`
   then `REVOKE ALL` on it), or ask Abhi to run that one statement in the dashboard SQL editor.
4. **Secrets never go in files, commits, PRs, chat or SQL files.** If a step needs a secret (for
   example the service role key), Abhi enters it himself in the dashboard. Better: make the secret
   inside the database, as the Mail Brain schedule does
   (`vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), ...)` in
   `20261207000000_mail_brain_cron_token.sql`), so nobody copies a key.
5. Push the merge:
   ```bash
   git push origin release:main
   git push origin release:staging      # keeps staging equal to main
   ```
   If `staging` had other work on it, merge `main` into `staging` instead of pushing over it.

### 5.4 Check functions

- Supabase connector `list_edge_functions`: the changed functions show a new version and update time.
- Logs for `edge-function`: recent calls answer 200, not 4xx or 5xx.
- New functions that check callers themselves need `verify_jwt = false` in `supabase/config.toml`.

### 5.5 Check the database (read-only SQL)

```sql
-- functions exist with the expected arguments
select p.oid::regprocedure from pg_proc p where p.proname like '<function name>%';
-- prices of changed apps
select tool_id, credit_cost, cost_inr, is_image from tool_pricing where tool_id in ('<id>');
-- scheduled jobs succeed
select j.jobname, d.status, d.return_message, d.start_time
from cron.job_run_details d join cron.job j using (jobid)
order by d.start_time desc limit 10;
-- a secret exists (name only, never the value)
select name, created_at from vault.secrets where name = '<secret name>';
```

### 5.6 Check the site

- Vercel → project ezmylife02 → Deployments: the newest production deployment is "Ready" and is
  the release commit.
- On https://ezyourlife.com, laptop and phone: the changed pages, one paid AI app run (charged
  once, promo credits still used), and anything the release touched.
- Claude's cloud environment may not be able to open ezyourlife.com or the Supabase address. Then
  Abhi tests the site, and Claude checks the results in the database and logs through the
  connector.

### 5.7 Afterwards

- Tell each developer to merge `main` into their branch before carrying on.
- Write down anything left open (SQL still to apply, checks not done) in the release PR or the
  project notes.

## 6. Rules that always apply

1. **Nothing goes into `main` except on Abhi's explicit word.** He decides when a release merges.
   (CLAUDE.md's "direct to main" exception names Vijay; in this project, treat only Abhi's word as
   permission.) Standing exception from Abhi, 17 Nov 2026: iPhone app, Siri and keyboard changes
   may go straight to `main` because he tests them in TestFlight. Website work still goes through
   `staging`.
2. **Never push to another thread's or person's branch.**
3. **Internal labels never appear on the website.** Words like "complex", "flagship" and "hero"
   are for us only: not on app pages, badges, section names, URLs or SEO text. No script checks
   this today, so search a change before pushing, for example
   `git diff origin/main -- src public index.html | grep -iE '^\+.*\b(complex|flagship|hero)\b'`,
   and make sure every hit is a code name, not text a visitor sees.
4. **Live SQL only with Abhi's go-ahead**, through the Supabase connector or by Abhi in the dashboard.
5. **No secrets** in files, commits, PRs or messages.
6. Ask before touching payments, wallet or credit-charging code, the price or name of a live app,
   or deleting data.
7. Do not use Lovable or anything that spends Lovable credits.
