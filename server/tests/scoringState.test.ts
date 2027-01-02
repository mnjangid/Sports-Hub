import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../src/db/prisma.js";
import { getInningsScoringState } from "../src/services/inningService.js";

const INNINGS_1_ID = "11111111-1111-4111-8111-111111111111";
const INNINGS_2_ID = "11111111-1111-4111-8111-222222222222";
const MATCH_ID = "22222222-2222-4222-8222-222222222222";
const UNIV_ID = "33333333-3333-4333-8333-333333333333";
const TEAM_A_ID = "44444444-4444-4444-8444-444444444444";
const TEAM_B_ID = "55555555-5555-4555-8555-555555555555";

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

interface MockEventRow {
  id: string;
  sequenceNumber: number;
  eventType: "DELIVERY" | "PENALTY_RUNS" | "RETIRED_HURT";
  strikerId: string | null;
  nonStrikerId: string | null;
  bowlerId: string | null;
  runsOffBat: number;
  extras: number;
  completedRuns: number;
  extraType: "WIDE" | "NO_BALL" | "BYE" | "LEG_BYE" | "PENALTY" | null;
  isLegalDelivery: boolean;
  dismissedPlayerId: string | null;
  dismissalType: "BOWLED" | "CAUGHT" | null;
  fielderId: string | null;
  assistFielderId: string | null;
  isUndone: boolean;
  createdAt: Date;
}

function ev(
  seq: number,
  overrides: Partial<MockEventRow> = {},
): MockEventRow {
  return {
    id: `evt-${seq}`,
    sequenceNumber: seq,
    eventType: "DELIVERY",
    strikerId: BATTER_1,
    nonStrikerId: BATTER_2,
    bowlerId: BOWLER_1,
    runsOffBat: 0,
    extras: 0,
    completedRuns: 0,
    extraType: null,
    isLegalDelivery: true,
    dismissedPlayerId: null,
    dismissalType: null,
    fielderId: null,
    assistFielderId: null,
    isUndone: false,
    createdAt: new Date("2027-01-02T10:00:00.000Z"),
    ...overrides,
  };
}

function stubScoringState(opts: {
  inningsNumber?: number;
  totalBalls?: number;
  totalRuns?: number;
  wickets?: number;
  currentStrikerId?: string | null;
  currentNonStrikerId?: string | null;
  currentBowlerId?: string | null;
  oversLimit?: number | null;
  maxOversPerBowler?: number | null;
  revisedTarget?: number | null;
  innings1?: {
    totalRuns: number;
    status: "COMPLETED" | "DECLARED";
    oversLimit: number | null;
    maxOversPerBowler: number | null;
  } | null;
  events: MockEventRow[];
}) {
  const origFindFirst = prisma.innings.findFirst;
  const origFindUnique = prisma.innings.findUnique;
  const origFindMany = prisma.scoreEvent.findMany;
  restorers.push(() => {
    prisma.innings.findFirst = origFindFirst;
    prisma.innings.findUnique = origFindUnique;
    prisma.scoreEvent.findMany = origFindMany;
  });

  prisma.innings.findFirst = (async () => ({
    id: opts.inningsNumber === 2 ? INNINGS_2_ID : INNINGS_1_ID,
    matchId: MATCH_ID,
    inningsNumber: opts.inningsNumber ?? 1,
    battingTeamId: TEAM_A_ID,
    bowlingTeamId: TEAM_B_ID,
    status: "IN_PROGRESS",
    totalRuns: opts.totalRuns ?? 0,
    wickets: opts.wickets ?? 0,
    totalBalls: opts.totalBalls ?? 0,
    currentStrikerId: opts.currentStrikerId ?? BATTER_1,
    currentNonStrikerId: opts.currentNonStrikerId ?? BATTER_2,
    currentBowlerId: opts.currentBowlerId ?? BOWLER_1,
    oversLimit: opts.oversLimit ?? null,
    maxOversPerBowler: opts.maxOversPerBowler ?? null,
    revisedTarget: opts.revisedTarget ?? null,
    match: {
      id: MATCH_ID,
      status: "LIVE",
      winnerTeamId: null,
      resultDescription: null,
      playersPerSide: 11,
      totalOvers: 20,
      maxOversPerBowler: 4,
    },
  })) as unknown as typeof prisma.innings.findFirst;

  prisma.innings.findUnique = (async () =>
    opts.innings1 ?? null) as unknown as typeof prisma.innings.findUnique;

  prisma.scoreEvent.findMany = (async ({
    where,
  }: {
    where: { isUndone?: boolean };
  }) => {
    return opts.events
      .filter((row) => (where.isUndone === false ? !row.isUndone : true))
      .sort((a, b) => a.sequenceNumber - b.sequenceNumber);
  }) as unknown as typeof prisma.scoreEvent.findMany;
}

test("1. Excludes undone events from currentOverEvents, lastActiveEventId, dismissedPlayerIds, and bowlerOverCounts", async () => {
  stubScoringState({
    totalBalls: 1,
    totalRuns: 4,
    wickets: 0,
    events: [
      ev(1, { runsOffBat: 4, completedRuns: 4 }),
      ev(2, {
        bowlerId: BOWLER_2,
        dismissedPlayerId: BATTER_1,
        dismissalType: "BOWLED",
        isUndone: true,
      }),
    ],
  });

  const res = await getInningsScoringState(INNINGS_1_ID, UNIV_ID);

  assert.equal(res.lastActiveEventId, "evt-1");
  assert.equal(res.currentOverEvents.length, 1);
  assert.equal(res.currentOverEvents[0]?.id, "evt-1");
  assert.deepEqual(res.dismissedPlayerIds, []);
  assert.deepEqual(res.bowlerOverCounts, { [BOWLER_1]: 1 });
});

