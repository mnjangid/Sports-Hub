-- Fail safely if duplicate ACTIVE coordinator assignments already exist without deleting history
DO $$
DECLARE
  dup_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO dup_count
  FROM (
    SELECT "userId", "sportId"
    FROM "CoordinatorAssignment"
    WHERE "status" = 'ACTIVE'
    GROUP BY "userId", "sportId"
    HAVING COUNT(*) > 1
  ) AS duplicates;

  IF dup_count > 0 THEN
    RAISE EXCEPTION 'Cannot create CoordinatorAssignment_one_active_per_user_sport: % duplicate ACTIVE (userId, sportId) pair(s) exist. Resolve duplicates by marking stale rows INACTIVE before applying this migration.', dup_count;
  END IF;
END $$;

-- Enforce at most one ACTIVE coordinator assignment per (userId, sportId) while preserving INACTIVE history
CREATE UNIQUE INDEX "CoordinatorAssignment_one_active_per_user_sport"
ON "CoordinatorAssignment" ("userId", "sportId")
WHERE "status" = 'ACTIVE';
