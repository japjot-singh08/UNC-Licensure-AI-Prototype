import { it, expect, vi, afterEach } from "vitest";
import { chat } from "../lib/chat";
import { answerWithInterpretation } from "../lib/interpretation";
import { catalog, lookup } from "../lib/db";
afterEach(() => vi.unstubAllGlobals());
const prompt =
  "I'm pursuing the Tax Accounting concentration in the Master of Accountancy. What does the datastore say for the Lone Star State?";
it("answers the screenshot wording locally without spending a Gemini call", async () => {
  const fetcher = vi.fn(() => {
    throw Error("No external call permitted");
  });
  const reply = await answerWithInterpretation(
    prompt,
    { programIds: [], jurisdictionIds: [], pendingIds: [] },
    "gemini",
    { fetcher },
  );
  const texas = catalog().jurisdictions.find((j) => j.name === "Texas")!;
  expect(reply.kind).toBe("answer");
  expect(reply.interpretation).toBe("local");
  expect(reply.records).toEqual([lookup("ACCT-MACC-TAXX-M-", texas.id)]);
  expect(fetcher).not.toHaveBeenCalled();
});
it.each([
  ["Tax Accounting", "ACCT-MACC-TAXX-M-"],
  ["Individualized Accounting", "ACCT-MACC-INDV-M-"],
  ["Professional Accounting", "ACCT-MACC-PRAC-M-"],
  ["Financial Accounting/Auditing", "ACCT-MACC-FNAA-M-"],
])(
  "resolves reordered %s concentration with the correct credential",
  (name, id) => {
    const reply = chat(
      `I'm pursuing the ${name} concentration in the Master of Accountancy. Check Texas.`,
    );
    expect(reply.records?.map((r) => r.id)).toEqual([id]);
    expect(reply.records?.[0].jurisdiction).toBe("Texas");
  },
);
it("does not guess an unsupported concentration or wrong credential", () => {
  for (const message of [
    "I'm pursuing the Forensic Accounting concentration in the Master of Accountancy in Texas",
    "Bachelor of Arts in Tax Accounting in Texas",
  ]) {
    expect(chat(message).records?.length ?? 0).toBe(0);
  }
});
