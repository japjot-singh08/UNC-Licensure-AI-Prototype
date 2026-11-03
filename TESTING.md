# Testing

## Commands

- `npm test`: Vitest unit/integration suite and 20 repetitions for each of seven key scenarios.
- `npm run typecheck`: strict TypeScript verification.
- `npm run build`: optimized Next.js build.
- `python scripts/test_import.py`: repeat import, failed-import preservation, exhaustive source-cell fidelity, unknown category.
- `npm run test:browser`: Playwright Chromium flows against the local application.

Use Python with `requirements.txt` installed. Set `UNC_WORKBOOK` if the workbook has moved. Source data is never synthesized for official assertions.

## Coverage

`tests/chat.test.ts` covers the report's R201–R210 behaviors, earlier report examples, exact and partial names, paraphrases, program IDs, ambiguity, inactive records, all five categories, missing fields, physical coordinates, state/program followups, comparisons, narrow IDs, source-only responses, unknown programs, SQL injection, invalid payloads, stale context and conservative fuzzy matching.

Provider tests stub HTTP and configuration. They cover unavailable providers, timeout rejection, malformed JSON, unsupported claims, contradictory note selection, valid audited notes and external-transmission opt-in. No actual Gemini or Ollama generation was performed. Timeout handling is tested with a rejected timeout error, not a six-second live network wait.

Browser tests cover the actual API/SQLite boundary, clarification then selection, California to North Carolina context change, source details, ID-only response, reset, comparisons, settings, XSS inertness, mobile layout, invalid input, request size and cross-origin rejection.

## Evidence

- `reports/vitest.json`: actual test runner output.
- `reports/reliability.json`: per-attempt values and timings for 140 independent deterministic requests: six answer-key scenarios plus one ambiguous scenario, each repeated 20 times.
- `reports/import-tests.json`: actual importer/source fidelity test results.
- `reports/playwright.json`: final browser test results.
- `reports/playwright-initial-failures.json`: retained evidence of the same-origin bug found before repair.
- `reports/browser-console.json`: uncaught page errors during screenshot verification.
- `reports/home-desktop.png`, `chat-desktop.png`, `chat-mobile.png`: actual browser captures.

The first Vitest execution had 43 passes and four failures (exact ID resolution, numbered clarification, active follow-up and source-only follow-up). Fixes were tested with the same cases. The first browser execution had one pass and five failures caused by same-origin rejection. The check now compares the Origin host with the request Host header; valid browser requests pass and cross-origin requests still fail. Results are scoped to the tested snapshot and sample.

## Question interpretation update — November 3, 2026

Optional Gemini interpretation is now implemented separately from the original explanation adapters. Clear questions remain local; unresolved questions can produce validated search fields, followed by the same SQLite retrieval and local templates. Verified ambiguity still requires a choice. Interpretation requests contain the current question and two context-availability flags, without attached workbook rows or chat history. External calls require server-side permission and an explicit UI selection.

See [AI_INTERPRETATION.md](AI_INTERPRETATION.md) for setup, privacy, one-call behavior and the 10/minute, 100/day per-process limits. Earlier 54-test results describe the baseline. The updated unit/integration suite has 83 passing tests, including 29 new interpretation/API checks. Model transport is mocked; live interpretation quality remains unverified until a key is configured.


## Overnight evaluation update
The capped overnight evaluation completed 60 additional live Gemini calls across 20 scenarios: 47 initial expected-behavior passes and 13 incomplete/overcautious results. After fixes, saved-output replay passed 60/60 without new generation. All 16,977 deterministic checks, 99 regressions, 12 browser tests and 14 exact demo steps passed. See [OVERNIGHT_EVALUATION.md](OVERNIGHT_EVALUATION.md) for evidence and scope. No further live calls are authorized within this evaluation.


## Further local followup

The live batch remains capped at 60. Additional local repairs cover stale program/state context, Washington DC and the country of Georgia, credential constraints, name punctuation, and formula-cache/import citation validation. Current results: 111 regression tests, 15 browser tests, 17/17 context checks, 1410/1410 name variants, 14/14 credential checks, 15/15 synthetic importer checks, and 21 exact demo steps. See OVERNIGHT_EVALUATION.md for preserved initial failures and methods.
