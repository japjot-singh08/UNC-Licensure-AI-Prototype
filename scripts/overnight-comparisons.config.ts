import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    include: ["scripts/overnight-comparisons.test.ts"],
    testTimeout: 30000,
  },
});
