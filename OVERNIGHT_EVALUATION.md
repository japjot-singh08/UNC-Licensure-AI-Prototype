# Overnight evaluation November 3 2026

## Measured results

- Real Gemini generation attempts: 60 total, exactly at the authorized cap. Twenty synthetic scenarios, each interpreted three times independently. All attempts completed without provider HTTP failures or timeouts.
- Initial expected-behavior passes: 47/60. Incomplete or unnecessary-clarification responses: 13/60. Failures by scenario: {'L04': 3, 'L05': 3, 'L08': 3, 'L16': 2, 'L17': 2}.
- Repaired code replayed the same saved model outputs: 60/60 passes with zero additional generations. This is offline repair validation, not a new live-model accuracy measurement.
- Live extraction median: 932.6 ms; p95: 1584.6 ms. These are harness extraction times, excluding browser rendering.
- Deterministic matrix and variations: 16,977/16,977 passed. Includes 16,356 exact-ID/jurisdiction combinations, 282 official-name queries, 282 state followups, 50 comparisons and seven unsupported/adversarial inputs.
- Regression suite: 99 passing tests. Expanded browser suite: 12 passing tests. Exact demo sequence: 14 assertions passed. TypeScript and production build passed.
- Import tests again checked all 48,894 imported official/enrollment/disclosure values against physical workbook cells. Reimport and failed-import preservation checks passed.

## Evaluation method

Live tests call the extraction component directly with synthetic questions and two prior-selection availability flags, then validate records and response behavior locally. They do not upload the workbook, catalog, official values, prior history or keys. This deliberately exercises the model on every test, independently of the app's local-first decision to skip AI for clear questions. Attempts were reserved in a persistent ledger before calls and paced seven seconds apart, below ten/minute. Failures would count against the same 60-attempt cap. No live calls are permitted after this cap.

The source oracle uses the actual SQLite snapshot with physical source coordinates; a separate importer test exhaustively compares imported fields to their cached Excel cells. Live response checks compare exact program IDs, jurisdictions, raw determinations, categories, enrollment, disclosures and source cells, plus clarification, ID-only, source-only and general explanation behavior.

## Failures and repairs

The first deterministic sweep had 56 full-name failures, all unnecessary clarifications; exact-ID retrieval passed all 16,356 cases. Full official names now resolve before state-abbreviation cleanup, and longer concentration names suppress contained shorter names only when the shorter name was not independently requested. Complete names and IDs are masked during jurisdiction parsing, avoiding MS becoming Mississippi. Duplicate official names remain ambiguous. The repaired matrix passes all 282 full-name cases.

Live failures involved Reading Education MEd abbreviation handling (3), Family Nurse Practitioner MSN/program-specific pathway scope (3), broad workbook questions misclassified as source-only (3), unnecessary clarification before declining a guarantee (2), and unnecessary clarification before defining a general pathway (2). These outputs did not satisfy the case acceptance criteria. Saved outputs now pass after repairs to local degree normalization and intent composition. Instruction text was clarified, but its effect on new generations has not been evaluated because the live-call cap was reached.

An intermediate program-name masking change broke jurisdiction ordering in the false-assertion regression. The existing test caught it; masking now preserves non-whitespace placeholders and consistent positions, and the regression passes. Malformed origins return 403 and invalid JSON returns 400 instead of a generic server failure.

## Limitations

Twenty questions repeated three times are a small, selected sample. No global accuracy percentage is claimed. No incorrect official field values were observed in the inspected assertions, but unsupported-claim frequency was not assessed by an independent blinded reviewer. Offline replay does not establish future model behavior. Source freshness, broader language coverage, user task completion and accessibility remain open evaluation areas.

No billing settings were changed. Exactly 60 additional live attempts were made during this evaluation; prior setup probes are outside that sample. Local limits are per server process, not provider billing guarantees. Continued overnight work must use only local/synthetic regression tests, never reset or bypass the live ledger, and stop at the agreed morning cutoff or an execution/usage limit.

## Deliverables

