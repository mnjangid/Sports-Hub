import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../src/db/prisma.js";
import { setMatchPlayingXI } from "../src/services/matchService.js";
import { validatePlayersInMatchLineupIfConfigured } from "../src/services/scoreEventService.js";
import { AppError } from "../src/utils/appError.js";

const MATCH_ID = "22222222-2222-4222-8222-222222222222";
const TEAM_A_ID = "33333333-3333-4333-8333-333333333333";
const TEAM_B_ID = "44444444-4444-4444-8444-444444444444";
const TOURNAMENT_SPORT_ID = "55555555-5555-4555-8555-555555555555";
const USER_ID = "dddd1111-1111-4111-8111-111111111111";

const P1 = "aaaa1111-1111-4111-8111-111111111111";
const P2 = "aaaa2222-2222-4222-8222-222222222222";
const P3 = "aaaa3333-3333-4333-8333-333333333333";
const P4 = "aaaa4444-4444-4444-8444-444444444444";

type Restorer = () => void;
const restorers: Restorer[] = [];

afterEach(() => {
  while (restorers.length > 0) {
    restorers.pop()?.();
  }
});

function setupPlayingXITx(opts: {
  playersPerSide?: number;
  memberships?: string[];
  existingLineup?: string[];
  startedInnings?: boolean;
  activeInPair?: boolean;
  participatedEvent?: boolean;
} = {}) {
  let lineup = [...(opts.existingLineup ?? [])];
  const memberships = new Set(opts.memberships ?? [P1, P2, P3, P4]);

  const originalTx = prisma.$transaction;
  restorers.push(() => {
    prisma.$transaction = originalTx;
  });

  prisma.$transaction = (async (fn: (tx: unknown) => Promise<unknown>) => {
    const tx = {
      match: {
        findUnique: async () => ({
          id: MATCH_ID,
          status: "LIVE",
          tournamentSportId: TOURNAMENT_SPORT_ID,
          teamAId: TEAM_A_ID,
          teamBId: TEAM_B_ID,
          playersPerSide: opts.playersPerSide ?? 3,
        }),
      },
      teamMembership: {
        findMany: async ({ where }: { where: { userId: { in: string[] } } }) =>
          where.userId.in
            .filter((uid) => memberships.has(uid))
            .map((userId) => ({ userId })),
      },
      matchLineupPlayer: {
        findMany: async ({ select }: { select?: { user?: unknown } }) => {
          if (select && "user" in select) {
            return lineup.map((id) => ({
              user: { id, fullName: `Player ${id.slice(0, 4)}`, rollNumber: null },
            }));
          }
          return lineup.map((userId) => ({ userId }));
        },
        deleteMany: async () => {
          lineup = [];
          return { count: 0 };
        },
        createMany: async ({ data }: { data: Array<{ userId: string }> }) => {
          lineup = data.map((d) => d.userId);
          return { count: lineup.length };
        },
      },
      innings: {
        findFirst: async ({ where }: { where: { OR?: unknown } }) => {
          if (where.OR) {
            return opts.activeInPair ? { id: "inn-1" } : null;
          }
          return opts.startedInnings ? { id: "inn-1" } : null;
        },
      },
      scoreEvent: {
        findFirst: async () => (opts.participatedEvent ? { id: "evt-1" } : null),
      },
    };

    return fn(tx);
  }) as unknown as typeof prisma.$transaction;

  return { getLineup: () => lineup };
}

test("1. Sets playing XI with exact playersPerSide, distinct active members, and rejects duplicates/wrong count/non-members", async () => {
  const { getLineup } = setupPlayingXITx({ playersPerSide: 3 });

  const res = await setMatchPlayingXI(MATCH_ID, USER_ID, {
    teamId: TEAM_A_ID,
    playerIds: [P1, P2, P3],
  });
  assert.equal(res.players.length, 3);
  assert.deepEqual(getLineup(), [P1, P2, P3]);

  // Duplicate players -> 400
  await assert.rejects(
    () => setMatchPlayingXI(MATCH_ID, USER_ID, { teamId: TEAM_A_ID, playerIds: [P1, P1, P2] }),
    (err: unknown) => err instanceof AppError && err.statusCode === 400,
  );

  // Wrong count -> 400
  await assert.rejects(
    () => setMatchPlayingXI(MATCH_ID, USER_ID, { teamId: TEAM_A_ID, playerIds: [P1, P2] }),
    (err: unknown) => err instanceof AppError && err.statusCode === 400,
  );

  // Non-member -> 400
  setupPlayingXITx({ playersPerSide: 3, memberships: [P1, P2] });
  await assert.rejects(
    () => setMatchPlayingXI(MATCH_ID, USER_ID, { teamId: TEAM_A_ID, playerIds: [P1, P2, P3] }),
    (err: unknown) => err instanceof AppError && err.statusCode === 400,
  );
});

