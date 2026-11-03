import { defineConfig } from "vitest/config";
export default defineConfig({test:{include:["scripts/gemini-diagnostic.test.ts"],testTimeout:35000,fileParallelism:false}});
