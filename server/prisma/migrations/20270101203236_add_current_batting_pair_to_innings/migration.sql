-- AlterTable
ALTER TABLE "Innings" ADD COLUMN     "currentNonStrikerId" UUID,
ADD COLUMN     "currentStrikerId" UUID;

-- AddForeignKey
ALTER TABLE "Innings" ADD CONSTRAINT "Innings_currentStrikerId_fkey" FOREIGN KEY ("currentStrikerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Innings" ADD CONSTRAINT "Innings_currentNonStrikerId_fkey" FOREIGN KEY ("currentNonStrikerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
