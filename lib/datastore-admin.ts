import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
const execute = promisify(execFile);
export class UpdateError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export const databasePath = () =>
  path.resolve(
    process.env.DATABASE_PATH ||
      path.join(process.cwd(), "data/licensure.sqlite"),
  );
const folders = () => {
  const root = path.join(path.dirname(databasePath()), "datastore-updates");
  return {
    root,
    stages: path.join(root, "stages"),
    versions: path.join(root, "versions"),
  };
};
export function authorizeUpdate(request: Request) {
  const host = request.headers.get("host");
  const origin = request.headers.get("origin");
  if (request.method !== "GET" && origin) {
    try {
      if (new URL(origin).host !== host) throw Error();
    } catch {
      throw new UpdateError(
        "This update must be submitted from this application.",
        403,
      );
    }
  }
  const password = process.env.DATASTORE_ADMIN_PASSWORD;
  if (password) {
    const supplied =
      request.headers.get("authorization")?.replace(/^Bearer /, "") || "";
    const a = createHash("sha256").update(supplied).digest();
    const b = createHash("sha256").update(password).digest();
    if (!supplied || !timingSafeEqual(a, b))
      throw new UpdateError(
        "Enter the administrator password to manage the datastore.",
        401,
      );
  } else {
    // An unconfigured deployment must not expose writable dataset management.
    const local = new Set(["localhost", "127.0.0.1", "[::1]"]);
    let name: string;
    try {
      name = new URL(`http://${host || ""}`).hostname;
    } catch {
      name = "";
    }
    if (!local.has(name) || !local.has(new URL(request.url).hostname))
      throw new UpdateError(
        "Datastore management requires an administrator password on a shared website. Ask the application administrator to configure it.",
        403,
      );
  }
}
const digest = async (file: string) =>
  createHash("sha256")
    .update(await fs.readFile(file))
    .digest("hex");
