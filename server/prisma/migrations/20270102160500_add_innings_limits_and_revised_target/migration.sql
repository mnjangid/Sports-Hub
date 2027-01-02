-- AlterTable
ALTER TABLE "Innings"
ADD COLUMN "oversLimit" INTEGER,
ADD COLUMN "maxOversPerBowler" INTEGER,
ADD COLUMN "revisedTarget" INTEGER;

-- AddCheckConstraint
ALTER TABLE "Innings"
ADD CONSTRAINT "Innings_oversLimit_positive_check"
CHECK ("oversLimit" IS NULL OR "oversLimit" >= 1);

ALTER TABLE "Innings"
ADD CONSTRAINT "Innings_maxOversPerBowler_positive_check"
CHECK ("maxOversPerBowler" IS NULL OR "maxOversPerBowler" >= 1);

ALTER TABLE "Innings"
ADD CONSTRAINT "Innings_revisedTarget_positive_check"
CHECK ("revisedTarget" IS NULL OR "revisedTarget" >= 1);
