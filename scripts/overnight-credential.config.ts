import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    include: ["tests/credential-safety.test.ts"],
    testTimeout: 30000,
  },
});
