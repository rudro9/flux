import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

// `npm run screenshots`: runs e2e/*.shot.ts (not part of the normal e2e run) and writes PNGs to docs/screenshots/.
export default defineConfig({ ...base, testMatch: "**/*.shot.ts", timeout: 240_000, workers: 1 });
