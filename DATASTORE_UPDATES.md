# Updating the licensure datastore

## For Steve or the datastore owner

1. Open the assistant and click **Upload / manage datastore**. On a phone, open **Data source**, then **Manage datastore uploads and saved versions**.
2. Enter the administrator password if prompted.
3. Choose the complete updated `.xlsx` workbook and click **Check workbook and preview changes**.
4. Review added, changed and removed programs, changed state values and missing-data warnings. Expand the lists to see names and IDs.
5. Confirm any removals, then click **Publish updated datastore**. Selecting or uploading a file alone does not change the active data.
6. Return to the assistant. New published programs are immediately searchable.

To undo an update, use **Saved versions → Review restore → Restore this version**. The current version is saved as well. Routine updates require no terminal commands.

## Workbook requirements

Use the original sheet/column names, including `OFFICIAL_DATASTORE`, `STATES`, `ENROLLMENT_ELIGIBILITY_VIEW_UNP` and `DISCLOSURE_TEXT_VIEW_UNPIVOTED`. Preserve supplied Program Unique IDs. Provide new program IDs and identifying codes in the workbook; this application does not invent IDs.

Provide the complete updated enrollment/disclosure views too. If those are calculated by the source spreadsheet, recalculate/regenerate them in that application before exporting/saving. Adding rows to an exported official sheet alone may leave other views stale. This uploader does not execute Google Sheets formulas or reconstruct absent view records.

Duplicate identifiers/codes, unmatched view rows, missing required sheets, invalid formula caches and unrecognized/blank state determinations block publication. Missing enrollment/disclosure records appear as warnings and remain `Not recorded`, never guessed approvals. Existing source gaps are shown too. Uploads replace the complete snapshot; removals are flagged before publication.

Maximum file size: 20 MB (200 MB expanded). Previews expire after one hour. If someone publishes another update after your preview, upload again to review the latest differences. Failed validation leaves the current data unchanged.

## Server setup

Use persistent writable storage for `data/licensure.sqlite` (or `DATABASE_PATH`) and the adjacent `datastore-updates` directory. Set `PYTHON_BIN` to a Python executable with `openpyxl` installed, or provide `python3` with openpyxl on PATH. Uploads reuse the existing importer; no new JavaScript dependency is required.

On a shared/hosted site, set a strong `DATASTORE_ADMIN_PASSWORD` and use HTTPS. Without that setting, management endpoints accept only loopback localhost, not shared-domain requests. The password remains in page memory, not browser storage. This is a single-server prototype administrator gate, not university SSO. The normal question page does not need the administrator password.

Validated uploads are staged separately. Publication atomically replaces the active SQLite file and archives prior versions under `datastore-updates/versions`. Back up that folder along with the active database. Old previews expire; published versions are retained. Ephemeral/serverless deployments and coordinated multi-instance storage need a different storage design.

## Automatic question understanding

No mode selection is needed. Clear questions match locally. Unresolved wording uses the configured Google API when `ENABLE_GEMINI_PARSING=true`, `ALLOW_EXTERNAL_QUESTIONS=true`, `GEMINI_API_KEY` and `GEMINI_MODEL` are set. The key remains server-side.

Only the current question and two selection-availability flags are sent; the app does not attach workbook rows, catalog or conversation history. Google returns structured search intent, never official determinations. Programs and states are resolved against the uploaded datastore and answers use its verified fields. Outages, invalid responses and limits return clarification rather than invented facts. Limits remain 10 interpretation attempts/minute and 100/day per server process, with no automatic retries.
