import { it, expect } from "vitest";
import fs from "node:fs";
import { chat } from "../lib/chat";
import { catalog, lookup } from "../lib/db";
it("all official jurisdictions retain their source values across common case and abbreviation forms", () => {
  const pid = "CNSL-MA-CGMH-M-";
  const results = catalog().jurisdictions.flatMap((j) =>
    [
      `in ${j.abbreviation}`,
      `in ${j.abbreviation.toLowerCase()}`,
      `for ${j.abbreviation}`,
      `in ${j.name.toUpperCase()}`,
    ].map((suffix) => {
      const prompt = `Check ${pid} ${suffix}.`;
      const reply = chat(prompt);
      const expected = lookup(pid, j.id)!;
      const correct =
        reply.records?.length === 1 &&
        [
          "id",
          "jurisdiction",
          "raw",
          "enrollment",
          "disclosure",
          "determinationSource",
        ].every(
          (field) =>
            (reply.records![0] as any)[field] === (expected as any)[field],
        );
      return {
        prompt,
        expectedJurisdiction: j.name,
        correct: !!correct,
        ...(correct ? {} : { reply }),
      };
    }),
  );
  fs.writeFileSync(
    "reports/overnight/jurisdiction-variants.json",
    JSON.stringify(
      {
        attempts: results.length,
        passed: results.filter((x) => x.correct).length,
        results,
      },
      null,
      2,
    ),
  );
  expect(results.filter((x) => !x.correct)).toEqual([]);
});
