import { it, expect } from "vitest";
import { chat } from "../lib/chat";
import { resolveIntent, type InterpretedIntent } from "../lib/interpretation";
it.each(["source", "program_id", "status"] as const)(
  "%s followup retains the exact prior comparison scope",
  (intent) => {
    const first = chat(
      "Compare Mental Health Counseling in California with Addiction Counseling certificate in North Carolina.",
    );
    const message =
      intent === "source"
        ? "Please cite those records."
        : intent === "program_id"
          ? "What are their IDs?"
          : "Are they still offered?";
    const extracted: InterpretedIntent = {
      intent,
      programQueries: [],
      jurisdictionQueries: [],
      usePreviousProgram: true,
      usePreviousJurisdiction: intent === "source",
      needsClarification: false,
    };
    const reply = resolveIntent(
      extracted,
      first.context,
      chat(message, first.context),
      message,
    );
    expect(reply.kind).toBe(intent === "status" ? "info" : "answer");
    expect(reply.records).toBeUndefined();
    expect(reply.context.lookupPairs).toEqual(first.context.lookupPairs);
    if (intent === "source") {
      expect(reply.text.split("\n")).toHaveLength(2);
      expect(reply.text).toContain("OFFICIAL_DATASTORE!S21");
      expect(reply.text).toContain("OFFICIAL_DATASTORE!AX16");
      expect(reply.text).not.toContain("OFFICIAL_DATASTORE!S16");
    } else if (intent === "program_id")
      expect(reply.text.split("\n").sort()).toEqual(
        ["ADDI-PCER--M-", "CNSL-MA-CGMH-M-"].sort(),
      );
    else
      expect(
        reply.text.match(/Active according to the imported snapshot/g),
      ).toHaveLength(2);
  },
);
