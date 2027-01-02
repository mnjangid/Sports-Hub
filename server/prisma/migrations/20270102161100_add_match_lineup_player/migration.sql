-- CreateTable
CREATE TABLE "MatchLineupPlayer" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "matchId" UUID NOT NULL,
    "teamId" UUID NOT NULL,
    "tournamentSportId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MatchLineupPlayer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MatchLineupPlayer_matchId_teamId_userId_key" ON "MatchLineupPlayer"("matchId", "teamId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "MatchLineupPlayer_matchId_userId_key" ON "MatchLineupPlayer"("matchId", "userId");

-- CreateIndex
CREATE INDEX "MatchLineupPlayer_matchId_teamId_idx" ON "MatchLineupPlayer"("matchId", "teamId");

-- CreateIndex
CREATE INDEX "MatchLineupPlayer_userId_idx" ON "MatchLineupPlayer"("userId");

-- AddForeignKey
ALTER TABLE "MatchLineupPlayer" ADD CONSTRAINT "MatchLineupPlayer_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatchLineupPlayer" ADD CONSTRAINT "MatchLineupPlayer_teamId_tournamentSportId_fkey" FOREIGN KEY ("teamId", "tournamentSportId") REFERENCES "Team"("id", "tournamentSportId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatchLineupPlayer" ADD CONSTRAINT "MatchLineupPlayer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
