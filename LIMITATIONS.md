# Limitations and incomplete validation

This is a local research prototype, not an approved student-facing university system. It establishes fidelity to one supplied workbook snapshot, not current state-board law or an individual student's licensure eligibility. No live licensing-board verification was performed.

## Conversational scope

The deterministic parser handles common questions, aliases, exact names/IDs, concentration clarification, followups and bounded comparisons. It is not a general language model. Complex compound questions, unusual paraphrases, uncommon degree abbreviations, spelling mistakes, and unsupported geography can require exact names or IDs. Known missing jurisdictions are reported explicitly. A compound veterinary-plus-Ontario request abstains as a whole; it does not resolve arbitrary multi-intent requests into independent tasks. There is no general jurisdiction fuzzy resolver or natural-language semantic equivalence guarantee.

Exact source values are traceable and displayed separately. That does not prove every possible parser input selects the intended record. The tested false-assertion case does not constitute a comprehensive adversarial evaluation.

Conversation state lasts while the page remains open and resets on refresh. There is no persisted chat history, account system or cross-device memory. Source citations identify physical cells, but do not deep-link into Excel. Program variants with identical names require selection by verified ID/campus. No human accessibility audit or screen-reader testing was completed.

## Source and import

Missing values are preserved: inactive dual Architecture enrollment is blank, its disclosure rows are absent, and the Foreign Language minor has no view rows. Formula caches may become stale after edits; the owner must recalculate and save the workbook before import. The importer validates cached values and relationships, not Excel calculation semantics. Import failure and audit history use local JSONL; only the published snapshot is stored in the SQLite imports table. Atomic replacement is tested; concurrent importer processes and mid-conversation imports are not stress-tested. File permissions, encrypted storage, backup, retention and institutional approval need review before broader use.

## AI and RAG

Gemini is not configured. No external source data was sent to any AI provider. Free-tier access, supported models and quotas vary; no universal zero-cost provider availability is promised. Ollama is not configured, and no model was downloaded. Live AI availability, repeated generation quality and performance remain untested. Mocked failure and validation tests passed. The explanation mode only selects audited notes; unrestricted natural-language generation is intentionally not implemented.

RAG is inactive because no approved supporting documents were provided. There is a typed retrieval extension point, but no document ingestion, embedding index or citations to supporting documents. The testing report is not treated as an authoritative licensing source.

## Engineering readiness

Node 24 built-in SQLite emits an experimental API warning. Small read-only synchronous lookups work locally, but concurrent load, long-running resource use, rate limiting, authentication, monitoring, migration compatibility and production operations have not been evaluated. The server binds to loopback only; do not expose it publicly. Plain CSS is used instead of Tailwind. No Docker or cloud infrastructure is required.

The regression suite is finite, deterministic and constructed from the supplied report. Zero observed failures in repeated requests over the same records does not establish universal accuracy, nor is it a controlled head-to-head comparison with Gemini. Unsupported-claim review is based on assertions and structural restrictions, not an independent blinded assessor.

## Recommended next work

Have university owners review mappings and missing source data; expand the independent prompt set across colleges and paraphrases; run blinded user tasks; audit accessibility; approve any external data transmission; test live optional providers on synthetic/public records; then consider approved document retrieval. Add broader parsing only with abstention and source-traceability regressions.

## Question interpretation update — November 3, 2026

Optional Gemini interpretation is now implemented separately from the original explanation adapters. Clear questions remain local; unresolved questions can produce validated search fields, followed by the same SQLite retrieval and local templates. Verified ambiguity still requires a choice. Interpretation requests contain the current question and two context-availability flags, without attached workbook rows or chat history. External calls require server-side permission and an explicit UI selection.

See [AI_INTERPRETATION.md](AI_INTERPRETATION.md) for setup, privacy, one-call behavior and the 10/minute, 100/day per-process limits. Earlier 54-test results describe the baseline. The updated unit/integration suite has 83 passing tests, including 29 new interpretation/API checks. Model transport is mocked; live interpretation quality remains unverified until a key is configured.
