// Lets edge-function code run under Node for tests: a fake Deno.env and a Deno.serve that keeps
// the handler instead of opening a port. Import this before any supabase/functions module.
type Handler = (req: Request) => Promise<Response>;
const env: Record<string, string> = {
  SUPABASE_URL: "https://db.test",
  SUPABASE_SERVICE_ROLE_KEY: "service-key",
  LOVABLE_API_KEY: "gateway-key",
  GEMINI_API_KEY_1: "gemini-key-1",
};
export const served: { handler?: Handler } = {};
(globalThis as unknown as { Deno: unknown }).Deno = {
  env: { get: (k: string) => env[k], toObject: () => ({ ...env }) },
  serve: (h: Handler) => {
    served.handler = h;
  },
};
