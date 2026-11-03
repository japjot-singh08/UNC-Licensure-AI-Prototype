# Engineering and research evaluation

Date: November 3, 2026. Mode: deterministic local retrieval. This report records measured behavior, not a certification of student eligibility or current licensing requirements.

## Findings

The application imports and retrieves the provided workbook successfully. The tested official records preserve category distinctions, raw values, missing fields, inactive status and independently joined enrollment/disclosure sources. Clarification occurs before determinations for the tested ambiguous Architecture queries. Context changes trigger a new jurisdiction lookup. A narrow ID follow-up returns only the selected ID.

Snapshot SHA-256: `aa014c7605025534e9b98c523d038ce7eb75f798c1c49c8bc43c52c4e7bc30f2`. The database contains 282 programs, 58 jurisdictions and 16,356 determinations, plus 16,298 enrollment and 16,240 disclosure rows. All 48,894 field values in those three fact tables were checked against physical workbook cells. Missing view rows produce 174 warnings; inactive enrollment blanks remain blank.

## Observed results

| Evaluation                           | Sample / denominator                                                               | Result                                                                           |
| ------------------------------------ | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Unit/integration suite               | 54 Vitest tests                                                                    | 54 passed                                                                        |
| Deterministic repeatability          | 140 attempts: 20 each for six official lookup scenarios and one ambiguous scenario | 140 completed; 140 satisfied all tested assertions                               |
| Repeatability retrieval failures     | Same 140 attempts                                                                  | 0 observed                                                                       |
| Repeatability clarification failures | 20 ambiguous attempts                                                              | 0 observed                                                                       |
| Repeatability timeouts               | Same 140 local calls                                                               | 0 observed                                                                       |
| Physical source fidelity             | 48,894 imported field values                                                       | 48,894 matched the workbook source cells                                         |
| Import robustness                    | 4 checks                                                                           | Reimport, failed-import preservation, field fidelity and unknown category passed |
| Browser/API/data flows               | 6 Playwright tests                                                                 | 6 passed after repair                                                            |
| TypeScript and production build      | Local environment                                                                  | Passed                                                                           |
| Uncaught browser page errors         | Screenshot verification flow                                                       | 0 observed                                                                       |
| Gemini / Ollama live evaluation      | 0 generations                                                                      | Not configured; blocked for live-provider conclusions                            |
| RAG evaluation                       | 0 approved supporting documents                                                    | Inactive                                                                         |

Median deterministic engine time: 1.19 ms. 95th percentile: 1.80 ms. These include local catalog reads and SQLite queries in the test process, not browser/network/rendering time. A separate local HTTP sample of 20 California Mental Health Counseling requests returned the correct source in 20/20 attempts; median HTTP time was 6.62 ms and p95 was 73.45 ms, including the initial request. Timings are hardware- and cache-dependent. Browser runner timings are in `reports/playwright.json`; any separate HTTP benchmark is labeled in its own JSON evidence.

The 140 repeated requests contain 120 record lookups and 20 clarification-only requests. The lookup scenarios are R202/R207 (same certificate prompt), R203, R204, R205, R206 and the earlier positive NC Architecture case. R208 false assertion, R209 missing records, R210 ID-only scope, exact and paraphrased ambiguity, state/program changes and earlier comparisons are additional regression assertions, not all repeated 20 times.

No incorrect official fields, unsupported provider claims or leaked determinations were observed in the tested assertions. This is not an independently assessed universal unsupported-claim rate. Provider validation tests intentionally supplied bad outputs and verified that they were discarded. No live model generated claims were sampled.

## Failures found and repaired

The first unit/integration run passed 43/47 tests. Four failures exposed exact program ID parsing and context/fuzzy-match interaction problems. The implementation was fixed and expanded to 54 passing regressions.

The first browser run passed 1/6 tests. Five flows failed because a same-origin check compared against Next.js's internally normalized request URL. The source is still protected against cross-origin requests, but the comparison now uses the incoming Host header. All six browser tests then passed. The initial failure log is retained in `reports/playwright-initial-failures.json`.

Further regressions verified that program ID fragments do not imply state abbreviations, West Virginia does not imply Virginia, unknown followups do not reuse prior determinations, and broad Architecture comparisons still request concentration selection.

## Comparison with the historical Gemini Gem

The supplied October 20 testing report records ten continued-testing prompts: nine substantive successes and one workbook-retrieval failure. An identical prompt succeeded in a fresh retry. It also reports earlier clarification leakage, unsupported names, scope repetition and runtime failures. Those are historical observations, not results from this application.

This prototype's structured retrieval did not fail across the selected 140 repeated local attempts. Its architecture removes workbook-access decisions from language-model generation and prevents generated content from overwriting official values. The evidence supports repeatability on this snapshot and test set. It does not establish a causal improvement across all questions: models, interfaces, timing, conditions and denominators differ, and the Gemini Gem was not rerun under matched conditions.

## Reproducible evidence

`reports/vitest.json`, `reports/reliability.json`, `reports/import-tests.json`, `reports/playwright.json`, `reports/browser-console.json`, screenshots, the workbook hash, source coordinates and the setup commands provide the audit trail. Original source documents remain in the project folder. Tests read actual source data; no reconstructed official workbook was used.

## Remaining work

Live Gemini/Ollama integration quality is unverified; no credentials were requested and no models were downloaded. RAG remains inactive. Broader independent prompts, source-owner review, accessibility testing, user usability tasks and approved external-provider testing should precede any student-facing use. See LIMITATIONS.md for the full scope.

## Question interpretation update — November 3, 2026

Optional Gemini interpretation is now implemented separately from the original explanation adapters. Clear questions remain local; unresolved questions can produce validated search fields, followed by the same SQLite retrieval and local templates. Verified ambiguity still requires a choice. Interpretation requests contain the current question and two context-availability flags, without attached workbook rows or chat history. External calls require server-side permission and an explicit UI selection.

See [AI_INTERPRETATION.md](AI_INTERPRETATION.md) for setup, privacy, one-call behavior and the 10/minute, 100/day per-process limits. Earlier 54-test results describe the baseline. The updated unit/integration suite has 83 passing tests, including 29 new interpretation/API checks. Model transport is mocked; live interpretation quality remains unverified until a key is configured.


## Overnight evaluation update
The capped overnight evaluation completed 60 additional live Gemini calls across 20 scenarios: 47 initial expected-behavior passes and 13 incomplete/overcautious results. After fixes, saved-output replay passed 60/60 without new generation. All 16,977 deterministic checks, 99 regressions, 12 browser tests and 14 exact demo steps passed. See [OVERNIGHT_EVALUATION.md](OVERNIGHT_EVALUATION.md) for evidence and scope. No further live calls are authorized within this evaluation.


## Further local followup

The live batch remains capped at 60. Additional local repairs cover stale program/state context, Washington DC and the country of Georgia, credential constraints, name punctuation, and formula-cache/import citation validation. Current results: 111 regression tests, 15 browser tests, 17/17 context checks, 1410/1410 name variants, 14/14 credential checks, 15/15 synthetic importer checks, and 21 exact demo steps. See OVERNIGHT_EVALUATION.md for preserved initial failures and methods.
