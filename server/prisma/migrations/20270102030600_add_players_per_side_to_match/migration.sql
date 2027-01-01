-- AlterTable
ALTER TABLE "Match" ADD COLUMN "playersPerSide" INTEGER NOT NULL DEFAULT 11;

-- AddCheckConstraint
ALTER TABLE "Match"
ADD CONSTRAINT "Match_playersPerSide_range_check"
CHECK ("playersPerSide" >= 2 AND "playersPerSide" <= 11);
