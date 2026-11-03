import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    include: ["scripts/overnight-chains.test.ts"],
    testTimeout: 120000,
    fileParallelism: false,
  },
});
