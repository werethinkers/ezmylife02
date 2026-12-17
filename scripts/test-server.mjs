// Bundles and runs the flagship-app server tests under Node. Remote Deno imports (https:, npm:,
// jsr:) are replaced with an empty stub: the tests never send mail or talk to those services.
import { build } from "esbuild";
import { spawnSync } from "node:child_process";

const outfile = "node_modules/.cache/server-test.mjs";
await build({
  entryPoints: ["scripts/tests/flagship-server.test.ts"],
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
        b.onLoad({ filter: /.*/, namespace: "remote-stub" }, () => ({
          contents: "export class SMTPClient { async send() {} async close() {} } export default {};",
          loader: "js",
        }));
      },
    },
  ],
});
const r = spawnSync(process.execPath, [outfile], { stdio: "inherit" });
process.exit(r.status ?? 1);
