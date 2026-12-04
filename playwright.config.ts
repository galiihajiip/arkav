import { defineConfig, devices } from "@playwright/test";

// Runs against the Docker stack (`make up`). Caddy uses a local CA, so certificate errors are ignored in tests only.
export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: { baseURL: process.env.REGAIN_BASE_URL ?? "https://localhost", ignoreHTTPSErrors: true, trace: "retain-on-failure" },
  projects: [
    // --ignore-certificate-errors also covers the service-worker script fetch (ignoreHTTPSErrors does not), so the PWA's
    // service worker really registers under Caddy's local CA in tests.
    { name: "desktop-chromium", use: { ...devices["Desktop Chrome"], locale: "id-ID", launchOptions: { args: ["--ignore-certificate-errors"] } } },
    { name: "phone-webkit", use: { ...devices["iPhone 15"], locale: "en-US" } },
    { name: "tablet-chromium", use: { ...devices["Galaxy Tab S9"], locale: "id-ID", launchOptions: { args: ["--ignore-certificate-errors"] } } },
  ],
});
