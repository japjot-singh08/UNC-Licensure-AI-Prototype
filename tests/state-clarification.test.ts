import { it, expect } from "vitest";
import fs from "node:fs";
import { chat } from "../lib/chat";
import { catalog, lookup } from "../lib/db";
it("a state-only answer completes the prior program clarification", () => {
  const first = chat("Mental Health Counseling");
  expect(first.kind).toBe("clarify");
  const results = catalog().jurisdictions.flatMap((j) =>
    [j.name, j.abbreviation, j.abbreviation.toLowerCase()].map((prompt) => {
      const reply = chat(prompt, first.context),
        expected = lookup("CNSL-MA-CGMH-M-", j.id)!;
      const correct =
        reply.records?.length === 1 &&
        reply.records[0].id === expected.id &&
        reply.records[0].jurisdiction === expected.jurisdiction &&
        reply.records[0].raw === expected.raw &&
        reply.records[0].determinationSource === expected.determinationSource;
      return {
        prompt,
        jurisdiction: j.name,
        correct: !!correct,
        ...(correct ? {} : { reply }),
      };
    }),
  );
  fs.writeFileSync(
    "reports/overnight/state-clarification.json",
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