The Word demo guide contains 14 exact local demo steps and all 20 live natural-language scenarios with expected answers, context instructions, source references and initial versus replay results. The CSV catalog contains every 16,356 tested exact-ID/state prompt and expected source fields. Original workbook and testing report remain intact. Audit files are in reports/overnight; never copy .env.local into reports.


## Additional local evaluation at 3 AM Eastern

The live generation ledger remains frozen at 60. Additional local tests found wrong context and credential selections that were not exposed by the earlier matrix. After a valid California lookup, some unrecognized multiword locations reused California, and unresolved program/state requests could leave stale selections for later enrollment questions. Washington DC could select both Washington state and the District of Columbia; an explicit country of Georgia query could select the US state. Eleven of seventeen initial context checks failed. All 17/17 now pass after clearing unresolved dimensions, preserving pending program choices when the state changes, normalizing Washington DC, and treating the country separately. The AI validation path also cannot restore explicitly invalidated prior selections.

Spacing and punctuation variants exposed 63 cases where an MS degree code could also select Mississippi. The repaired full-name masking uses normalized text with original character offsets. All 1,410/1,410 case, spacing, punctuation and lowercase-ID checks now pass.

Credential checks exposed ten of fourteen initially incorrect behaviors, including selecting the Mental Health Counseling MA for a PhD request and the Dance BA for a master's request. Program matching now honors degree/certificate wording before partial-name resolution. Tested abbreviations normalize locally, and Advanced Standing without a discipline asks for a choice across Architecture and Social Work. All 14/14 credential checks pass; additional positive and ambiguity regressions also pass.

Synthetic importer fixtures exposed fixed column letters in some source citations, acceptance of uncached formulas as blanks, and acceptance of Excel error values. Physical citation columns now derive from headers. Formula/cache validation rejects missing caches and Excel errors before publication. Failed temporary databases are cleaned, and a simulated integrity-check failure preserves the valid database. All 15/15 synthetic import checks pass. A fresh exhaustive audit of the actual workbook still matches all 48,894 imported fact values; these fixtures never replace the official database.

Current regression suite: 111 passed. Browser suite: 15 passed. Exact local demo steps: 21 verified. The complete 16,977-record/matching/context matrix and 60 saved-output replay checks also pass on the repaired code. The original live 47/60 result is unchanged; no new live generations were made after the cap.


## Comparison followup — 3:32 AM
Sixteen new deterministic comparison checks initially passed 7 and failed 9. Repairs resolve each shortened program name independently, reuse the selected program in state-only comparisons, preserve explicitly requested program/state pairs across source-only followups, reset pair scope on a new state/program, and prevent MA degree wording from adding Massachusetts. Unknown programs still receive clarification without a partial determination. All 16 now pass, with original failures preserved in comparison-before-fixes.json.

Verification after these repairs: 112 regression tests, 16 browser tests, 16,977 exhaustive local checks, 1,410 name variants and all 60 saved-output replays pass. Production build and TypeScript check pass. Exactly 60 external generation attempts remain in the frozen ledger. Four comparison examples bring the Word guide to 25 local demo steps plus 20 live scenarios. This does not change the original 47/60 live result or claim new model generations.


## Request isolation and mobile followup — 3:32 AM
Passed 72 actual localhost API requests in groups of 12 concurrent requests across three program IDs and four jurisdictions. Every response matched the expected program, jurisdiction, raw determination, enrollment, disclosure and physical source cell; each request forced local interpretation and deterministic responses. A 375×812 mobile keyboard flow passed question submission, keyboard source expansion, source-only followup and reset with no horizontal document overflow. Eight additional API context tests passed, including malformed/excessive pairs, forged source values, unknown IDs and zero external fetches. No application defect or production source change was needed. Current full regression total120 and browser total18; TypeScript passed. Live ledger remains60.


