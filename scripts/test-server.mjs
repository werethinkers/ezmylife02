// Bundles and runs the server-function tests under Node. Remote Deno imports (https:, npm:, jsr:)
// are replaced with a small stub: the tests never send mail or talk to those services.
import { build } from "esbuild";
import { spawnSync } from "node:child_process";

const STUB = `
export class SMTPClient { async send() {} async close() {} }
export const serve = (handler) => globalThis.Deno.serve(handler);
export const createClient = () => globalThis.__supabase;
export default class { file() {} async generateAsync() { return new Uint8Array(); } } // JSZip
`;

let failed = 0;
for (const name of ["flagship-server", "tool-charge-server", "mindcase-proxy", "running-balance", "doc-cleanup", "resume-facts", "weekdays", "multiplication", "lite-fallback", "ai-app-lite", "statement-facts", "virasat-refine", "fixed-facts", "plan-facts", "batch7", "batch8", "remove-background"]) {
  const outfile = `node_modules/.cache/${name}-test.mjs`;
  await build({
    entryPoints: [`scripts/tests/${name}.test.ts`],
    bundle: true,
    platform: "node",
    format: "esm",
    outfile,
    logLevel: "warning",
    alias: { "@": "./src" },
    plugins: [
      {
        name: "remote-stub",
        setup(b) {
          b.onResolve({ filter: /^(https?:|npm:|jsr:)/ }, (a) => ({ path: a.path, namespace: "remote-stub" }));
          b.onLoad({ filter: /.*/, namespace: "remote-stub" }, () => ({ contents: STUB, loader: "js" }));
        },
      },
    ],
  });
  console.log(`\n== ${name}`);
  failed ||= spawnSync(process.execPath, [outfile], { stdio: "inherit" }).status ?? 1;
}
process.exit(failed);
