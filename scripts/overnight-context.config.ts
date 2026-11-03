import { defineConfig } from "vitest/config";
export default defineConfig({
  test: { include: ["tests/context-safety.test.ts"], testTimeout: 30000 },
});
