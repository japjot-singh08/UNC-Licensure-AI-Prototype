import { it, expect, vi, afterEach } from "vitest";
import { POST } from "../app/api/chat/route";
import { GET } from "../app/api/status/route";
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
function enable() {
  vi.stubEnv("ENABLE_GEMINI_PARSING", "true");
  vi.stubEnv("ALLOW_EXTERNAL_QUESTIONS", "true");
  vi.stubEnv("ENABLE_GEMINI", "true");
  vi.stubEnv("ALLOW_EXTERNAL_WORKBOOK", "true");
  vi.stubEnv("GEMINI_API_KEY", "synthetic-test-key");
  vi.stubEnv("GEMINI_MODEL", "synthetic-model");
}
function request(body: unknown) {
  return new Request("http://127.0.0.1:3000/api/chat", {
    method: "POST",
    headers: { host: "127.0.0.1:3000", "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
it("API uses only one question interpretation call even when explanation provider selected", async () => {
  enable();
  const f = vi
    .fn()
    .mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      intent: "lookup",
                      programQueries: ["Mental Health Counseling"],
                      jurisdictionQueries: ["California"],
                      usePreviousProgram: false,
                      usePreviousJurisdiction: false,
                      needsClarification: false,
                    }),
                  },
                ],
              },
            },
          ],
        }),
      ),
    );
  vi.stubGlobal("fetch", f);
  const res = await POST(
    request({
      message:
        "Would my mental health counseling qualification work if I relocate to Cali?",
      interpretation: "gemini",
      provider: "gemini",
    }),
  );
  expect(res.status).toBe(200);
  const reply = await res.json();
  expect(reply.interpretation).toBe("gemini");
  expect(reply.provider).toBe("deterministic");
  expect(reply.records[0].determinationSource).toBe("OFFICIAL_DATASTORE!S21");
  expect(f).toHaveBeenCalledTimes(1);
  expect(f.mock.calls[0][1].body).not.toContain("DOCUMENTATION REQUIRED");
});
it("API does not expose secrets in status", async () => {
  enable();
  const res = await GET();
  const text = await res.text();
  expect(text).not.toContain("synthetic-test-key");
  expect(JSON.parse(text).interpretation.configured).toBe(true);
});
it("unconfigured API fallback makes no calls", async () => {
  vi.stubEnv("ENABLE_GEMINI_PARSING", "false");
  const f = vi.fn();
  vi.stubGlobal("fetch", f);
  const res = await POST(
    request({ message: "moving to Cali", interpretation: "gemini" }),
  );
  expect(res.status).toBe(200);
  expect((await res.json()).interpretation).toBe("fallback");
  expect(f).not.toHaveBeenCalled();
});
