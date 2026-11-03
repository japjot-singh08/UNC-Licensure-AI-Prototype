import { it, expect } from "vitest";
import fs from "node:fs";
import { chat } from "../lib/chat";
it("location and pending-clarification edge cases never reuse stale determinations", () => {
  const c = chat("Mental Health Counseling in California").context;
  const results: any[] = [];
  function check(
    id: string,
    prompt: string,
    context: any,
    accept: (r: any) => boolean,
  ) {
    const reply = chat(prompt, context);
    results.push({ id, prompt, context, reply, correct: accept(reply) });
    return reply;
  }
  for (const p of [
    "Can I enroll in Bermuda?",
    "Can I enroll in Paris, France?",
    "Mental Health Counseling in Paris France",
    "Mental Health Counseling in Georgia (country)",
    "Mental Health Counseling in the country of Georgia",
  ])
    check("unsupported-location", p, c, (r) => !r.records?.length);
  check(
    "Washington DC",
    "Mental Health Counseling in Washington DC",
    c,
    (r) =>
      r.records?.length === 1 &&
      r.records[0].jurisdiction === "District of Columbia",
  );
  check(
    "Washington State",
    "Mental Health Counseling in Washington State",
    c,
    (r) =>
      r.records?.length === 1 && r.records[0].jurisdiction === "Washington",
  );
  const unknown = check(
    "unknown-state first",
    "What about Bermuda?",
    c,
    (r) => !r.records?.length,
  );
  check(
    "unknown-state chained",
    "Can I enroll?",
    unknown.context,
    (r) => !r.records?.length,
  );
  const ontario = check(
    "known unsupported first",
    "What about Ontario?",
    c,
    (r) => !r.records?.length,
  );
  check(
    "known unsupported chained",
    "Can I enroll?",
    ontario.context,
    (r) => !r.records?.length,
  );
  const missing = check(
    "missing-program first",
    "Doctor of Veterinary Medicine in North Carolina",
    c,
    (r) => !r.records?.length,
  );
  check(
    "missing-program chained",
    "Can I enroll?",
    missing.context,
    (r) => !r.records?.length,
  );
  const pending = chat("architecture in NC");
  const changed = check(
    "pending state change",
    "What about California?",
    pending.context,
    (r) =>
      r.kind === "clarify" && r.choices?.length === 4 && !r.records?.length,
  );
  check(
    "pending selection",
    "1",
    changed.context,
    (r) =>
      r.records?.length === 1 &&
      r.records[0].jurisdiction === "California" &&
      r.records[0].id === "ARMR-MARCH-ADVS-M-",
  );
  const falsestate = check(
    "new invalid program with state",
    "Doctor of Quantum Teleportation in Texas",
    c,
    (r) => !r.records?.length,
  );
  check(
    "invalid-program chained",
    "Can I enroll?",
    falsestate.context,
    (r) => !r.records?.length,
  );
  fs.writeFileSync(
    "reports/overnight/context-results.json",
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
  expect(results.filter((r) => !r.correct)).toHaveLength(0);
});
