import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../src/db/prisma.js";
import { retireHurtBatter, updateBattingPair } from "../src/services/inningService.js";
import { AppError } from "../src/utils/appError.js";

const INNINGS_ID = "11111111-1111-4111-8111-111111111111";
const MATCH_ID = "22222222-2222-4222-8222-222222222222";
const BATTING_TEAM_ID = "33333333-3333-4333-8333-333333333333";
const TOURNAMENT_SPORT_ID = "55555555-5555-4555-8555-555555555555";
const OTHER_TOURNAMENT_SPORT_ID = "66666666-6666-4666-8666-666666666666";

const BATTER_1 = "aaaa1111-1111-4111-8111-111111111111";
const BATTER_2 = "aaaa2222-2222-4222-8222-222222222222";
const BATTER_3 = "aaaa3333-3333-4333-8333-333333333333";
const BOWLER_1 = "bbbb1111-1111-4111-8111-111111111111";
const USER_ID = "dddd1111-1111-4111-8111-111111111111";

type Restorer = () => void;
const restorers: Restorer[] = [];

afterEach(() => {
  while (restorers.length > 0) {
    restorers.pop()?.();
  }
});

function setupMockTx(opts: {
  innings?: Partial<{
    status: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | "DECLARED";
    currentStrikerId: string | null;
    currentNonStrikerId: string | null;
    currentBowlerId: string | null;
    wickets: number;
    totalBalls: number;
    totalRuns: number;
    match: { id: string; status: "SCHEDULED" | "LIVE" | "COMPLETED" | "CANCELLED"; tournamentSportId: string };
  }>;
  memberships?: Array<{ userId: string; teamId: string; tournamentSportId: string }>;
  dismissedNonRetiredHurt?: string[];
} = {}) {
  const state = {
    id: INNINGS_ID,
    matchId: MATCH_ID,
    battingTeamId: BATTING_TEAM_ID,
    status: "IN_PROGRESS" as const,
    currentStrikerId: BATTER_1 as string | null,
    currentNonStrikerId: BATTER_2 as string | null,
    currentBowlerId: BOWLER_1 as string | null,
    wickets: 0,
    totalBalls: 3,
    totalRuns: 4,
    match: {
      id: MATCH_ID,
      status: "LIVE" as const,
      tournamentSportId: TOURNAMENT_SPORT_ID,
    },
    ...opts.innings,
  };

  const memberships = opts.memberships ?? [
    { userId: BATTER_1, teamId: BATTING_TEAM_ID, tournamentSportId: TOURNAMENT_SPORT_ID },
    { userId: BATTER_2, teamId: BATTING_TEAM_ID, tournamentSportId: TOURNAMENT_SPORT_ID },
    { userId: BATTER_3, teamId: BATTING_TEAM_ID, tournamentSportId: TOURNAMENT_SPORT_ID },
  ];

  const dismissed = new Set(opts.dismissedNonRetiredHurt ?? []);
  const createdEvents: Array<Record<string, unknown>> = [];
  let seq = 0;

  const originalTx = prisma.$transaction;
  restorers.push(() => {
    prisma.$transaction = originalTx;
  });

  prisma.$transaction = (async (fn: (tx: unknown) => Promise<unknown>) => {
    const tx = {
      innings: {
        findUnique: async () => ({ ...state }),
        update: async ({
          data,
        }: {
          data: { currentStrikerId: string; currentNonStrikerId: string };
        }) => {
          state.currentStrikerId = data.currentStrikerId;
          state.currentNonStrikerId = data.currentNonStrikerId;
          return { ...state };
        },
      },
      teamMembership: {
        findFirst: async ({
          where,
        }: {
          where: { userId: string; teamId: string; tournamentSportId: string };
        }) =>
          memberships.find(
            (m) =>
              m.userId === where.userId &&
              m.teamId === where.teamId &&
              m.tournamentSportId === where.tournamentSportId,
          ) ?? null,
        findMany: async ({
          where,
        }: {
          where: { userId: { in: string[] }; teamId: string; tournamentSportId: string };
        }) =>
          memberships.filter(
            (m) =>
              where.userId.in.includes(m.userId) &&
              m.teamId === where.teamId &&
              m.tournamentSportId === where.tournamentSportId,
          ),
      },
      scoreEvent: {
        findFirst: async ({
          where,
        }: {
          where: {
            dismissedPlayerId: string | { in: string[] };
            eventType?: { not: string };
          };
        }) => {
          const ids =
            typeof where.dismissedPlayerId === "string"
              ? [where.dismissedPlayerId]
              : where.dismissedPlayerId.in;
          const hit = ids.find((id) => dismissed.has(id));
          return hit ? { dismissedPlayerId: hit } : null;
        },
        aggregate: async () => ({
          _max: { sequenceNumber: seq > 0 ? seq : null },
        }),
        create: async ({ data }: { data: Record<string, unknown> }) => {
          seq += 1;
          const ev = { id: `evt-${seq}`, ...data };
          createdEvents.push(ev);
          return ev;
        },
      },
      matchLineupPlayer: {
        count: async () => 0,
      },
    };

    return fn(tx);
  }) as unknown as typeof prisma.$transaction;

  return { state, createdEvents };
}

