// Connectors that need a client secret: Notion, LinkedIn, Facebook Page, Instagram, HubSpot, Zoho CRM, Shopify,
// and WhatsApp Business (Meta Cloud API, with the business's own number and token).
// POST {op:"status"} | {op:"start", provider, origin, ...} | {op:"disconnect", provider} | {op:"action", provider, action, args}
// GET  ?code=…&state=…   the provider sends the sign-in popup back here; we store the token and close the popup.
// Tokens live in public.connector_accounts and are only ever read here with the service role. Nothing is charged.
// Docs: docs/connectors.md
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";
import { corsHeaders, json, preflight } from "../_shared/http.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const admin = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false } });
const REDIRECT = `${SUPABASE_URL}/functions/v1/connectors`;
const env = (k: string) => (Deno.env.get(k) ?? "").trim();
const ZOHO = () => env("ZOHO_ACCOUNTS_DOMAIN") || "https://accounts.zoho.in";
const GRAPH = "https://graph.facebook.com/v21.0";

type Account = { access_token: string; refresh_token: string | null; expires_at: string | null; extra: Record<string, unknown>; account_label: string | null };

interface Provider {
  enabled: () => boolean;
  authorize?: (state: string, extra: Record<string, string>) => string;
  exchange?: (code: string, row: { extra: Record<string, unknown> }) => Promise<{ access: string; refresh?: string; expiresIn?: number; label?: string; extra?: Record<string, unknown> }>;
  refresh?: (a: Account) => Promise<{ access: string; expiresIn?: number }>;
}

const form = (o: Record<string, string>) => new URLSearchParams(o);
async function j(res: Response) {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error_description || body?.error?.message || body?.message || (typeof body?.error === "string" ? body.error : "") || `The app returned ${res.status}`);
  return body;
}

const META_SCOPES = "pages_show_list,pages_manage_posts,pages_read_engagement,instagram_basic,instagram_content_publish,business_management";
const metaAuthorize = (state: string) =>
  `https://www.facebook.com/v21.0/dialog/oauth?${form({ client_id: env("META_APP_ID"), redirect_uri: REDIRECT, state, scope: META_SCOPES, response_type: "code" })}`;
async function metaExchange(code: string) {
  const short = await j(await fetch(`${GRAPH}/oauth/access_token?${form({ client_id: env("META_APP_ID"), client_secret: env("META_APP_SECRET"), redirect_uri: REDIRECT, code })}`));
  const long = await j(await fetch(`${GRAPH}/oauth/access_token?${form({ grant_type: "fb_exchange_token", client_id: env("META_APP_ID"), client_secret: env("META_APP_SECRET"), fb_exchange_token: short.access_token })}`));
  const me = await j(await fetch(`${GRAPH}/me?fields=name&access_token=${long.access_token}`));
  return { access: long.access_token as string, expiresIn: Number(long.expires_in ?? 5_000_000), label: me.name as string };
}

