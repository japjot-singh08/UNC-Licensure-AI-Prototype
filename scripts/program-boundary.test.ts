import { it, expect, vi } from "vitest";
import fs from "node:fs";
import { chat, requestSchema } from "../lib/chat";
import { catalog } from "../lib/db";
it("oversized exact-program selections narrow safely without stale pairs", () => {
  const external = vi.fn(() => { throw Error("External requests forbidden"); });
  vi.stubGlobal("fetch", external);
  const { programs } = catalog();
  const results: { group: number; check: string; passed: boolean }[] = [];
  const add = (group: number, check: string, passed: boolean) => results.push({group, check, passed});
  for (let group = 0; group < 20; group++) {
    const selected = programs.slice(group * 9, group * 9 + 9);
    const prior = chat("Compare CNSL-MA-CGMH-M- in California and ADDI-PCER--M- in Texas");
    const reply = chat(`Compare ${selected.map(p => p.id).join(" versus ")} in Alabama`, prior.context);
    add(group, "bounded clarification and no facts", reply.kind === "clarify" && !reply.records?.length && reply.text.includes("at most eight exact programs"));
    add(group, "all nine verified choices and no old pairs", reply.context.pendingIds.length === 9 && selected.every(p => reply.context.pendingIds.includes(p.id)) && !reply.context.programIds.length && !reply.context.lookupPairs);
    add(group, "context accepted by API schema", requestSchema.safeParse({ message: "1", context: reply.context }).success);
    const invalid = chat("99", reply.context);
    add(group, "invalid choice returns no facts", !invalid.records?.length && invalid.context.pendingIds.length === 9);
    const changed = chat("California", reply.context);
    const choice = chat("9", changed.context);
    add(group, "state update then ninth choice", choice.records?.length === 1 && choice.records[0].id === reply.context.pendingIds[8] && choice.records[0].jurisdiction === "California");
    const first = chat("1", reply.context);
    add(group, "first choice retains requested state", first.records?.length === 1 && first.records[0].id === reply.context.pendingIds[0] && first.records[0].jurisdiction === "Alabama");
  }
  fs.writeFileSync("reports/overnight/program-boundary.json", JSON.stringify({ attempts: results.length, passed: results.filter(r => r.passed).length, externalCalls: external.mock.calls.length, results }, null, 2));
  vi.unstubAllGlobals();
  expect(results.filter(r => !r.passed)).toEqual([]);
  expect(external).not.toHaveBeenCalled();
});
