import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3100);

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  projects: [
    { name: "mobile", use: { ...devices["Pixel 7"] } },
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: {
    command: `pnpm build && pnpm start -p ${PORT}`,
    port: PORT,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
    env: {
      DATABASE_DRIVER: "pglite",
      PGLITE_DATA_DIR: "memory://",
      STORAGE_DRIVER: "local",
      RATE_LIMIT_SCALE: "100",
      LOCAL_STORAGE_DIR: ".data/e2e-storage",
      APP_URL: `http://localhost:${PORT}`,
      // Throwaway test-only values: production mode requires these secrets to be present.
      SIGNING_SECRET: "e2e-signing-secret-not-for-production-use",
      CRON_SECRET: "e2e-cron-secret-not-for-production-use-0000",
    },
  },
});