async function prepareFolders() {
  const f = folders();
  await fs.mkdir(f.stages, { recursive: true, mode: 0o700 });
  await fs.mkdir(f.versions, { recursive: true, mode: 0o700 });
  return f;
}
function describe(file: string) {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const row = db
      .prepare("SELECT * FROM imports ORDER BY imported_at DESC LIMIT 1")
      .get() as
      | {
          id: string;
          filename: string;
          imported_at: string;
          counts: string;
          validation_errors: string;
        }
      | undefined;
    if (!row)
      throw new UpdateError(
        "The uploaded workbook did not produce a valid datastore.",
      );
    return {
      workbookHash: row.id,
      filename: row.filename,
      importedAt: row.imported_at,
      counts: JSON.parse(row.counts),
      warnings: JSON.parse(row.validation_errors || "[]") as string[],
    };
  } finally {
    db.close();
  }
}
function compare(beforeFile: string, afterFile: string) {
  const before = new DatabaseSync(beforeFile, { readOnly: true });
  const after = new DatabaseSync(afterFile, { readOnly: true });
  try {
    const programs = (db: DatabaseSync) =>
      new Map(
        (
          db
            .prepare(
              "SELECT id,name,concentration,degree,campus,inactive,metadata FROM programs",
            )
            .all() as { id: string; name: string; metadata: string }[]
        ).map((p) => {
          const metadata = JSON.parse(p.metadata); // Ignore worksheet row movement, retain actual program metadata.
          delete metadata["Program Unique ID"];
          const headers = [
            "College",
            "Program Code",
            "Level Code",
            "Degree Code",
            "Major Code",
            "Concentration Code",
            "Campus Code",
            "Minor Code",
            "Field or Profession Name",
            "NC Credential Name",
          ];
          return [
            p.id,
            {
              ...p,
              metadata: Object.fromEntries(
                headers.map((h) => [h, metadata[h] ?? null]),
              ),
            },
          ];
        }),
      );
    const oldPrograms = programs(before),
      newPrograms = programs(after);
    const added = [...newPrograms.values()]
      .filter((p) => !oldPrograms.has(p.id))
      .map((p) => ({ id: p.id, name: p.name }));
    const removed = [...oldPrograms.values()]
      .filter((p) => !newPrograms.has(p.id))
      .map((p) => ({ id: p.id, name: p.name }));
    const changed = [...newPrograms.values()]
      .filter(
        (p) =>
          oldPrograms.has(p.id) &&
          JSON.stringify(p) !== JSON.stringify(oldPrograms.get(p.id)),
      )
      .map((p) => ({ id: p.id, name: p.name }));
    const fields: Record<
      string,
      { changed: number; added: number; removed: number }
    > = {};
    const examples: {
      field: string;
      programId: string;
      jurisdiction: string;
      before: unknown;
      after: unknown;
    }[] = [];
    for (const table of ["determinations", "enrollment", "disclosures"]) {
      const read = (db: DatabaseSync) =>
        new Map(
          (
            db
              .prepare(`SELECT program_id,jurisdiction_id,raw FROM ${table}`)
              .all() as {
              program_id: string;
              jurisdiction_id: string;
              raw: string | null;
            }[]
          ).map((r) => [JSON.stringify([r.program_id, r.jurisdiction_id]), r]),
        );
      const oldRows = read(before),
        newRows = read(after);
      let changedRows = 0,
        addedRows = 0,
        removedRows = 0;
      for (const [id, r] of newRows) {
        const old = oldRows.get(id);
        if (!old) addedRows++;
        else if (old.raw !== r.raw) {
          changedRows++;
          if (examples.length < 30)
            examples.push({
              field: table,
              programId: r.program_id,
              jurisdiction: r.jurisdiction_id,
              before: old.raw,
              after: r.raw,
            });
        }
      }
      for (const id of oldRows.keys()) if (!newRows.has(id)) removedRows++;
      fields[table] = {
        changed: changedRows,
        added: addedRows,
        removed: removedRows,
      };
    }
    const jurisdictions = (db: DatabaseSync) =>
      new Set(
        (
          db.prepare("SELECT name FROM jurisdictions").all() as {
            name: string;
          }[]
        ).map((r) => r.name),
      );
    const oldStates = jurisdictions(before),
      newStates = jurisdictions(after);
    return {
      added,
      removed,
      changed,
      fields,
      examples,
      jurisdictionsAdded: [...newStates].filter((s) => !oldStates.has(s)),
      jurisdictionsRemoved: [...oldStates].filter((s) => !newStates.has(s)),
    };
  } finally {
    before.close();
    after.close();
  }
}
export async function updateStatus() {
  const f = await prepareFolders();
  const currentHash = await digest(databasePath());
  const history = [];
  for (const name of await fs.readdir(f.versions)) {
    if (!/^[a-f0-9]{64}\.json$/.test(name)) continue;
    const entry = JSON.parse(
      await fs.readFile(path.join(f.versions, name), "utf8"),
    );
    history.push({ ...entry, current: entry.id === currentHash });
  }
  return {
    current: { ...describe(databasePath()), id: currentHash },
    history: history.sort((a, b) => b.savedAt.localeCompare(a.savedAt)),
    passwordRequired: !!process.env.DATASTORE_ADMIN_PASSWORD,
  };
}
export async function stageWorkbook(bytes: Uint8Array, filename: string) {
  if (!/\.xlsx$/i.test(filename))
    throw new UpdateError("Choose an Excel .xlsx datastore workbook.");
  if (!bytes.length || bytes.length > 20 * 1024 * 1024)
    throw new UpdateError("Choose a nonempty workbook smaller than 20 MB.");
  const f = await prepareFolders();
  // Remove expired previews; published versions are never removed here.
  for (const name of await fs.readdir(f.stages)) {
    if (!/^[a-f0-9-]{36}$/.test(name)) continue;
    const dir = path.join(f.stages, name);
    if (Date.now() - (await fs.stat(dir)).mtimeMs > 60 * 60 * 1000)
      await fs.rm(dir, { recursive: true, force: true });
  }
  const token = randomUUID(),
    dir = path.join(f.stages, token);
  await fs.mkdir(dir, { mode: 0o700 });
  const source = path.join(dir, "workbook.xlsx"),
    target = path.join(dir, "licensure.sqlite");
  const baseHash = await digest(databasePath());
  await fs.writeFile(source, bytes, { mode: 0o600 });
  try {
    await execute(
      process.env.PYTHON_BIN || "python3",
      [path.join(process.cwd(), "scripts/validate_upload.py"), source, target],
      { timeout: 120000, maxBuffer: 1024 * 1024 },
    );
    const db = new DatabaseSync(target);
    try {
      db.prepare("UPDATE imports SET filename=?").run(
        path.basename(filename).slice(0, 200),
      );
    } finally {
      db.close();
    }
    const info = describe(target),
      changes = compare(databasePath(), target);
    if ((await digest(databasePath())) !== baseHash)
      throw new UpdateError(
        "The datastore changed during validation. Upload the workbook again.",
        409,
      );
    const preview = {
      token,
      baseHash,
      createdAt: new Date().toISOString(),
      ...info,
      changes,
    };
    await fs.writeFile(
      path.join(dir, "preview.json"),
      JSON.stringify(preview),
      { mode: 0o600 },
    );
    return preview;
  } catch (error) {
    await fs.rm(dir, { recursive: true, force: true });
    if (error instanceof UpdateError) throw error;
    const e = error as { stdout?: string; code?: string; killed?: boolean };
    if (e.code === "ENOENT")
      throw new UpdateError(
        "The workbook reader is not installed on this server. Ask the application administrator to finish the Python/openpyxl setup.",
        503,
      );
    if (e.killed)
      throw new UpdateError(
        "The workbook took too long to validate. The current datastore has not changed.",
        422,
      );
    let message =
      "The workbook could not be validated. Check the required sheets, IDs, codes, state columns and saved Excel values. The current datastore has not changed.";
    try {
      const detail = JSON.parse(e.stdout || "{}").error;
      if (typeof detail === "string") message = detail;
    } catch {}
    throw new UpdateError(message, 422);
  }
}
async function archive(file: string) {
  const f = await prepareFolders(),
    id = await digest(file);
  const destination = path.join(f.versions, `${id}.sqlite`);
  if (path.resolve(file) !== path.resolve(destination))
    await fs.copyFile(file, destination);
  const meta = path.join(f.versions, `${id}.json`);
  try {
    await fs.access(meta);
  } catch {
    await fs.writeFile(
      meta,
      JSON.stringify({
        id,
        ...describe(file),
        savedAt: new Date().toISOString(),
      }),
      { mode: 0o600 },
    );
  }
  return id;
}
async function mutate<T>(work: () => Promise<T>) {
  const f = await prepareFolders(),
    lock = path.join(f.root, "update.lock");
  let handle;
  try {
    handle = await fs.open(lock, "wx", 0o600);
  } catch {
    throw new UpdateError(
      "Another datastore update is running. Wait for it to finish, then try again.",
      409,
    );
  }
  try {
    return await work();
  } finally {
    await handle.close();
    await fs.unlink(lock);
  }
}
async function activate(file: string) {
  await archive(databasePath());
  await archive(file);
  const temp = databasePath() + `.${randomUUID()}.tmp`;
  try {
    await fs.copyFile(file, temp);
    await fs.rename(temp, databasePath());
  } finally {
    await fs.rm(temp, { force: true });
  }
}
export async function publishWorkbook(token: string, confirmRemovals: boolean) {
  if (!/^[a-f0-9-]{36}$/.test(token))
    throw new UpdateError("Upload and review a workbook before publishing.");
  return mutate(async () => {
    const dir = path.join(folders().stages, token);
    let preview;
    try {
      preview = JSON.parse(
        await fs.readFile(path.join(dir, "preview.json"), "utf8"),
      );
    } catch {
      throw new UpdateError(
        "This preview is no longer available. Upload the workbook again.",
        410,
      );
    }
    if (Date.now() - Date.parse(preview.createdAt) > 60 * 60 * 1000)
      throw new UpdateError(
        "This preview expired. Upload the workbook again.",
        410,
      );
    if ((await digest(databasePath())) !== preview.baseHash)
      throw new UpdateError(
        "Someone updated the datastore after this preview. Upload it again to review the latest changes.",
        409,
      );
    if (
      (preview.changes.removed.length ||
        preview.changes.jurisdictionsRemoved.length) &&
      !confirmRemovals
    )
      throw new UpdateError(
        "Confirm that you reviewed the removed programs and jurisdictions before publishing.",
      );
    await activate(path.join(dir, "licensure.sqlite"));
    await fs.rm(dir, { recursive: true, force: true });
    return updateStatus();
  });
}
export async function restoreVersion(id: string, baseHash: string) {
  if (!/^[a-f0-9]{64}$/.test(id))
    throw new UpdateError("Choose a saved datastore version.");
  return mutate(async () => {
    if ((await digest(databasePath())) !== baseHash)
      throw new UpdateError(
        "The datastore changed. Refresh the version list before restoring.",
        409,
      );
    const file = path.join(folders().versions, `${id}.sqlite`);
    try {
      await fs.access(file);
    } catch {
      throw new UpdateError("This saved version is not available.", 404);
    }
    await activate(file);
    return updateStatus();
  });
}
