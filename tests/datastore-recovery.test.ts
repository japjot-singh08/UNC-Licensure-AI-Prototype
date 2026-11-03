import { it, expect, vi, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { POST } from "../app/api/chat/route";
import { GET } from "../app/api/status/route";
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
it.each(["missing", "corrupt", "empty schema"])(
  "fails safely for a %s temporary datastore and recovers",
  async (kind) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "unc-recovery-"));
    const target = path.join(dir, "synthetic.sqlite");
    if (kind === "corrupt")
      fs.writeFileSync(target, "Synthetic invalid SQLite content");
    if (kind === "empty schema") new DatabaseSync(target).close();
    vi.stubEnv("DATABASE_PATH", target);
    vi.stubEnv("ENABLE_OLLAMA", "false");
    const fetcher = vi.fn(() => {
      throw Error("Unexpected external fetch");
    });
    vi.stubGlobal("fetch", fetcher);
    const request = () =>
      new Request("http://127.0.0.1:3000/api/chat", {
        method: "POST",
        headers: { host: "127.0.0.1:3000", "Content-Type": "application/json" },
        body: JSON.stringify({
          message: "Mental Health Counseling in California",
          interpretation: "local",
          provider: "deterministic",
        }),
      });
    try {
      for (const res of [await POST(request()), await GET()]) {
        expect(res.status).toBe(503);
        const text = await res.text();
        const body = JSON.parse(text);
        expect(body.records).toBeUndefined();
        expect(body.error).toBeTypeOf("string");
        expect(text).not.toContain(dir);
        expect(text).not.toContain("SQLITE_");
        expect(text).not.toContain("OFFICIAL_DATASTORE!");
      }
      vi.stubEnv("DATABASE_PATH", path.resolve("data/licensure.sqlite"));
      const recovered = await POST(request());
      expect(recovered.status).toBe(200);
      const reply = await recovered.json();
      expect(reply.records).toHaveLength(1);
      expect(reply.records[0].determinationSource).toBe(
        "OFFICIAL_DATASTORE!S21",
      );
      expect((await GET()).status).toBe(200);
      expect(fetcher).not.toHaveBeenCalled();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  },
);
