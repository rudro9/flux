import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true, // fail loudly instead of silently moving to 5174 (the Worker only allows 5173)
    watch: {
      // The pairing Worker writes state files while it runs; they must never reload the page.
      ignored: ["**/workers/**", "**/.wrangler/**", "**/e2e/**", "**/docs/**", "**/test-results/**", "**/playwright-report/**"],
    },
  },
  // Pre-bundle up front so Vite never re-optimises (and reloads the page) the first time a screen opens.
  optimizeDeps: { include: ["qrcode", "jsqr", "motion/react", "lucide-react"] },
  test: { environment: "node", include: ["src/**/*.test.ts", "workers/**/*.test.ts"] },
});
