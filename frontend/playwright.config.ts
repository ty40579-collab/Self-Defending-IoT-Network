import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 30000,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:5000",
    ...devices["Desktop Chrome"],
    headless: true,
  },
});
