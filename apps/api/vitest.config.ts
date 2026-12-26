import { defineConfig } from "vitest/config";

// Each file starts its own throwaway database, so give that time on a busy computer.
export default defineConfig({ test: { hookTimeout: 60_000, testTimeout: 20_000, setupFiles: ["reflect-metadata"] } });
