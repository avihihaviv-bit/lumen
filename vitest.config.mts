import { defineConfig } from "vitest/config";
import path from "node:path";
export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      // Server modules import "server-only" to keep them out of client bundles; tests run on the server.
      "server-only": path.resolve(__dirname, "tests/stubs/server-only.ts"),
    },
  },
  oxc: { jsx: { runtime: "automatic" } },
  test: { include: ["tests/**/*.test.{ts,tsx}"], environment: "node" },
});
