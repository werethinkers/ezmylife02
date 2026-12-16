# Connected apps (Route 2)

Customers connect their own accounts in other apps (Notion, Canva, Shopify, Razorpay…) and
Ezyourlife talks straight to each app maker's own MCP server for them. No middleman platform.

## Pieces

| Piece | Where |
| --- | --- |
| Tables, Vault key, cron cleanup | `supabase/migrations/20261216120000_connected_apps.sql` (applied live) |
| Directory of 943 app servers | table `connector_status` (seeded live; `scripts/gen-connector-directory.mjs` rebuilds the seed) |
| MCP client (discovery, OAuth, PKCE, DCR, sessions) | `supabase/functions/_shared/mcpClient.ts` (tests: `node scripts/test-mcp-client.mjs`) |
| The function | `supabase/functions/connected-apps/index.ts` (deployed, `verify_jwt = false`, checks the user itself) |
| Helper for other edge functions | `supabase/functions/_shared/connectedApps.ts` |
| Frontend client | `src/lib/connectedApps.ts` |
| Connect page | `src/pages/ConnectedApps.tsx` at `/connected-apps` |
| "Send to my apps" | `src/components/connected/SendToConnectedApp.tsx`, shown on every app result (`OutputPanel`, `SaveBar`) |

## How an app signs people in (`connector_status.auth_kind`)

- `oauth_cimd`: the app accepts Ezyourlife's client ID document (`/functions/v1/connected-apps/client.json`). No setup.
- `oauth_dcr`: Ezyourlife registers itself automatically the first time someone connects. No setup.
- `token`: the customer pastes an API key from their account. Checked before it's saved.
- `open`: no sign-in at all (public data apps).
- `oauth_needs_registration`: Ezyourlife must be registered with the maker first (Google, HubSpot…). Shown as "Coming soon".
- `claude_only`, `unreachable`, `error`: can't be connected.

Counts on 16 Dec 2026: 460 dcr, 312 cimd, 65 needs registration, 45 open, 40 token, 11 Claude-only, 7 unreachable, 3 error.

## Safety

- Only server addresses in `connector_status` can ever be called.
- Tokens are sealed with AES-256-GCM; the key lives in Vault and is readable by the service role only.
- Consent is required and logged; disconnect deletes the keys and revokes them at the app where it can.
- What a person sends to or gets back from an app is not stored; `connected_app_events` keeps only which action ran and whether it worked.
- No credits are charged yet (decision pending).

## Using it from a workflow

Frontend (signed-in person):

```ts
import { planAppStep, callAppTool, resultText } from "@/lib/connectedApps";
const { plan } = await planAppStep("notion", "Add this as a page in my Clients database", { data: result });
// show plan.summary + plan.arguments, then on the person's yes:
const res = await callAppTool("notion", plan.tool, plan.arguments);
```

Or drop in `<SendToConnectedApp content={text} sourceName="Invoice maker" defaultRequest="…" />`.

Back end (another edge function acting for a user):

```ts
import { planConnectedStep, callConnectedApp, connectedResultText } from "../_shared/connectedApps.ts";
const { plan } = await planConnectedStep(userId, "razorpay", "Create a payment link for ₹2,000", context);
const res = await callConnectedApp(userId, "razorpay", plan.tool, plan.arguments);
```

A tool that changes something (not `readOnly`) should be shown to the person before it runs.

## Live check

`POST { action: "probe", selftest: true, slug, request }` with the Vault probe token runs list, plan and call
against an open app (read-only tools only). Passed on 16 Dec 2026 for Microsoft Learn, MDN and CoinGecko.

## Needs a developer account (only the owner can open these)

- Google Cloud OAuth client + Google verification for Gmail and Drive (restricted scopes need a security review).
- HubSpot developer app.
- The other makers marked `oauth_needs_registration` (65 in all; `select slug, auth_server from connector_status where auth_kind = 'oauth_needs_registration'`).
- Optional: serve the client ID document from `https://ezyourlife.com/oauth/client.json` and set `CONNECTED_APPS_CLIENT_ID_URL` to match, so sign-in pages show ezyourlife.com.
