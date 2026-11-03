# Architecture

## Data and response flow

The browser sends a question and bounded conversation context to `POST /api/chat`. Zod validates the payload. `lib/chat.ts` reads the verified catalog, resolves program and jurisdiction, and either asks for clarification or retrieves records through parameterized SQLite queries. The browser displays immutable official fields from the returned record objects. The response includes physical Excel source coordinates.

`lib/db.ts` opens read-only SQLite connections and closes them after queries. `node:sqlite` runs on the Next.js Node runtime. No client module imports database implementation at runtime; type-only imports describe the wire format. `GET /api/status` exposes the active workbook hash, import timestamp, record counts and safe provider configuration flags.

## Layers

| Layer                   | Implementation                                                 | Authority                               |
| ----------------------- | -------------------------------------------------------------- | --------------------------------------- |
| Structured datastore    | Python openpyxl importer; normalized SQLite                    | Exact imported workbook values          |
| Deterministic retrieval | Header-based mapping, catalog resolution, parameterized lookup | Official record selection               |
| Explanation             | Deterministic category templates; optional provider adapter    | Cannot replace official fields          |
| Supporting documents    | `lib/rag.ts` interface, empty retriever                        | Inactive until approved documents exist |

## Resolution and state

Exact IDs and full official names take priority. Controlled aliases handle common counseling and Architecture questions. Token matching offers exact catalog records; one-edit fuzzy candidates always require confirmation. Multiple plausible concentrations require a choice. Degree/campus variants with identical names are distinguished by ID and campus code in the choices. Broad comparisons clarify concentration; multi-program comparisons use exact names or IDs.

Jurisdiction names and supported abbreviations come from the workbook. Long names take precedence over contained names such as Virginia within West Virginia. Program IDs are removed from jurisdiction parsing so `MA` in an ID cannot imply Massachusetts. Unsupported known jurisdictions abstain; unrecognized follow-up dimensions ask for clarification rather than reusing stale results. Matching remains a bounded deterministic grammar, not general natural-language understanding.

React memory tracks selected program IDs, jurisdictions, pending program choices, and prior comparisons. Changing a state preserves the selected program. Changing the program preserves the jurisdiction unless a new location cannot be verified. Invalid or stale IDs supplied by the client are removed against the current catalog. Reset clears memory; refresh ends the session. No student profile or indefinite personal memory is stored.

## Optional AI boundary

`lib/providers.ts` provides a shared `enrich` interface for deterministic, Gemini and Ollama behavior. HTTP adapters are intentionally small and do not require a hosted gateway. The provider receives only category, inactive flag and raw determination, not conversation history or personal information. External workbook transmission requires explicit configuration and permission.

Provider output is a strict JSON object containing allowed note keys. Zod rejects other keys and claims. Applicability checks reject a historical note for an active record or a pathway note for a non-pathway case. Only audited sentences associated with accepted keys are rendered; no free-form model text reaches the page. This is a deliberately restricted explanation layer, not an unrestricted AI chat engine. Official record objects remain untouched. Failures, malformed JSON, unsupported notes and timeout errors return the deterministic response with a visible fallback note.

## Import publication

The importer checks source headers, unique program identities, independent view join keys, program-state UIDs, jurisdiction membership, disclosure names and minor codes. It records missing view fields without inferring them. It creates and commits all tables in a temporary database, runs SQLite integrity checks and atomically replaces the published database only after success. Repeated imports replace the snapshot, so records do not accumulate duplicates. Historical attempts are retained in the append-only local JSONL audit log; `imports` in the active database describes that published snapshot.

No model is called at startup. Ollama status checks occur only if enabled. No approved supporting documents were provided; the Gemini test report is evaluation evidence, not licensure guidance for RAG.

## Question interpretation update — November 3, 2026

Optional Gemini interpretation is now implemented separately from the original explanation adapters. Clear questions remain local; unresolved questions can produce validated search fields, followed by the same SQLite retrieval and local templates. Verified ambiguity still requires a choice. Interpretation requests contain the current question and two context-availability flags, without attached workbook rows or chat history. External calls require server-side permission and an explicit UI selection.

See [AI_INTERPRETATION.md](AI_INTERPRETATION.md) for setup, privacy, one-call behavior and the 10/minute, 100/day per-process limits. Earlier 54-test results describe the baseline. The updated unit/integration suite has 83 passing tests, including 29 new interpretation/API checks. Model transport is mocked; live interpretation quality remains unverified until a key is configured.
