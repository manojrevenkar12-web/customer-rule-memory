import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": resolve(__dirname, ".") } },
  test: { environment: "node", globals: true, include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"], testTimeout: 60000,
    environmentMatchGlobs: [["tests/**/*.test.tsx", "jsdom"]], setupFiles: ["./tests/setup.ts"] },
});
