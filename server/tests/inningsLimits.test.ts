import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../src/db/prisma.js";
import { updateInningsLimits } from "../src/services/inningService.js";
import { resolveEffectiveInningsLimits } from "../src/services/scoreEventService.js";
import { AppError } from "../src/utils/appError.js";

const INNINGS_1_ID = "11111111-1111-4111-8111-111111111111";
const INNINGS_2_ID = "11111111-1111-4111-8111-222222222222";
const MATCH_ID = "22222222-2222-4222-8222-222222222222";
const TEAM_A_ID = "33333333-3333-4333-8333-333333333333";
const TEAM_B_ID = "44444444-4444-4444-8444-444444444444";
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
    id: string;
    inningsNumber: number;
    battingTeamId: string;
    battingTeam: { name: string };
    status: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | "DECLARED";
    totalRuns: number;
    wickets: number;
    totalBalls: number;
    oversLimit: number | null;
    maxOversPerBowler: number | null;
    revisedTarget: number | null;
    match: {
      id: string;
      status: "SCHEDULED" | "LIVE" | "COMPLETED" | "CANCELLED";
      totalOvers: number | null;
      playersPerSide: number;
      maxOversPerBowler: number | null;
    };
  }>;
  innings1?: {
    totalRuns: number;
    oversLimit: number | null;
    maxOversPerBowler: number | null;
    battingTeamId: string;
    battingTeam: { name: string };
  } | null;
} = {}) {
  const state = {
    id: INNINGS_1_ID,
    matchId: MATCH_ID,
    inningsNumber: 1,
    battingTeamId: TEAM_A_ID,
    battingTeam: { name: "Alpha" },
    status: "IN_PROGRESS" as const,
    totalRuns: 30,
    wickets: 2,
    totalBalls: 12,
    oversLimit: null as number | null,
    maxOversPerBowler: null as number | null,
    revisedTarget: null as number | null,
    currentStrikerId: "s1" as string | null,
    currentNonStrikerId: "s2" as string | null,
    currentBowlerId: "b1" as string | null,
    match: {
      id: MATCH_ID,
      status: "LIVE" as const,
      totalOvers: 20,
      playersPerSide: 11,
      maxOversPerBowler: 4,
    },
    ...opts.innings,
  };

  const matchUpdates: Array<Record<string, unknown>> = [];

  const originalTx = prisma.$transaction;
  restorers.push(() => {
    prisma.$transaction = originalTx;
  });

  prisma.$transaction = (async (fn: (tx: unknown) => Promise<unknown>) => {
    const tx = {
      innings: {
        findUnique: async ({ where }: { where: { id?: string; matchId_inningsNumber?: unknown } }) => {
          if (where.matchId_inningsNumber) {
            return opts.innings1 ?? null;
          }
          return { ...state };
        },
        update: async ({ data }: { data: Record<string, unknown> }) => {
          Object.assign(state, data);
          return { ...state };
        },
      },
      match: {
        update: async ({ data }: { data: Record<string, unknown> }) => {
          matchUpdates.push(data);
          return { ...state.match, ...data };
        },
      },
    };
    return fn(tx);
  }) as unknown as typeof prisma.$transaction;

  return { state, matchUpdates };
}