const PROVIDERS: Record<string, Provider> = {
  notion: {
    enabled: () => !!env("NOTION_CLIENT_ID") && !!env("NOTION_CLIENT_SECRET"),
    authorize: (state) => `https://api.notion.com/v1/oauth/authorize?${form({ client_id: env("NOTION_CLIENT_ID"), response_type: "code", owner: "user", redirect_uri: REDIRECT, state })}`,
    exchange: async (code) => {
      const r = await j(await fetch("https://api.notion.com/v1/oauth/token", {
        method: "POST",
        headers: { Authorization: `Basic ${btoa(`${env("NOTION_CLIENT_ID")}:${env("NOTION_CLIENT_SECRET")}`)}`, "Content-Type": "application/json" },
        body: JSON.stringify({ grant_type: "authorization_code", code, redirect_uri: REDIRECT }),
      }));
      return { access: r.access_token, label: r.workspace_name };
    },
  },
  linkedin: {
    enabled: () => !!env("LINKEDIN_CLIENT_ID") && !!env("LINKEDIN_CLIENT_SECRET"),
    authorize: (state) => `https://www.linkedin.com/oauth/v2/authorization?${form({ response_type: "code", client_id: env("LINKEDIN_CLIENT_ID"), redirect_uri: REDIRECT, state, scope: "openid profile w_member_social" })}`,
    exchange: async (code) => {
      const r = await j(await fetch("https://www.linkedin.com/oauth/v2/accessToken", { method: "POST", body: form({ grant_type: "authorization_code", code, redirect_uri: REDIRECT, client_id: env("LINKEDIN_CLIENT_ID"), client_secret: env("LINKEDIN_CLIENT_SECRET") }) }));
      const me = await j(await fetch("https://api.linkedin.com/v2/userinfo", { headers: { Authorization: `Bearer ${r.access_token}` } }));
      return { access: r.access_token, expiresIn: r.expires_in, label: me.name, extra: { sub: me.sub } };
    },
  },
  facebook: { enabled: () => !!env("META_APP_ID") && !!env("META_APP_SECRET"), authorize: metaAuthorize, exchange: metaExchange },
  instagram: { enabled: () => !!env("META_APP_ID") && !!env("META_APP_SECRET"), authorize: metaAuthorize, exchange: metaExchange },
  hubspot: {
    enabled: () => !!env("HUBSPOT_CLIENT_ID") && !!env("HUBSPOT_CLIENT_SECRET"),
    authorize: (state) => `https://app.hubspot.com/oauth/authorize?${form({ client_id: env("HUBSPOT_CLIENT_ID"), redirect_uri: REDIRECT, state, scope: "crm.objects.contacts.read crm.objects.contacts.write" })}`,
    exchange: async (code) => {
      const r = await j(await fetch("https://api.hubapi.com/oauth/v1/token", { method: "POST", body: form({ grant_type: "authorization_code", client_id: env("HUBSPOT_CLIENT_ID"), client_secret: env("HUBSPOT_CLIENT_SECRET"), redirect_uri: REDIRECT, code }) }));
      const info = await j(await fetch(`https://api.hubapi.com/oauth/v1/access-tokens/${r.access_token}`));
      return { access: r.access_token, refresh: r.refresh_token, expiresIn: r.expires_in, label: info.hub_domain ?? info.user };
    },
    refresh: async (a) => {
      const r = await j(await fetch("https://api.hubapi.com/oauth/v1/token", { method: "POST", body: form({ grant_type: "refresh_token", client_id: env("HUBSPOT_CLIENT_ID"), client_secret: env("HUBSPOT_CLIENT_SECRET"), refresh_token: a.refresh_token ?? "" }) }));
      return { access: r.access_token, expiresIn: r.expires_in };
    },
  },
  zoho: {
    enabled: () => !!env("ZOHO_CLIENT_ID") && !!env("ZOHO_CLIENT_SECRET"),
    authorize: (state) => `${ZOHO()}/oauth/v2/auth?${form({ client_id: env("ZOHO_CLIENT_ID"), response_type: "code", redirect_uri: REDIRECT, state, access_type: "offline", prompt: "consent", scope: "ZohoCRM.modules.contacts.READ,ZohoCRM.modules.leads.CREATE,ZohoCRM.modules.leads.READ,ZohoCRM.users.READ" })}`,
    exchange: async (code) => {
      const r = await j(await fetch(`${ZOHO()}/oauth/v2/token`, { method: "POST", body: form({ grant_type: "authorization_code", client_id: env("ZOHO_CLIENT_ID"), client_secret: env("ZOHO_CLIENT_SECRET"), redirect_uri: REDIRECT, code }) }));
      if (r.error) throw new Error(r.error);
      return { access: r.access_token, refresh: r.refresh_token, expiresIn: r.expires_in, label: "Zoho CRM", extra: { api: r.api_domain } };
    },
    refresh: async (a) => {
      const r = await j(await fetch(`${ZOHO()}/oauth/v2/token`, { method: "POST", body: form({ grant_type: "refresh_token", client_id: env("ZOHO_CLIENT_ID"), client_secret: env("ZOHO_CLIENT_SECRET"), refresh_token: a.refresh_token ?? "" }) }));
      return { access: r.access_token, expiresIn: r.expires_in };
    },
  },
  shopify: {
    enabled: () => !!env("SHOPIFY_CLIENT_ID") && !!env("SHOPIFY_CLIENT_SECRET"),
    authorize: (state, extra) => `https://${extra.shop}/admin/oauth/authorize?${form({ client_id: env("SHOPIFY_CLIENT_ID"), scope: "read_products", redirect_uri: REDIRECT, state })}`,
    exchange: async (code, row) => {
      const shop = String(row.extra.shop ?? "");
      const r = await j(await fetch(`https://${shop}/admin/oauth/access_token`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ client_id: env("SHOPIFY_CLIENT_ID"), client_secret: env("SHOPIFY_CLIENT_SECRET"), code }) }));
      return { access: r.access_token, label: shop, extra: { shop } };
    },
  },
  "whatsapp-business": { enabled: () => true },
};

