import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../src/db/prisma.js";
import { createScoreEvent, updateScoreEvent } from "../src/services/scoreEventService.js";
import { AppError } from "../src/utils/appError.js";

const INNINGS_ID = "11111111-1111-4111-8111-111111111111";
const MATCH_ID = "22222222-2222-4222-8222-222222222222";
const BATTING_TEAM_ID = "33333333-3333-4333-8333-333333333333";
const BOWLING_TEAM_ID = "44444444-4444-4444-8444-444444444444";
const TOURNAMENT_SPORT_ID = "55555555-5555-4555-8555-555555555555";
const OTHER_TOURNAMENT_SPORT_ID = "66666666-6666-4666-8666-666666666666";

const BATTER_1 = "aaaa1111-1111-4111-8111-111111111111";
const BATTER_2 = "aaaa2222-2222-4222-8222-222222222222";
const BATTER_3 = "aaaa3333-3333-4333-8333-333333333333";
const BOWLER_1 = "bbbb1111-1111-4111-8111-111111111111";
const BOWLER_2 = "bbbb2222-2222-4222-8222-222222222222";

type Restorer = () => void;
const restorers: Restorer[] = [];

afterEach(() => {
  while (restorers.length > 0) {
    restorers.pop()?.();
  }
});

interface MockInningsState {
  id: string;
  matchId: string;
  inningsNumber: number;
  battingTeamId: string;
  bowlingTeamId: string;
  battingTeam: { name: string };
  status: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED";
  totalRuns: number;
  wickets: number;
  totalBalls: number;
  currentStrikerId: string | null;
  currentNonStrikerId: string | null;
  currentBowlerId: string | null;
  match: {
    id: string;
    status: "SCHEDULED" | "LIVE" | "COMPLETED" | "CANCELLED";
    teamAId: string;
    teamBId: string;
    tournamentSportId: string;
    totalOvers: number | null;
    playersPerSide: number;
    maxOversPerBowler: number | null;
  };
}

interface MockOptions {
  innings?: Partial<MockInningsState>;
  innings1?: {
    totalRuns: number;
    battingTeamId: string;
    battingTeam: { name: string };
  } | null;
  memberships?: Array<{ userId: string; teamId: string; tournamentSportId?: string }>;
  dismissedPlayers?: string[];
  deliveries?: Array<{ bowlerId: string | null; isLegalDelivery: boolean; eventType?: "DELIVERY" | "PENALTY_RUNS" }>;
  lastSequenceNumber?: number;
  failFirstWithP2034?: boolean;
}

function setupMockTransaction(opts: MockOptions = {}) {
  const state: MockInningsState = {
    id: INNINGS_ID,
    matchId: MATCH_ID,
    inningsNumber: 1,
    battingTeamId: BATTING_TEAM_ID,
    bowlingTeamId: BOWLING_TEAM_ID,
    battingTeam: { name: "Batting XI" },
    status: "IN_PROGRESS",
    totalRuns: 0,
    wickets: 0,
    totalBalls: 0,
    currentStrikerId: BATTER_1,
    currentNonStrikerId: BATTER_2,
    currentBowlerId: BOWLER_1,
    match: {
      id: MATCH_ID,
      status: "LIVE",
      teamAId: BATTING_TEAM_ID,
      teamBId: BOWLING_TEAM_ID,
      tournamentSportId: TOURNAMENT_SPORT_ID,
      totalOvers: 20,
      playersPerSide: 11,
      maxOversPerBowler: 4,
    },
    ...opts.innings,
  };

  const memberships = opts.memberships ?? [
    { userId: BATTER_1, teamId: BATTING_TEAM_ID, tournamentSportId: TOURNAMENT_SPORT_ID },
    { userId: BATTER_2, teamId: BATTING_TEAM_ID, tournamentSportId: TOURNAMENT_SPORT_ID },
    { userId: BATTER_3, teamId: BATTING_TEAM_ID, tournamentSportId: TOURNAMENT_SPORT_ID },
    { userId: BOWLER_1, teamId: BOWLING_TEAM_ID, tournamentSportId: TOURNAMENT_SPORT_ID },
  ];

  const dismissedPlayers = new Set(opts.dismissedPlayers ?? []);
  const createdEvents: Array<Record<string, unknown>> = [];
  const inningsUpdates: Array<Record<string, unknown>> = [];
  const matchUpdates: Array<Record<string, unknown>> = [];
  let seq = opts.lastSequenceNumber ?? 0;
  let attempts = 0;

  const originalTx = prisma.$transaction;
  restorers.push(() => {
    prisma.$transaction = originalTx;
  });

  prisma.$transaction = (async (fn: (tx: unknown) => Promise<unknown>) => {
    attempts += 1;
    if (opts.failFirstWithP2034 && attempts === 1) {
      throw { code: "P2034" };
    }

    const tx = {
      innings: {
        findUnique: async ({ where }: { where: { id?: string; matchId_inningsNumber?: unknown } }) => {
          if (where.matchId_inningsNumber) {
            return opts.innings1 ?? null;
          }
          return { ...state };
        },
        update: async ({ data }: { data: Record<string, unknown> }) => {
          inningsUpdates.push(data);
          if (typeof (data.totalRuns as { increment?: number })?.increment === "number") {
            state.totalRuns += (data.totalRuns as { increment: number }).increment;
          }
          if (typeof (data.wickets as { increment?: number })?.increment === "number") {
            state.wickets += (data.wickets as { increment: number }).increment;
          }
          if (typeof (data.totalBalls as { increment?: number })?.increment === "number") {
            state.totalBalls += (data.totalBalls as { increment: number }).increment;
          }
          if ("currentStrikerId" in data) {
            state.currentStrikerId = (data.currentStrikerId as string | null) ?? null;
          }
          if ("currentNonStrikerId" in data) {
            state.currentNonStrikerId = (data.currentNonStrikerId as string | null) ?? null;
          }
          if ("currentBowlerId" in data) {
            state.currentBowlerId = (data.currentBowlerId as string | null) ?? null;
          }
          if ("status" in data && data.status) {
            state.status = data.status as MockInningsState["status"];
          }
          return { ...state };
        },
      },
      teamMembership: {
        findMany: async ({
          where,
        }: {
          where: {
            userId: { in: string[] };
            teamId: { in: string[] };
            tournamentSportId?: string;
          };
        }) => {
          return memberships.filter(
            (m) =>
              where.userId.in.includes(m.userId) &&
              where.teamId.in.includes(m.teamId) &&
              (!where.tournamentSportId ||
                (m.tournamentSportId ?? TOURNAMENT_SPORT_ID) === where.tournamentSportId),
          );
        },
      },
      scoreEvent: {
        findFirst: async ({
          where,
        }: {
          where: { dismissedPlayerId?: string };
        }) => {
          if (where.dismissedPlayerId && dismissedPlayers.has(where.dismissedPlayerId)) {
            return { id: "prev-dismissal" };
          }
          return null;
        },
        findMany: async () =>
          (opts.deliveries ?? []).filter((d) => (d.eventType ?? "DELIVERY") === "DELIVERY"),
        aggregate: async () => ({
          _max: { sequenceNumber: seq > 0 ? seq : null },
        }),
        create: async ({ data }: { data: Record<string, unknown> }) => {
          seq += 1;
          const record = { id: `event-${seq}`, ...data };
          createdEvents.push(record);
          return record;
        },
      },
      match: {
        update: async ({ data }: { data: Record<string, unknown> }) => {
          matchUpdates.push(data);
          state.match.status = (data.status as MockInningsState["match"]["status"]) ?? state.match.status;
          return { ...state.match, ...data };
        },
      },
      matchLineupPlayer: {
        count: async () => 0,
      },
    };

    return fn(tx);
  }) as unknown as typeof prisma.$transaction;

  return { state, createdEvents, inningsUpdates, matchUpdates, getAttempts: () => attempts };
}