test("1. Reduces oversLimit on innings 1, defaults maxOversPerBowler, and rejects increase or below balls bowled", async () => {
  const { state } = setupMockTx();

  const updated = await updateInningsLimits(INNINGS_1_ID, USER_ID, {
    oversLimit: 10,
    expectedOversLimit: null,
    expectedMaxOversPerBowler: null,
    expectedRevisedTarget: null,
  });

  assert.equal(updated.oversLimit, 10);
  assert.equal(updated.maxOversPerBowler, 2); // max(ceil(10/5)=2, ceil(10/11)=1)
  assert.equal(state.status, "IN_PROGRESS");

  // Cannot increase overs back to 12
  await assert.rejects(
    () =>
      updateInningsLimits(INNINGS_1_ID, USER_ID, {
        oversLimit: 12,
        expectedOversLimit: 10,
        expectedMaxOversPerBowler: 2,
        expectedRevisedTarget: null,
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 400,
  );

  // Cannot reduce below overs already started (totalBalls = 12 -> min 2 overs)
  await assert.rejects(
    () =>
      updateInningsLimits(INNINGS_1_ID, USER_ID, {
        oversLimit: 1,
        expectedOversLimit: 10,
        expectedMaxOversPerBowler: 2,
        expectedRevisedTarget: null,
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 400,
  );
});

test("2. Rejects stale expected values (409) and revisedTarget on innings 1 or <= totalRuns (400)", async () => {
  setupMockTx();

  await assert.rejects(
    () =>
      updateInningsLimits(INNINGS_1_ID, USER_ID, {
        oversLimit: 10,
        expectedOversLimit: 15,
        expectedMaxOversPerBowler: null,
        expectedRevisedTarget: null,
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 409,
  );

  await assert.rejects(
    () =>
      updateInningsLimits(INNINGS_1_ID, USER_ID, {
        revisedTarget: 50,
        expectedOversLimit: null,
        expectedMaxOversPerBowler: null,
        expectedRevisedTarget: null,
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 400,
  );

  setupMockTx({
    innings: {
      id: INNINGS_2_ID,
      inningsNumber: 2,
      totalRuns: 40,
    },
    innings1: {
      totalRuns: 100,
      oversLimit: 20,
      maxOversPerBowler: 4,
      battingTeamId: TEAM_A_ID,
      battingTeam: { name: "Alpha" },
    },
  });

  await assert.rejects(
    () =>
      updateInningsLimits(INNINGS_2_ID, USER_ID, {
        revisedTarget: 40,
        expectedOversLimit: null,
        expectedMaxOversPerBowler: null,
        expectedRevisedTarget: null,
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 400,
  );
});

test("3. Reducing oversLimit to balls already bowled completes innings 2 and computes revised-target tie/defend result", async () => {
  // Tie: revisedTarget = 41, totalRuns = 40 -> target - 1 === score -> Match tied
  const tieCase = setupMockTx({
    innings: {
      id: INNINGS_2_ID,
      inningsNumber: 2,
      battingTeamId: TEAM_B_ID,
      battingTeam: { name: "Beta" },
      totalRuns: 40,
      totalBalls: 12,
    },
    innings1: {
      totalRuns: 100,
      oversLimit: 10,
      maxOversPerBowler: 2,
      battingTeamId: TEAM_A_ID,
      battingTeam: { name: "Alpha" },
    },
  });

  const tieRes = await updateInningsLimits(INNINGS_2_ID, USER_ID, {
    oversLimit: 2,
    revisedTarget: 41,
    expectedOversLimit: null,
    expectedMaxOversPerBowler: null,
    expectedRevisedTarget: null,
  });

  assert.equal(tieRes.status, "COMPLETED");
  assert.equal(tieRes.currentStrikerId, null);
  assert.equal(tieRes.currentBowlerId, null);
  assert.deepEqual(tieCase.matchUpdates[0], {
    status: "COMPLETED",
    winnerTeamId: null,
    resultDescription: "Match tied",
  });

  // Defended: revisedTarget = 45, totalRuns = 40 -> margin = 45 - 1 - 40 = 4 runs
  const defendCase = setupMockTx({
    innings: {
      id: INNINGS_2_ID,
      inningsNumber: 2,
      battingTeamId: TEAM_B_ID,
      battingTeam: { name: "Beta" },
      totalRuns: 40,
      totalBalls: 12,
    },
    innings1: {
      totalRuns: 100,
      oversLimit: 10,
      maxOversPerBowler: 2,
      battingTeamId: TEAM_A_ID,
      battingTeam: { name: "Alpha" },
    },
  });

  await updateInningsLimits(INNINGS_2_ID, USER_ID, {
    oversLimit: 2,
    revisedTarget: 45,
    expectedOversLimit: null,
    expectedMaxOversPerBowler: null,
    expectedRevisedTarget: null,
  });

  assert.deepEqual(defendCase.matchUpdates[0], {
    status: "COMPLETED",
    winnerTeamId: TEAM_A_ID,
    resultDescription: "Alpha won by 4 runs",
  });
});

test("4. Innings 2 inherits innings 1 reduced oversLimit and maxOversPerBowler unless set separately", () => {
  const inherited = resolveEffectiveInningsLimits({
    inningsNumber: 2,
    oversLimit: null,
    maxOversPerBowler: null,
    innings1OversLimit: 10,
    innings1MaxOversPerBowler: 2,
    matchTotalOvers: 20,
    matchMaxOversPerBowler: 4,
    playersPerSide: 11,
  });
  assert.deepEqual(inherited, {
    effectiveOversLimit: 10,
    effectiveMaxOversPerBowler: 2,
  });

  const overridden = resolveEffectiveInningsLimits({
    inningsNumber: 2,
    oversLimit: 8,
    maxOversPerBowler: 3,
    innings1OversLimit: 10,
    innings1MaxOversPerBowler: 2,
    matchTotalOvers: 20,
    matchMaxOversPerBowler: 4,
    playersPerSide: 11,
  });
  assert.deepEqual(overridden, {
    effectiveOversLimit: 8,
    effectiveMaxOversPerBowler: 3,
  });
});
