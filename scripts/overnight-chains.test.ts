import { it, expect, vi } from "vitest";
import fs from "node:fs";
import { chat } from "../lib/chat";
import { catalog, lookup } from "../lib/db";
it("distinct chained comparison conversations keep exact records and reset scope safely", () => {
  const external = vi.fn(() => {
    throw Error("External requests forbidden in this local audit");
  });
  vi.stubGlobal("fetch", external);
  const seed = Number(process.env.UNC_CHAIN_SEED || 20261103),
    count = Number(process.env.UNC_CHAIN_COUNT || 1000);
  let state = seed >>> 0;
  const next = (n: number) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state % n;
  };
  const { programs, jurisdictions } = catalog();
  const cases: unknown[] = [],
    failures: unknown[] = [];
  let checks = 0;
  const fields = [
    "id",
    "jurisdiction",
    "raw",
    "category",
    "enrollment",
    "disclosure",
    "determinationSource",
    "enrollmentSource",
    "disclosureSource",
  ];
  function recordCheck(reply: ReturnType<typeof chat>, pairs: string[][]) {
    return (
      reply.records?.length === pairs.length &&
      pairs.every(([p, j]) => {
        const expected = lookup(p, j)!;
        return reply.records?.some((r) =>
          fields.every((f) => (r as any)[f] === (expected as any)[f]),
        );
      })
    );
  }
  const seen = new Set<string>();
  while (cases.length < count) {
    const p = programs[next(programs.length)],
      q = programs[next(programs.length)];
    const j = jurisdictions[next(jurisdictions.length)],
      k = jurisdictions[next(jurisdictions.length)],
      l = jurisdictions[next(jurisdictions.length)];
    if (p.id === q.id || j.id === k.id || l.id === j.id || l.id === k.id)
      continue;
    const key = [p.id, q.id, j.id, k.id, l.id].join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    const trace: { step: string; correct: boolean; reply?: unknown }[] = [];
    const check = (
      step: string,
      reply: ReturnType<typeof chat>,
      correct: boolean,
    ) => {
      checks++;
      trace.push({ step, correct, ...(correct ? {} : { reply }) });
    };
    let r = chat(`Compare ${p.id} in ${j.name} with ${q.id} in ${k.name}`);
    check(
      "initial exact pairs",
      r,
      !!recordCheck(r, [
        [p.id, j.id],
        [q.id, k.id],
      ]),
    );
    r = chat("Show the source only.", r.context);
    check(
      "source retains pairs",
      r,
      !r.records?.length &&
        r.text.split("\n").length === 2 &&
        [
          [p.id, j.id],
          [q.id, k.id],
        ].every(([a, b]) => r.text.includes(lookup(a, b)!.determinationSource)),
    );
    r = chat("Answer only with the Program Unique ID.", r.context);
    check(
      "IDs retain scope",
      r,
      !r.records?.length &&
        JSON.stringify([...r.context.programIds].sort()) ===
          JSON.stringify([p.id, q.id].sort()) &&
        r.text === r.context.programIds.join("\n"),
    );
    r = chat("Is this program active?", r.context);
    check(
      "status retains both",
      r,
      !r.records?.length &&
        [p, q].every((a) =>
          r.text.includes(
            `${a.name}: ${a.inactive ? "Inactive (historical record)" : "Active according to the imported snapshot"}`,
          ),
        ),
    );
    r = chat(l.abbreviation.toLowerCase(), r.context);
    check(
      "plain state updates both",
      r,
      !!recordCheck(r, [
        [p.id, l.id],
        [q.id, l.id],
      ]),
    );
    r = chat(p.id, r.context);
    check(
      "explicit program narrows scope",
      r,
      !!recordCheck(r, [[p.id, l.id]]),
    );
    r = chat(
      `Compare ${p.id} in Atlantis with ${q.id} in ${j.name}`,
      r.context,
    );
    check(
      "unknown comparison clears scope",
      r,
      !r.records?.length &&
        !r.context.programIds.length &&
        !r.context.jurisdictionIds.length,
    );
    r = chat(p.id, r.context);
    check(
      "program alone asks state",
      r,
      !r.records?.length && !r.context.jurisdictionIds.length,
    );
    r = chat(k.name, r.context);
    check(
      "full state completes fresh scope",
      r,
      !!recordCheck(r, [[p.id, k.id]]),
    );
    const failed = trace.filter((t) => !t.correct);
    cases.push({ key, passed: 9 - failed.length });
    if (failed.length) failures.push({ key, trace });
  }
  fs.writeFileSync(
    `reports/overnight/chains-${seed}.json`,
    JSON.stringify(
      {
        seed,
        conversations: cases.length,
        checks,
        passed:
          checks -
          failures.reduce(
            (n: number, x: any) =>
              n + x.trace.filter((t: any) => !t.correct).length,
            0,
          ),
        externalCalls: external.mock.calls.length,
        cases,
        failures,
      },
      null,
      2,
    ),
  );
  vi.unstubAllGlobals();
  expect(failures).toEqual([]);
  expect(external).not.toHaveBeenCalled();
});
