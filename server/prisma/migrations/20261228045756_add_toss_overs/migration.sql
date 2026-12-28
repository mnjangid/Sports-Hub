-- AlterTable
ALTER TABLE "Match" ADD COLUMN     "tossDecision" TEXT,
ADD COLUMN     "tossWinnerTeamId" UUID,
ADD COLUMN     "totalOvers" INTEGER;