test("4. Blocks removing a player recorded as a fielder after play starts (409)", async () => {
  setupPlayingXITx({
    playersPerSide: 3,
    existingLineup: [P1, P2, P3],
    startedInnings: true,
    activeInPair: false,
    participatedEvent: true,
  });

  await assert.rejects(
    () =>
      setMatchPlayingXI(MATCH_ID, USER_ID, {
        teamId: TEAM_A_ID,
        playerIds: [P1, P2, P4],
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 409,
  );
});

test("2. After start, allows swapping unused player, but blocks removing player who batted/bowled or is in current pair (409)", async () => {
  // Unused player P3 swapped for P4 -> succeeds
  const { getLineup } = setupPlayingXITx({
    playersPerSide: 3,
    existingLineup: [P1, P2, P3],
    startedInnings: true,
    activeInPair: false,
    participatedEvent: false,
  });

  await setMatchPlayingXI(MATCH_ID, USER_ID, {
    teamId: TEAM_A_ID,
    playerIds: [P1, P2, P4],
  });
  assert.deepEqual(getLineup(), [P1, P2, P4]);

  // Player in current pair -> 409
  setupPlayingXITx({
    playersPerSide: 3,
    existingLineup: [P1, P2, P3],
    startedInnings: true,
    activeInPair: true,
  });
  await assert.rejects(
    () => setMatchPlayingXI(MATCH_ID, USER_ID, { teamId: TEAM_A_ID, playerIds: [P1, P2, P4] }),
    (err: unknown) => err instanceof AppError && err.statusCode === 409,
  );

  // Player who already batted/bowled -> 409
  setupPlayingXITx({
    playersPerSide: 3,
    existingLineup: [P1, P2, P3],
    startedInnings: true,
    participatedEvent: true,
  });
  await assert.rejects(
    () => setMatchPlayingXI(MATCH_ID, USER_ID, { teamId: TEAM_A_ID, playerIds: [P1, P2, P4] }),
    (err: unknown) => err instanceof AppError && err.statusCode === 409,
  );
});

test("3. validatePlayersInMatchLineupIfConfigured enforces XI when set and allows legacy matches without XI", async () => {
  // Legacy match without XI (count = 0) -> allowed
  await validatePlayersInMatchLineupIfConfigured(
    {
      matchLineupPlayer: {
        count: async () => 0,
      },
    } as never,
    { matchId: MATCH_ID, teamId: TEAM_A_ID, playerIds: [P1, P2], roleLabel: "Batters" },
  );

  // Match with XI -> rejects player not in XI with 400
  let call = 0;
  await assert.rejects(
    () =>
      validatePlayersInMatchLineupIfConfigured(
        {
          matchLineupPlayer: {
            count: async () => {
              call += 1;
              return call === 1 ? 3 : 1; // 3 in XI, only 1 of [P1, P4] matched
            },
          },
        } as never,
        { matchId: MATCH_ID, teamId: TEAM_A_ID, playerIds: [P1, P4], roleLabel: "Batters" },
      ),
    (err: unknown) => err instanceof AppError && err.statusCode === 400,
  );
});

test("4. Blocks removing a player recorded as a fielder after play starts (409)", async () => {
  setupPlayingXITx({
    playersPerSide: 3,
    existingLineup: [P1, P2, P3],
    startedInnings: true,
    activeInPair: false,
    participatedEvent: true,
  });

  await assert.rejects(
    () =>
      setMatchPlayingXI(MATCH_ID, USER_ID, {
        teamId: TEAM_A_ID,
        playerIds: [P1, P2, P4],
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 409,
  );
});
