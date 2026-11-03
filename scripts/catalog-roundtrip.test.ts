import { it, expect, vi } from "vitest";
import fs from "node:fs";
import { chat } from "../lib/chat";
it("CSV reader preserves complete multiline and leading-hyphen identifiers in executable prompts", () => {
  const external = vi.fn(() => {
    throw Error("No external calls allowed");
  });
  vi.stubGlobal("fetch", external);
  const rows = JSON.parse(
    fs.readFileSync(
      "reports/overnight/catalog-roundtrip-fixtures.json",
      "utf8",
    ),
  ) as Record<string, string>[];
  const results = rows.map((row) => {
    const reply = chat(row.Prompt),
      r = reply.records?.[0];
    const correct =
      reply.records?.length === 1 &&
      r?.id === row["Program ID"] &&
      r.name === row["Program name"] &&
      r.jurisdiction === row.Jurisdiction &&
      (r.raw || "") === row["Raw determination"] &&
      r.category === row.Category &&
      (r.enrollment || "Not recorded") === row.Enrollment &&
      (r.disclosure || "Not recorded") === row.Disclosure &&
      r.determinationSource === row["Source cell"];
    return {
      prompt: row.Prompt,
      correct: !!correct,
      ...(correct ? {} : { reply }),
    };
  });
  fs.writeFileSync(
    "reports/overnight/catalog-runtime-roundtrip.json",
    JSON.stringify(
      {
        attempts: results.length,
        passed: results.filter((x) => x.correct).length,
        externalCalls: external.mock.calls.length,
        results,
      },
      null,
      2,
    ),
  );
  vi.unstubAllGlobals();
  expect(results).toHaveLength(7);
  expect(results.filter((x) => !x.correct)).toEqual([]);
  expect(external).not.toHaveBeenCalled();
});
