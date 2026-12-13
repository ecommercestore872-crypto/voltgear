import { defineConfig, devices } from "@playwright/test";
import { existsSync } from "node:fs";

// Local QA only. Expects the storefront on QA_BASE_URL (default http://127.0.0.1:3000)
// backed by a throwaway or test database. Never point this at production.
const chromePath = process.env.PLAYWRIGHT_CHROMIUM_PATH || (existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined);
const chromium = { browserName: "chromium" as const, launchOptions: { executablePath: chromePath } };
const all = process.env.QA_ALL_BROWSERS === "1";

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  workers: 1,
  fullyParallel: false,
  retries: 0,
  reporter: [["list"], ["json", { outputFile: "../.qa-private/e2e-results.json" }]],
  use: { baseURL: process.env.QA_BASE_URL || "http://127.0.0.1:3000", trace: "off", screenshot: "only-on-failure", locale: "en-PK", timezoneId: "Asia/Karachi" },
  outputDir: "../.qa-private/e2e-artifacts",
  projects: [
    { name: "desktop-chrome", use: { ...devices["Desktop Chrome"], ...chromium, viewport: { width: 1440, height: 900 } } },
    { name: "android-small", use: { ...devices["Galaxy S5"], ...chromium } },
    { name: "iphone-13-emulated", use: { ...devices["iPhone 13"], ...chromium } },
    { name: "tablet-emulated", use: { ...devices["iPad (gen 7)"], ...chromium } },
    ...(all ? [
      { name: "firefox-desktop", use: { ...devices["Desktop Firefox"] } },
      { name: "webkit-iphone", use: { ...devices["iPhone 13"] } },
    ] : []),
  ],
});
