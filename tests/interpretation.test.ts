import { afterEach, describe, it, expect, vi } from "vitest";
import {
  answerWithInterpretation,
  extractIntent,
  intentSchema,
  resolveIntent,
  ParsingBudget,
  interpretationConfig,
  type InterpretedIntent,
} from "../lib/interpretation";
import { chat, type Context } from "../lib/chat";
const empty: Context = { programIds: [], jurisdictionIds: [], pendingIds: [] };
const intent = (
  changes: Partial<InterpretedIntent> = {},
): InterpretedIntent => ({
  intent: "lookup",
  programQueries: ["Mental Health Counseling"],
  jurisdictionQueries: ["California"],
  usePreviousProgram: false,
  usePreviousJurisdiction: false,
  needsClarification: false,
  ...changes,
});
const fallback = () => chat("moving to Cali with my qualification", empty);
function enable() {
  vi.stubEnv("ENABLE_GEMINI_PARSING", "true");
  vi.stubEnv("ALLOW_EXTERNAL_QUESTIONS", "true");
  vi.stubEnv("GEMINI_API_KEY", "synthetic-test-key");
  vi.stubEnv("GEMINI_MODEL", "synthetic-model");
}
const response = (output: unknown) =>
  new Response(
    JSON.stringify({
      candidates: [{ content: { parts: [{ text: JSON.stringify(output) }] } }],
    }),
  );
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});
describe("request interpretation and grounding", () => {
  it("unfamiliar phrasing reaches a verified local record", async () => {
    enable();
    const f = vi.fn().mockResolvedValue(response(intent()));
    const r = await answerWithInterpretation(
      "Will my mental health counseling qualification work if I relocate to Cali?",
      empty,
      "gemini",
      { fetcher: f, budget: new ParsingBudget() },
    );
    expect(f).toHaveBeenCalledTimes(1);
    expect(r.interpretation).toBe("gemini");
    expect(r.records?.[0]).toMatchObject({
      id: "CNSL-MA-CGMH-M-",
      jurisdiction: "California",
      determinationSource: "OFFICIAL_DATASTORE!S21",
      category: "alternative_pathway",
    });
  });
  it("clear questions spend no calls", async () => {
    enable();
    const f = vi.fn();
    const r = await answerWithInterpretation(
      "Mental Health Counseling in California",
      empty,
      "gemini",
      { fetcher: f },
    );
    expect(r.interpretation).toBe("local");
    expect(f).not.toHaveBeenCalled();
  });
  it("verified ambiguity is never bypassed by AI", async () => {
    enable();
    const f = vi.fn();
    const r = await answerWithInterpretation(
      "architecture in NC",
      empty,
      "gemini",
      { fetcher: f },
    );
    expect(r.choices).toHaveLength(4);
    expect(f).not.toHaveBeenCalled();
  });
  it("pending choices never invoke a model", async () => {
    enable();
    const f = vi.fn();
    const c = chat("architecture in NC").context;
    await answerWithInterpretation("the good one", c, "gemini", { fetcher: f });
    expect(f).not.toHaveBeenCalled();
  });
  it("local mode never calls AI", async () => {
    enable();
    const f = vi.fn();
    await answerWithInterpretation("moving to Cali", empty, "local", {
      fetcher: f,
    });
    expect(f).not.toHaveBeenCalled();
  });
  it("missing permission disables calls", async () => {
    enable();
    vi.stubEnv("ALLOW_EXTERNAL_QUESTIONS", "false");
    const f = vi.fn();
    const r = await answerWithInterpretation(
      "moving to Cali",
      empty,
      "gemini",
      { fetcher: f },
    );
    expect(r.interpretation).toBe("fallback");
    expect(f).not.toHaveBeenCalled();
  });
  it("no workbook permission is needed for questions-only parsing", () => {
    enable();
    vi.stubEnv("ALLOW_EXTERNAL_WORKBOOK", "false");
    vi.stubEnv("ENABLE_GEMINI", "false");
    expect(interpretationConfig().configured).toBe(true);
  });
  it("schema rejects official claims and extra fields", () => {
    expect(() =>
      intentSchema.parse({ ...intent(), determination: "Yes" }),
    ).toThrow();
    expect(() =>
      intentSchema.parse({ ...intent(), programQueries: ["x".repeat(251)] }),
    ).toThrow();
  });
  it("fabricated program cannot retrieve a record", () => {
    const r = resolveIntent(
      intent({ programQueries: ["Doctor of Veterinary Medicine"] }),
      empty,
      fallback(),
    );
    expect(r.kind).toBe("missing");
    expect(r.records).toBeUndefined();
  });
  it("invented jurisdiction never becomes a supported one", () => {
    const r = resolveIntent(
      intent({ jurisdictionQueries: ["Bermuda"] }),
      empty,
      fallback(),
    );
    expect(r.kind).toBe("missing");
    expect(r.records).toBeUndefined();
  });
  it("AI extraction of a broad program still clarifies locally", () => {
    const r = resolveIntent(
      intent({ programQueries: ["architecture"] }),
      empty,
      fallback(),
    );
    expect(r.kind).toBe("clarify");
    expect(r.choices).toHaveLength(4);
    expect(r.records).toBeUndefined();
  });
  it("fuzzy program requires confirmation", () => {
    const r = resolveIntent(
      intent({ programQueries: ["archtecture"] }),
      empty,
      fallback(),
    );
    expect(r.kind).toBe("clarify");
    expect(r.records).toBeUndefined();
  });
  it("model uncertainty never produces a determination", () => {
    const r = resolveIntent(
      intent({ needsClarification: true }),
      empty,
      fallback(),
    );
    expect(r.kind).toBe("clarify");
    expect(r.records).toBeUndefined();
  });
  it("followup preserves local program without sending its ID", async () => {
    enable();
    const c = chat("mental health counseling in California").context;
    const f = vi.fn().mockResolvedValue(
      response(
        intent({
          programQueries: [],
          jurisdictionQueries: ["Texas"],
          usePreviousProgram: true,
        }),
      ),
    );
    const r = await answerWithInterpretation(
      "Would the same qualification work in the Lone Star State?",
      c,
      "gemini",
      { fetcher: f, budget: new ParsingBudget() },
    );
    expect(r.records?.[0]).toMatchObject({
      id: "CNSL-MA-CGMH-M-",
      jurisdiction: "Texas",
    });
    const body = JSON.parse(f.mock.calls[0][1].body);
    const sent = JSON.stringify(body);
    expect(sent).not.toContain("CNSL-MA");
    expect(sent).not.toContain("OFFICIAL_DATASTORE");
    expect(sent).not.toContain("DOCUMENTATION REQUIRED");
    expect(sent).not.toContain("programIds");
    expect(sent).not.toContain("Mental Health Counseling");
    expect(
      JSON.parse(body.contents[0].parts[0].text).selectionAvailable,
    ).toEqual({ program: true, jurisdiction: true });
  });
  it("state comparison uses independent verified lookups", () => {
    const r = resolveIntent(
      intent({
        intent: "compare",
        jurisdictionQueries: ["California", "North Carolina"],
      }),
      empty,
      fallback(),
    );
    expect(r.records).toHaveLength(2);
    expect(r.records?.map((x) => x.determinationSource)).toEqual([
      "OFFICIAL_DATASTORE!S21",
      "OFFICIAL_DATASTORE!AX21",
    ]);
  });
  it("narrow ID intent returns no repeated explanation", () => {
    const c = chat("mental health counseling CA").context;
    const r = resolveIntent(
      intent({
        intent: "program_id",
        programQueries: [],
        jurisdictionQueries: [],
        usePreviousProgram: true,
      }),
      c,
      fallback(),
    );
    expect(r.text).toBe("CNSL-MA-CGMH-M-");
    expect(r.records).toBeUndefined();
  });
  for (const [name, mock] of [
    ["outage", () => Promise.reject(Error("offline"))],
    [
      "timeout",
      () => Promise.reject(new DOMException("timeout", "TimeoutError")),
    ],
    ["quota", () => Promise.resolve(new Response("{}", { status: 429 }))],
    ["malformed", () => Promise.resolve(response({ bogus: "yes" }))],
    [
      "injection",
      () =>
        Promise.resolve(response({ ...intent(), sql: "DROP TABLE programs" })),
    ],
  ] as const)
    it(name + " falls back without retry", async () => {
      enable();
      const f = vi.fn(mock);
      const r = await answerWithInterpretation(
        "moving to Cali",
        empty,
        "gemini",
        { fetcher: f as typeof fetch, budget: new ParsingBudget() },
      );
      expect(r.interpretation).toBe("fallback");
      expect(f).toHaveBeenCalledTimes(1);
      expect(r.records).toBeUndefined();
    });
  it("budget caps requests and counts failed attempts", async () => {
    enable();
    const b = new ParsingBudget();
    const f = vi.fn().mockRejectedValue(Error("offline"));
    for (let i = 0; i < 12; i++)
      await answerWithInterpretation("moving to Cali", empty, "gemini", {
        fetcher: f,
        budget: b,
      });
    expect(f).toHaveBeenCalledTimes(10);
  });
  it("daily and minute caps reset at their intended boundaries", () => {
    const b = new ParsingBudget();
    const now = Date.UTC(2026, 10, 3);
    for (let block = 0; block < 10; block++)
      for (let i = 0; i < 10; i++)
        expect(b.take(now + block * 61000)).toBe(true);
    expect(b.take(now + 700000)).toBe(false);
    expect(b.take(now + 86400000)).toBe(true);
  });
  it("extractor sends only question and selection availability; bounded output", async () => {
    enable();
    const f = vi.fn().mockResolvedValue(response(intent()));
    await extractIntent("Synthetic question", empty, f);
    const body = JSON.parse(f.mock.calls[0][1].body);
    expect(JSON.parse(body.contents[0].parts[0].text)).toEqual({
      message: "Synthetic question",
      selectionAvailable: { program: false, jurisdiction: false },
    });
    expect(body.generationConfig.maxOutputTokens).toBe(1000);
    expect(f.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });
});

it("AI ambiguity preserves the verified new jurisdiction for selection", () => {
  const r = resolveIntent(
    intent({ programQueries: ["architecture"] }),
    empty,
    fallback(),
  );
  expect(r.context.jurisdictionIds).toEqual(["california"]);
  expect(chat("ARMR-MARCH-ADVS-M-", r.context).records?.[0].jurisdiction).toBe(
    "California",
  );
});
it("status intent stays narrow with existing jurisdiction", () => {
  const c = chat("mental health counseling CA").context;
  const r = resolveIntent(
    intent({
      intent: "status",
      programQueries: [],
      jurisdictionQueries: [],
      usePreviousProgram: true,
      usePreviousJurisdiction: true,
    }),
    c,
    fallback(),
  );
  expect(r.text).toContain("Active according");
  expect(r.records).toBeUndefined();
});

for (const [status, expected] of [
  [503, "temporarily unavailable"],
  [429, "quota or rate limit"],
  [401, "rejected access"],
  [403, "rejected access"],
  [404, "model was not found"],
  [400, "request configuration"],
] as const) {
  it(`provider status ${status} produces a useful safe explanation`, async () => {
    enable();
    const f = vi.fn().mockResolvedValue(new Response("{}", { status }));
    const r = await answerWithInterpretation(
      "moving to Cali",
      empty,
      "gemini",
      { fetcher: f, budget: new ParsingBudget() },
    );
    expect(r.interpretation).toBe("fallback");
    expect(r.interpretationNote).toContain(expected);
    expect(r.interpretationNote).not.toContain("synthetic-test-key");
    expect(f).toHaveBeenCalledTimes(1);
  });
}

it("model cannot restore a previous state after an explicit unresolved location", async () => {
  enable();
  const c = chat("mental health counseling California").context;
  const f = vi
    .fn()
    .mockResolvedValue(
      response(
        intent({
          programQueries: [],
          jurisdictionQueries: [],
          usePreviousProgram: true,
          usePreviousJurisdiction: true,
        }),
      ),
    );
  const r = await answerWithInterpretation(
    "Can I enroll in Paris France?",
    c,
    "gemini",
    { fetcher: f, budget: new ParsingBudget() },
  );
  expect(r.records).toBeUndefined();
  expect(r.context.jurisdictionIds).toEqual([]);
});
it("unknown interpreted program clears a previously selected program", () => {
  const c = chat("mental health counseling California").context;
  const r = resolveIntent(
    intent({ programQueries: ["Doctor of Quantum Teleportation"] }),
    c,
    fallback(),
  );
  expect(r.kind).toBe("missing");
  expect(chat("Can I enroll?", r.context).records).toBeUndefined();
});
it("an unsupported interpreted comparison clears all state selections", () => {
  const c = chat("mental health counseling California").context;
  const r = resolveIntent(
    intent({ intent: "compare", jurisdictionQueries: ["Texas", "France"] }),
    c,
    fallback(),
  );
  expect(r.kind).toBe("missing");
  expect(r.context.jurisdictionIds).toEqual([]);
  expect(chat("Can I enroll?", r.context).records).toBeUndefined();
});
it("AI state nickname followup still preserves the selected program", async () => {
  enable();
  const c = chat("mental health counseling California").context;
  const f = vi
    .fn()
    .mockResolvedValue(
      response(
        intent({
          programQueries: [],
          jurisdictionQueries: ["Texas"],
          usePreviousProgram: true,
        }),
      ),
    );
  const r = await answerWithInterpretation(
    "What about the Lone Star State?",
    c,
    "gemini",
    { fetcher: f, budget: new ParsingBudget() },
  );
  expect(r.records?.[0]).toMatchObject({
    id: "CNSL-MA-CGMH-M-",
    jurisdiction: "Texas",
  });
});


it("allows fifteen seconds for interpretation while keeping one attempt", async () => {
  enable();
  const deadline = vi.spyOn(AbortSignal, "timeout");
  const fetcher = vi.fn().mockResolvedValue(response(intent()));
  await extractIntent("moving to Cali", empty, fetcher);
  expect(deadline).toHaveBeenCalledWith(15000);
  expect(fetcher).toHaveBeenCalledTimes(1);
});
