import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../src/db/prisma.js";
import { updateBattingPair } from "../src/services/inningService.js";
import { AppError } from "../src/utils/appError.js";

const INNINGS_ID = "11111111-1111-4111-8111-111111111111";
const MATCH_ID = "22222222-2222-4222-8222-222222222222";
const BATTING_TEAM_ID = "33333333-3333-4333-8333-333333333333";
const TOURNAMENT_SPORT_ID = "55555555-5555-4555-8555-555555555555";
const OTHER_TOURNAMENT_SPORT_ID = "66666666-6666-4666-8666-666666666666";

const BATTER_1 = "aaaa1111-1111-4111-8111-111111111111";
const BATTER_2 = "aaaa2222-2222-4222-8222-222222222222";
const BATTER_3 = "aaaa3333-3333-4333-8333-333333333333";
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
  battingTeamId: string;
  status: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | "DECLARED";
  currentStrikerId: string | null;
  currentNonStrikerId: string | null;
  match: {
    id: string;
    status: "SCHEDULED" | "LIVE" | "COMPLETED" | "CANCELLED";
    tournamentSportId: string;
  };
}

function setupMockTx(opts: {
  innings?: Partial<MockInnings>;
  memberships?: Array<{ userId: string; teamId: string; tournamentSportId: string }>;
  dismissedPlayers?: string[];
} = {}) {
  const state: MockInnings = {
    id: INNINGS_ID,
    matchId: MATCH_ID,
    battingTeamId: BATTING_TEAM_ID,
    status: "IN_PROGRESS",
    currentStrikerId: null,
    currentNonStrikerId: null,
    match: {
      id: MATCH_ID,
      status: "LIVE",
      tournamentSportId: TOURNAMENT_SPORT_ID,
    },
    ...opts.innings,
  };

  const memberships = opts.memberships ?? [
    { userId: BATTER_1, teamId: BATTING_TEAM_ID, tournamentSportId: TOURNAMENT_SPORT_ID },
    { userId: BATTER_2, teamId: BATTING_TEAM_ID, tournamentSportId: TOURNAMENT_SPORT_ID },
    { userId: BATTER_3, teamId: BATTING_TEAM_ID, tournamentSportId: TOURNAMENT_SPORT_ID },
  ];

  const dismissed = new Set(opts.dismissedPlayers ?? []);

  const originalTx = prisma.$transaction;
  restorers.push(() => {
    prisma.$transaction = originalTx;
  });

  prisma.$transaction = (async (fn: (tx: unknown) => Promise<unknown>) => {
    const tx = {
      innings: {
        findUnique: async () => ({ ...state }),
        update: async ({ data }: { data: { currentStrikerId: string; currentNonStrikerId: string } }) => {
          state.currentStrikerId = data.currentStrikerId;
          state.currentNonStrikerId = data.currentNonStrikerId;
          return { ...state };
        },
      },
      teamMembership: {
        findMany: async ({
          where,
        }: {
          where: { userId: { in: string[] }; teamId: string; tournamentSportId: string };
        }) => {
          return memberships.filter(
            (m) =>
              where.userId.in.includes(m.userId) &&
              m.teamId === where.teamId &&
              m.tournamentSportId === where.tournamentSportId,
          );
        },
      },
      scoreEvent: {
        findFirst: async ({
          where,
        }: {
          where: { dismissedPlayerId: { in: string[] } };
        }) => {
          const hit = where.dismissedPlayerId.in.find((id) => dismissed.has(id));
          return hit ? { dismissedPlayerId: hit } : null;
        },
      },
      matchLineupPlayer: {
        count: async () => 0,
      },
    };

    return fn(tx);
  }) as unknown as typeof prisma.$transaction;

  return { state };
}

test("1. Sets opening batting pair when expected pair is null/null and swaps existing pair", async () => {
  const { state } = setupMockTx();

  const opened = await updateBattingPair(INNINGS_ID, USER_ID, {
    strikerId: BATTER_1,
    nonStrikerId: BATTER_2,
    expectedStrikerId: null,
    expectedNonStrikerId: null,
  });

  assert.equal(opened.currentStrikerId, BATTER_1);
  assert.equal(opened.currentNonStrikerId, BATTER_2);

  const swapped = await updateBattingPair(INNINGS_ID, USER_ID, {
    strikerId: BATTER_2,
    nonStrikerId: BATTER_1,
    expectedStrikerId: BATTER_1,
    expectedNonStrikerId: BATTER_2,
  });

  assert.equal(swapped.currentStrikerId, BATTER_2);
  assert.equal(swapped.currentNonStrikerId, BATTER_1);
  assert.equal(state.currentStrikerId, BATTER_2);
});

test("2. Returns 409 when expected batting pair differs from database", async () => {
  setupMockTx({
    innings: { currentStrikerId: BATTER_1, currentNonStrikerId: BATTER_2 },
  });

  await assert.rejects(
    () =>
      updateBattingPair(INNINGS_ID, USER_ID, {
        strikerId: BATTER_2,
        nonStrikerId: BATTER_1,
        expectedStrikerId: null,
        expectedNonStrikerId: null,
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 409,
  );
});

test("3. Rejects same striker and non-striker with 400", async () => {
  setupMockTx();

  await assert.rejects(
    () =>
      updateBattingPair(INNINGS_ID, USER_ID, {
        strikerId: BATTER_1,
        nonStrikerId: BATTER_1,
        expectedStrikerId: null,
        expectedNonStrikerId: null,
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 400,
  );
});

test("4. Requires innings IN_PROGRESS and match LIVE (409 otherwise)", async () => {
  setupMockTx({ innings: { status: "NOT_STARTED" } });
  await assert.rejects(
    () =>
      updateBattingPair(INNINGS_ID, USER_ID, {
        strikerId: BATTER_1,
        nonStrikerId: BATTER_2,
        expectedStrikerId: null,
        expectedNonStrikerId: null,
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 409,
  );

  setupMockTx({
    innings: {
      status: "IN_PROGRESS",
      match: { id: MATCH_ID, status: "SCHEDULED", tournamentSportId: TOURNAMENT_SPORT_ID },
    },
  });
  await assert.rejects(
    () =>
      updateBattingPair(INNINGS_ID, USER_ID, {
        strikerId: BATTER_1,
        nonStrikerId: BATTER_2,
        expectedStrikerId: null,
        expectedNonStrikerId: null,
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 409,
  );
});

test("5. Rejects players not active on batting team in match TournamentSport (400)", async () => {
  setupMockTx({
    memberships: [
      { userId: BATTER_1, teamId: BATTING_TEAM_ID, tournamentSportId: TOURNAMENT_SPORT_ID },
      { userId: BATTER_2, teamId: BATTING_TEAM_ID, tournamentSportId: OTHER_TOURNAMENT_SPORT_ID },
    ],
  });

  await assert.rejects(
    () =>
      updateBattingPair(INNINGS_ID, USER_ID, {
        strikerId: BATTER_1,
        nonStrikerId: BATTER_2,
        expectedStrikerId: null,
        expectedNonStrikerId: null,
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 400,
  );
});

test("6. Rejects already dismissed batter in this innings (409)", async () => {
  setupMockTx({
    dismissedPlayers: [BATTER_2],
  });

  await assert.rejects(
    () =>
      updateBattingPair(INNINGS_ID, USER_ID, {
        strikerId: BATTER_1,
        nonStrikerId: BATTER_2,
        expectedStrikerId: null,
        expectedNonStrikerId: null,
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 409,
  );
});
