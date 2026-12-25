-- Versions of one assessment (QUESTIONNAIRE_VERSIONS_PLAN.md). Every existing questionnaire starts as
-- version 1 of its own family; the seed names families that get a second version.
ALTER TABLE "Questionnaire" ADD COLUMN "family" TEXT, ADD COLUMN "sourceVersion" TEXT;
UPDATE "Questionnaire" SET "family" = "code";
ALTER TABLE "Questionnaire" ALTER COLUMN "family" SET NOT NULL;
CREATE UNIQUE INDEX "Questionnaire_family_version_key" ON "Questionnaire"("family", "version");

ALTER TABLE "Question" ADD COLUMN "previousSortOrder" INTEGER;
