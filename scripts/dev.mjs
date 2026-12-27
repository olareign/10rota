/* `pnpm dev`: everything on this computer, with records kept in .data/ between runs. */
import path from "node:path";
import { root, startStack } from "./stack.mjs";

const stack = await startStack({ webPort: 3210, apiPort: 3220, mailPort: 3222, writePort: 3223, outPort: 3224, dbPort: 3221, live: true, keepIn: path.join(root, ".data/db"), log: "inherit" });
console.log("\n10rota is ready at http://localhost:3210\nEmails are not sent. Read them at http://localhost:3222\nTo open the admin side: pnpm make-admin you@example.com\n");
let stopping = false;
const end = async () => {
  if (stopping) return;
  stopping = true;
  await stack.stop();
  process.exit(0);
};
process.on("SIGINT", end);
process.on("SIGTERM", end);