async function userFrom(req: Request) {
  const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
  if (!token) return null;
  const { data } = await admin.auth.getUser(token);
  return data.user ?? null;
}

async function account(userId: string, provider: string): Promise<Account> {
  const { data } = await admin.from("connector_accounts").select("access_token,refresh_token,expires_at,extra,account_label").eq("user_id", userId).eq("provider", provider).maybeSingle();
  if (!data) throw Object.assign(new Error("Connect this app first."), { status: 409 });
  const a = data as Account;
  const p = PROVIDERS[provider];
  if (a.expires_at && new Date(a.expires_at).getTime() < Date.now() + 60_000) {
    if (!p.refresh || !a.refresh_token) throw Object.assign(new Error("This connection has expired. Please connect it again."), { status: 409 });
    const r = await p.refresh(a);
    a.access_token = r.access;
    a.expires_at = r.expiresIn ? new Date(Date.now() + r.expiresIn * 1000).toISOString() : null;
    await admin.from("connector_accounts").update({ access_token: a.access_token, expires_at: a.expires_at, updated_at: new Date().toISOString() }).eq("user_id", userId).eq("provider", provider);
  }
  return a;
}

const clip = (s: unknown, n: number) => String(s ?? "").slice(0, n);

/** Paragraph blocks for Notion (2,000 characters per text run, 100 blocks per request). */
function notionBlocks(text: string) {
  return text.split(/\n{2,}/).filter(Boolean).slice(0, 100).map((para) => {
    const h = para.match(/^#{1,3}\s+(.*)/);
    if (h) return { object: "block", type: "heading_2", heading_2: { rich_text: [{ type: "text", text: { content: clip(h[1], 2000) } }] } };
    return { object: "block", type: "paragraph", paragraph: { rich_text: [{ type: "text", text: { content: clip(para.replace(/\*\*/g, ""), 2000) } }] } };
  });
}

async function metaPage(token: string) {
  const pages = await j(await fetch(`${GRAPH}/me/accounts?fields=id,name,access_token,instagram_business_account&access_token=${token}`));
  const page = pages.data?.[0];
  if (!page) throw new Error("No Facebook Page found on this account.");
  return page as { id: string; name: string; access_token: string; instagram_business_account?: { id: string } };
}

async function runAction(userId: string, provider: string, action: string, args: Record<string, unknown>) {
  if (provider === "whatsapp-business" && action === "send") {
    const a = await account(userId, provider);
    const r = await j(await fetch(`${GRAPH}/${a.extra.phoneNumberId}/messages`, {
      method: "POST", headers: { Authorization: `Bearer ${a.access_token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", to: String(args.to ?? "").replace(/\D/g, ""), type: "text", text: { body: clip(args.text, 4000), preview_url: true } }),
    }));
    return { ok: true, id: r.messages?.[0]?.id };
  }
  const a = await account(userId, provider);
  const auth = { Authorization: `Bearer ${a.access_token}` };
  switch (`${provider}:${action}`) {
    case "notion:savePage": {
      const found = await j(await fetch("https://api.notion.com/v1/search", { method: "POST", headers: { ...auth, "Notion-Version": "2022-06-28", "Content-Type": "application/json" }, body: JSON.stringify({ filter: { property: "object", value: "page" }, page_size: 1 }) }));
      const parent = found.results?.[0]?.id;
      if (!parent) throw new Error("Share at least one Notion page with Ezyourlife, then try again.");
      const r = await j(await fetch("https://api.notion.com/v1/pages", {
        method: "POST", headers: { ...auth, "Notion-Version": "2022-06-28", "Content-Type": "application/json" },
        body: JSON.stringify({ parent: { page_id: parent }, properties: { title: { title: [{ text: { content: clip(args.title, 200) || "From Ezyourlife" } }] } }, children: notionBlocks(String(args.text ?? "")) }),
      }));
      return { ok: true, url: r.url };
    }
    case "linkedin:post": {
      const r = await fetch("https://api.linkedin.com/rest/posts", {
        method: "POST",
        headers: { ...auth, "Content-Type": "application/json", "LinkedIn-Version": "202411", "X-Restli-Protocol-Version": "2.0.0" },
        body: JSON.stringify({ author: `urn:li:person:${a.extra.sub}`, commentary: clip(args.text, 3000), visibility: "PUBLIC", distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] }, lifecycleState: "PUBLISHED", isReshareDisabledByAuthor: false }),
      });
      if (!r.ok) await j(r);
      return { ok: true, url: "https://www.linkedin.com/feed/" };
    }
    case "facebook:post": {
      const page = await metaPage(a.access_token);
      const r = await j(await fetch(`${GRAPH}/${page.id}/feed`, { method: "POST", body: form({ message: clip(args.text, 5000), access_token: page.access_token }) }));
      return { ok: true, url: `https://www.facebook.com/${r.id}` };
    }
    case "instagram:photos": {
      const page = await metaPage(a.access_token);
      const ig = page.instagram_business_account?.id;
      if (!ig) throw new Error("Link an Instagram business or creator account to your Facebook Page first.");
      const r = await j(await fetch(`${GRAPH}/${ig}/media?fields=id,media_type,media_url,thumbnail_url,caption,permalink&limit=48&access_token=${page.access_token}`));
      // deno-lint-ignore no-explicit-any
      return { ok: true, items: (r.data ?? []).filter((m: any) => m.media_type !== "VIDEO").map((m: any) => ({ id: m.id, url: m.media_url, caption: m.caption ?? "" })) };
    }
    case "instagram:publish": {
      const page = await metaPage(a.access_token);
      const ig = page.instagram_business_account?.id;
      if (!ig) throw new Error("Link an Instagram business or creator account to your Facebook Page first.");
      const img = String(args.imageUrl ?? "");
      if (!/^https:\/\//.test(img)) throw new Error("Instagram needs a photo with a public link.");
      const c = await j(await fetch(`${GRAPH}/${ig}/media`, { method: "POST", body: form({ image_url: img, caption: clip(args.text, 2200), access_token: page.access_token }) }));
      const p = await j(await fetch(`${GRAPH}/${ig}/media_publish`, { method: "POST", body: form({ creation_id: c.id, access_token: page.access_token }) }));
      return { ok: true, id: p.id };
    }
    case "hubspot:contacts": {
      const r = await j(await fetch("https://api.hubapi.com/crm/v3/objects/contacts?limit=100&properties=firstname,lastname,email,phone,company", { headers: auth }));
      // deno-lint-ignore no-explicit-any
      return { ok: true, items: (r.results ?? []).map((c: any) => ({ name: [c.properties.firstname, c.properties.lastname].filter(Boolean).join(" ") || c.properties.email, email: c.properties.email, phone: c.properties.phone, company: c.properties.company })) };
    }
    case "hubspot:addContact": {
      const [firstname, ...rest] = String(args.name ?? "").split(" ");
      await j(await fetch("https://api.hubapi.com/crm/v3/objects/contacts", { method: "POST", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify({ properties: { firstname, lastname: rest.join(" "), email: args.email ?? "", phone: args.phone ?? "", company: args.company ?? "" } }) }));
      return { ok: true };
    }
    case "zoho:contacts": {
      const r = await j(await fetch(`${a.extra.api}/crm/v6/Contacts?fields=Full_Name,Email,Phone,Account_Name&per_page=200`, { headers: { Authorization: `Zoho-oauthtoken ${a.access_token}` } }));
      // deno-lint-ignore no-explicit-any
      return { ok: true, items: (r.data ?? []).map((c: any) => ({ name: c.Full_Name, email: c.Email, phone: c.Phone, company: c.Account_Name?.name })) };
    }
    case "zoho:addLead": {
      const [first, ...rest] = String(args.name ?? "Lead").split(" ");
      await j(await fetch(`${a.extra.api}/crm/v6/Leads`, { method: "POST", headers: { Authorization: `Zoho-oauthtoken ${a.access_token}`, "Content-Type": "application/json" }, body: JSON.stringify({ data: [{ First_Name: first, Last_Name: rest.join(" ") || first, Email: args.email, Phone: args.phone, Company: args.company || "—", Description: clip(args.note, 3000) }] }) }));
      return { ok: true };
    }
    case "shopify:products": {
      const r = await j(await fetch(`https://${a.extra.shop}/admin/api/2024-10/products.json?limit=50&fields=id,title,body_html,variants,images,handle`, { headers: { "X-Shopify-Access-Token": a.access_token } }));
      // deno-lint-ignore no-explicit-any
      return { ok: true, items: (r.products ?? []).map((p: any) => ({ id: String(p.id), title: p.title, price: p.variants?.[0]?.price, image: p.images?.[0]?.src, description: String(p.body_html ?? "").replace(/<[^>]+>/g, " ").trim().slice(0, 600) })) };
    }
  }
  throw Object.assign(new Error("Unknown action"), { status: 400 });
}

function closePopup(origin: string, msg: Record<string, unknown>) {
  const safeOrigin = /^https:\/\/([a-z0-9-]+\.)*(ezyourlife\.com|vercel\.app)$|^http:\/\/localhost(:\d+)?$/.test(origin) ? origin : "https://ezyourlife.com";
  const html = `<!doctype html><meta charset="utf-8"><title>Ezyourlife</title><body style="font-family:system-ui;padding:24px">
<p>${msg.ok ? "Connected. You can close this window." : "Couldn't connect: " + String(msg.error ?? "").replace(/[<>&]/g, "")}</p>
<script>try{window.opener&&window.opener.postMessage(${JSON.stringify({ type: "ez-connect-server", ...msg })},${JSON.stringify(safeOrigin)})}catch(e){}setTimeout(function(){window.close()},${msg.ok ? 600 : 4000})</script>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;

  // The provider brings the popup back here.
  if (req.method === "GET") {
    const u = new URL(req.url);
    const state = u.searchParams.get("state") ?? "";
    const { data: row } = await admin.from("connector_oauth_states").select("*").eq("state", state).maybeSingle();
    if (!row) return closePopup("https://ezyourlife.com", { ok: false, error: "This sign-in link has expired." });
    await admin.from("connector_oauth_states").delete().eq("state", state);
    const origin = row.origin as string;
    const provider = row.provider as string;
    if (u.searchParams.get("error") || !u.searchParams.get("code")) return closePopup(origin, { ok: false, provider, error: "Access was not allowed." });
    try {
      const extra = row.verifier ? JSON.parse(row.verifier) : {};
      const t = await PROVIDERS[provider].exchange!(u.searchParams.get("code")!, { extra });
      await admin.from("connector_accounts").upsert({
        user_id: row.user_id, provider, account_label: t.label ?? null, access_token: t.access, refresh_token: t.refresh ?? null,
        expires_at: t.expiresIn ? new Date(Date.now() + t.expiresIn * 1000).toISOString() : null, extra: { ...extra, ...(t.extra ?? {}) }, updated_at: new Date().toISOString(),
      }, { onConflict: "user_id,provider" });
      return closePopup(origin, { ok: true, provider });
    } catch (e) {
      return closePopup(origin, { ok: false, provider, error: e instanceof Error ? e.message : "Connecting failed." });
    }
  }

  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: "Bad request" }, 400); }
  const user = await userFrom(req);

  if (body.op === "status") {
    const mine = user ? (await admin.from("connector_accounts").select("provider,account_label").eq("user_id", user.id)).data ?? [] : [];
    return json({ connectors: Object.entries(PROVIDERS).map(([id, p]) => {
      const m = mine.find((r) => r.provider === id);
      return { id, enabled: p.enabled(), connected: !!m, account: m?.account_label ?? undefined };
    }) });
  }
  if (!user) return json({ error: "Please sign in to Ezyourlife first." }, 401);
  const provider = String(body.provider ?? "");
  const p = PROVIDERS[provider];
  if (!p) return json({ error: "Unknown app" }, 400);
  if (!p.enabled()) return json({ error: "This connection is being switched on. Please try again soon." }, 503);

  try {
    if (body.op === "start") {
      if (provider === "whatsapp-business") {
        const phoneNumberId = String(body.phoneNumberId ?? "").replace(/\D/g, "");
        const token = String(body.token ?? "").trim();
        if (!phoneNumberId || token.length < 20) return json({ error: "Add your Phone number ID and access token from Meta." }, 400);
        const check = await fetch(`${GRAPH}/${phoneNumberId}?fields=display_phone_number,verified_name&access_token=${token}`);
        const info = await check.json().catch(() => ({}));
        if (!check.ok) return json({ error: info?.error?.message ?? "Meta didn't accept that number and token." }, 400);
        await admin.from("connector_accounts").upsert({ user_id: user.id, provider, account_label: `${info.verified_name ?? "WhatsApp"} · ${info.display_phone_number ?? ""}`, access_token: token, extra: { phoneNumberId }, updated_at: new Date().toISOString() }, { onConflict: "user_id,provider" });
        return json({ url: "" });
      }
      const extra: Record<string, string> = {};
      if (provider === "shopify") {
        const shop = String(body.shop ?? "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
        if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(shop)) return json({ error: "Enter your store address, like yourstore.myshopify.com." }, 400);
        extra.shop = shop;
      }
      const state = crypto.randomUUID();
      await admin.from("connector_oauth_states").insert({ state, user_id: user.id, provider, origin: String(body.origin ?? "https://ezyourlife.com"), verifier: JSON.stringify(extra) });
      return json({ url: p.authorize!(state, extra) });
    }
    if (body.op === "disconnect") {
      await admin.from("connector_accounts").delete().eq("user_id", user.id).eq("provider", provider);
      return json({ ok: true });
    }
    if (body.op === "action") {
      return json(await runAction(user.id, provider, String(body.action ?? ""), (body.args ?? {}) as Record<string, unknown>));
    }
    return json({ error: "Unknown request" }, 400);
  } catch (e) {
    const status = (e as { status?: number }).status ?? 502;
    return json({ error: e instanceof Error ? e.message : "The app didn't answer." }, status);
  }
});

export { corsHeaders };
