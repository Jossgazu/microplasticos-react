import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  timeout: 240_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  outputDir: "./artifacts/test-results",
  use: {
    baseURL: "http://localhost:7100",
    channel: "chrome",
    viewport: { width: 1440, height: 1000 },
    headless: true,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port 7100",
    url: "http://localhost:7100",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
