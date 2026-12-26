import "reflect-metadata";
import type { IncomingMessage, ServerResponse } from "node:http";
import { create } from "./app";
import { readConfig } from "./config";

/* The way in when we run on Vercel, which starts us on demand and hands over each request. */
const ready = create(readConfig()).then(async (app) => (await app.init()).getHttpAdapter().getInstance());

export default async (req: IncomingMessage, res: ServerResponse) => (await ready)(req, res);
