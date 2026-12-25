# Questionnaire versions

TM Forum revises its questionnaires. When questions, options, weights or scoring change, old answers
no longer fit the new questions, so the new version is added **beside** the old one. Old results stay
visible and labelled; scores of different versions are never mixed or converted.

## Decisions

- Existing projects stay on their version. An Admin (Application or Project Admin) moves a project
  with "Move to vX"; it can be switched back, and no answers are deleted. New projects get the newest.
- After a move the other version is read-only in that project. Results stay visible to participants,
  Executives and Admins.
- Dashboards open on the newest version **that has results**, with a version selector, a notice and a
  side-by-side table (submitted, average) marked "not directly comparable".
- A new version starts empty; the person's earlier answer and comment show inside the matching question.
- Changes in wording only are seeded in place, as before.
- Outside projects nobody decides on a move: the newest is offered and older answers stay editable.

## Model

- Each version is its own `Questionnaire` row (own code, questions, answers). `family` ties versions
  together, `version` orders them (unique per family), `sourceVersion` is TM Forum's number.
- `Question.previousSortOrder`: the matching question of the family's previous version.
- Migration `20261225120000_questionnaire_versions`: every existing questionnaire becomes version 1
  of its own family (family = its code).

## Adding a new version

1. Add a config to `parseUpdatedQuestionnaires.ts` (or write a parser) returning a **new** `code`, the existing questionnaire's `family`, the next
   `version`, `sourceVersion`, and `previousSortOrder` where questions match.
2. Add it to `seed.ts` and `textCorrections.test.ts`, with a golden-master test.
3. Deploy, then run `npm run db:seed:questionnaires`. No project changes until an Admin moves it.

Core Fault Management + Stability are one HVS group with fixed codes (`hvsGroups.ts`): a structural
Core update also needs the group, `getCoreDomainSummary` and the combined benchmark made version-aware.

## Status

- Done: version support; second versions of RAN FM, Fixed Access FM, Microwave FM, OTN FM, OTN Quality
  Optimization, Private Line Service Delivery and Home Broadband Complaint Handling.
- Done: the other updates in `TMF_UPDATES_PLAN.md`; "(R)" follows TM Forum's maturity.
- Deployed to `anlet-504115` on 2026-12-25 as revision `anlet-00031-6vc`, after on-demand Cloud SQL backup
  `1798206927271` (rollback: revision `anlet-00030-b7l`; the added columns don't affect it).
  `npm run db:seed:questionnaires` on production: 40 questionnaires, 9 of them "(R)"; answers, results and
  project selections unchanged, existing questions kept their ids, weights and criteria.
