import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    include: ["scripts/overnight-live.test.ts"],
    testTimeout: 900000,
    fileParallelism: false,
  },
});
