import { it, expect } from "vitest";
import fs from "node:fs";
import { catalog, lookup } from "../lib/db";
import { intentSchema, resolveIntent } from "../lib/interpretation";
it("offline metadata and source intents stay grounded across the complete catalog", () => {
  const { programs } = catalog();
  const empty = { programIds: [], jurisdictionIds: [], pendingIds: [] };
  const fallback = {
    kind: "clarify" as const,
    text: "Synthetic offline fallback",
    context: empty,
  };
  const results: {
    id: string;
    intent: string;
    query: string;
    correct: boolean;
    reply?: unknown;
  }[] = [];
  for (const p of programs) {
    for (const intent of [
      "program_id",
      "status",
      "source",
      "lookup",
    ] as const) {
      const extracted = intentSchema.parse({
        intent,
        programQueries: [p.id],
        jurisdictionQueries: ["source", "lookup"].includes(intent)
          ? ["California"]
          : [],
        usePreviousProgram: false,
        usePreviousJurisdiction: false,
        needsClarification: false,
      });
      const reply = resolveIntent(extracted, empty, fallback),
        expected = lookup(p.id, "california")!;
      let correct = false;
      if (intent === "program_id")
        correct = reply.text === p.id && !reply.records?.length;
      if (intent === "status")
        correct =
          reply.text.includes(
            p.inactive
              ? "Inactive (historical record)"
              : "Active according to the imported snapshot",
          ) && !reply.records?.length;
      if (intent === "source")
        correct =
          !reply.records?.length &&
          reply.text.includes(expected.determinationSource) &&
          reply.text.includes(expected.enrollmentSource || "Not recorded") &&
          reply.text.includes(expected.disclosureSource || "Not recorded");
      if (intent === "lookup")
        correct =
          reply.records?.length === 1 &&
          [
            "id",
            "raw",
            "enrollment",
            "disclosure",
            "determinationSource",
          ].every(
            (k) => (reply.records![0] as any)[k] === (expected as any)[k],
          );
      results.push({
        id: p.id,
        intent,
        query: p.id,
        correct,
        ...(correct ? {} : { reply }),
      });
    }
    for (const intent of ["program_id", "status"] as const) {
      const extracted = intentSchema.parse({
        intent,
        programQueries: [p.name],
        jurisdictionQueries: [],
        usePreviousProgram: false,
        usePreviousJurisdiction: false,
        needsClarification: false,
      });
      const reply = resolveIntent(extracted, empty, fallback);
      const matches = programs.filter((other) => other.name === p.name);
      const correct =
        matches.length > 1
          ? reply.kind === "clarify" &&
            !reply.records?.length &&
            JSON.stringify(reply.choices?.map((c) => c.id).sort()) ===
              JSON.stringify(matches.map((c) => c.id).sort())
          : intent === "program_id"
            ? reply.text === p.id && !reply.records?.length
            : reply.text.includes(
                p.inactive
                  ? "Inactive (historical record)"
                  : "Active according to the imported snapshot",
              ) && !reply.records?.length;
      results.push({
        id: p.id,
        intent,
        query: p.name,
        correct,
        ...(correct ? {} : { reply }),
      });
    }
  }
  fs.writeFileSync(
    "reports/overnight/intent-catalog.json",
    JSON.stringify(
      {
        offlineSyntheticIntentsOnly: true,
        attempts: results.length,
        passed: results.filter((x) => x.correct).length,
        results,
      },
      null,
      2,
    ),
  );
  expect(results.filter((x) => !x.correct)).toEqual([]);
}, 60000);
