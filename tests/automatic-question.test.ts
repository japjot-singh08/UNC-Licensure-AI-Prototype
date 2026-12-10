import { it, expect, vi, afterEach } from "vitest";
import { POST } from "../app/api/chat/route";
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
function req(message: string, extras = {}) {
  return new Request("http://localhost:3000/api/chat", {
    method: "POST",
    headers: { host: "localhost:3000", "Content-Type": "application/json" },
    body: JSON.stringify({ message, ...extras }),
  });
}
it("automatically interprets an unresolved misspelling without a mode selected, but verifies the result locally", async () => {
  vi.stubEnv("ENABLE_GEMINI_PARSING", "true");
  vi.stubEnv("ALLOW_EXTERNAL_QUESTIONS", "true");
  vi.stubEnv("GEMINI_API_KEY", "synthetic-key");
  vi.stubEnv("GEMINI_MODEL", "synthetic-model");
  const output = {
    intent: "lookup",
    programQueries: ["Mental Health Counseling"],
    jurisdictionQueries: ["California"],
    usePreviousProgram: false,
    usePreviousJurisdiction: false,
    needsClarification: false,
  };
  const f = vi
    .fn()
    .mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            { content: { parts: [{ text: JSON.stringify(output) }] } },
          ],
        }),
      ),
    );
  vi.stubGlobal("fetch", f);
  const response = await POST(
    req("mentl hlth counsllng if i move to cali?", {
      interpretation: "local",
      provider: "gemini",
    }),
  );
  const data = await response.json();
  expect(response.status).toBe(200);
  expect(f).toHaveBeenCalledTimes(1);
  expect(data.interpretation).toBe("gemini");
  expect(data.provider).toBe("deterministic");
  expect(data.records[0]).toMatchObject({
    id: "CNSL-MA-CGMH-M-",
    jurisdiction: "California",
    determinationSource: "OFFICIAL_DATASTORE!S21",
  });
  expect(f.mock.calls[0][1].body).not.toContain("DOCUMENTATION REQUIRED");
});
it("a clear question answers without any external call regardless of legacy provider settings", async () => {
  const f = vi.fn();
  vi.stubGlobal("fetch", f);
  const response = await POST(
    req("Does Mental Health Counseling meet requirements in California?", {
      provider: "gemini",
    }),
  );
  const data = await response.json();
  expect(data.records).toHaveLength(1);
  expect(data.interpretation).toBe("local");
  expect(f).not.toHaveBeenCalled();
});
