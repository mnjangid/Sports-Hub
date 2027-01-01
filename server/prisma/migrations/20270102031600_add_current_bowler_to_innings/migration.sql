-- AlterTable
ALTER TABLE "Innings" ADD COLUMN "currentBowlerId" UUID;

-- AddForeignKey
ALTER TABLE "Innings" ADD CONSTRAINT "Innings_currentBowlerId_fkey" FOREIGN KEY ("currentBowlerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
