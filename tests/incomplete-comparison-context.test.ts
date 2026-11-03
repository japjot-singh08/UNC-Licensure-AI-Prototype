import { it, expect, vi, afterEach } from "vitest";
import { chat } from "../lib/chat";
import { answerWithInterpretation, ParsingBudget } from "../lib/interpretation";
afterEach(() => vi.unstubAllEnvs());
it.each([
  "Compare Mental Health Counseling in Atlantis with Addiction Counseling certificate in North Carolina.",
  "Compare Mental Health Counseling for Atlantis with Addiction Counseling certificate for North Carolina.",
  "Compare Mental Health Counseling in California and Doctor of Quantum Teleportation in North Carolina.",
])(
  "incomplete comparison cannot leave a partial location for a subsequent program-only request: %s",
  (question) => {
    const first = chat("Mental Health Counseling in California");
    const incomplete = chat(question, first.context);
    expect(incomplete.records).toBeUndefined();
    const followup = chat("Mental Health Counseling", incomplete.context);
    expect(followup.records).toBeUndefined();
    expect(followup.context.jurisdictionIds).toEqual([]);
  },
);
it("AI cannot reuse a state that the incomplete local comparison invalidated", async () => {
  for (const [key, value] of Object.entries({
    ENABLE_GEMINI_PARSING: "true",
    ALLOW_EXTERNAL_QUESTIONS: "true",
    GEMINI_API_KEY: "synthetic-test-key",
    GEMINI_MODEL: "synthetic-model",
  }))
    vi.stubEnv(key, value);
  const intent = {
    intent: "compare",
    programQueries: [
      "Mental Health Counseling",
      "Addiction Counseling certificate",
    ],
    jurisdictionQueries: [],
    usePreviousProgram: false,
    usePreviousJurisdiction: true,
    needsClarification: false,
  };
  const reply = await answerWithInterpretation(
    "Compare Mental Health Counseling for Atlantis with Addiction Counseling certificate for North Carolina.",
    chat("Mental Health Counseling in California").context,
    "gemini",
    {
      budget: new ParsingBudget(),
      fetcher: async () =>
        new Response(
          JSON.stringify({
            candidates: [
              { content: { parts: [{ text: JSON.stringify(intent) }] } },
            ],
          }),
        ),
    },
  );
  expect(reply.records).toBeUndefined();
  expect(reply.context.jurisdictionIds).toEqual([]);
});

it("invalid numbered choices never answer and a valid choice uses the changed state", () => {
  const pending = chat("Architecture in California");
  expect(pending.choices).toHaveLength(4);
  const changed = chat("What about Texas?", pending.context);
  expect(changed.choices).toHaveLength(4);
  for (const value of ["0", "5", "Option 999"])
    expect(chat(value, changed.context).records).toBeUndefined();
  const chosen = chat("Option 2", changed.context);
  expect(chosen.records).toHaveLength(1);
  expect(chosen.records![0].id).toBe(changed.context.pendingIds[1]);
  expect(chosen.records![0].jurisdiction).toBe("Texas");
  const unrelated = chat(
    "Mental Health Counseling in California",
    changed.context,
  );
  expect(unrelated.context.pendingIds).toEqual([]);
  expect(chat("2", unrelated.context).records).toBeUndefined();
});
