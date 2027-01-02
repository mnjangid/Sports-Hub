import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../src/db/prisma.js";
import { updateBowler } from "../src/services/inningService.js";
import { AppError } from "../src/utils/appError.js";

const INNINGS_ID = "11111111-1111-4111-8111-111111111111";
const MATCH_ID = "22222222-2222-4222-8222-222222222222";
const BOWLING_TEAM_ID = "44444444-4444-4444-8444-444444444444";
const TOURNAMENT_SPORT_ID = "55555555-5555-4555-8555-555555555555";
const OTHER_TOURNAMENT_SPORT_ID = "66666666-6666-4666-8666-666666666666";

const BOWLER_1 = "bbbb1111-1111-4111-8111-111111111111";
const BOWLER_2 = "bbbb2222-2222-4222-8222-222222222222";
const BOWLER_3 = "bbbb3333-3333-4333-8333-333333333333";
const USER_ID = "dddd1111-1111-4111-8111-111111111111";

type Restorer = () => void;
const restorers: Restorer[] = [];

afterEach(() => {
  while (restorers.length > 0) {
    restorers.pop()?.();
  }
});

interface MockInnings {
  id: string;
  matchId: string;
  bowlingTeamId: string;
  status: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | "DECLARED";
  totalBalls: number;
  currentBowlerId: string | null;
  match: {
    id: string;
    status: "SCHEDULED" | "LIVE" | "COMPLETED" | "CANCELLED";
    tournamentSportId: string;
    maxOversPerBowler: number | null;
  };
}

function setupMockTx(opts: {
  innings?: Partial<MockInnings>;
  memberships?: Array<{ userId: string; teamId: string; tournamentSportId: string }>;
  deliveries?: Array<{ bowlerId: string | null; isLegalDelivery: boolean }>;
} = {}) {
  const state: MockInnings = {
    id: INNINGS_ID,
    matchId: MATCH_ID,
    bowlingTeamId: BOWLING_TEAM_ID,
    status: "IN_PROGRESS",
    totalBalls: 0,
    currentBowlerId: null,
    match: {
      id: MATCH_ID,
      status: "LIVE",
      tournamentSportId: TOURNAMENT_SPORT_ID,
      maxOversPerBowler: 2,
    },
    ...opts.innings,
  };

  const memberships = opts.memberships ?? [
    { userId: BOWLER_1, teamId: BOWLING_TEAM_ID, tournamentSportId: TOURNAMENT_SPORT_ID },
    { userId: BOWLER_2, teamId: BOWLING_TEAM_ID, tournamentSportId: TOURNAMENT_SPORT_ID },
    { userId: BOWLER_3, teamId: BOWLING_TEAM_ID, tournamentSportId: TOURNAMENT_SPORT_ID },
  ];

  const deliveries = opts.deliveries ?? [];

  const originalTx = prisma.$transaction;
  restorers.push(() => {
    prisma.$transaction = originalTx;
  });

  prisma.$transaction = (async (fn: (tx: unknown) => Promise<unknown>) => {
    const tx = {
      innings: {
        findUnique: async () => ({ ...state }),
        update: async ({ data }: { data: { currentBowlerId: string } }) => {
          state.currentBowlerId = data.currentBowlerId;
          return { ...state };
        },
      },
      teamMembership: {
        findFirst: async ({
          where,
        }: {
          where: { userId: string; teamId: string; tournamentSportId: string };
        }) => {
          return (
            memberships.find(
              (m) =>
                m.userId === where.userId &&
                m.teamId === where.teamId &&
                m.tournamentSportId === where.tournamentSportId,
            ) ?? null
          );
        },
      },
      scoreEvent: {
        findMany: async () => deliveries,
      },
      matchLineupPlayer: {
        count: async () => 0,
      },
    };

    return fn(tx);
  }) as unknown as typeof prisma.$transaction;

  return { state };
}

