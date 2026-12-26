import "reflect-metadata";
import { start } from "./app";
import { readConfig } from "./config";

const config = readConfig();
await start(config);
console.log(`10rota server ready on ${config.PORT}`);
