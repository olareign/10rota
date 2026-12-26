import { build, context } from "esbuild";
import { readFile } from "node:fs/promises";

// Our own shared package is TypeScript, so it goes into the bundle. Everything from npm stays outside it.
const { dependencies } = JSON.parse(await readFile("package.json", "utf8"));
const options = {
  entryPoints: ["src/main.ts", "src/vercel.ts", "src/migrate.ts", "src/make-admin.ts"],
  outdir: "dist",
  bundle: true,
  splitting: true,
  platform: "node",
  format: "esm",
  target: "node22",
  sourcemap: true,
  external: Object.keys(dependencies).filter((d) => d !== "@10rota/shared"),
};
// `--watch` builds again on every change. Development then runs the very same files as production.
if (process.argv.includes("--watch")) await (await context(options)).watch();
else await build(options);
