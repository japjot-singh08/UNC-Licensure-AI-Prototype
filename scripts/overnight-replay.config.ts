import { defineConfig } from "vitest/config";
export default defineConfig({
  test: { include: ["scripts/overnight-replay.test.ts"], testTimeout: 30000 },
});
