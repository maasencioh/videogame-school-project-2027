import { defineConfig } from "@playwright/test";

const PORT = 5317;

export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results/runs",
  fullyParallel: true,
  reporter: "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: "chrome",
    viewport: { width: 1280, height: 800 },
  },
  webServer: {
    // --bypass-lock: Vite allows one dev server per project, but the tests must also run while somebody is playing.
    command: `npm run dev -- --port ${PORT} --strictPort --bypass-lock`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
  },
});
