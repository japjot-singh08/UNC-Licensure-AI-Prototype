import { defineConfig } from "vitest/config";
export default defineConfig({test:{include:["scripts/gemini-diagnostic.test.ts"],testTimeout:20000,fileParallelism:false}});
