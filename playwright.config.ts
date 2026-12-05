import { defineConfig, devices } from "@playwright/test";

const executablePath = process.env.FITFOOD_CHROMIUM_PATH;
const browser = executablePath ? { launchOptions: { executablePath } } : {};

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: "http://127.0.0.1:4273/fitfood/",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"], ...browser } },
    { name: "mobile", use: { ...devices["Pixel 7"], ...browser } },
    ...(process.env.CI
      ? [
          { name: "firefox", use: { ...devices["Desktop Firefox"] } },
          { name: "webkit", use: { ...devices["Desktop Safari"] } },
        ]
      : []),
  ],
  webServer: {
    command:
      "pnpm exec vite build --outDir dist-e2e && pnpm exec vite preview --outDir dist-e2e --host 127.0.0.1 --port 4273 --strictPort --bypass-lock",
    url: "http://127.0.0.1:4273/fitfood/",
    env: {
      VITE_PUBLIC_BASE: "/fitfood/",
      VITE_SUPABASE_URL: "http://127.0.0.1:54321",
      VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_e2e_fixture",
      VITE_ENABLE_ACCOUNT_DELETION: "true",
    },
    timeout: 30000,
  },
});
