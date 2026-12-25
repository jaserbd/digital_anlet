-- Target levels (PRE_CONSULTANT_PLAN.md M1). Additive only.
ALTER TABLE "QuestionnaireResponse" ADD COLUMN "expectedLevel" INTEGER;
ALTER TABLE "QuestionnaireResponse" ADD CONSTRAINT "QuestionnaireResponse_expectedLevel_range" CHECK ("expectedLevel" BETWEEN 1 AND 4);

CREATE TABLE "Target" (
    "id" TEXT NOT NULL,
    "family" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    "year" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "projectId" TEXT,
    "organizationId" TEXT NOT NULL,
    "opCoId" TEXT,
    CONSTRAINT "Target_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Target_level_range" CHECK ("level" BETWEEN 1 AND 4)
);

-- One target per scope and assessment, also where project or NatCo is null.
CREATE UNIQUE INDEX "Target_organizationId_projectId_opCoId_family_key" ON "Target"("organizationId", "projectId", "opCoId", "family") NULLS NOT DISTINCT;

ALTER TABLE "Target" ADD CONSTRAINT "Target_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Target" ADD CONSTRAINT "Target_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Target" ADD CONSTRAINT "Target_opCoId_fkey" FOREIGN KEY ("opCoId") REFERENCES "OpCo"("id") ON DELETE CASCADE ON UPDATE CASCADE;
