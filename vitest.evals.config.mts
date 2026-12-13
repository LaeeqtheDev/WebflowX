import { defineConfig } from "vitest/config"
import path from "node:path"

// Evals call the real model, so they live apart from the test suite: slow, costly and not deterministic.
export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: { include: ["evals/**/*.eval.ts"], environment: "node", testTimeout: 120_000, hookTimeout: 120_000 },
})
