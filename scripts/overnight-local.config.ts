import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    include: ["scripts/overnight-local.test.ts"],
    testTimeout: 240000,
    fileParallelism: false,
  },
});
