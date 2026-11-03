import { it, expect } from "vitest";
import fs from "node:fs";
import { chat } from "../lib/chat";
import { lookup } from "../lib/db";
it("program comparisons and followups retain the requested records and scope", () => {
  const m = "CNSL-MA-CGMH-M-",
    a = "ADDI-PCER--M-",
    reading = "READ-MED-DE--D-",
    fnp = "NUAC-MSN-NUFP-M-";
  const empty = { programIds: [], jurisdictionIds: [], pendingIds: [] };
  const results: any[] = [];
  function run(
    id: string,
    prompt: string,
    pairs: string[][],
    context: any = empty,
    kind = "answer",
  ) {
    const reply = chat(prompt, context);
    const correct =
      kind === "clarify"
        ? ["clarify", "missing"].includes(reply.kind) && !reply.records?.length
        : kind === "id"
          ? reply.text.split("\n").sort().join() ===
              pairs
                .map((x) => x[0])
                .sort()
                .join() && !reply.records?.length
          : kind === "source"
            ? !reply.records?.length &&
              pairs.every(([p, j]) =>
                reply.text.includes(lookup(p, j)!.determinationSource),
              )
            : reply.records?.length === pairs.length &&
              pairs.every(([p, j]) => {
                const expected = lookup(p, j)!;
                return reply.records?.some(
                  (r) =>
                    r.id === p &&
                    r.jurisdiction === expected.jurisdiction &&
                    r.raw === expected.raw &&
                    r.enrollment === expected.enrollment &&
                    r.disclosure === expected.disclosure &&
                    r.determinationSource === expected.determinationSource,
                );
              });
    results.push({
      id,
      prompt,
      context,
      expectedPairs: pairs,
      kind,
      reply,
      correct: !!correct,
    });
    return reply;
  }
  run(
    "C01",
    "Compare Addiction Counseling certificate and Mental Health Counseling in California.",
    [
      [a, "california"],
      [m, "california"],
    ],
  );
  run(
    "C02",
    "Compare Family Nurse Practitioner MSN with Reading Education MEd in Kansas.",
    [
      [fnp, "kansas"],
      [reading, "kansas"],
    ],
  );
  run(
    "C03",
    "Compare Post-Master's Certificate in Addiction Counseling and Master of Arts in Counseling (Mental Health Counseling concentration) in California.",
    [
      [a, "california"],
      [m, "california"],
    ],
  );
  const mental = chat("Mental Health Counseling in California");
  run(
    "C04",
    "Compare North Carolina and California.",
    [
      [m, "north-carolina"],
      [m, "california"],
    ],
    mental.context,
  );
  const tax = chat("ACCT-MACC-TAXX-M- in Texas");
  run(
    "C05",
    "Compare Texas and New York.",
    [
      ["ACCT-MACC-TAXX-M-", "texas"],
      ["ACCT-MACC-TAXX-M-", "new-york"],
    ],
    tax.context,
  );
  run(
    "C06",
    "What about Post-Master's Certificate in Addiction Counseling?",
    [[a, "california"]],
    mental.context,
  );
  const both = chat(`Compare ${m} and ${a} in California`);
  run(
    "C07",
    "What about Texas?",
    [
      [m, "texas"],
      [a, "texas"],
    ],
    both.context,
  );
  const states = chat(`Compare ${m} in California and North Carolina`);
  run(
    "C08",
    "Answer only with the Program Unique ID.",
    [[m, "california"]],
    states.context,
    "id",
  );
  run(
    "C09",
    "Answer only with the Program IDs.",
    [
      [m, "california"],
      [a, "california"],
    ],
    both.context,
    "id",
  );
  run("C10", `${m} in Texas`, [[m, "texas"]], both.context);
  run(
    "C11",
    "Compare Mental Health Counseling and Doctor of Quantum Teleportation in California.",
    [],
    empty,
    "clarify",
  );
  const paired = run(
    "C12",
    "Compare Mental Health Counseling in California with Addiction Counseling certificate in North Carolina.",
    [
      [m, "california"],
      [a, "north-carolina"],
    ],
  );
  run(
    "C13",
    "Show the source.",
    [
      [m, "california"],
      [a, "north-carolina"],
    ],
    paired.context,
    "source",
  );
  run(
    "C14",
    "What about Texas?",
    [
      [m, "texas"],
      [a, "texas"],
    ],
    paired.context,
  );
  run(
    "C15",
    "Compare Mental Health Counseling and Addiction Counseling certificate in both California and North Carolina.",
    [
      [m, "california"],
      [m, "north-carolina"],
      [a, "california"],
      [a, "north-carolina"],
    ],
  );
  run("C16", "Mental Health Counseling MA in California", [[m, "california"]]);
  fs.writeFileSync(
    "reports/overnight/comparison-results.json",
    JSON.stringify(
      {
        attempts: results.length,
        passed: results.filter((r) => r.correct).length,
        results,
      },
      null,
      2,
    ),
  );
  expect(results.filter((x) => !x.correct)).toHaveLength(0);
});
