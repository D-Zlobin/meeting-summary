import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e-live",
  timeout: 150_000,
  expect: { timeout: 60_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:3108",
    trace: "off",
    locale: "ru-RU"
  },
  webServer: {
    command: "npm run build && npx next start -p 3108",
    url: "http://127.0.0.1:3108",
    reuseExistingServer: false,
    timeout: 180_000
  }
});
