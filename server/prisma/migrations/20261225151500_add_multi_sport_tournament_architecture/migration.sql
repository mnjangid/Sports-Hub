-- Phase 2, Step 1: Multi-Sport Tournament Architecture
-- Additive migration with safe backfill and verification for existing single-sport records.

-- 1. Alter Tournament: add nullable universityId, make sportId optional compatibility field
ALTER TABLE "Tournament" ADD COLUMN "universityId" UUID;
ALTER TABLE "Tournament" ALTER COLUMN "sportId" DROP NOT NULL;

-- 2. Create TournamentSport table
CREATE TABLE "TournamentSport" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tournamentId" UUID NOT NULL,
    "sportId" UUID NOT NULL,
    "universityId" UUID NOT NULL,
    "status" "RecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "TournamentSport_pkey" PRIMARY KEY ("id")
);

-- 3. Add nullable tournamentSportId columns to Team, TeamMembership, and Match
ALTER TABLE "Team" ADD COLUMN "tournamentSportId" UUID;
ALTER TABLE "TeamMembership" ADD COLUMN "tournamentSportId" UUID;
ALTER TABLE "Match" ADD COLUMN "tournamentSportId" UUID;

-- 4. Backfill Tournament.universityId from Sport.universityId via Tournament.sportId
UPDATE "Tournament" AS t
SET "universityId" = s."universityId"
FROM "Sport" AS s
WHERE t."sportId" = s."id"
  AND t."universityId" IS NULL;

DO $$
DECLARE
    missing_univ_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO missing_univ_count
    FROM "Tournament"
    WHERE "universityId" IS NULL;

    IF missing_univ_count > 0 THEN
        RAISE EXCEPTION 'Migration aborted: % Tournament row(s) have NULL universityId after backfill.', missing_univ_count;
    END IF;
END $$;

-- 5. Create one TournamentSport record for each existing Tournament
INSERT INTO "TournamentSport" ("id", "tournamentId", "sportId", "universityId", "status", "createdAt", "updatedAt")
SELECT
    gen_random_uuid(),
    t."id",
    t."sportId",
    t."universityId",
    'ACTIVE'::"RecordStatus",
    t."createdAt",
    CURRENT_TIMESTAMP
FROM "Tournament" AS t
WHERE t."sportId" IS NOT NULL
  AND NOT EXISTS (
      SELECT 1
      FROM "TournamentSport" AS ts
      WHERE ts."tournamentId" = t."id"
        AND ts."sportId" = t."sportId"
  );

-- 6. Backfill Team.tournamentSportId using TournamentSport.tournamentId
UPDATE "Team" AS tm
SET "tournamentSportId" = ts."id"
FROM "TournamentSport" AS ts
WHERE ts."tournamentId" = tm."tournamentId"
  AND tm."tournamentSportId" IS NULL;

DO $$
DECLARE
    missing_team_ts_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO missing_team_ts_count
    FROM "Team"
    WHERE "tournamentSportId" IS NULL;

    IF missing_team_ts_count > 0 THEN
        RAISE EXCEPTION 'Migration aborted: % Team row(s) have NULL tournamentSportId after backfill.', missing_team_ts_count;
    END IF;
END $$;

-- 7. Backfill TeamMembership.tournamentSportId from its Team
UPDATE "TeamMembership" AS m
SET "tournamentSportId" = tm."tournamentSportId"
FROM "Team" AS tm
WHERE tm."id" = m."teamId"
  AND m."tournamentSportId" IS NULL;

DO $$
DECLARE
    missing_membership_ts_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO missing_membership_ts_count
    FROM "TeamMembership"
    WHERE "tournamentSportId" IS NULL;

    IF missing_membership_ts_count > 0 THEN
        RAISE EXCEPTION 'Migration aborted: % TeamMembership row(s) have NULL tournamentSportId after backfill.', missing_membership_ts_count;
    END IF;
END $$;

-- 8. Backfill Match.tournamentSportId using teamA and verify teamA/teamB/winnerTeam consistency
UPDATE "Match" AS mt
SET "tournamentSportId" = tm."tournamentSportId"
FROM "Team" AS tm
WHERE tm."id" = mt."teamAId"
  AND mt."tournamentSportId" IS NULL;

DO $$
DECLARE
    missing_match_ts_count INTEGER;
    mismatched_teams_count INTEGER;
    mismatched_winner_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO missing_match_ts_count
    FROM "Match"
    WHERE "tournamentSportId" IS NULL;

    IF missing_match_ts_count > 0 THEN
        RAISE EXCEPTION 'Migration aborted: % Match row(s) have NULL tournamentSportId after backfill.', missing_match_ts_count;
    END IF;

    SELECT COUNT(*) INTO mismatched_teams_count
    FROM "Match" AS mt
    JOIN "Team" AS ta ON ta."id" = mt."teamAId"
    JOIN "Team" AS tb ON tb."id" = mt."teamBId"
    WHERE ta."tournamentSportId" <> tb."tournamentSportId"
       OR mt."tournamentSportId" <> ta."tournamentSportId";

    IF mismatched_teams_count > 0 THEN
        RAISE EXCEPTION 'Migration aborted: % Match row(s) have teamA and teamB in different TournamentSports.', mismatched_teams_count;
    END IF;

    SELECT COUNT(*) INTO mismatched_winner_count
    FROM "Match" AS mt
    JOIN "Team" AS tw ON tw."id" = mt."winnerTeamId"
    WHERE mt."winnerTeamId" IS NOT NULL
      AND tw."tournamentSportId" <> mt."tournamentSportId";

    IF mismatched_winner_count > 0 THEN
        RAISE EXCEPTION 'Migration aborted: % Match row(s) have winnerTeamId in a different TournamentSport.', mismatched_winner_count;
    END IF;
