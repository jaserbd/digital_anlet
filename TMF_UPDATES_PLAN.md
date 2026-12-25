# TM Forum questionnaire updates

Baseline from the first library check on **2026-12-25** (TM Forum wiki, ANP space, "ANL Questionnaire
Library"). New files: `tmf_updates/2026-12-25/` (23 files). What is done is listed under "Status in the app".

## Where to check

- Needs a TM Forum login in Chrome; plain scripts get a Cloudflare 403.
- Since Dec 2026, "Network Operations" and "Service Operations" have one page per questionnaire with
  a **version table** (version, status, maturity, approval date) — the source for "what is the latest".
- The Excel files are attachments on *other* pages: "Questionnaire Library - In Review" or
  release pages. Find them by file name (GB code), not by page.

## Result per questionnaire

"Same" = same questions, options, weights and criteria as in the app.

| Code | App has | Latest | Difference |
|---|---|---|---|
| GB1523A RAN FM | older | v3.0.1 approved, GA | **Structural**: all 8 questions reworded, weights + criteria changed, options added, KEIs added |
| GB1523B Core FM + Stability | older | v2.2.0 approved, GA | Same for both (questions, weights, criteria); FM guideline text changed |
| GB1523B Core FM | – | v2.3.0 in progress | Draft: weights, criteria and Equipment weight differ — wait for approval |
| GB1523C Fixed Access FM | v1.0.0 | v1.1.0 approved, Beta | Questions + options rewritten, sub-scenarios renamed; weights + criteria same |
| GB1523D Microwave FM | v2.1.0 | v2.1.1 approved, Beta | **Structural**: 9 -> 8 questions (two Intent questions merged), weights changed |
| GB1523D OTN FM | v2.1.0 | v2.1.1 approved, Beta | 7 of 8 questions reworded; weights + criteria same |
| GB1523E IP FM | v2.0.2 | v2.0.2 | Current |
| GB1502D Private Line Delivery | v1.0.0 | v1.1.0 approved, Beta | **Structural**: 9 -> 8 questions, 2 sub-scenarios instead of none |
| GB1504B HBB Complaint Handling | v2.0.0 | v3.0.0 approved, Beta | **Structural**: all 8 questions replaced, weights changed |
| GB1525D OTN Quality Optimization | v1.0.0 | v2.0.0 approved, Beta | **Structural**: all options rewritten, criteria changed |
| GB1503A Mobile Service Assurance | v2.0.0 | v2.1.0 approved, GA | 2 KEIs added, 1 question reworded |
| GB1503H -> GB1503D Private Line Assurance | GB1503H v1.0.0 | GB1503D v2.0.0 approved, Beta | IP part: 1 question reworded; a separate OTN questionnaire added |
| GB1525E IP Quality Optimization | v2.0.1 | v2.0.2 approved, Beta | "Other" sub-scenario now weighted 0.1 (dropped by us so far); questions same |
| GB1524A RAN Change Management | v2.0.0 | v2.0.1 approved, Beta | Small wording ("AI" -> "Intelligent", "Rules" -> "Policies") |
| GB1525A RAN Quality Optimization | v1.1.0 | v1.1.1 approved, Beta | One bracket in a KEI description |
| GB1522B Core Deployment | v1.0.0 | v1.0.1 approved, Alpha | Same; guideline text only |
| GB1524B, GB1524E, GB1528A, GB1504A | v1.1.0 / v1.1.0 / v1.0.0 / v1.1.0 | v1.1.1 / v1.1.1 / v1.1.0 / v1.1.1 | Same (formula fixes in the Excel; the app has its own scoring) |
| GB1503B, GB1505A, GB1521E, GB1522A, GB1526A, GB1529 | – | – | No newer approved version |

New: GB1502A Mobile Service Delivery v1.0.0 (7 questions), GB1502B Home Broadband Service Delivery
v1.0.0 (9), GB1505B Home Broadband Problem Management v1.0.0 (8), GB1524D Transport Change
Management v1.1.0 (9) — all approved, Alpha. GB1504E 5G2B & IoT Complaint Handling v1.0.0 (8) is in
progress, sub-scenario weights still "TBD".

Planned or in progress at TM Forum, no file yet: GB1502E, GB1521D, GB1522D, GB1523F, GB1526D, IP FM v2.1.0.

## Status in the app

Added as second versions (existing projects stay on the old one until an Admin moves them):

- RAN FM v3.0.1 (`parseRanFmV3Xlsx.ts`)
- Fixed Access FM v1.1.0, Microwave FM v2.1.1, OTN FM v2.1.1, OTN Quality Optimization v2.0.0,
  Private Line Service Delivery v1.1.0, Home Broadband Complaint Handling v3.0.0
  (`parseUpdatedQuestionnaires.ts`). All Beta, so the new versions of the last three lose "(R)" and
  become part of new projects by default.
- Individual Services Service Assurance v2.1.0 (2 mandatory KEIs) and IP Quality Optimization v2.0.2
  ("Other" sub-scenario answered and scored). GA / Beta, so also without "(R)" and default.

Updated in place (same options and scoring, so answers stay; `parseReviewQuestionnaires.ts` now reads
the newer files): GB1522B, GB1524A, GB1524B, GB1524E, GB1525A, GB1528A, GB1504A, and IP Private Line
Service Assurance (code still `…GB1503H`, now read from GB1503D v2.0.0: one example added to a note).
Core FM + Stability are labelled v2.2.0; `CORE_FM.xlsx` stays the source, its content is identical.

New (`NEW_QUESTIONNAIRES` in `parseUpdatedQuestionnaires.ts`): GB1502A, GB1502B, GB1505B and GB1524D
(Alpha: "(R)", opt-in per project) and OTN Private Line Service Assurance from GB1503D (Beta: default
for new projects).

"(R)" now follows the maturity on each file's title page (`maturity.ts`): only Alpha keeps it
(GB1522B, GB1528A, GB1529 and the Alpha ones above; also the old v1.0.0 of GB1502D and GB1525D).

Recurring check: `/tmf-check`, compared with `tmf_updates/check/`. TM Forum's version table leaves out
GB1528A, so the check also searches for new Excel files.

Waiting for TM Forum: GB1504E (weights TBD), Core FM v2.3.0 (draft).

Source oddities left as they are: GB1503A's Closed-loop Success Rate has no option for 60-70%, and
its recovery-time formula multiplies an average by 100; GB1502A Q2 option B repeats Q1's confirmation
sentence; GB1502B asks for its KEIs per sub-scenario (here once per response, like all KEIs).

## Parser notes

- RAN v3.0.1: done, `parseRanFmV3Xlsx.ts` (QUESTIONNAIRE_VERSIONS_PLAN.md).
- GB1502D v1.1.0 has no leading scenario column and numbers its sub-scenarios in another order than
  its answer columns.
- The seed updates questions by position and never removes any, so structural versions must not be
  seeded over a questionnaire that has answers.
