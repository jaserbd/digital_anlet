-- Value calculator (PRE_CONSULTANT_PLAN.md M3). Additive only.
CREATE TABLE "ValueCase" (
    "id" TEXT NOT NULL,
    "family" TEXT NOT NULL,
    "inputs" JSONB NOT NULL DEFAULT '{}',
    "currency" TEXT NOT NULL DEFAULT 'EUR',
    "assumptions" JSONB,
    "approvedAt" TIMESTAMP(3),
    "approvedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "projectId" TEXT,
    "organizationId" TEXT NOT NULL,
    "opCoId" TEXT,
    CONSTRAINT "ValueCase_pkey" PRIMARY KEY ("id")
);

-- One row per scope and assessment, also where project or NatCo is null.
CREATE UNIQUE INDEX "ValueCase_organizationId_projectId_opCoId_family_key" ON "ValueCase"("organizationId", "projectId", "opCoId", "family") NULLS NOT DISTINCT;

ALTER TABLE "ValueCase" ADD CONSTRAINT "ValueCase_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ValueCase" ADD CONSTRAINT "ValueCase_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ValueCase" ADD CONSTRAINT "ValueCase_opCoId_fkey" FOREIGN KEY ("opCoId") REFERENCES "OpCo"("id") ON DELETE CASCADE ON UPDATE CASCADE;
