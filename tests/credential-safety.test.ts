import { it, expect } from "vitest";
import fs from "node:fs";
import { chat, resolvePrograms } from "../lib/chat";
import { catalog } from "../lib/db";
it("credential and concentration wording cannot silently substitute another credential", () => {
  const { programs } = catalog();
  const cases = [
    ["PhD in Mental Health Counseling in California", false],
    ["Doctorate in Mental Health Counseling in California", false],
    ["Bachelor of Mental Health Counseling in California", false],
    ["Graduate Certificate in Mental Health Counseling in California", false],
    ["Master of Arts in Dance in Alaska", false],
    ["Bachelor of Science in Addiction Counseling in California", false],
    ["Master of Architecture in Advanced Standing in California", true],
    [
      "Master of Arts in Counseling Mental Health Counseling concentration in California",
      true,
    ],
    ["Post-Master's Certificate in Addiction Counseling in California", true],
    [
      "Master of Arts in Counseling Addiction Counseling concentration in California",
      true,
    ],
  ];
  const results: any[] = cases.map(([prompt, supported]) => {
    const reply = chat(prompt as string);
    return {
      prompt,
      supported,
      reply,
      correct: supported
        ? !!reply.records?.length
        : !reply.records?.length && !reply.choices?.length,
    };
  });
  const requests = [
    "PhD in Mental Health Counseling",
    "Doctorate in Mental Health Counseling",
    "Graduate Certificate in Mental Health Counseling",
    "Master of Arts in Dance",
  ];
  for (const prompt of requests) {
    const r = resolvePrograms(prompt, programs);
    results.push({
      prompt,
      supported: false,
      reply: {
        kind: "resolution",
        text: JSON.stringify(
          r.matches.map((x) => ({ id: x.id, degree: x.degree })),
        ),
        context: { programIds: [], jurisdictionIds: [], pendingIds: [] },
      },
      correct: !r.matches.length,
    });
  }
  fs.writeFileSync(
    "reports/overnight/credential-results.json",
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
  expect(results.filter((x) => !x.correct)).toHaveLength(0);
});
