import { build } from "esbuild";
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(process.cwd());
const distDir = resolve(root, "dist");
const publicDir = resolve(root, "public");

if (existsSync(distDir)) {
  rmSync(distDir, { recursive: true, force: true });
}
mkdirSync(distDir, { recursive: true });

cpSync(publicDir, distDir, { recursive: true });

await build({
  entryPoints: {
    service_worker: resolve(root, "src/service_worker.ts"),
    content_script: resolve(root, "src/content_script.ts"),
    options: resolve(root, "src/options.ts"),
    report: resolve(root, "src/report.ts")
  },
  outdir: distDir,
  bundle: true,
  format: "esm",
  target: "chrome120",
  sourcemap: false,
  legalComments: "none",
  logLevel: "info"
});