test("1. Zero completed runs (dot ball) keeps batting pair and increments legal balls", async () => {
  const { state, createdEvents } = setupMockTransaction();

  const result = await createScoreEvent({
    inningsId: INNINGS_ID,
    bowlerId: BOWLER_1,
    runsOffBat: 0,
    extras: 0,
    completedRuns: 0,
  });

  assert.equal(state.totalRuns, 0);
  assert.equal(state.totalBalls, 1);
  assert.equal(state.currentStrikerId, BATTER_1);
  assert.equal(state.currentNonStrikerId, BATTER_2);
  assert.deepEqual(result.nextBattingPair, {
    strikerId: BATTER_1,
    nonStrikerId: BATTER_2,
  });
  assert.equal(createdEvents[0]?.isLegalDelivery, true);
});

test("2. Odd completed runs rotate batting pair", async () => {
  const { state } = setupMockTransaction();

  const result = await createScoreEvent({
    inningsId: INNINGS_ID,
    bowlerId: BOWLER_1,
    runsOffBat: 1,
    extras: 0,
    completedRuns: 1,
  });

  assert.equal(state.totalRuns, 1);
  assert.equal(state.totalBalls, 1);
  assert.equal(state.currentStrikerId, BATTER_2);
  assert.equal(state.currentNonStrikerId, BATTER_1);
  assert.deepEqual(result.nextBattingPair, {
    strikerId: BATTER_2,
    nonStrikerId: BATTER_1,
  });
});

test("3. Even completed runs do not rotate batting pair", async () => {
  const { state } = setupMockTransaction();

  const result = await createScoreEvent({
    inningsId: INNINGS_ID,
    bowlerId: BOWLER_1,
    runsOffBat: 4,
    extras: 0,
    completedRuns: 4,
  });

  assert.equal(state.totalRuns, 4);
  assert.equal(state.totalBalls, 1);
  assert.equal(state.currentStrikerId, BATTER_1);
  assert.equal(state.currentNonStrikerId, BATTER_2);
  assert.deepEqual(result.nextBattingPair, {
    strikerId: BATTER_1,
    nonStrikerId: BATTER_2,
  });
});

test("4. End of over rotates batting pair (and odd run + end of over swaps twice)", async () => {
  const dotEndOver = setupMockTransaction({ innings: { totalBalls: 5 } });
  await createScoreEvent({
    inningsId: INNINGS_ID,
    bowlerId: BOWLER_1,
    runsOffBat: 0,
    extras: 0,
    completedRuns: 0,
  });
  assert.equal(dotEndOver.state.totalBalls, 6);
  assert.equal(dotEndOver.state.currentStrikerId, BATTER_2);
  assert.equal(dotEndOver.state.currentNonStrikerId, BATTER_1);

  const singleEndOver = setupMockTransaction({ innings: { totalBalls: 5 } });
  await createScoreEvent({
    inningsId: INNINGS_ID,
    bowlerId: BOWLER_1,
    runsOffBat: 1,
    extras: 0,
    completedRuns: 1,
  });
  assert.equal(singleEndOver.state.totalBalls, 6);
  assert.equal(singleEndOver.state.currentStrikerId, BATTER_1);
  assert.equal(singleEndOver.state.currentNonStrikerId, BATTER_2);
});

