import { it, expect } from "vitest";
import { chat } from "../lib/chat";
import { resolveIntent, type InterpretedIntent } from "../lib/interpretation";
const intent: InterpretedIntent = {
  intent: "compare",
  programQueries: [
    "Mental Health Counseling",
    "Addiction Counseling certificate",
  ],
  jurisdictionQueries: ["California", "North Carolina"],
  usePreviousProgram: false,
  usePreviousJurisdiction: false,
  needsClarification: false,
};
const empty = { programIds: [], jurisdictionIds: [], pendingIds: [] };
it("a normalized flat interpretation cannot invent program/state pair bindings", () => {
  const question =
    "Compare Mental Health Counseling in Cali with Addiction Counseling certificate in North Carolina.";
  const local = chat(question);
  expect(local.clarificationReason).toBe("unresolved_comparison_location");
  const reply = resolveIntent(intent, empty, local, question);
  expect(reply.kind).toBe("clarify");
  expect(reply.records).toBeUndefined();
  expect(reply.context.programIds).toEqual([]);
  expect(reply.context.jurisdictionIds).toEqual([]);
});
it("an explicit request for each program in each state permits all four verified records", () => {
  const question =
    "Compare Mental Health Counseling and Addiction Counseling certificate in each listed jurisdiction: Cali and North Carolina.";
  const reply = resolveIntent(
    intent,
    empty,
    {
      kind: "clarify",
      text: "synthetic unresolved local location",
      context: empty,
      clarificationReason: "unresolved_comparison_location",
    },
    question,
  );
  expect(reply.records).toHaveLength(4);
});
