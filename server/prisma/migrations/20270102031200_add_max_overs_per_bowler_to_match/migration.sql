-- AlterTable
ALTER TABLE "Match" ADD COLUMN "maxOversPerBowler" INTEGER;

-- Backfill existing matches that have totalOvers
UPDATE "Match"
SET "maxOversPerBowler" = GREATEST(
  (("totalOvers" + 4) / 5),
  (("totalOvers" + "playersPerSide" - 1) / "playersPerSide")
)
WHERE "totalOvers" IS NOT NULL AND "totalOvers" > 0;

-- AddCheckConstraint
ALTER TABLE "Match"
ADD CONSTRAINT "Match_maxOversPerBowler_positive_check"
CHECK ("maxOversPerBowler" IS NULL OR "maxOversPerBowler" >= 1);