test("5. Wide delivery does not increment legal balls and rotates only on odd completedRuns", async () => {
  const { state, createdEvents } = setupMockTransaction({ innings: { totalBalls: 5 } });

  await createScoreEvent({
    inningsId: INNINGS_ID,
    bowlerId: BOWLER_1,
    runsOffBat: 0,
    extras: 2,
    completedRuns: 1,
    extraType: "WIDE",
  });

  assert.equal(state.totalRuns, 2);
  assert.equal(state.totalBalls, 5);
  assert.equal(createdEvents[0]?.isLegalDelivery, false);
  // 1 completed run rotates, and over did NOT end because wide is not a legal ball
  assert.equal(state.currentStrikerId, BATTER_2);
  assert.equal(state.currentNonStrikerId, BATTER_1);
});

test("6. No-ball delivery does not increment legal balls and credits runsOffBat + extras", async () => {
  const { state, createdEvents } = setupMockTransaction({ innings: { totalBalls: 5 } });

  await createScoreEvent({
    inningsId: INNINGS_ID,
    bowlerId: BOWLER_1,
    runsOffBat: 4,
    extras: 1,
    completedRuns: 0,
    extraType: "NO_BALL",
  });

  assert.equal(state.totalRuns, 5);
  assert.equal(state.totalBalls, 5);
  assert.equal(createdEvents[0]?.isLegalDelivery, false);
  assert.equal(state.currentStrikerId, BATTER_1);
  assert.equal(state.currentNonStrikerId, BATTER_2);
});

test("7. Bye and leg-bye deliveries count as legal balls and rotate on odd completedRuns", async () => {
  const { state, createdEvents } = setupMockTransaction();

  await createScoreEvent({
    inningsId: INNINGS_ID,
    bowlerId: BOWLER_1,
    runsOffBat: 0,
    extras: 1,
    completedRuns: 1,
    extraType: "BYE",
  });

  assert.equal(state.totalRuns, 1);
  assert.equal(state.totalBalls, 1);
  assert.equal(createdEvents[0]?.isLegalDelivery, true);
  assert.equal(state.currentStrikerId, BATTER_2);
  assert.equal(state.currentNonStrikerId, BATTER_1);
});

test("8. Wicket replaces dismissed striker at striker position, ignores battersCrossed, and rotates on end of over", async () => {
  const midOver = setupMockTransaction({ innings: { totalBalls: 2 } });

  await createScoreEvent({
    inningsId: INNINGS_ID,
    bowlerId: BOWLER_1,
    runsOffBat: 0,
    extras: 0,
    completedRuns: 0,
    battersCrossed: true,
    dismissedPlayerId: BATTER_1,
    dismissalType: "RUN_OUT",
    incomingBatterId: BATTER_3,
  });

  assert.equal(midOver.state.wickets, 1);
  assert.equal(midOver.state.totalRuns, 0);
  assert.equal(midOver.state.currentStrikerId, BATTER_3);
  assert.equal(midOver.state.currentNonStrikerId, BATTER_2);

  // Wicket on 6th legal ball: replace striker first, then apply end-of-over rotation
  const endOver = setupMockTransaction({ innings: { totalBalls: 5 } });
  await createScoreEvent({
    inningsId: INNINGS_ID,
    bowlerId: BOWLER_1,
    runsOffBat: 0,
    extras: 0,
    completedRuns: 0,
    dismissedPlayerId: BATTER_1,
    dismissalType: "BOWLED",
    incomingBatterId: BATTER_3,
  });

  assert.equal(endOver.state.totalBalls, 6);
  assert.equal(endOver.state.currentStrikerId, BATTER_2);
  assert.equal(endOver.state.currentNonStrikerId, BATTER_3);
});

test("9. Non-striker run-out makes incoming batter striker and surviving batter non-striker, ignoring odd-run swap", async () => {
  const { state } = setupMockTransaction();

  await createScoreEvent({
    inningsId: INNINGS_ID,
    bowlerId: BOWLER_1,
    runsOffBat: 1,
    extras: 0,
    completedRuns: 1,
    battersCrossed: true,
    dismissedPlayerId: BATTER_2,
    dismissalType: "RUN_OUT",
    incomingBatterId: BATTER_3,
  });

  assert.equal(state.wickets, 1);
  assert.equal(state.totalRuns, 1);
  assert.equal(state.currentStrikerId, BATTER_3);
  assert.equal(state.currentNonStrikerId, BATTER_1);
});

test("9b. Non-striker run-out on 6th legal ball applies end-of-over swap after incoming batter takes strike", async () => {
  const { state } = setupMockTransaction({ innings: { totalBalls: 5 } });

  await createScoreEvent({
    inningsId: INNINGS_ID,
    bowlerId: BOWLER_1,
    runsOffBat: 1,
    extras: 0,
    completedRuns: 1,
    dismissedPlayerId: BATTER_2,
    dismissalType: "RUN_OUT",
    incomingBatterId: BATTER_3,
  });

  assert.equal(state.totalBalls, 6);
  assert.equal(state.currentStrikerId, BATTER_1);
  assert.equal(state.currentNonStrikerId, BATTER_3);
});

test("9c. Run-out on wide and no-ball credits runsOffBat + extras and validates completedRuns", async () => {
  const wideRunOut = setupMockTransaction();
  await createScoreEvent({
    inningsId: INNINGS_ID,
    bowlerId: BOWLER_1,
    runsOffBat: 0,
    extras: 2,
    completedRuns: 1,
    extraType: "WIDE",
    dismissedPlayerId: BATTER_1,
    dismissalType: "RUN_OUT",
    incomingBatterId: BATTER_3,
  });
  assert.equal(wideRunOut.state.totalRuns, 2);
  assert.equal(wideRunOut.state.totalBalls, 0);
  assert.equal(wideRunOut.state.currentStrikerId, BATTER_3);
  assert.equal(wideRunOut.state.currentNonStrikerId, BATTER_2);

  const noBallRunOut = setupMockTransaction();
  await createScoreEvent({
    inningsId: INNINGS_ID,
    bowlerId: BOWLER_1,
    runsOffBat: 1,
    extras: 1,
    completedRuns: 1,
    extraType: "NO_BALL",
    dismissedPlayerId: BATTER_2,
    dismissalType: "RUN_OUT",
    incomingBatterId: BATTER_3,
  });
  assert.equal(noBallRunOut.state.totalRuns, 2);
  assert.equal(noBallRunOut.state.totalBalls, 0);
  assert.equal(noBallRunOut.state.currentStrikerId, BATTER_3);
  assert.equal(noBallRunOut.state.currentNonStrikerId, BATTER_1);
});