test("1. Sets opening bowler, supports plain reselection before ball, and mid-over replacement", async () => {
  const { state } = setupMockTx();

  const opened = await updateBowler(INNINGS_ID, USER_ID, {
    bowlerId: BOWLER_1,
    expectedBowlerId: null,
  });
  assert.equal(opened.currentBowlerId, BOWLER_1);

  // Plain reselection before any ball of the over
  const reselected = await updateBowler(INNINGS_ID, USER_ID, {
    bowlerId: BOWLER_2,
    expectedBowlerId: BOWLER_1,
  });
  assert.equal(reselected.currentBowlerId, BOWLER_2);

  // Mid-over replacement after 2 balls in over 0
  setupMockTx({
    innings: { totalBalls: 2, currentBowlerId: BOWLER_2 },
    deliveries: [
      { bowlerId: BOWLER_2, isLegalDelivery: true },
      { bowlerId: BOWLER_2, isLegalDelivery: true },
    ],
  });
  const replaced = await updateBowler(INNINGS_ID, USER_ID, {
    bowlerId: BOWLER_3,
    expectedBowlerId: BOWLER_2,
  });
  assert.equal(replaced.currentBowlerId, BOWLER_3);
  assert.equal(state.currentBowlerId, BOWLER_2);
});

test("2. Rejects stale expectedBowlerId with 409", async () => {
  setupMockTx({ innings: { currentBowlerId: BOWLER_1 } });

  await assert.rejects(
    () =>
      updateBowler(INNINGS_ID, USER_ID, {
        bowlerId: BOWLER_2,
        expectedBowlerId: null,
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 409,
  );
});

test("3. Rejects bowler not active on bowling team in match TournamentSport (400)", async () => {
  setupMockTx({
    memberships: [
      { userId: BOWLER_1, teamId: BOWLING_TEAM_ID, tournamentSportId: OTHER_TOURNAMENT_SPORT_ID },
    ],
  });

  await assert.rejects(
    () =>
      updateBowler(INNINGS_ID, USER_ID, {
        bowlerId: BOWLER_1,
        expectedBowlerId: null,
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 400,
  );
});

test("4. Rejects bowler who bowled in previous over (both new over and mid-over replacement) with 409", async () => {
  // New over (over 1): BOWLER_1 bowled in over 0
  setupMockTx({
    innings: { totalBalls: 6, currentBowlerId: null },
    deliveries: Array.from({ length: 6 }, () => ({ bowlerId: BOWLER_1, isLegalDelivery: true })),
  });
  await assert.rejects(
    () =>
      updateBowler(INNINGS_ID, USER_ID, {
        bowlerId: BOWLER_1,
        expectedBowlerId: null,
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 409,
  );

  // Mid-over replacement in over 1: BOWLER_1 bowled a wide in over 0, so cannot replace BOWLER_2 in over 1
  setupMockTx({
    innings: { totalBalls: 7, currentBowlerId: BOWLER_2 },
    deliveries: [
      { bowlerId: BOWLER_1, isLegalDelivery: false },
      ...Array.from({ length: 6 }, () => ({ bowlerId: BOWLER_3, isLegalDelivery: true })),
      { bowlerId: BOWLER_2, isLegalDelivery: true },
    ],
  });
  await assert.rejects(
    () =>
      updateBowler(INNINGS_ID, USER_ID, {
        bowlerId: BOWLER_1,
        expectedBowlerId: BOWLER_2,
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 409,
  );
});

test("5. Enforces maxOversPerBowler (any ball in an over counts as 1 over for that bowler)", async () => {
  setupMockTx({
    innings: {
      totalBalls: 12,
      currentBowlerId: null,
      match: {
        id: MATCH_ID,
        status: "LIVE",
        tournamentSportId: TOURNAMENT_SPORT_ID,
        maxOversPerBowler: 1,
      },
    },
    deliveries: [
      { bowlerId: BOWLER_1, isLegalDelivery: false }, // 1 wide in over 0 counts as 1 over for BOWLER_1
      ...Array.from({ length: 6 }, () => ({ bowlerId: BOWLER_3, isLegalDelivery: true })),
      ...Array.from({ length: 6 }, () => ({ bowlerId: BOWLER_2, isLegalDelivery: true })),
    ],
  });

  await assert.rejects(
    () =>
      updateBowler(INNINGS_ID, USER_ID, {
        bowlerId: BOWLER_1,
        expectedBowlerId: null,
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 409,
  );
});
