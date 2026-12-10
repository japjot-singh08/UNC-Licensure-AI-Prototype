"use client";
import { useEffect, useState, type FormEvent } from "react";
type Info = {
  filename: string;
  importedAt: string;
  counts: Record<string, number>;
  warnings: string[];
  id: string;
};
type Version = Info & { savedAt: string; current: boolean };
type State = { current: Info; history: Version[]; passwordRequired: boolean };
type Item = { id: string; name: string };
type Preview = Omit<Info, "id"> & {
  token: string;
  baseHash: string;
  changes: {
    added: Item[];
    removed: Item[];
    changed: Item[];
    fields: Record<string, { added: number; removed: number; changed: number }>;
    examples: {
      field: string;
      programId: string;
      jurisdiction: string;
      before: string | null;
      after: string | null;
    }[];
    jurisdictionsAdded: string[];
    jurisdictionsRemoved: string[];
  };
};
const date = (value: string) => new Date(value).toLocaleString();
export default function DatastorePage() {
  const [state, setState] = useState<State | null>(null),
    [password, setPassword] = useState("");
  const [locked, setLocked] = useState(false),
    [file, setFile] = useState<File | null>(null),
    [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [confirmRemovals, setConfirmRemovals] = useState(false),
    [restore, setRestore] = useState<Version | null>(null);
  const headers = (): Record<string, string> =>
    password ? { Authorization: `Bearer ${password}` } : {};
  async function read(response: Response) {
    const data = await response.json();
    if (!response.ok) {
      if (response.status === 401) setLocked(true);
      throw Error(data.error || "The request could not finish.");
    }
    return data;
  }
  async function load() {
    setError("");
    try {
      const data = await read(
        await fetch("/api/datastore", {
          headers: headers(),
          cache: "no-store",
        }),
      );
      setState(data);
      setLocked(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read datastore.");
    }
  }
  useEffect(() => {
    void load();
  }, []); // Password stays in memory, never browser storage.
  async function upload(e: FormEvent) {
    e.preventDefault();
    if (!file || busy) return;
    setBusy("Checking workbook…");
    setError("");
    setNotice("");
    setPreview(null);
    setRestore(null);
    setConfirmRemovals(false);
    try {
      const body = new FormData();
      body.set("workbook", file);
      setPreview(
        await read(
          await fetch("/api/datastore", {
            method: "POST",
            headers: headers(),
            body,
            signal: AbortSignal.timeout(150000),
          }),
        ),
      );
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "The workbook could not be checked.",
      );
    } finally {
      setBusy("");
    }
  }
  async function update(body: unknown, success: string) {
    if (busy) return;
    setBusy("Saving datastore…");
    setError("");
    setNotice("");
    try {
      const data = await read(
        await fetch("/api/datastore", {
          method: "POST",
          headers: { ...headers(), "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
      );
      setState(data);
      setPreview(null);
      setRestore(null);
      setNotice(success);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The update could not finish.");
    } finally {
      setBusy("");
    }
  }
  const removals =
    !!preview &&
    (preview.changes.removed.length > 0 ||
      preview.changes.jurisdictionsRemoved.length > 0);
  return (
    <main className="data-admin">
      <a href="/" className="back-link">
        ← Back to the assistant
      </a>
      <h1>Manage datastore</h1>
      <p>
        Upload the updated Excel workbook, review what changed, then publish it
        for the assistant to use.
      </p>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="update-notice">
          {notice}
        </p>
      )}
      {busy && <p role="status">{busy} Keep this page open.</p>}
      {locked && (
        <form
          className="update-panel"
          onSubmit={(e) => {
            e.preventDefault();
            void load();
          }}
        >
          <h2>Administrator access</h2>
          <label htmlFor="admin-password">Administrator password</label>
          <input
            id="admin-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <button className="primary-action" type="submit">
            Unlock datastore management
          </button>
        </form>
      )}
      {state && !locked && (
        <>
          <section className="update-panel">
            <h2>Current datastore</h2>
            <p>
              <strong>{state.current.filename}</strong>
            </p>
            <p>
              {state.current.counts.programs} programs across{" "}
              {state.current.counts.jurisdictions} jurisdictions. Imported{" "}
              {date(state.current.importedAt)}.
            </p>
            <p>
              Publishing an update replaces the active dataset. The previous
              version is saved so you can restore it.
            </p>
          </section>
          <form onSubmit={upload} className="update-panel">
            <h2>1. Upload the updated workbook</h2>
            <p>
              Use the complete .xlsx datastore supplied by its owner, including
              the enrollment and disclosure views. Keep the worksheet names and
              supplied Program Unique IDs. New programs become searchable after
              publication; this page does not invent IDs or missing
              determinations.
            </p>
            <label htmlFor="workbook">
              Updated Excel datastore (.xlsx, up to 20 MB)
            </label>
            <input
              id="workbook"
              name="workbook"
              type="file"
              accept=".xlsx"
              disabled={!!busy}
              onChange={(e) => {
                setFile(e.target.files?.[0] || null);
                setPreview(null);
                setConfirmRemovals(false);
                setNotice("");
              }}
            />
            <button
              type="submit"
              className="primary-action"
              disabled={!file || !!busy}
            >
              Check workbook and preview changes
            </button>
          </form>
          {preview && (
            <section className="update-panel" aria-label="Update preview">
              <h2>2. Review changes</h2>
              <p>
                <strong>{preview.filename}</strong> contains{" "}
                {preview.counts.programs} programs and{" "}
                {preview.counts.jurisdictions} jurisdictions.
              </p>
              <div className="update-totals">
                <p>
                  <strong>{preview.changes.added.length}</strong> programs added
                </p>
                <p>
                  <strong>{preview.changes.changed.length}</strong> programs
                  changed
                </p>
                <p>
                  <strong>{preview.changes.removed.length}</strong> programs
                  removed
                </p>
              </div>
              {(["added", "changed", "removed"] as const).map(
                (kind) =>
                  preview.changes[kind].length > 0 && (
                    <details key={kind}>
                      <summary>
                        {kind === "added"
                          ? "Added"
                          : kind === "changed"
                            ? "Changed"
                            : "Removed"}{" "}
                        programs ({preview.changes[kind].length})
                      </summary>
                      <ul>
                        {preview.changes[kind].map((p) => (
                          <li key={p.id}>
                            {p.name}
                            <small> {p.id}</small>
                          </li>
                        ))}
                      </ul>
                    </details>
                  ),
              )}
              <div className="update-table-wrap">
                <table>
                  <caption>Changes to program and jurisdiction records</caption>
                  <thead>
                    <tr>
                      <th>Record type</th>
                      <th>Changed</th>
                      <th>Added</th>
                      <th>Removed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(preview.changes.fields).map(
                      ([field, c]) => (
                        <tr key={field}>
                          <th>
                            {field === "determinations"
                              ? "Educational determinations"
                              : field === "enrollment"
                                ? "Enrollment eligibility"
                                : "Public disclosures"}
                          </th>
                          <td>{c.changed}</td>
                          <td>{c.added}</td>
                          <td>{c.removed}</td>
                        </tr>
                      ),
                    )}
                  </tbody>
                </table>
              </div>
              {preview.changes.jurisdictionsAdded.length > 0 && (
                <p>
                  Jurisdictions added:{" "}
                  {preview.changes.jurisdictionsAdded.join(", ")}.
                </p>
              )}
              {preview.changes.jurisdictionsRemoved.length > 0 && (
                <p>
                  Jurisdictions removed:{" "}
                  {preview.changes.jurisdictionsRemoved.join(", ")}.
                </p>
              )}
              {preview.changes.examples.length > 0 && (
                <details>
                  <summary>See examples of changed values (up to 30)</summary>
                  <ul>
                    {preview.changes.examples.map((x, i) => (
                      <li key={i}>
                        <strong>
                          {x.programId}, {x.jurisdiction}
                        </strong>{" "}
                        ({x.field}): {x.before ?? "Not recorded"} →{" "}
                        {x.after ?? "Not recorded"}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              {preview.warnings.length > 0 && (
                <details className="update-warnings">
                  <summary>
                    Review missing-data warnings ({preview.warnings.length})
                  </summary>
                  <p>
                    These fields remain “Not recorded.” They are not filled in
                    by AI. The workbook may already contain these gaps.
                  </p>
                  <ul>
                    {preview.warnings.map((x, i) => (
                      <li key={i}>{x}</li>
                    ))}
                  </ul>
                </details>
              )}
              {removals && (
                <label className="confirm-removals">
                  <input
                    type="checkbox"
                    checked={confirmRemovals}
                    onChange={(e) => setConfirmRemovals(e.target.checked)}
                  />
                  I reviewed the programs and jurisdictions being removed.
                </label>
              )}
              <p>
                The current datastore stays active until you publish. Anyone
                using the assistant after publication will use the new data.
              </p>
              <button
                type="button"
                className="primary-action"
                disabled={!!busy || (removals && !confirmRemovals)}
                onClick={() =>
                  void update(
                    {
                      action: "publish",
                      token: preview.token,
                      confirmRemovals,
                    },
                    "Datastore updated. The assistant is now using the published workbook.",
                  )
                }
              >
                Publish updated datastore
              </button>
              <button
                type="button"
                className="secondary-action"
                disabled={!!busy}
                onClick={() => setPreview(null)}
              >
                Cancel preview
              </button>
            </section>
          )}
          <section className="update-panel">
            <h2>Saved versions</h2>
            {!state.history.length ? (
              <p>
                A backup of the current datastore will be saved when you publish
                your first update.
              </p>
            ) : (
              <ul className="version-list">
                {state.history.map((v) => (
                  <li key={v.id}>
                    <strong>{v.filename}</strong>
                    <span>
                      {v.counts.programs} programs. Imported{" "}
                      {date(v.importedAt)}.
                    </span>
                    {v.current ? (
                      <span>Currently active</span>
                    ) : (
                      <button
                        type="button"
                        disabled={!!busy}
                        onClick={() => {
                          setRestore(v);
                          setPreview(null);
                        }}
                      >
                        Review restore
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {restore && (
              <div className="restore-review">
                <h3>Restore {restore.filename}?</h3>
                <p>
                  This replaces the current data with the saved version imported{" "}
                  {date(restore.importedAt)}. The current version will also be
                  kept.
                </p>
                <button
                  type="button"
                  className="primary-action"
                  disabled={!!busy}
                  onClick={() =>
                    void update(
                      {
                        action: "restore",
                        id: restore.id,
                        baseHash: state.current.id,
                      },
                      "Previous datastore restored. The assistant is now using that version.",
                    )
                  }
                >
                  Restore this version
                </button>
                <button
                  type="button"
                  className="secondary-action"
                  disabled={!!busy}
                  onClick={() => setRestore(null)}
                >
                  Cancel restore
                </button>
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}
