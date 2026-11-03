import { it, expect } from "vitest";
import fs from "node:fs";
import { chat } from "../lib/chat";
it("cannot replace an unsupported location in one comparison clause with another clause's state", () => {
  const prompts = [
    "Compare Mental Health Counseling in Atlantis with Addiction Counseling certificate in North Carolina.",
    "Compare Mental Health Counseling in Paris France with Addiction Counseling certificate in North Carolina.",
    "Compare Mental Health Counseling in Cali with Addiction Counseling certificate in North Carolina.",
    "Compare Mental Health Counseling for Atlantis with Addiction Counseling certificate for North Carolina.",
    "Compare Mental Health Counseling and Addiction Counseling certificate in Atlantis.",
  ];
  const results = prompts.map((prompt) => {
    const reply = chat(prompt);
    return {
      prompt,
      reply,
      correct:
        !reply.records?.length && ["clarify", "missing"].includes(reply.kind),
    };
  });
  fs.writeFileSync(
    "reports/overnight/comparison-location-safety.json",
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

it("both programs does not mean every program in both states", () => {
  const reply = chat(
    "Compare both Mental Health Counseling in California and Addiction Counseling certificate in North Carolina.",
  );
  fs.writeFileSync(
    "reports/overnight/comparison-program-pairs.json",
    JSON.stringify(
      {
        prompt:
          "Compare both Mental Health Counseling in California and Addiction Counseling certificate in North Carolina.",
        reply,
      },
      null,
      2,
    ),
  );
  expect(reply.records?.map((r) => [r.id, r.jurisdiction])).toEqual([
    ["CNSL-MA-CGMH-M-", "California"],
    ["ADDI-PCER--M-", "North Carolina"],
  ]);
});

it("a masked official program name after for is not an unknown place", () => {
  const reply = chat(
    "Compare enrollment for Post-Master's Certificate in Addiction Counseling with Master of Arts in Counseling (Mental Health Counseling concentration) in California.",
  );
  expect(reply.records).toHaveLength(2);
  expect(reply.records?.every((r) => r.jurisdiction === "California")).toBe(
    true,
  );
});
