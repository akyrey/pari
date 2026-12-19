import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // `server-only` throws outside React Server Components; tests run server code directly.
      "server-only": fileURLToPath(new URL("./src/test/server-only-stub.ts", import.meta.url)),
    },
  },
  test: {
    include: ["src/**/*.test.{ts,tsx}"],
    environment: "node",
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      // Feature components and routes are exercised by Playwright E2E (see DECISIONS D11);
      // unit coverage targets logic, data access and UI primitives.
      exclude: [
        "src/**/*.test.{ts,tsx}",
        "src/app/**",
        "src/**/*.d.ts",
        "src/components/{event,expenses,families,home,settlement}/**/*.tsx",
        // Browser-only glue (canvas codec, server-action wiring), exercised by E2E (D16).
        "src/components/attachments/**",
        "src/db/schema.ts",
        "src/test/**",
      ],
      thresholds: { lines: 80, branches: 80, functions: 80, statements: 80 },
    },
  },
});
