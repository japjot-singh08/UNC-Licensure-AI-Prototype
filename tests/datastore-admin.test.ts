import { it, expect, beforeEach, afterEach, vi } from "vitest";
import { mkdtemp, copyFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  authorizeUpdate,
  stageWorkbook,
  publishWorkbook,
  restoreVersion,
  updateStatus,
} from "../lib/datastore-admin";
import { catalog, lookup } from "../lib/db";
import { chat } from "../lib/chat";
import { GET, POST } from "../app/api/datastore/route";
let dir: string, active: string, bytes: Buffer;
const hash = async () =>
  createHash("sha256")
    .update(await readFile(active))
    .digest("hex");
const request = (
  host = "localhost:3000",
  origin = "http://localhost:3000",
  password = "",
) =>
  new Request(`http://${host}/api/datastore`, {
    method: "POST",
    headers: {
      host,
      origin,
      ...(password ? { authorization: `Bearer ${password}` } : {}),
    },
  });
beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "licensure-upload-"));
  active = path.join(dir, "licensure.sqlite");
  await copyFile(path.join(process.cwd(), "data/licensure.sqlite"), active);
  vi.stubEnv("DATABASE_PATH", active);
  vi.stubEnv("DATASTORE_ADMIN_PASSWORD", "");
  const file = path.join(dir, "updated.xlsx");
  execFileSync(process.env.PYTHON_BIN || "python3", [
    path.join(process.cwd(), "tests/fixtures/upload-workbook.py"),
    file,
  ]);
  bytes = await readFile(file);
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(dir, { recursive: true, force: true });
});
it("previews a new program without modifying the live database, publishes it, and restores the old version", async () => {
  const original = await hash();
  const preview = await stageWorkbook(bytes, "updated.xlsx");
  expect(await hash()).toBe(original);
  expect(preview.changes.added).toContainEqual({
    id: "TEST-MA--M-",
    name: "Master of Arts in Test Counseling",
  });
  expect(preview.changes.removed.length).toBeGreaterThan(0);
  await expect(publishWorkbook(preview.token, false)).rejects.toThrow(
    "Confirm",
  );
  expect(await hash()).toBe(original);
  const state = await publishWorkbook(preview.token, true);
  expect(state.current.counts.programs).toBe(1);
  expect(catalog().programs[0].id).toBe("TEST-MA--M-");
  expect(
    chat(
      "Does Master of Arts in Test Counseling meet requirements in North Carolina?",
    ).records?.[0].id,
  ).toBe("TEST-MA--M-");
  expect(lookup("TEST-MA--M-", "california")).toMatchObject({
    category: "no_pathway",
    enrollment: "No",
    disclosure: "Does Not Meet",
  });
  expect(state.history.some((v) => v.id === original)).toBe(true);
  await restoreVersion(original, state.current.id);
  expect(await hash()).toBe(original);
  expect(catalog().programs.length).toBeGreaterThan(1);
});
it("refuses stale previews and leaves the newer dataset active", async () => {
  const one = await stageWorkbook(bytes, "one.xlsx"),
    two = await stageWorkbook(bytes, "two.xlsx");
  await publishWorkbook(one.token, true);
  const published = await hash();
  await expect(publishWorkbook(two.token, true)).rejects.toThrow(
    "after this preview",
  );
  expect(await hash()).toBe(published);
});
it("rejects duplicate identifiers and corrupt workbooks without changing the active dataset", async () => {
  const original = await hash();
  const file = path.join(dir, "duplicate.xlsx");
  execFileSync(process.env.PYTHON_BIN || "python3", [
    path.join(process.cwd(), "tests/fixtures/upload-workbook.py"),
    file,
    "duplicate",
  ]);
  await expect(
    stageWorkbook(await readFile(file), "duplicate.xlsx"),
  ).rejects.toThrow("same Program Unique ID");
  await expect(
    stageWorkbook(Buffer.from("not Excel"), "broken.xlsx"),
  ).rejects.toThrow();
  expect(await hash()).toBe(original);
  await expect(stageWorkbook(bytes, "wrong.csv")).rejects.toThrow(".xlsx");
});
it("requires password off localhost and blocks cross-origin publication", () => {
  expect(() => authorizeUpdate(request())).not.toThrow();
  expect(() =>
    authorizeUpdate(request("example.org", "http://example.org")),
  ).toThrow("password");
  expect(() =>
    authorizeUpdate(request("localhost:3000", "http://evil.example")),
  ).toThrow("this application");
  vi.stubEnv("DATASTORE_ADMIN_PASSWORD", "synthetic-password");
  expect(() => authorizeUpdate(request())).toThrow("password");
  expect(() =>
    authorizeUpdate(
      request("example.org", "http://example.org", "synthetic-password"),
    ),
  ).not.toThrow();
});
it("normal upload route returns a review token, enforces request size and does not publish on upload", async () => {
  const original = await hash();
  const form = new FormData();
  form.set("workbook", new File([new Uint8Array(bytes)], "from-browser.xlsx"));
  const response = await POST(
    new Request("http://localhost:3000/api/datastore", {
      method: "POST",
      headers: { host: "localhost:3000", origin: "http://localhost:3000" },
      body: form,
    }),
  );
  expect(response.status).toBe(200);
  expect((await response.json()).token).toMatch(/^[a-f0-9-]{36}$/);
  expect(await hash()).toBe(original);
  const oversized = await POST(
    new Request("http://localhost:3000/api/datastore", {
      method: "POST",
      headers: { host: "localhost:3000", "content-length": "999999999" },
      body: "{}",
    }),
  );
  expect(oversized.status).toBe(413);
  const status = await GET(
    new Request("http://localhost:3000/api/datastore", {
      headers: { host: "localhost:3000" },
    }),
  );
  expect(status.status).toBe(200);
  expect((await status.json()).current.counts.programs).toBeGreaterThan(1);
});

it("rejects malformed publication requests without changing the database", async () => {
  const original = await hash();
  for (const body of ["null", "[]", "not json"]) {
    const response = await POST(
      new Request("http://localhost:3000/api/datastore", {
        method: "POST",
        headers: { host: "localhost:3000", "Content-Type": "application/json" },
        body,
      }),
    );
    expect(response.status).toBe(400);
  }
  expect(await hash()).toBe(original);
});
