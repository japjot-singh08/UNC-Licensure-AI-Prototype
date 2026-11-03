import { it, expect } from "vitest";
import { chat } from "../lib/chat";
import { resolveIntent, type InterpretedIntent } from "../lib/interpretation";
it.each(["status", "program_id"] as const)(
  "%s metadata preserves an unchanged selected jurisdiction for source followup",
  (intent) => {
    const original = chat("Mental Health Counseling in California");
    const interpretation: InterpretedIntent = {
      intent,
      programQueries: [],
      jurisdictionQueries: [],
      usePreviousProgram: true,
      usePreviousJurisdiction: false,
      needsClarification: false,
    };
    const reply = resolveIntent(interpretation, original.context, {
      kind: "clarify",
      text: "Synthetic offline fallback",
      context: original.context,
    });
    expect(reply.records).toBeUndefined();
    expect(reply.context.jurisdictionIds).toEqual(["california"]);
    const followup = chat("Show the source only.", reply.context);
    expect(followup.text).toContain("OFFICIAL_DATASTORE!S21");
    expect(followup.records).toBeUndefined();
  },
);
