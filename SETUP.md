# Setup and operation on macOS

## Requirements

Node.js 24 (the tested runtime was 24.13.0), npm, and Python 3.10 or newer for importing only. Node's built-in `node:sqlite` avoids native addon compilation; it emits an experimental API warning in the tested runtime. The UI uses plain CSS instead of Tailwind to keep the dependency set small.

## Existing local database

```bash
cd /Users/japjotsingh/Documents/UNC-Licensure-AI-Prototype
npm ci
npm run dev
```

Visit http://127.0.0.1:3000. Stop with Control-C. The server binds only to loopback. No public deployment was created.

## Fresh import

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python scripts/import_workbook.py PROFESSIONAL_LICENSURE_DATASTORE-2.xlsx
```

An alternative filename can be supplied as the first argument; no importer paths depend on the report's filename spelling. Use `--db data/licensure.sqlite` to select the output. Cached formula values are required. If a workbook has been edited, recalculate and save it in Excel before import; Python does not evaluate formulas. The importer validates headers and relationship keys, rejects duplicate or unmatched view rows, preserves missing-field warnings, builds a temporary database in a transaction, checks integrity, then atomically replaces the valid database. Failure records are appended to `data/import-history.jsonl` without replacing the existing database.

## Verification

```bash
npm test
npm run typecheck
npm run build
python scripts/test_import.py
npx playwright install chromium
npm run test:browser
```

The importer test reads the original project workbook by default; pass a different file with `UNC_WORKBOOK` if needed. Browser tests start the development server if none is running. They reuse port 3000 when already running; ensure it is this application. `npm run build` followed by `npm start` runs the production build locally. Do not run builds concurrently with the dev server when sharing `.next/`.

## Optional AI

Copy `.env.example` to `.env.local` and restart. Leave both providers disabled for the fully local baseline.

Gemini requires all of `ENABLE_GEMINI=true`, `ALLOW_EXTERNAL_WORKBOOK=true`, `GEMINI_API_KEY` and `GEMINI_MODEL`. Confirm institutional permission to transmit workbook content before enabling the second flag. Choose an available model that supports structured JSON using Google's current model documentation; no potentially obsolete model ID is hardcoded. Confirm current free-tier eligibility and limits independently; do not enable billing. The browser receives connection status only, never credentials. The code never prints provider response bodies or keys.

Ollama requires an independently installed, running Ollama server, an already downloaded model, `ENABLE_OLLAMA=true` and `OLLAMA_MODEL` matching the name in `/api/tags`. The default endpoint is `http://127.0.0.1:11434`. Only HTTP loopback endpoints are accepted. No model is automatically downloaded. Settings displays availability and disables unavailable options. Selecting a configured provider is explicit; failures revert to deterministic output.

The six-second provider deadline and 20-second browser deadline avoid indefinite loading. The mocked provider suite does not establish live provider quality or availability.

## Question interpretation update — November 3, 2026

Optional Gemini interpretation is now implemented separately from the original explanation adapters. Clear questions remain local; unresolved questions can produce validated search fields, followed by the same SQLite retrieval and local templates. Verified ambiguity still requires a choice. Interpretation requests contain the current question and two context-availability flags, without attached workbook rows or chat history. External calls require server-side permission and an explicit UI selection.

See [AI_INTERPRETATION.md](AI_INTERPRETATION.md) for setup, privacy, one-call behavior and the 10/minute, 100/day per-process limits. Earlier 54-test results describe the baseline. The updated unit/integration suite has 83 passing tests, including 29 new interpretation/API checks. Model transport is mocked; live interpretation quality remains unverified until a key is configured.
