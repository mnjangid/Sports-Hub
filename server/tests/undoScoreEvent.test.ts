import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../src/db/prisma.js";
import { undoLastScoreEvent } from "../src/services/inningService.js";
import { AppError } from "../src/utils/appError.js";

const INNINGS_ID = "11111111-1111-4111-8111-111111111111";
const MATCH_ID = "22222222-2222-4222-8222-222222222222";
const USER_ID = "dddd1111-1111-4111-8111-111111111111";

const BATTER_1 = "aaaa1111-1111-4111-8111-111111111111";
const BATTER_2 = "aaaa2222-2222-4222-8222-222222222222";
const BATTER_3 = "aaaa3333-3333-4333-8333-333333333333";
const BOWLER_1 = "bbbb1111-1111-4111-8111-111111111111";

const EVT_1 = "eeee1111-1111-4111-8111-111111111111";
const EVT_2 = "eeee2222-2222-4222-8222-222222222222";

type Restorer = () => void;
const restorers: Restorer[] = [];

afterEach(() => {
  while (restorers.length > 0) {
    restorers.pop()?.();
  }
});

interface MockEvent {
  id: string;
  inningsId: string;
  sequenceNumber: number;
  eventType: "DELIVERY" | "PENALTY_RUNS" | "RETIRED_HURT";
  strikerId: string | null;
  nonStrikerId: string | null;
  bowlerId: string | null;
  runsOffBat: number;
  extras: number;
  isLegalDelivery: boolean;
  dismissedPlayerId: string | null;
  previousStrikerId: string | null;
  previousNonStrikerId: string | null;
  previousBowlerId: string | null;
  completedInnings: boolean;
  isUndone: boolean;
  undoneAt: Date | null;
  undoneBy: string | null;
}

function setupUndoTx(opts: {
  innings?: Partial<{
    inningsNumber: number;
    status: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | "DECLARED";
    totalRuns: number;
    wickets: number;
    totalBalls: number;
    currentStrikerId: string | null;
    currentNonStrikerId: string | null;
    currentBowlerId: string | null;
    match: { id: string; status: "SCHEDULED" | "LIVE" | "COMPLETED" | "CANCELLED" | "ABANDONED" };
  }>;
  innings2?: { status: string; revisedTarget: number | null } | null;
  events: MockEvent[];
}) {
  const state = {
    id: INNINGS_ID,
    matchId: MATCH_ID,
    inningsNumber: 1,
    status: "IN_PROGRESS" as const,
    totalRuns: 0,
    wickets: 0,
    totalBalls: 0,
    currentStrikerId: BATTER_1 as string | null,
    currentNonStrikerId: BATTER_2 as string | null,
    currentBowlerId: BOWLER_1 as string | null,
    match: {
      id: MATCH_ID,
      status: "LIVE" as const,
    },
    ...opts.innings,
  };

  const events = opts.events.map((e) => ({ ...e }));
  const revisions: Array<Record<string, unknown>> = [];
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
            return opts.innings2 ?? null;
          }
          return { ...state };
        },
        update: async ({ data }: { data: Record<string, unknown> }) => {
          Object.assign(state, data);
          return { ...state };
        },
      },
      scoreEvent: {
        findFirst: async ({ where }: { where: { isUndone?: boolean } }) => {
          const active = events
            .filter((e) => (where.isUndone === false ? !e.isUndone : true))
            .sort((a, b) => b.sequenceNumber - a.sequenceNumber);
          return active[0] ?? null;
        },
        findMany: async ({ where }: { where: { isUndone?: boolean } }) => {
          return events.filter((e) => (where.isUndone === false ? !e.isUndone : true));
        },
        update: async ({ where, data }: { where: { id: string }; data: Partial<MockEvent> }) => {
          const ev = events.find((e) => e.id === where.id)!;
          Object.assign(ev, data);
          return { ...ev };
        },
      },
      scoreEventRevision: {
        create: async ({ data }: { data: Record<string, unknown> }) => {
          const rev = { id: `rev-${revisions.length + 1}`, ...data };
          revisions.push(rev);
          return rev;
        },
      },
      match: {
        update: async ({ data }: { data: Record<string, unknown> }) => {
          matchUpdates.push(data);
          Object.assign(state.match, data);
          return { ...state.match };
        },
      },
    };

    return fn(tx);
  }) as unknown as typeof prisma.$transaction;

  return { state, events, revisions, matchUpdates };
}