## Import dimension safeguards — 3:35 AM
Four new synthetic invalid-workbook cases were initially accepted: an empty authority and view dataset, duplicate crosswalk descriptions, duplicate crosswalk abbreviations, and a missing crosswalk abbreviation with empty views. The importer now rejects zero authoritative program rows and requires unique, nonblank textual state names and codes (duplicates checked ignoring case and surrounding whitespace). All19 synthetic validation cases now pass, retaining the previous valid database and recording a failed import for invalid fixtures. The actual workbook was re-imported only into a temporary directory; all4 source tests pass again, including48,894 physical source-cell comparisons. The original university workbook and database were preserved.


## Pending request lifecycle — 3:40 AM
Two intercepted-response browser cases initially failed: New conversation left the old request busy, and a late failure restored the previous question over a new draft. The client now assigns each request a sequence ID and AbortController; reset invalidates the ID, aborts the old fetch and clears busy state. Late success/error/finally handlers cannot change the new conversation. All3 lifecycle checks pass, including normal error restoration and successful retry. The complete browser suite now passes21 tests. An intermediate assertion also matched Next.js's empty route-announcer alert; it was corrected to target the app error banner, with the intermediate evidence retained. TypeScript and production build passed after the client fix. No AI calls were used.


## Datastore recovery and jurisdiction wording — 3:42 AM
Three temporary-database cases pass: missing file, corrupt bytes and empty SQLite schema. Chat and status return safe503 responses without records, file paths, raw SQLite details or external calls; switching the test environment back to the valid database restores200 responses and the exact California source cell. The original database is never modified. The browser stays editable through a sustained synthetic status outage and recovers its validated282-program58-jurisdiction snapshot after reload. An intermediate browser fixture only failed its first status request, which development mode immediately repeated; the fixture now holds all status requests unavailable until explicit recovery. No app code change was necessary. All232 official jurisdiction wording variants (upper/lowercase abbreviations with prepositions and uppercase full names) return exactly one correct record with matching raw values and citation. Current regression suite124 passed; browser suite22 passed. Live generation ledger unchanged60.


## Explicit comparison locations — 3:48 AM
Five new comparison-location cases initially passed1 and failed4. If an unknown place appeared beside one program and a valid state beside another, the parser could reuse that valid state for both. Each clause now checks its explicit location before sharing any state; unknown locations request clarification without records. Local mode also treats Cali as unresolved rather than silently using the other clause's state. All5 cases now pass. The both-programs qualifier preserves explicit pairs, while an explicit request for each/both jurisdiction permits all combinations. Two offline interpreted-pair tests verify that a flat AI list cannot invent pair bindings after local location ambiguity, but an explicit request for each program in each state can return4 verified records. This intentionally requests clarification when the available interpretation cannot establish the relationship; no new model call was made. Browser tests verify refusal of an unknown location and successful correction to2 exact pairs. Current128regressions and23browser tests pass, as do16977matrix checks and60saved-output replays. TypeScript and production build pass after these fixes. The guide addsD26/D27, bringing it to27local demo steps plus20live scenarios.

A final regression also verifies that the word for before a complete official program name is not mistaken for an unknown location. Masked names are ignored by that location check. Current regression total129; the previous128 figure was before this last added case.


## Incomplete comparison followups and plain state clarification — 3:58 AM
Four new context cases initially failed:3 program-only followups after an incomplete comparison reused a surviving partial state, and1 deliberately unhelpful synthetic AI interpretation restored the original state. Incomplete comparisons now clear both selected dimensions; AI cannot restore rejected jurisdictions. Program-context blocking is scoped to explicit program changes and incomplete comparisons, preserving ordinary nickname followups such as Lone Star State. An intermediate over-broad guard broke that existing test and was corrected before final validation. A fifth context test verifies invalid option numbers do not answer, a valid option uses the changed state, and a new explicit program clears the old pending choice. All5 pass.

