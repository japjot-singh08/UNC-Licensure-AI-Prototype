import { it, expect, vi, afterEach } from "vitest";
import { POST } from "../app/api/chat/route";

afterEach(() => vi.unstubAllGlobals());
const m = "CNSL-MA-CGMH-M-",
  a = "ADDI-PCER--M-";
const context = {
  programIds: [m, a],
  jurisdictionIds: ["california", "north-carolina"],
  pendingIds: [],
  lookupPairs: [
    { programId: m, jurisdictionId: "california" },
    { programId: a, jurisdictionId: "north-carolina" },
  ],
};
const request = (c: unknown) =>
  new Request("http://127.0.0.1:3000/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json", host: "127.0.0.1:3000" },
    body: JSON.stringify({
      message: "Show the source only.",
      context: c,
      provider: "deterministic",
      interpretation: "local",
    }),
  });
it("pair context keeps its two citation pairs and makes no external calls", async () => {
  const f = vi.fn(() => {
    throw Error("Unexpected external call");
  });
  vi.stubGlobal("fetch", f);
  const res = await POST(request(context));
  expect(res.status).toBe(200);
  const reply = await res.json();
  expect(reply.text.split("\n")).toHaveLength(2);
  expect(reply.text).toContain("OFFICIAL_DATASTORE!S21");
  expect(reply.text).toContain("OFFICIAL_DATASTORE!AX16");
  expect(reply.text).not.toContain("OFFICIAL_DATASTORE!S16");
  expect(f).not.toHaveBeenCalled();
});
it.each([
  {
    ...context,
    lookupPairs: [
      ...context.lookupPairs,
      { programId: m, jurisdictionId: "california", raw: "Yes, guaranteed" },
    ],
  },
  { ...context, lookupPairs: Array(65).fill(context.lookupPairs[0]) },
  { ...context, programIds: Array(9).fill(m) },
  { ...context, jurisdictionIds: Array(9).fill("california") },
  {
    ...context,
    lookupPairs: [{ programId: null, jurisdictionId: "california" }],
  },
  { ...context, pendingIds: Array(301).fill(m) },
])("rejects malformed or excessive conversation context %#", async (c) => {
  const res = await POST(request(c));
  expect(res.status).toBe(400);
  expect((await res.json()).records).toBeUndefined();
});
it("unknown client identifiers cannot create fabricated source records", async () => {
  const res = await POST(
    request({
      programIds: ["FAKE-PROGRAM"],
      jurisdictionIds: ["atlantis"],
      pendingIds: [],
      lookupPairs: [{ programId: "FAKE-PROGRAM", jurisdictionId: "atlantis" }],
    }),
  );
  expect(res.status).toBe(200);
  const reply = await res.json();
  expect(reply.kind).toBe("missing");
  expect(reply.records).toBeUndefined();
  expect(reply.text).not.toContain("OFFICIAL_DATASTORE!");
  expect(reply.context.programIds).toEqual([]);
  expect(reply.context.jurisdictionIds).toEqual([]);
});