test("9d. Rejects inconsistent dismissal runs and wide/no-ball completedRuns with 400", async () => {
  setupMockTransaction();

  // RUN_OUT with runsOffBat + extras !== completedRuns + penaltyRuns
  await assert.rejects(
    () =>
      createScoreEvent({
        inningsId: INNINGS_ID,
        bowlerId: BOWLER_1,
        runsOffBat: 4,
        extras: 0,
        completedRuns: 1,
        dismissedPlayerId: BATTER_1,
        dismissalType: "RUN_OUT",
        incomingBatterId: BATTER_3,
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 400,
  );

  // CAUGHT with non-zero runs
  await assert.rejects(
    () =>
      createScoreEvent({
        inningsId: INNINGS_ID,
        bowlerId: BOWLER_1,
        runsOffBat: 1,
        extras: 0,
        completedRuns: 0,
        dismissedPlayerId: BATTER_1,
        dismissalType: "CAUGHT",
        incomingBatterId: BATTER_3,
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 400,
  );

  // STUMPED on WIDE with extra runs beyond the 1-run wide penalty
  await assert.rejects(
    () =>
      createScoreEvent({
        inningsId: INNINGS_ID,
        bowlerId: BOWLER_1,
        runsOffBat: 0,
        extras: 2,
        completedRuns: 0,
        extraType: "WIDE",
        dismissedPlayerId: BATTER_1,
        dismissalType: "STUMPED",
        incomingBatterId: BATTER_3,
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 400,
  );

  // WIDE with completedRuns > runsOffBat + extras - 1
  await assert.rejects(
    () =>
      createScoreEvent({
        inningsId: INNINGS_ID,
        bowlerId: BOWLER_1,
        runsOffBat: 0,
        extras: 1,
        completedRuns: 1,
        extraType: "WIDE",
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 400,
  );
});

test("9e. Membership from another TournamentSport is rejected with 400", async () => {
  setupMockTransaction({
    memberships: [
      { userId: BATTER_1, teamId: BATTING_TEAM_ID, tournamentSportId: TOURNAMENT_SPORT_ID },
      { userId: BATTER_2, teamId: BATTING_TEAM_ID, tournamentSportId: TOURNAMENT_SPORT_ID },
      { userId: BOWLER_1, teamId: BOWLING_TEAM_ID, tournamentSportId: OTHER_TOURNAMENT_SPORT_ID },
    ],
  });

  await assert.rejects(
    () =>
      createScoreEvent({
        inningsId: INNINGS_ID,
        bowlerId: BOWLER_1,
        runsOffBat: 0,
        extras: 0,
        completedRuns: 0,
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 400,
  );
});

test("10. 10th wicket (all-out) clears batting pair and marks innings COMPLETED", async () => {
  const { state } = setupMockTransaction({ innings: { wickets: 9 } });

  const result = await createScoreEvent({
    inningsId: INNINGS_ID,
    bowlerId: BOWLER_1,
    runsOffBat: 0,
    extras: 0,
    completedRuns: 0,
    dismissedPlayerId: BATTER_1,
    dismissalType: "BOWLED",
  });

  assert.equal(state.wickets, 10);
  assert.equal(state.status, "COMPLETED");
  assert.equal(state.currentStrikerId, null);
  assert.equal(state.currentNonStrikerId, null);
  assert.equal(result.nextBattingPair, null);
});

test("11. Penalty-run event adds extras without changing batting pair or legal balls", async () => {
  const { state, createdEvents } = setupMockTransaction({ innings: { totalBalls: 3 } });

  const result = await createScoreEvent({
    inningsId: INNINGS_ID,
    runsOffBat: 0,
    extras: 5,
    extraType: "PENALTY",
    eventType: "PENALTY_RUNS",
  });

  assert.equal(state.totalRuns, 5);
  assert.equal(state.totalBalls, 3);
  assert.equal(state.currentStrikerId, BATTER_1);
  assert.equal(state.currentNonStrikerId, BATTER_2);
  assert.equal(result.nextBattingPair, null);
  assert.equal(createdEvents[0]?.strikerId, null);
  assert.equal(createdEvents[0]?.nonStrikerId, null);
  assert.equal(createdEvents[0]?.bowlerId, null);
});

test("12. Missing current batting pair rejects DELIVERY with 409", async () => {
  setupMockTransaction({
    innings: { currentStrikerId: null, currentNonStrikerId: null },
  });

  await assert.rejects(
    () =>
      createScoreEvent({
        inningsId: INNINGS_ID,
        bowlerId: BOWLER_1,
        runsOffBat: 1,
        extras: 0,
        completedRuns: 1,
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 409,
  );
});

test("13. Invalid team membership rejects DELIVERY with 400", async () => {
  setupMockTransaction({
    memberships: [
      { userId: BATTER_1, teamId: BATTING_TEAM_ID },
      { userId: BATTER_2, teamId: BOWLING_TEAM_ID }, // wrong team
      { userId: BOWLER_1, teamId: BOWLING_TEAM_ID },
    ],
  });

  await assert.rejects(
    () =>
      createScoreEvent({
        inningsId: INNINGS_ID,
        bowlerId: BOWLER_1,
        runsOffBat: 0,
        extras: 0,
        completedRuns: 0,
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 400,
  );
});

test("14. Client-supplied strikerId/nonStrikerId are ignored in favor of Innings batting pair", async () => {
  const { createdEvents } = setupMockTransaction();

  await createScoreEvent({
    inningsId: INNINGS_ID,
    strikerId: BATTER_3,
    nonStrikerId: BOWLER_1,
    bowlerId: BOWLER_1,
    runsOffBat: 1,
    extras: 0,
    completedRuns: 1,
  });

  assert.equal(createdEvents[0]?.strikerId, BATTER_1);
  assert.equal(createdEvents[0]?.nonStrikerId, BATTER_2);
});

test("15. Serialization conflict (P2034) retries and succeeds", async () => {
  const { state, getAttempts } = setupMockTransaction({ failFirstWithP2034: true });

  await createScoreEvent({
    inningsId: INNINGS_ID,
    bowlerId: BOWLER_1,
    runsOffBat: 2,
    extras: 0,
    completedRuns: 2,
  });

  assert.equal(getAttempts(), 2);
  assert.equal(state.totalRuns, 2);
  assert.equal(state.totalBalls, 1);
});

test("16. updateScoreEvent enforces wide, no-ball, and dismissal run-consistency rules", async () => {
  const setupUpdateTx = (existingEvent: {
    id: string;
    inningsId: string;
    eventType: "DELIVERY" | "PENALTY_RUNS";
    extraType: "WIDE" | "NO_BALL" | "BYE" | "LEG_BYE" | "PENALTY" | null;
    dismissalType: "BOWLED" | "CAUGHT" | "RUN_OUT" | "STUMPED" | "OBSTRUCTING_FIELD" | null;
    runsOffBat: number;
    extras: number;
    completedRuns: number;
  }) => {
    const originalTx = prisma.$transaction;
    restorers.push(() => {
      prisma.$transaction = originalTx;
    });

    prisma.$transaction = (async (fn: (tx: unknown) => Promise<unknown>) => {
      const tx = {
        scoreEvent: {
          findUnique: async () => ({ ...existingEvent }),
          update: async ({ data }: { data: { runsOffBat: number; extras: number } }) => ({
            ...existingEvent,
            ...data,
          }),
          findMany: async () => [],
        },
        innings: {
          findUnique: async () => ({
            id: INNINGS_ID,
            status: "IN_PROGRESS",
            match: { id: MATCH_ID, status: "LIVE" },
          }),
          update: async () => ({ id: INNINGS_ID, totalRuns: 0 }),
        },
        scoreEventRevision: {
          create: async () => ({ id: "rev-1" }),
        },
      };
      return fn(tx);
    }) as unknown as typeof prisma.$transaction;
  };

  // WIDE with completedRuns: 1 cannot be corrected down to extras: 1 (completedRuns > runsOffBat + extras - 1)
  setupUpdateTx({
    id: "evt-1",
    inningsId: INNINGS_ID,
    eventType: "DELIVERY",
    extraType: "WIDE",
    dismissalType: null,
    runsOffBat: 0,
    extras: 2,
    completedRuns: 1,
  });
  await assert.rejects(
    () => updateScoreEvent("evt-1", "editor-1", { extras: 1, reason: "Fix wide extras" }),
    (err: unknown) => err instanceof AppError && err.statusCode === 400,
  );

  // RUN_OUT with completedRuns: 1 cannot be corrected to runsOffBat: 4
  setupUpdateTx({
    id: "evt-2",
    inningsId: INNINGS_ID,
    eventType: "DELIVERY",
    extraType: null,
    dismissalType: "RUN_OUT",
    runsOffBat: 1,
    extras: 0,
    completedRuns: 1,
  });
  await assert.rejects(
    () => updateScoreEvent("evt-2", "editor-1", { runsOffBat: 4, reason: "Invalid run-out runs" }),
    (err: unknown) => err instanceof AppError && err.statusCode === 400,
  );

  // CAUGHT dismissal cannot be corrected to non-zero runsOffBat
  setupUpdateTx({
    id: "evt-3",
    inningsId: INNINGS_ID,
    eventType: "DELIVERY",
    extraType: null,
    dismissalType: "CAUGHT",
    runsOffBat: 0,
    extras: 0,
    completedRuns: 0,
  });
  await assert.rejects(
    () => updateScoreEvent("evt-3", "editor-1", { runsOffBat: 1, reason: "Invalid caught runs" }),
    (err: unknown) => err instanceof AppError && err.statusCode === 400,
  );

  // Valid correction on a non-dismissal wide delivery succeeds
  setupUpdateTx({
    id: "evt-4",
    inningsId: INNINGS_ID,
    eventType: "DELIVERY",
    extraType: "WIDE",
    dismissalType: null,
    runsOffBat: 0,
    extras: 2,
    completedRuns: 1,
  });
  const res = await updateScoreEvent("evt-4", "editor-1", {
    extras: 3,
    reason: "Extra overthrow run on wide",
  });
  assert.equal(res.scoreEvent.extras, 3);
});

test("17. All-out uses match.playersPerSide - 1 wickets (e.g. 5-a-side all-out at 4 wickets)", async () => {
  const { state } = setupMockTransaction({
    innings: {
      wickets: 3,
      match: {
        id: MATCH_ID,
        status: "LIVE",
        teamAId: BATTING_TEAM_ID,
        teamBId: BOWLING_TEAM_ID,
        tournamentSportId: TOURNAMENT_SPORT_ID,
        totalOvers: 10,
        playersPerSide: 5,
        maxOversPerBowler: 2,
      },
    },
  });

  const result = await createScoreEvent({
    inningsId: INNINGS_ID,
    bowlerId: BOWLER_1,
    runsOffBat: 0,
    extras: 0,
    completedRuns: 0,
    dismissedPlayerId: BATTER_1,
    dismissalType: "BOWLED",
  });

  assert.equal(state.wickets, 4);
  assert.equal(state.status, "COMPLETED");
  assert.equal(state.currentStrikerId, null);
  assert.equal(state.currentNonStrikerId, null);
  assert.equal(result.nextBattingPair, null);
});

test("18. Last legal ball (totalOvers * 6) completes innings, clears batting pair, and rejects further events", async () => {
  const { state } = setupMockTransaction({
    innings: {
      totalBalls: 11,
      match: {
        id: MATCH_ID,
        status: "LIVE",
        teamAId: BATTING_TEAM_ID,
        teamBId: BOWLING_TEAM_ID,
        tournamentSportId: TOURNAMENT_SPORT_ID,
        totalOvers: 2,
        playersPerSide: 11,
        maxOversPerBowler: 1,
      },
    },
  });

  const result = await createScoreEvent({
    inningsId: INNINGS_ID,
    bowlerId: BOWLER_1,
    runsOffBat: 1,
    extras: 0,
    completedRuns: 1,
  });

  assert.equal(state.totalBalls, 12);
  assert.equal(state.status, "COMPLETED");
  assert.equal(state.currentStrikerId, null);
  assert.equal(state.currentNonStrikerId, null);
  assert.equal(result.nextBattingPair, null);

  await assert.rejects(
    () =>
      createScoreEvent({
        inningsId: INNINGS_ID,
        bowlerId: BOWLER_1,
        runsOffBat: 0,
        extras: 0,
        completedRuns: 0,
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 409,
  );
});

test("19. Wicket on the final legal ball of the innings does not require incomingBatterId", async () => {
  const { state } = setupMockTransaction({
    innings: {
      totalBalls: 5,
      wickets: 0,
      match: {
        id: MATCH_ID,
        status: "LIVE",
        teamAId: BATTING_TEAM_ID,
        teamBId: BOWLING_TEAM_ID,
        tournamentSportId: TOURNAMENT_SPORT_ID,
        totalOvers: 1,
        playersPerSide: 11,
        maxOversPerBowler: 1,
      },
    },
  });

  const result = await createScoreEvent({
    inningsId: INNINGS_ID,
    bowlerId: BOWLER_1,
    runsOffBat: 0,
    extras: 0,
    completedRuns: 0,
    dismissedPlayerId: BATTER_1,
    dismissalType: "BOWLED",
  });

  assert.equal(state.wickets, 1);
  assert.equal(state.totalBalls, 6);
  assert.equal(state.status, "COMPLETED");
  assert.equal(state.currentStrikerId, null);
  assert.equal(state.currentNonStrikerId, null);
  assert.equal(state.currentBowlerId, null);
  assert.equal(result.nextBattingPair, null);
});

test("20. Rejects DELIVERY when currentBowlerId is unset (409) or mismatched bowlerId is sent (409)", async () => {
  setupMockTransaction({ innings: { currentBowlerId: null } });
  await assert.rejects(
    () =>
      createScoreEvent({
        inningsId: INNINGS_ID,
        runsOffBat: 0,
        extras: 0,
        completedRuns: 0,
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 409,
  );

  setupMockTransaction({ innings: { currentBowlerId: BOWLER_1 } });
  await assert.rejects(
    () =>
      createScoreEvent({
        inningsId: INNINGS_ID,
        bowlerId: BOWLER_2,
        runsOffBat: 0,
        extras: 0,
        completedRuns: 0,
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 409,
  );
});

test("21. Clears currentBowlerId after each completed over", async () => {
  const { state } = setupMockTransaction({ innings: { totalBalls: 5, currentBowlerId: BOWLER_1 } });

  await createScoreEvent({
    inningsId: INNINGS_ID,
    runsOffBat: 0,
    extras: 0,
    completedRuns: 0,
  });

  assert.equal(state.totalBalls, 6);
  assert.equal(state.status, "IN_PROGRESS");
  assert.equal(state.currentBowlerId, null);
});

test("22. Enforces consecutive over and maxOversPerBowler rules from ScoreEvents", async () => {
  // BOWLER_1 bowled over 0 (6 legal balls), cannot bowl over 1
  setupMockTransaction({
    innings: { totalBalls: 6, currentBowlerId: BOWLER_1 },
    deliveries: Array.from({ length: 6 }, () => ({ bowlerId: BOWLER_1, isLegalDelivery: true })),
  });
  await assert.rejects(
    () =>
      createScoreEvent({
        inningsId: INNINGS_ID,
        runsOffBat: 0,
        extras: 0,
        completedRuns: 0,
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 409,
  );

  // BOWLER_1 bowled over 0, BOWLER_2 bowled over 1, maxOversPerBowler = 1 -> BOWLER_1 cannot bowl over 2
  setupMockTransaction({
    innings: {
      totalBalls: 12,
      currentBowlerId: BOWLER_1,
      match: {
        id: MATCH_ID,
        status: "LIVE",
        teamAId: BATTING_TEAM_ID,
        teamBId: BOWLING_TEAM_ID,
        tournamentSportId: TOURNAMENT_SPORT_ID,
        totalOvers: 4,
        playersPerSide: 11,
        maxOversPerBowler: 1,
      },
    },
    deliveries: [
      ...Array.from({ length: 6 }, () => ({ bowlerId: BOWLER_1, isLegalDelivery: true })),
      ...Array.from({ length: 6 }, () => ({ bowlerId: BOWLER_2, isLegalDelivery: true })),
    ],
  });
  await assert.rejects(
    () =>
      createScoreEvent({
        inningsId: INNINGS_ID,
        runsOffBat: 0,
        extras: 0,
        completedRuns: 0,
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 409,
  );
});

test("23. Innings 2 chase won (including via penalty runs) completes innings and match with wickets margin", async () => {
  const { state, matchUpdates } = setupMockTransaction({
    innings: {
      inningsNumber: 2,
      totalRuns: 48,
      wickets: 2,
      totalBalls: 10,
      battingTeam: { name: "Chasers" },
      match: {
        id: MATCH_ID,
        status: "LIVE",
        teamAId: BOWLING_TEAM_ID,
        teamBId: BATTING_TEAM_ID,
        tournamentSportId: TOURNAMENT_SPORT_ID,
        totalOvers: 5,
        playersPerSide: 6,
        maxOversPerBowler: 2,
      },
    },
    innings1: {
      totalRuns: 50,
      battingTeamId: BOWLING_TEAM_ID,
      battingTeam: { name: "Defenders" },
    },
  });

  const result = await createScoreEvent({
    inningsId: INNINGS_ID,
    runsOffBat: 0,
    extras: 5,
    extraType: "PENALTY",
    eventType: "PENALTY_RUNS",
  });

  assert.equal(state.totalRuns, 53);
  assert.equal(state.status, "COMPLETED");
  assert.equal(state.currentStrikerId, null);
  assert.equal(state.currentNonStrikerId, null);
  assert.equal(state.currentBowlerId, null);
  assert.equal(result.targetRuns, 51);
  assert.deepEqual(matchUpdates[0], {
    status: "COMPLETED",
    winnerTeamId: BATTING_TEAM_ID,
    resultDescription: "Chasers won by 3 wickets",
  });
});

test("24. Innings 2 defended (all-out or overs completed below target) sets match winner and run margin", async () => {
  const { state, matchUpdates } = setupMockTransaction({
    innings: {
      inningsNumber: 2,
      totalRuns: 40,
      wickets: 1,
      totalBalls: 5,
      battingTeam: { name: "Chasers" },
      match: {
        id: MATCH_ID,
        status: "LIVE",
        teamAId: BOWLING_TEAM_ID,
        teamBId: BATTING_TEAM_ID,
        tournamentSportId: TOURNAMENT_SPORT_ID,
        totalOvers: 1,
        playersPerSide: 5,
        maxOversPerBowler: 1,
      },
    },
    innings1: {
      totalRuns: 50,
      battingTeamId: BOWLING_TEAM_ID,
      battingTeam: { name: "Defenders" },
    },
  });

  await createScoreEvent({
    inningsId: INNINGS_ID,
    runsOffBat: 2,
    extras: 0,
    completedRuns: 2,
  });

  assert.equal(state.totalRuns, 42);
  assert.equal(state.status, "COMPLETED");
  assert.deepEqual(matchUpdates[0], {
    status: "COMPLETED",
    winnerTeamId: BOWLING_TEAM_ID,
    resultDescription: "Defenders won by 8 runs",
  });
});

test("25. Innings 2 tied (scores level when innings 2 ends) sets Match tied with null winnerTeamId", async () => {
  const { state, matchUpdates } = setupMockTransaction({
    innings: {
      inningsNumber: 2,
      totalRuns: 49,
      wickets: 3,
      totalBalls: 4,
      battingTeam: { name: "Chasers" },
      match: {
        id: MATCH_ID,
        status: "LIVE",
        teamAId: BOWLING_TEAM_ID,
        teamBId: BATTING_TEAM_ID,
        tournamentSportId: TOURNAMENT_SPORT_ID,
        totalOvers: 2,
        playersPerSide: 5,
        maxOversPerBowler: 1,
      },
    },
    innings1: {
      totalRuns: 50,
      battingTeamId: BOWLING_TEAM_ID,
      battingTeam: { name: "Defenders" },
    },
  });

  // 4th wicket = all-out for 5-a-side, 1 run scored via run-out -> 50 vs 50
  await createScoreEvent({
    inningsId: INNINGS_ID,
    runsOffBat: 1,
    extras: 0,
    completedRuns: 1,
    dismissedPlayerId: BATTER_1,
    dismissalType: "RUN_OUT",
  });

  assert.equal(state.totalRuns, 50);
  assert.equal(state.wickets, 4);
  assert.equal(state.status, "COMPLETED");
  assert.deepEqual(matchUpdates[0], {
    status: "COMPLETED",
    winnerTeamId: null,
    resultDescription: "Match tied",
  });
});

test("26. Fielder rules for CAUGHT, STUMPED, RUN_OUT, and non-fielder events", async () => {
  const SUB_FIELDER = "cccc1111-1111-4111-8111-111111111111";
  const allMemberships = [
    { userId: BATTER_1, teamId: BATTING_TEAM_ID, tournamentSportId: TOURNAMENT_SPORT_ID },
    { userId: BATTER_2, teamId: BATTING_TEAM_ID, tournamentSportId: TOURNAMENT_SPORT_ID },
    { userId: BATTER_3, teamId: BATTING_TEAM_ID, tournamentSportId: TOURNAMENT_SPORT_ID },
    { userId: BOWLER_1, teamId: BOWLING_TEAM_ID, tournamentSportId: TOURNAMENT_SPORT_ID },
    { userId: BOWLER_2, teamId: BOWLING_TEAM_ID, tournamentSportId: TOURNAMENT_SPORT_ID },
    { userId: SUB_FIELDER, teamId: BOWLING_TEAM_ID, tournamentSportId: TOURNAMENT_SPORT_ID },
  ];

  setupMockTransaction({ memberships: allMemberships });

  // CAUGHT requires fielderId
  await assert.rejects(
    () =>
      createScoreEvent({
        inningsId: INNINGS_ID,
        runsOffBat: 0,
        extras: 0,
        completedRuns: 0,
        dismissedPlayerId: BATTER_1,
        dismissalType: "CAUGHT",
        incomingBatterId: BATTER_3,
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 400,
  );

  // CAUGHT rejects assistFielderId
  await assert.rejects(
    () =>
      createScoreEvent({
        inningsId: INNINGS_ID,
        runsOffBat: 0,
        extras: 0,
        completedRuns: 0,
        dismissedPlayerId: BATTER_1,
        dismissalType: "CAUGHT",
        incomingBatterId: BATTER_3,
        fielderId: BOWLER_2,
        assistFielderId: SUB_FIELDER,
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 400,
  );

  // Caught and bowled (fielderId === bowlerId) succeeds
  const caughtAndBowled = setupMockTransaction({ memberships: allMemberships });
  await createScoreEvent({
    inningsId: INNINGS_ID,
    runsOffBat: 0,
    extras: 0,
    completedRuns: 0,
    dismissedPlayerId: BATTER_1,
    dismissalType: "CAUGHT",
    incomingBatterId: BATTER_3,
    fielderId: BOWLER_1,
  });
  assert.equal(caughtAndBowled.createdEvents[0]?.fielderId, BOWLER_1);
  assert.equal(caughtAndBowled.createdEvents[0]?.assistFielderId, null);

  // Substitute fielder (active bowling squad member) allowed on CAUGHT
  const subCaught = setupMockTransaction({ memberships: allMemberships });
  await createScoreEvent({
    inningsId: INNINGS_ID,
    runsOffBat: 0,
    extras: 0,
    completedRuns: 0,
    dismissedPlayerId: BATTER_1,
    dismissalType: "CAUGHT",
    incomingBatterId: BATTER_3,
    fielderId: SUB_FIELDER,
  });
  assert.equal(subCaught.createdEvents[0]?.fielderId, SUB_FIELDER);

  // STUMPED rejects bowler as fielder
  await assert.rejects(
    () =>
      createScoreEvent({
        inningsId: INNINGS_ID,
        runsOffBat: 0,
        extras: 0,
        completedRuns: 0,
        dismissedPlayerId: BATTER_1,
        dismissalType: "STUMPED",
        incomingBatterId: BATTER_3,
        fielderId: BOWLER_1,
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 400,
  );

  // STUMPED succeeds with another bowling-team player
  const stumped = setupMockTransaction({ memberships: allMemberships });
  await createScoreEvent({
    inningsId: INNINGS_ID,
    runsOffBat: 0,
    extras: 0,
    completedRuns: 0,
    dismissedPlayerId: BATTER_1,
    dismissalType: "STUMPED",
    incomingBatterId: BATTER_3,
    fielderId: BOWLER_2,
  });
  assert.equal(stumped.createdEvents[0]?.fielderId, BOWLER_2);

  // RUN_OUT: assistFielderId requires fielderId, and fielders must differ
  await assert.rejects(
    () =>
      createScoreEvent({
        inningsId: INNINGS_ID,
        runsOffBat: 0,
        extras: 0,
        completedRuns: 0,
        dismissedPlayerId: BATTER_1,
        dismissalType: "RUN_OUT",
        incomingBatterId: BATTER_3,
        assistFielderId: SUB_FIELDER,
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 400,
  );

  await assert.rejects(
    () =>
      createScoreEvent({
        inningsId: INNINGS_ID,
        runsOffBat: 0,
        extras: 0,
        completedRuns: 0,
        dismissedPlayerId: BATTER_1,
        dismissalType: "RUN_OUT",
        incomingBatterId: BATTER_3,
        fielderId: BOWLER_2,
        assistFielderId: BOWLER_2,
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 400,
  );

  // RUN_OUT with both fielderId and assistFielderId succeeds
  const runOut = setupMockTransaction({ memberships: allMemberships });
  await createScoreEvent({
    inningsId: INNINGS_ID,
    runsOffBat: 1,
    extras: 0,
    completedRuns: 1,
    dismissedPlayerId: BATTER_2,
    dismissalType: "RUN_OUT",
    incomingBatterId: BATTER_3,
    fielderId: BOWLER_2,
    assistFielderId: SUB_FIELDER,
  });
  assert.equal(runOut.createdEvents[0]?.fielderId, BOWLER_2);
  assert.equal(runOut.createdEvents[0]?.assistFielderId, SUB_FIELDER);

  // BOWLED and PENALTY_RUNS reject fielderId
  await assert.rejects(
    () =>
      createScoreEvent({
        inningsId: INNINGS_ID,
        runsOffBat: 0,
        extras: 0,
        completedRuns: 0,
        dismissedPlayerId: BATTER_1,
        dismissalType: "BOWLED",
        incomingBatterId: BATTER_3,
        fielderId: BOWLER_2,
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 400,
  );

  await assert.rejects(
    () =>
      createScoreEvent({
        inningsId: INNINGS_ID,
        runsOffBat: 0,
        extras: 5,
        extraType: "PENALTY",
        eventType: "PENALTY_RUNS",
        fielderId: BOWLER_2,
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 400,
  );
});

test("27. updateScoreEvent rejects editing an undone score event with 409", async () => {
  const originalTx = prisma.$transaction;
  restorers.push(() => {
    prisma.$transaction = originalTx;
  });

  prisma.$transaction = (async (fn: (tx: unknown) => Promise<unknown>) => {
    const tx = {
      scoreEvent: {
        findUnique: async () => ({
          id: "evt-undone",
          inningsId: INNINGS_ID,
          eventType: "DELIVERY",
          isUndone: true,
          runsOffBat: 1,
          extras: 0,
          completedRuns: 1,
        }),
      },
    };
    return fn(tx);
  }) as unknown as typeof prisma.$transaction;

  await assert.rejects(
    () => updateScoreEvent("evt-undone", "editor-1", { runsOffBat: 2, reason: "Edit undone" }),
    (err: unknown) => err instanceof AppError && err.statusCode === 409,
  );
});