function makeEvent(overrides: Partial<MockEvent>): MockEvent {
  return {
    id: EVT_1,
    inningsId: INNINGS_ID,
    sequenceNumber: 1,
    eventType: "DELIVERY",
    strikerId: BATTER_1,
    nonStrikerId: BATTER_2,
    bowlerId: BOWLER_1,
    runsOffBat: 0,
    extras: 0,
    isLegalDelivery: true,
    dismissedPlayerId: null,
    previousStrikerId: BATTER_1,
    previousNonStrikerId: BATTER_2,
    previousBowlerId: BOWLER_1,
    completedInnings: false,
    isUndone: false,
    undoneAt: null,
    undoneBy: null,
    ...overrides,
  };
}

test("1. Undoes normal ball and over-end ball, restoring totals, balls, batting pair, bowler, and default revision", async () => {
  const { state, revisions } = setupUndoTx({
    innings: {
      totalRuns: 5,
      totalBalls: 6,
      currentStrikerId: BATTER_2,
      currentNonStrikerId: BATTER_1,
      currentBowlerId: null, // cleared at over end
    },
    events: [
      makeEvent({ id: EVT_1, sequenceNumber: 1, runsOffBat: 4, isLegalDelivery: true }),
      makeEvent({
        id: EVT_2,
        sequenceNumber: 2,
        runsOffBat: 1,
        isLegalDelivery: true,
        previousStrikerId: BATTER_1,
        previousNonStrikerId: BATTER_2,
        previousBowlerId: BOWLER_1,
      }),
    ],
  });

  const res = await undoLastScoreEvent(INNINGS_ID, USER_ID, {
    expectedLastEventId: EVT_2,
  });

  assert.equal(res.innings.totalRuns, 4);
  assert.equal(res.innings.totalBalls, 1);
  assert.equal(state.currentStrikerId, BATTER_1);
  assert.equal(state.currentNonStrikerId, BATTER_2);
  assert.equal(state.currentBowlerId, BOWLER_1);
  assert.equal(res.undoneEvent.isUndone, true);
  assert.equal(revisions[0]?.reason, "Undo last score event");
});

test("2. Undoes wicket and retired hurt, restoring wickets and pre-event batter", async () => {
  const wicketCtx = setupUndoTx({
    innings: {
      wickets: 1,
      totalBalls: 1,
      currentStrikerId: BATTER_3,
      currentNonStrikerId: BATTER_2,
    },
    events: [
      makeEvent({
        id: EVT_1,
        sequenceNumber: 1,
        dismissedPlayerId: BATTER_1,
        previousStrikerId: BATTER_1,
        previousNonStrikerId: BATTER_2,
        previousBowlerId: BOWLER_1,
      }),
    ],
  });

  await undoLastScoreEvent(INNINGS_ID, USER_ID, { expectedLastEventId: EVT_1 });
  assert.equal(wicketCtx.state.wickets, 0);
  assert.equal(wicketCtx.state.totalBalls, 0);
  assert.equal(wicketCtx.state.currentStrikerId, BATTER_1);

  const retireCtx = setupUndoTx({
    innings: {
      wickets: 0,
      totalBalls: 1,
      currentStrikerId: BATTER_3,
      currentNonStrikerId: BATTER_2,
    },
    events: [
      makeEvent({ id: EVT_1, sequenceNumber: 1, runsOffBat: 0, isLegalDelivery: true }),
      makeEvent({
        id: EVT_2,
        sequenceNumber: 2,
        eventType: "RETIRED_HURT",
        strikerId: BATTER_3,
        nonStrikerId: BATTER_2,
        bowlerId: null,
        isLegalDelivery: false,
        dismissedPlayerId: BATTER_1,
        previousStrikerId: BATTER_1,
        previousNonStrikerId: BATTER_2,
        previousBowlerId: BOWLER_1,
      }),
    ],
  });

  await undoLastScoreEvent(INNINGS_ID, USER_ID, { expectedLastEventId: EVT_2 });
  assert.equal(retireCtx.state.currentStrikerId, BATTER_1);
  assert.equal(retireCtx.state.currentBowlerId, BOWLER_1);
  assert.equal(retireCtx.state.totalBalls, 1);
});