test("1. Striker retiring hurt puts replacement on strike, records RETIRED_HURT ScoreEvent, and preserves bowler/totals", async () => {
  const { state, createdEvents } = setupMockTx();

  const res = await retireHurtBatter(INNINGS_ID, USER_ID, {
    retiredBatterId: BATTER_1,
    replacementBatterId: BATTER_3,
    expectedStrikerId: BATTER_1,
    expectedNonStrikerId: BATTER_2,
  });

  assert.equal(res.innings.currentStrikerId, BATTER_3);
  assert.equal(res.innings.currentNonStrikerId, BATTER_2);
  assert.equal(state.currentBowlerId, BOWLER_1);
  assert.equal(state.wickets, 0);
  assert.equal(state.totalBalls, 3);
  assert.equal(state.totalRuns, 4);

  assert.equal(createdEvents.length, 1);
  assert.equal(createdEvents[0]?.eventType, "RETIRED_HURT");
  assert.equal(createdEvents[0]?.dismissedPlayerId, BATTER_1);
  assert.equal(createdEvents[0]?.dismissalType, null);
  assert.equal(createdEvents[0]?.isLegalDelivery, false);
  assert.equal(createdEvents[0]?.strikerId, BATTER_3);
  assert.equal(createdEvents[0]?.nonStrikerId, BATTER_2);
});

test("2. Non-striker retiring hurt puts replacement at non-striker end", async () => {
  const { state } = setupMockTx();

  const res = await retireHurtBatter(INNINGS_ID, USER_ID, {
    retiredBatterId: BATTER_2,
    replacementBatterId: BATTER_3,
    expectedStrikerId: BATTER_1,
    expectedNonStrikerId: BATTER_2,
  });

  assert.equal(res.innings.currentStrikerId, BATTER_1);
  assert.equal(res.innings.currentNonStrikerId, BATTER_3);
  assert.equal(state.currentStrikerId, BATTER_1);
  assert.equal(state.currentNonStrikerId, BATTER_3);
});

test("3. Rejects stale batting pair (409), already batting replacement (400), and wrong TournamentSport (400)", async () => {
  setupMockTx();
  await assert.rejects(
    () =>
      retireHurtBatter(INNINGS_ID, USER_ID, {
        retiredBatterId: BATTER_1,
        replacementBatterId: BATTER_3,
        expectedStrikerId: BATTER_2,
        expectedNonStrikerId: BATTER_1,
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 409,
  );

  await assert.rejects(
    () =>
      retireHurtBatter(INNINGS_ID, USER_ID, {
        retiredBatterId: BATTER_1,
        replacementBatterId: BATTER_2,
        expectedStrikerId: BATTER_1,
        expectedNonStrikerId: BATTER_2,
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 400,
  );

  setupMockTx({
    memberships: [
      { userId: BATTER_3, teamId: BATTING_TEAM_ID, tournamentSportId: OTHER_TOURNAMENT_SPORT_ID },
    ],
  });
  await assert.rejects(
    () =>
      retireHurtBatter(INNINGS_ID, USER_ID, {
        retiredBatterId: BATTER_1,
        replacementBatterId: BATTER_3,
        expectedStrikerId: BATTER_1,
        expectedNonStrikerId: BATTER_2,
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 400,
  );
});

test("4. Rejects already dismissed replacement (409), while retired-hurt batter can return via batting-pair", async () => {
  setupMockTx({ dismissedNonRetiredHurt: [BATTER_3] });
  await assert.rejects(
    () =>
      retireHurtBatter(INNINGS_ID, USER_ID, {
        retiredBatterId: BATTER_1,
        replacementBatterId: BATTER_3,
        expectedStrikerId: BATTER_1,
        expectedNonStrikerId: BATTER_2,
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 409,
  );

  // If BATTER_1 retired hurt (not in dismissedNonRetiredHurt), BATTER_1 can return later via updateBattingPair
  const { state } = setupMockTx({
    innings: { currentStrikerId: BATTER_3, currentNonStrikerId: BATTER_2 },
    dismissedNonRetiredHurt: [],
  });
  const returned = await updateBattingPair(INNINGS_ID, USER_ID, {
    strikerId: BATTER_1,
    nonStrikerId: BATTER_2,
    expectedStrikerId: BATTER_3,
    expectedNonStrikerId: BATTER_2,
  });
  assert.equal(returned.currentStrikerId, BATTER_1);
  assert.equal(state.currentStrikerId, BATTER_1);
});
