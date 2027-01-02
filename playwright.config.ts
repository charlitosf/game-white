import { defineConfig, devices } from "@playwright/test";

// It needs the Firebase emulators: `npm run test:e2e` starts them too.
export default defineConfig({
  testDir: "e2e",
  outputDir: "test-results",
  reporter: "list",
  use: {
    ...devices["Pixel 7"],
    baseURL: "http://localhost:5173",
    screenshot: "only-on-failure",
    // To use a browser that is already installed, instead of `npx playwright install`.
    launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined },
  },
  webServer: {
    command: "npx vite --strictPort",
    url: "http://localhost:5173",
    reuseExistingServer: true,
  },
});