test("3. Undoes penalty win in innings 2 and final ball in innings 1", async () => {
  // Innings 2 penalty win -> reopens innings AND match
  const innings2Ctx = setupUndoTx({
    innings: {
      inningsNumber: 2,
      status: "COMPLETED",
      totalRuns: 55,
      currentStrikerId: null,
      currentNonStrikerId: null,
      currentBowlerId: null,
      match: { id: MATCH_ID, status: "COMPLETED" },
    },
    events: [
      makeEvent({ id: EVT_1, sequenceNumber: 1, runsOffBat: 50, isLegalDelivery: true }),
      makeEvent({
        id: EVT_2,
        sequenceNumber: 2,
        eventType: "PENALTY_RUNS",
        strikerId: null,
        nonStrikerId: null,
        bowlerId: null,
        extras: 5,
        isLegalDelivery: false,
        previousStrikerId: BATTER_1,
        previousNonStrikerId: BATTER_2,
        previousBowlerId: BOWLER_1,
        completedInnings: true,
      }),
    ],
  });

  await undoLastScoreEvent(INNINGS_ID, USER_ID, { expectedLastEventId: EVT_2 });
  assert.equal(innings2Ctx.state.status, "IN_PROGRESS");
  assert.equal(innings2Ctx.state.totalRuns, 50);
  assert.equal(innings2Ctx.state.currentStrikerId, BATTER_1);
  assert.equal(innings2Ctx.state.currentBowlerId, BOWLER_1);
  assert.deepEqual(innings2Ctx.matchUpdates[0], {
    status: "LIVE",
    winnerTeamId: null,
    resultDescription: null,
  });

  // Innings 1 final ball -> reopens innings only (does NOT touch match)
  const innings1Ctx = setupUndoTx({
    innings: {
      inningsNumber: 1,
      status: "COMPLETED",
      totalBalls: 6,
      currentStrikerId: null,
      currentNonStrikerId: null,
      currentBowlerId: null,
      match: { id: MATCH_ID, status: "LIVE" },
    },
    events: [
      makeEvent({
        id: EVT_1,
        sequenceNumber: 1,
        previousStrikerId: BATTER_1,
        previousNonStrikerId: BATTER_2,
        previousBowlerId: BOWLER_1,
        completedInnings: true,
      }),
    ],
  });

  await undoLastScoreEvent(INNINGS_ID, USER_ID, { expectedLastEventId: EVT_1 });
  assert.equal(innings1Ctx.state.status, "IN_PROGRESS");
  assert.equal(innings1Ctx.matchUpdates.length, 0);
});

test("4. Supports repeated undo and rejects stale expectedLastEventId, DECLARED, manual completion, and innings 1 after innings 2 starts", async () => {
  const ctx = setupUndoTx({
    innings: { totalRuns: 5, totalBalls: 2 },
    events: [
      makeEvent({ id: EVT_1, sequenceNumber: 1, runsOffBat: 4 }),
      makeEvent({ id: EVT_2, sequenceNumber: 2, runsOffBat: 1 }),
    ],
  });

  // Stale ID -> 409
  await assert.rejects(
    () => undoLastScoreEvent(INNINGS_ID, USER_ID, { expectedLastEventId: EVT_1 }),
    (err: unknown) => err instanceof AppError && err.statusCode === 409,
  );

  // Repeated undo: EVT_2 then EVT_1
  await undoLastScoreEvent(INNINGS_ID, USER_ID, { expectedLastEventId: EVT_2 });
  assert.equal(ctx.state.totalRuns, 4);
  await undoLastScoreEvent(INNINGS_ID, USER_ID, { expectedLastEventId: EVT_1 });
  assert.equal(ctx.state.totalRuns, 0);
  assert.equal(ctx.state.totalBalls, 0);

  // DECLARED -> 409
  setupUndoTx({
    innings: { status: "DECLARED" },
    events: [makeEvent({ id: EVT_1 })],
  });
  await assert.rejects(
    () => undoLastScoreEvent(INNINGS_ID, USER_ID, { expectedLastEventId: EVT_1 }),
    (err: unknown) => err instanceof AppError && err.statusCode === 409,
  );

  // Manual completion (completedInnings: false) -> 409
  setupUndoTx({
    innings: { status: "COMPLETED" },
    events: [makeEvent({ id: EVT_1, completedInnings: false })],
  });
  await assert.rejects(
    () => undoLastScoreEvent(INNINGS_ID, USER_ID, { expectedLastEventId: EVT_1 }),
    (err: unknown) => err instanceof AppError && err.statusCode === 409,
  );

  // Innings 1 when innings 2 has started or has revisedTarget -> 409
  setupUndoTx({
    innings: { inningsNumber: 1 },
    innings2: { status: "IN_PROGRESS", revisedTarget: null },
    events: [makeEvent({ id: EVT_1 })],
  });
  await assert.rejects(
    () => undoLastScoreEvent(INNINGS_ID, USER_ID, { expectedLastEventId: EVT_1 }),
    (err: unknown) => err instanceof AppError && err.statusCode === 409,
  );
});
