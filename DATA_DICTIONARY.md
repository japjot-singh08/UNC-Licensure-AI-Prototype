# Data dictionary and mapping decisions

## Source snapshot

Workbook: `PROFESSIONAL_LICENSURE_DATASTORE-2.xlsx`  
SHA-256: `aa014c7605025534e9b98c523d038ce7eb75f798c1c49c8bc43c52c4e7bc30f2`  
Import timestamp (UTC): `2026-11-03T06:35:31.235174+00:00`

All eight worksheets were inspected: INSTRUCTIONS, OFFICIAL_DATASTORE, ENROLLMENT_ELIGIBILITY_VIEW_UNP, DISCLOSURE_TEXT_VIEW_UNPIVOTED, UNPIVOTED_DATA, VALIDATION & EQUIVALENTS, STATES. The workbook's own instructions are source metadata; they do not authorize actions or replace the build request.

## Sheet mappings

| Sheet                           | Identity and fields                                                                                                         | Physical references                                                                                                          |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| OFFICIAL_DATASTORE              | Program Unique ID; Program; Inactive Indicator; program/degree/major/concentration/campus/minor codes; jurisdiction headers | Program name D; ID B; status A; determinations dynamically located by header                                                 |
| STATES                          | STATE_DESC and STATE                                                                                                        | State names and supported abbreviation crosswalk; only names also present as official columns become supported jurisdictions |
| ENROLLMENT_ELIGIBILITY_VIEW_UNP | PROGRAM_CODE, LEVEL_CODE, DEGREE_CODE, MAJOR_CODE, CONCENTRATION_CODE, CAMPUS_CODE + STATE_FULL_NAME                        | Exact ELIGIBLE_TO_ENROLL_IND at J; PROGRAM_STATE_UID independently checked against official ID + state abbreviation          |
| DISCLOSURE_TEXT_VIEW_UNPIVOTED  | Same six program codes + DISCLOSURE_STATE; name and minor code independently checked                                        | Exact DISCLOSURE_CATEGORY at I; raw disclosure state preserved                                                               |

The six code fields are unique across this actual snapshot, including the minor-only program with empty program code. The importer rejects a future workbook if this identity is ambiguous. No join uses worksheet row equality. Disclosure states have a trailing `*` for some pathways; only that trailing marker is removed for the jurisdiction join. The original state string is stored separately. Missing view records are not reconstructed from the official determination.

Official rows extend through 284, with 282 populated programs; formatted rows extend farther. The importer processes actual nonempty cells and preserves physical row coordinates. There are 58 supported jurisdiction columns. Enrollment has 16,298 records; disclosure has 16,240; determinations have 16,356. The workbook's STATES reference includes a jurisdiction with no official determination column, which is therefore unsupported.

The inactive dual Architecture program has 58 enrollment rows with blank values and no disclosure rows. `---FLED` (Foreign Language K-12 Education minor) has no enrollment or disclosure view rows. These are source gaps, not negative determinations. Import warnings record 174 missing view rows. Blank enrollment values remain NULL. All official determinations in this snapshot match a recognized category.

## Categories

| Normalized key      | Raw text recognition                                  | Required interpretation                                          |
| ------------------- | ----------------------------------------------------- | ---------------------------------------------------------------- |
| direct              | “This program satisfies the educational requirements” | Educational satisfaction only, no individual licensure guarantee |
| alternative_pathway | “pathway to licensure available”                      | Not direct satisfaction; retain DOCUMENTATION REQUIRED           |
| not_licensable      | “not a licensable profession”                         | Does not imply a negative program determination                  |
| no_pathway          | “no known alternative pathway”                        | No known pathway in the datastore                                |
| unable_to_determine | “Unable to determine”                                 | Preserve uncertainty                                             |
| unknown             | Any unrecognized or missing raw value                 | Do not infer a recognized category                               |

Normalization never changes the stored raw value, including repeated spaces and capitalization.

## SQLite tables

- `programs`: ID (primary key), exact name, concentration extracted from parenthesized name where present, degree code, campus code, inactive boolean, name cell reference, complete raw metadata JSON.
- `jurisdictions`: normalized name key (primary key), exact name, abbreviation, official header reference.
- `determinations`: program/jurisdiction composite primary key, raw text, normalized category, physical cell, import hash foreign key.
- `enrollment`: program/jurisdiction primary key, exact raw field or NULL, source cell, raw jurisdiction.
- `disclosures`: program/jurisdiction primary key, exact raw field or NULL, source cell, raw jurisdiction including any `*`.
- `imports`: workbook SHA-256 primary key, filename, timestamp, valid status, counts JSON, validation warnings JSON. Failed attempts and historical import attempts live in `data/import-history.jsonl`.

## Independently checked examples

| Record                                          | Determination          | Enrollment                            | Disclosure                           |
| ----------------------------------------------- | ---------------------- | ------------------------------------- | ------------------------------------ |
| Mental Health Counseling / California           | OFFICIAL_DATASTORE!S21 | ENROLLMENT_ELIGIBILITY_VIEW_UNP!J1109 | DISCLOSURE_TEXT_VIEW_UNPIVOTED!I1051 |
| Addiction certificate / California              | OFFICIAL_DATASTORE!S16 | ENROLLMENT_ELIGIBILITY_VIEW_UNP!J819  | DISCLOSURE_TEXT_VIEW_UNPIVOTED!I761  |
| Advanced Standing Architecture / American Samoa | OFFICIAL_DATASTORE!P2  | ENROLLMENT_ELIGIBILITY_VIEW_UNP!J4    | DISCLOSURE_TEXT_VIEW_UNPIVOTED!I4    |
| Dance / Alaska                                  | OFFICIAL_DATASTORE!O6  | ENROLLMENT_ELIGIBILITY_VIEW_UNP!J235  | DISCLOSURE_TEXT_VIEW_UNPIVOTED!I177  |

All 48,894 imported official/view field values were compared to their source cells in the automated import test. Cached formula values were available in this workbook; no recalculation was performed. Formula counts: enrollment 159,336; disclosure 142,458; UNPIVOTED_DATA 349,141. Derived view freshness still depends on the workbook being correctly recalculated by its owner.
