-- The value calculator is a pilot: off for every organization until an Application Admin switches it on.
ALTER TABLE "Organization" ADD COLUMN "valueEnabled" BOOLEAN NOT NULL DEFAULT false;
