# UNC Charlotte Professional Licensure Assistant

A working local research prototype with a conversational Next.js interface and deterministic SQLite retrieval. This is an experimental AI Fellows application, not an officially approved student service.

The core requires no API key, paid database, hosting, Docker, or billing. Official fields come directly from the imported workbook; a language model never decides a licensure determination.

## Datastore uploads and automatic questions

Open **Upload / manage datastore** to validate an updated Excel workbook, preview changes, publish it, or restore a previous version. Existing and new Program Unique IDs are read from the workbook. See [DATASTORE_UPDATES.md](DATASTORE_UPDATES.md) for the owner workflow and hosting setup.

Questions are handled automatically: local matching first, then Google interpretation when needed and configured. Answers always come from validated datastore records. There are no question-mode or explanation-provider selectors. Legacy client provider settings cannot enable generated explanations. Historical evaluation sections below describe earlier interfaces.

## Start

```bash
cd /Users/japjotsingh/Documents/UNC-Licensure-AI-Prototype
npm ci
npm run dev
```

Open http://127.0.0.1:3000. A validated database is included locally in `data/` and excluded from version control. See [SETUP.md](SETUP.md) for a fresh import and prerequisites.

Try “Does Mental Health Counseling meet requirements in California?”, then “What about North Carolina?” or “Answer only with the Program Unique ID.” Ask “architecture in NC” to see concentration clarification. Use exact official names or IDs for multi-program comparisons.

## Included

- Chat input, in-conversation program choices, session context, source details, comparisons, responsive layout, reset, loading and recoverable errors.
- 282 verified program records, 58 jurisdictions, 16,356 educational determinations.
- Separate raw enrollment and disclosure fields with independently verified Excel coordinates.
- Five deterministic categories; unknown values remain unknown; inactive records are labeled historical.
- Transactional importer, atomic SQLite replacement, workbook SHA-256, import logs and missing-field warnings.
- Automatic local matching with Google-assisted wording interpretation when needed; schema validation, deadlines and safe fallback. No generated official fields.
- Audited explanatory notes rather than unrestricted AI prose. This intentionally limits generation to reduce unsupported claims.
- RAG interface left inactive: no approved supporting documents were supplied.

## Evidence and documentation

[Evaluation](EVALUATION_REPORT.md), [Testing](TESTING.md), [Architecture](ARCHITECTURE.md), [Data dictionary](DATA_DICTIONARY.md), [Limitations](LIMITATIONS.md). Machine-readable evidence and screenshots are in `reports/`. The original workbook and testing report are retained in the project directory.

Do not commit private workbooks, generated databases, `.env` files or research logs containing source data. The snapshot is not proof of current licensing-board rules.

## Question interpretation update — November 3, 2026

Optional Gemini interpretation is now implemented separately from the original explanation adapters. Clear questions remain local; unresolved questions can produce validated search fields, followed by the same SQLite retrieval and local templates. Verified ambiguity still requires a choice. Interpretation requests contain the current question and two context-availability flags, without attached workbook rows or chat history. External calls require server-side permission and are now automatic for unresolved wording; there is no UI mode selection.

See [AI_INTERPRETATION.md](AI_INTERPRETATION.md) for setup, privacy, one-call behavior and the 10/minute, 100/day per-process limits. Earlier 54-test results describe the baseline. The updated unit/integration suite has 83 passing tests, including 29 new interpretation/API checks. Model transport is mocked; live interpretation quality remains unverified until a key is configured.


## Overnight evaluation update
The capped overnight evaluation completed 60 additional live Gemini calls across 20 scenarios: 47 initial expected-behavior passes and 13 incomplete/overcautious results. After fixes, saved-output replay passed 60/60 without new generation. All 16,977 deterministic checks, 99 regressions, 12 browser tests and 14 exact demo steps passed. See [OVERNIGHT_EVALUATION.md](OVERNIGHT_EVALUATION.md) for evidence and scope. No further live calls are authorized within this evaluation.


## Further local followup

The live batch remains capped at 60. Additional local repairs cover stale program/state context, Washington DC and the country of Georgia, credential constraints, name punctuation, and formula-cache/import citation validation. Current results: 111 regression tests, 15 browser tests, 17/17 context checks, 1410/1410 name variants, 14/14 credential checks, 15/15 synthetic importer checks, and 21 exact demo steps. See OVERNIGHT_EVALUATION.md for preserved initial failures and methods.


## GitHub backup

This repository backs up application source, tests, import tools and technical documentation. API keys, private workbooks, SQLite databases, research logs, and source-derived demo exports remain local and are excluded from Git. A fresh clone requires importing the original workbook as described in SETUP.md; deterministic tests need that local database. Optional overnight evaluation scripts also require locally retained evidence fixtures. Do not run the live evaluation script as part of ordinary setup: the completed evaluation is capped at 60 attempts.

The final verified overnight results are 142 regression tests, 30 browser tests and 16,977 deterministic matrix checks. The live batch initially passed 47/60; repaired offline replay of the same saved interpretations passed 60/60 without further model generations. See OVERNIGHT_EVALUATION.md for the complete chronology and final audit.

Post-evaluation language repair: reordered accountancy concentrations and the Lone Star State nickname resolve locally. Current regression total148; the screenshot question also passes a new browser check. No additional live model calls were used.

Gemini latency repair: interpretation now allows15seconds. One separately authorized live diagnostic returned valid intent and the correct grounded record in10.9seconds (HTTP200). Current149 regressions pass. App quotas and no-retry behavior are unchanged.

Current timeouts:30seconds for Gemini interpretation,45seconds for the browser request. Followup screenshot showed15seconds was insufficient.149 regressions,5 focused browser lifecycle/slow-response checks, typecheck and build pass; this increase used no additional live model calls.