A separate state-only clarification matrix initially failed all174 full-name/uppercase-abbreviation/lowercase-abbreviation cases across58 jurisdictions. Exact jurisdiction-only replies now retain the previously selected program and complete the lookup. Standalone lowercase state codes are recognized without treating lowercase codes embedded in other text as states. An intermediate version passed172/174; lowercase as and sc were still parsed as program terms and are now handled as jurisdiction-only replies before program matching. All174 pass. The final original project passes135regressions and24browser tests, including the full valid→incomplete→program-only→nc flow. TypeScript/build and saved-output replay passed. GuideD28/D29 adds a two-message clarification demonstration; total29localitems+20live scenarios=49numberedprompts/items. Exactly60live model calls remain frozen; no billing or credits were enabled.


## Offline intent catalog and metadata context — 4:05 AM
All1692 offline structured-intent checks pass across282programs: ID-based program-ID/status/source/lookup intents plus exact-name program-ID/status intents. Expected ambiguity is independently derived from duplicate official names in the catalog, and those cases require exactly the corresponding verified choices rather than facts. Lookup values and physical citation cells match SQLite; these fixtures do not invoke or evaluate a live model. Two new existing-context cases initially failed: AI-interpreted metadata erased a prior state and broke the next source-only request. Metadata now preserves an omitted jurisdiction already present in the sanitized context; explicitly invalidated locations remain absent. Both cases pass. Originalproject138regressions and24browser checks pass; TypeScript/build and60saved-output replay pass. Guide remains49numbereditems, with updated findings and test totals. Frozenliveledger60.


## Multi-program metadata followups — 4:10 AM
Three new offline interpreted-followup cases initially failed after an exact2-pair comparison: citation, program-ID and status requests did not preserve their already verified scope. Metadata requests with no new program/location queries and explicit previous-selection references now reuse deterministic response paths with the prior exact pairs; they cannot flatten those pairs into4 combinations. Cite/cited/citing is recognized as a source request. All3 pass; unit assertions verify exactly2 source lines(S21/AX16, excludingS16), exactly2 IDs,2active statuses and unchanged pair context. Originalproject141regressions and24browser checks pass. TypeScript/build and60saved-output replay pass. Guide49items updated and live ledger remains60. No provider request was made for these synthetic cases.


## Chained conversations and source identifier fidelity — 6:18 AM
A new deterministic-seed audit tested1000distinct nine-turn conversations (9000checks): exact2-pair comparisons, source-only replies, IDs, status, plain-state changes for both programs, explicit program narrowing, unsupported location reset, and fresh state clarification. Initial results reported34 ID-only failures, all caused by an incorrect test assertion that split responses at newlines. The workbook itself contains6 IDs with embedded line breaks (OFFICIAL_DATASTORE!B81:B86). The app correctly retained those raw identifiers. The oracle now validates the exact expected ID set and complete raw ID rendering without splitting internal ID newlines; all9000checks pass, external fetch count0. Initial results are preserved as chains-20261103-before-oracle-fix.json. No application change was needed.

Independent workbook-to-database verification checked all282programs across ID/name/degree/campus/status (1410metadata values), all matching. The guide documents that a complete quoted CSV identifier must be copied, including any embedded line break. Latestoriginalappsource/tests match stagedverifiedsource. The guide copy interrupted before the earlier wake has now been updated in the original project. This wake did not generate any external model call; ledger remains60.


## Source identifier copy and paste — 6:45 AM
Six browser cases initially failed because the source panel used normal whitespace, visually collapsing the embedded newline in each of the six official IDs into a space. The underlying stored identifiers and API fields were correct. The Program Unique ID field now uses pre-wrap formatting so rendered/copyable text preserves significant source line breaks. All6 affected records pass a full rendered-text→paste→same-record round trip, and the complete browser suite passes30 tests. A source-panel screenshot was visually inspected. No canonical ID, workbook or database value was normalized or changed. TypeScript and production build pass. The Word guide's copying advice now includes the expanded source panel. Live generation ledger remains60.


