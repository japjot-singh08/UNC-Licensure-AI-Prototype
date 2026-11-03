import { defineConfig } from "vitest/config";
export default defineConfig({
  test: { include: ["scripts/catalog-roundtrip.test.ts"] },
});