END $$;

-- 9. Enforce NOT NULL on backfilled required columns
ALTER TABLE "Tournament" ALTER COLUMN "universityId" SET NOT NULL;
ALTER TABLE "Team" ALTER COLUMN "tournamentSportId" SET NOT NULL;
ALTER TABLE "TeamMembership" ALTER COLUMN "tournamentSportId" SET NOT NULL;
ALTER TABLE "Match" ALTER COLUMN "tournamentSportId" SET NOT NULL;

-- 10. Drop old tournament-scoped constraints/indexes that are replaced by sport-scoped ones
DROP INDEX "TeamMembership_one_active_team_per_tournament";
DROP INDEX "Team_tournamentId_name_key";

ALTER TABLE "TeamMembership" DROP CONSTRAINT "TeamMembership_teamId_tournamentId_fkey";
ALTER TABLE "Match" DROP CONSTRAINT "Match_teamAId_tournamentId_fkey";
ALTER TABLE "Match" DROP CONSTRAINT "Match_teamBId_tournamentId_fkey";
ALTER TABLE "Match" DROP CONSTRAINT "Match_winnerTeamId_tournamentId_fkey";

-- 11. Create new unique constraints and indexes
CREATE UNIQUE INDEX "Sport_id_universityId_key" ON "Sport"("id", "universityId");

CREATE UNIQUE INDEX "Tournament_id_universityId_key" ON "Tournament"("id", "universityId");
CREATE INDEX "Tournament_universityId_status_idx" ON "Tournament"("universityId", "status");

CREATE UNIQUE INDEX "TournamentSport_tournamentId_sportId_key" ON "TournamentSport"("tournamentId", "sportId");
CREATE UNIQUE INDEX "TournamentSport_id_tournamentId_key" ON "TournamentSport"("id", "tournamentId");
CREATE UNIQUE INDEX "TournamentSport_id_universityId_key" ON "TournamentSport"("id", "universityId");
CREATE INDEX "TournamentSport_universityId_status_idx" ON "TournamentSport"("universityId", "status");
CREATE INDEX "TournamentSport_tournamentId_status_idx" ON "TournamentSport"("tournamentId", "status");
CREATE INDEX "TournamentSport_sportId_status_idx" ON "TournamentSport"("sportId", "status");

CREATE UNIQUE INDEX "Team_id_tournamentSportId_key" ON "Team"("id", "tournamentSportId");
CREATE UNIQUE INDEX "Team_tournamentSportId_name_key" ON "Team"("tournamentSportId", "name");
CREATE INDEX "Team_tournamentSportId_idx" ON "Team"("tournamentSportId");

CREATE INDEX "TeamMembership_tournamentSportId_userId_status_idx" ON "TeamMembership"("tournamentSportId", "userId", "status");

CREATE UNIQUE INDEX "TeamMembership_one_active_team_per_tournament_sport"
ON "TeamMembership" ("tournamentSportId", "userId")
WHERE "status" = 'ACTIVE';

CREATE INDEX "Match_tournamentSportId_status_idx" ON "Match"("tournamentSportId", "status");

-- 12. Add composite foreign keys
ALTER TABLE "Tournament"
ADD CONSTRAINT "Tournament_universityId_fkey"
FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TournamentSport"
ADD CONSTRAINT "TournamentSport_tournamentId_universityId_fkey"
FOREIGN KEY ("tournamentId", "universityId") REFERENCES "Tournament"("id", "universityId") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TournamentSport"
ADD CONSTRAINT "TournamentSport_sportId_universityId_fkey"
FOREIGN KEY ("sportId", "universityId") REFERENCES "Sport"("id", "universityId") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Team"
ADD CONSTRAINT "Team_tournamentSportId_tournamentId_fkey"
FOREIGN KEY ("tournamentSportId", "tournamentId") REFERENCES "TournamentSport"("id", "tournamentId") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TeamMembership"
ADD CONSTRAINT "TeamMembership_teamId_tournamentSportId_fkey"
FOREIGN KEY ("teamId", "tournamentSportId") REFERENCES "Team"("id", "tournamentSportId") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TeamMembership"
ADD CONSTRAINT "TeamMembership_tournamentSportId_tournamentId_fkey"
FOREIGN KEY ("tournamentSportId", "tournamentId") REFERENCES "TournamentSport"("id", "tournamentId") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Match"
ADD CONSTRAINT "Match_tournamentSportId_tournamentId_fkey"
FOREIGN KEY ("tournamentSportId", "tournamentId") REFERENCES "TournamentSport"("id", "tournamentId") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Match"
ADD CONSTRAINT "Match_teamAId_tournamentSportId_fkey"
FOREIGN KEY ("teamAId", "tournamentSportId") REFERENCES "Team"("id", "tournamentSportId") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Match"
ADD CONSTRAINT "Match_teamBId_tournamentSportId_fkey"
FOREIGN KEY ("teamBId", "tournamentSportId") REFERENCES "Team"("id", "tournamentSportId") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Match"
ADD CONSTRAINT "Match_winnerTeamId_tournamentSportId_fkey"
FOREIGN KEY ("winnerTeamId", "tournamentSportId") REFERENCES "Team"("id", "tournamentSportId") ON DELETE RESTRICT ON UPDATE CASCADE;