## Exported CSV catalog integrity — 7:15 AM
An independent standard-library CSV reader verified the complete exported catalog against read-only database tables:16356 unique program/jurisdiction rows,9 columns and147204 matching field values, with no missing/duplicate keys. Both catalog copies are byte-identical (SHA25684a02d291def28da3b9dd73366db13837543bc1d5bc59059ffc4ae018e97921f). Quoted multiline IDs survive parsing unchanged. Seven prompts parsed from the actual CSV (all6multiline IDs plus the leading-hyphen minor ID) also retrieved the correct program, state, raw determination, category, enrollment, disclosure and source cell with0external calls. TypeScript passes with the new isolated validation scripts. No application defect or code change was needed; existing141regression/30browser and reviewed49-itemguide remain unchanged. No document regeneration was necessary for this non-defect verification.


## Oversized jurisdiction context — 7:47 AM
A new boundary regression initially failed: rejecting a nine-jurisdiction comparison retained the previous program and California selection. The rejection now clears programs, jurisdictions, pending choices and pair bindings, so an enrollment followup cannot answer using stale facts. The regression verifies no records and a valid next-request context. All142 regressions pass; TypeScript and production build pass. The test initially expected only the clarify response kind after clearing context; missing is also a valid no-facts response and the assertion now permits both. Before/after evidence is preserved. No additional model call was made; ledger remains60.


## Oversized program selections — 8:13 AM
A distinct local boundary audit passed120 assertions across20 groups of9 exact programs, each starting after a prior two-pair comparison. Every oversized request returned all9 verified choices without facts or old pair bindings, with a context accepted by the API schema. Invalid option99 returned no facts; choosing option1 retained Alabama; changing to California before choosing option9 used California. External fetch count0. TypeScript passed. No application defect or source change was needed;142 regressions and30 browser tests remain the latest full-suite results. The49-item13-page guide is unchanged. New validation scripts and evidence are synced to the original prototype. The prior render's stale page14PNG was removed after the emitted finalPDF confirmed13pages. Live ledger remains60.


## Final delivery audit — 8:43 AM EST
Stopped under the execution/usage-limit condition: the goal tool reports usageLimited. Overnight heartbeat is now PAUSED using the app automation tool. No uninterrupted-execution claim is made. The final audit verifies55 source/test/script files match the original prototype with0 mismatches; Word and CSV copies match exactly; official workbook and database hashes remain unchanged; ledger has exactly60 live reservations. Initial live47/60 and repaired offline replay60/60 remain distinct. Latest saved full reports show142/142 regressions and30/30 browser tests,0 failures/flakes. The guide contains49 numbered items across13 pages; changed pages1/13 visually reviewed and pages2–12 match earlier reviewed PNG hashes. CSV has16356 parsed data rows. Additional120 program-boundary assertions passed. No unresolved defect or pending test process remains from completed checks. Audit evidence: reports/overnight/final-delivery-audit.json. All required deliverables are verified.


## Post evaluation screenshot repair November 3
The reported Tax Accounting and Lone Star State question failed local matching and then reached the five second Gemini deadline. Local resolution now recognizes the four verified accountancy concentration labels when reordered before the degree and maps the exact Lone Star State nickname to Texas. The exact reported question is answered locally without a provider request. Six new regressions include all four concentration labels, credential and unsupported concentration guards, and a no-Gemini-call assertion. All148 regressions, the16977-check local matrix,60 saved-output replays, TypeScript and production build pass. An additional browser test verifies the exact screenshot question returns one Tax Accounting Texas record. The5second timeout and no automatic retries remain unchanged; fresh provider availability was not tested. No additional live model call was made.


## Separately authorized Gemini latency diagnosis
After the overnight evaluation was complete, the user authorized one fresh live call. HTTP200 arrived in10868ms with valid Tax Accounting/Texas intent and the correct grounded record. The app interpretation deadline is now15seconds instead of5. All149 regressions, TypeScript and production build passed. This is one additional diagnostic attempt, separate from the unchanged60-attempt overnight sample; it must not be counted as a new60-call evaluation or used to revise its47/60 initial score. Provider quota allowances from the user table are distinct from unchanged app10/minute100/day process limits. No automatic retry or quota reset occurred.
