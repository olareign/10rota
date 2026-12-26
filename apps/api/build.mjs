import { build, context } from "esbuild";
import { readFile } from "node:fs/promises";

// Our own shared package is TypeScript, so it goes into the bundle. So does NestJS: its limiter loads it with `require`, which
// Vercel refuses for a package of modules. Everything else from npm stays outside.
const inside = (name) => name === "@10rota/shared" || name.startsWith("@nestjs/");
// NestJS looks for these and carries on without them. We use none.
const optional = ["@nestjs/microservices", "@nestjs/websockets", "class-transformer", "class-validator"];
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
  external: [...Object.keys(dependencies).filter((d) => !inside(d)), ...optional.flatMap((d) => [d, `${d}/*`])],
  // Express, inside NestJS, still asks Node for its own parts with `require`.
  banner: { js: 'import { createRequire as nodeRequire } from "node:module"; const require = nodeRequire(import.meta.url);' },
};
// `--watch` builds again on every change. Development then runs the very same files as production.
if (process.argv.includes("--watch")) await (await context(options)).watch();
else await build(options);
