import { defineConfig } from "@playwright/test";

// Starts the website and the local pairing Worker, then runs a real two-browser transfer.
export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  retries: 0,
  use: { baseURL: "http://localhost:5173", launchOptions: { args: ["--disable-features=WebRtcHideLocalIpsWithMdns"] } },
  webServer: [
    { command: "npm run dev", url: "http://localhost:5173", reuseExistingServer: true, timeout: 60_000 },
    { command: "npm --prefix workers/signaling run dev", url: "http://localhost:8787", reuseExistingServer: true, timeout: 120_000 },
  ],
});