test("2. Mid-over bowler change tracks both bowlers in previousOverBowlerIds and bowlerOverCounts", async () => {
  // Over 0: BOWLER_1 bowls 2 legal balls, then BOWLER_2 finishes over 0 (4 legal balls); now in over 1 (totalBalls = 6)
  stubScoringState({
    totalBalls: 6,
    currentBowlerId: null,
    events: [
      ev(1, { bowlerId: BOWLER_1 }),
      ev(2, { bowlerId: BOWLER_1 }),
      ev(3, { bowlerId: BOWLER_2 }),
      ev(4, { bowlerId: BOWLER_2 }),
      ev(5, { bowlerId: BOWLER_2 }),
      ev(6, { bowlerId: BOWLER_2 }),
    ],
  });

  const res = await getInningsScoringState(INNINGS_1_ID, UNIV_ID);

  assert.deepEqual(res.previousOverBowlerIds.sort(), [BOWLER_1, BOWLER_2].sort());
  assert.deepEqual(res.bowlerOverCounts, {
    [BOWLER_1]: 1,
    [BOWLER_2]: 1,
  });
});

test("3. Many extras in one over stay grouped in currentOverEvents and do not advance the over", async () => {
  // Over 0 has 3 wides, 1 no-ball, 1 penalty, and 2 legal deliveries (8 events total, totalBalls = 2)
  stubScoringState({
    totalBalls: 2,
    totalRuns: 10,
    events: [
      ev(1, { extras: 1, extraType: "WIDE", isLegalDelivery: false }),
      ev(2, { extras: 1, extraType: "WIDE", isLegalDelivery: false }),
      ev(3, { extras: 1, extraType: "NO_BALL", isLegalDelivery: false }),
      ev(4, {
        eventType: "PENALTY_RUNS",
        strikerId: null,
        nonStrikerId: null,
        bowlerId: null,
        extras: 5,
        extraType: "PENALTY",
        isLegalDelivery: false,
      }),
      ev(5, { runsOffBat: 1, completedRuns: 1 }),
      ev(6, { extras: 1, extraType: "WIDE", isLegalDelivery: false }),
      ev(7, { runsOffBat: 0 }),
    ],
  });

  const res = await getInningsScoringState(INNINGS_1_ID, UNIV_ID);

  assert.equal(res.currentOverEvents.length, 7);
  assert.equal(res.lastActiveEventId, "evt-7");
  assert.deepEqual(res.previousOverBowlerIds, []);
  assert.deepEqual(res.bowlerOverCounts, { [BOWLER_1]: 1 });
});

test("4. Over end returns all events of the just-completed over when no ball of the next over exists", async () => {
  stubScoringState({
    totalBalls: 6,
    currentBowlerId: null,
    events: [
      ev(1, { extras: 1, extraType: "WIDE", isLegalDelivery: false }),
      ev(2),
      ev(3),
      ev(4),
      ev(5),
      ev(6),
      ev(7),
    ],
  });

  const justCompleted = await getInningsScoringState(INNINGS_1_ID, UNIV_ID);
  assert.equal(justCompleted.currentOverEvents.length, 7);
  assert.deepEqual(justCompleted.previousOverBowlerIds, [BOWLER_1]);

  // Once a wide is bowled in over 1, currentOverEvents switches to over 1 only
  stubScoringState({
    totalBalls: 6,
    currentBowlerId: BOWLER_2,
    events: [
      ev(1, { extras: 1, extraType: "WIDE", isLegalDelivery: false }),
      ev(2),
      ev(3),
      ev(4),
      ev(5),
      ev(6),
      ev(7),
      ev(8, { bowlerId: BOWLER_2, extras: 1, extraType: "WIDE", isLegalDelivery: false }),
    ],
  });

  const nextOverStarted = await getInningsScoringState(INNINGS_1_ID, UNIV_ID);
  assert.equal(nextOverStarted.currentOverEvents.length, 1);
  assert.equal(nextOverStarted.currentOverEvents[0]?.id, "evt-8");
});

test("5. Tracks retiredHurtPlayerIds until batter returns, and resolves inherited limits + target on innings 2", async () => {
  stubScoringState({
    inningsNumber: 2,
    totalBalls: 1,
    currentStrikerId: BATTER_3,
    currentNonStrikerId: BATTER_2,
    innings1: {
      totalRuns: 80,
      status: "COMPLETED",
      oversLimit: 10,
      maxOversPerBowler: 2,
    },
    events: [
      ev(1, { runsOffBat: 1, completedRuns: 1 }),
      ev(2, {
        eventType: "RETIRED_HURT",
        strikerId: BATTER_3,
        nonStrikerId: BATTER_2,
        bowlerId: null,
        isLegalDelivery: false,
        dismissedPlayerId: BATTER_1,
      }),
    ],
  });

  const res = await getInningsScoringState(INNINGS_2_ID, UNIV_ID);
  assert.deepEqual(res.retiredHurtPlayerIds, [BATTER_1]);
  assert.deepEqual(res.dismissedPlayerIds, []);
  assert.equal(res.innings.effectiveOversLimit, 10);
  assert.equal(res.innings.effectiveMaxOversPerBowler, 2);
  assert.equal(res.innings.targetRuns, 81);
});
