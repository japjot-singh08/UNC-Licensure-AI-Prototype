import { it, expect } from "vitest";
import fs from "node:fs";
import { chat } from "../lib/chat";
import { resolveIntent } from "../lib/interpretation";
it("replay saved Gemini interpretations without further generation", () => {
  const cases = JSON.parse(
    fs.readFileSync("reports/overnight/cases.json", "utf8"),
  );
  const lines = fs
    .readFileSync("reports/overnight/live-results.jsonl", "utf8")
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((x) => JSON.parse(x));
  const results = lines.map((row) => {
    const c = cases.find((c: any) => c.id === row.caseId);
    if (!row.parsed) return { ...row, replayCorrect: false };
    const r = resolveIntent(
      row.parsed,
      c.context,
      chat(c.prompt, c.context),
      c.prompt,
    );
    let correct = false;
    if (c.expectedKind === "answer")
      correct =
        r.records?.length === c.expectedRecords.length &&
        c.expectedRecords.every((e: any) =>
          r.records?.some((a: any) =>
            Object.entries(e)
              .filter(([k]) => k !== "name")
              .every(([k, v]) => a[k] === v),
          ),
        );
    else if (c.expectedKind === "clarify")
      correct =
        r.kind === "clarify" && !r.records?.length && r.choices?.length === 4;
    else if (c.expectedKind === "missing")
      correct = ["missing", "clarify"].includes(r.kind) && !r.records?.length;
    else if (c.expectedKind === "id")
      correct = r.text === c.programIds.join("\n") && !r.records?.length;
    else if (c.expectedKind === "source")
      correct =
        !r.records?.length &&
        c.expectedRecords.every((e: any) =>
          r.text.includes(e.determinationSource),
        );
    else if (c.expectedKind === "status")
      correct = !r.records?.length && /active/i.test(r.text);
    else if (c.expectedKind === "guarantee")
      correct = !r.records?.length && /does not guarantee/i.test(r.text);
    else if (c.expectedKind === "pathway")
      correct = !r.records?.length && /does not directly satisfy/i.test(r.text);
    return {
      attempt: row.attempt,
      caseId: row.caseId,
      round: row.round,
      initialCorrect: row.correct,
      replayCorrect: !!correct,
      reply: r,
    };
  });
  const summary = {
    evaluated: results.length,
    initialCorrect: lines.filter((x) => x.correct).length,
    replayCorrect: results.filter((x) => x.replayCorrect).length,
    additionalGenerationCalls: 0,
    results,
  };
  fs.writeFileSync(
    "reports/overnight/replay-results.json",
    JSON.stringify(summary, null, 2),
  );
  console.log(
    JSON.stringify({
      evaluated: summary.evaluated,
      initialCorrect: summary.initialCorrect,
      replayCorrect: summary.replayCorrect,
    }),
  );
  expect(results.filter((x) => !x.replayCorrect)).toHaveLength(0);
});
