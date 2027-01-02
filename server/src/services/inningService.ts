
import { Prisma, InningsStatus } from "../../generated/prisma/client.js";
import { prisma } from "../db/prisma.js";
import { AppError } from "../utils/appError.js";
import logger from "../utils/logger.js";
import {
  computeCricketMatchResult,
  validateBowlerEligibilityForInnings,
  withSerializationRetry,
} from "./scoreEventService.js";

type CreateInningsInput = {
  matchId: string;
  inningsNumber: number;
  battingTeamId: string;
  bowlingTeamId: string;
};

type ListInningsInput = {
  universityId: string;
  matchId?: string;
  status?: InningsStatus;
};

type UpdateInningsInput = {
  status: InningsStatus;
};

export async function createInnings(input: CreateInningsInput) {
  const {
    matchId,
    inningsNumber,
    battingTeamId,
    bowlingTeamId,
  } = input;

  if (inningsNumber < 1 || inningsNumber > 2) {
    throw new AppError(400, "Cricket matches support at most 2 innings");
  }

  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: {
      tournamentSport: {
        select: {
          sport: {
            select: { name: true },
          },
        },
      },
    },
  });

  if (!match) {
    throw new AppError(404, "Match not found");
  }

  if (match.tournamentSport.sport.name.trim().toLowerCase() !== "cricket") {
    throw new AppError(
      400,
      "Innings can only be created for Cricket matches",
    );
  }

  const pairOk =
    (battingTeamId === match.teamAId &&
      bowlingTeamId === match.teamBId) ||
    (battingTeamId === match.teamBId &&
      bowlingTeamId === match.teamAId);

  if (!pairOk) {
    throw new AppError(
      400,
      "Batting and bowling teams must be the two teams playing this match",
    );
  }

  if (inningsNumber === 2) {
    const innings1 = await prisma.innings.findUnique({
      where: {
        matchId_inningsNumber: {
          matchId,
          inningsNumber: 1,
        },
      },
      select: {
        battingTeamId: true,
        bowlingTeamId: true,
      },
    });

    if (
      innings1 &&
      (battingTeamId !== innings1.bowlingTeamId ||
        bowlingTeamId !== innings1.battingTeamId)
    ) {
      throw new AppError(
        400,
        "Innings 2 batting and bowling teams must be swapped from innings 1",
      );
    }
  }

  return prisma.innings.create({
    data: {
      matchId,
      inningsNumber,
      battingTeamId,
      bowlingTeamId,
    },
  });
}

export async function listInnings(input: ListInningsInput) {
  const where: Prisma.InningsWhereInput = {
    match: {
      tournament: {
        universityId: input.universityId,
      },
    },
  };

  if (input.matchId) {
    where.matchId = input.matchId;
  }

  if (input.status) {
    where.status = input.status;
  }

  return prisma.innings.findMany({
    where,
    orderBy: {
      inningsNumber: "asc",
    },
  });
}

export async function getInnings(id: string, universityId: string) {
  const innings = await prisma.innings.findFirst({
    where: {
      id,
      match: {
        tournament: {
          universityId,
        },
      },
    },
    include: {
      match: {
        select: {
          id: true,
          status: true,
          venue: true,
          scheduledAt: true,
        },
      },
      battingTeam: {
        select: { id: true, name: true },
      },
      bowlingTeam: {
        select: { id: true, name: true },
      },
      _count: {
        select: { scoreEvents: true },
      },
    },
  });

  if (!innings) {
    throw new AppError(404, "Innings not found");
  }

  let targetRuns: number | null = null;
  if (innings.inningsNumber === 2) {
    const innings1 = await prisma.innings.findUnique({
      where: {
        matchId_inningsNumber: {
          matchId: innings.match.id,
          inningsNumber: 1,
        },
      },
      select: { totalRuns: true, status: true },
    });

    if (
      innings1 &&
      (innings1.status === "COMPLETED" || innings1.status === "DECLARED")
    ) {
      targetRuns = innings1.totalRuns + 1;
    }
  }

  return {
    ...innings,
    targetRuns,
  };
}

export async function updateInnings(
  id: string,
  input: UpdateInningsInput,
) {
  return withSerializationRetry(() =>
    prisma.$transaction(
      async (tx) => {
        const innings = await tx.innings.findUnique({
          where: { id },
          include: {
            battingTeam: { select: { name: true } },
            match: {
              select: {
                id: true,
                status: true,
                teamAId: true,
                teamBId: true,
                totalOvers: true,
                playersPerSide: true,
                tossWinnerTeamId: true,
                tossDecision: true,
              },
            },
          },
        });

        if (!innings) {
          throw new AppError(404, "Innings not found");
        }

        const allowedTransitions: Record<InningsStatus, InningsStatus[]> = {
          NOT_STARTED: ["IN_PROGRESS"],
          IN_PROGRESS: ["COMPLETED", "DECLARED"],
          COMPLETED: [],
          DECLARED: [],
        };

        if (!allowedTransitions[innings.status].includes(input.status)) {
          throw new AppError(
            409,
            `Cannot transition innings from ${innings.status} to ${input.status}`,
          );
        }

        let innings1ForResult: {
          totalRuns: number;
          status: InningsStatus;
          battingTeamId: string;
          bowlingTeamId: string;
          battingTeam: { name: string };
        } | null = null;

        if (innings.inningsNumber === 2) {
          innings1ForResult = await tx.innings.findUnique({
            where: {
              matchId_inningsNumber: {
                matchId: innings.matchId,
                inningsNumber: 1,
              },
            },
            select: {
              totalRuns: true,
              status: true,
              battingTeamId: true,
              bowlingTeamId: true,
              battingTeam: { select: { name: true } },
            },
          });
        }

        if (input.status === "IN_PROGRESS") {
          if (innings.match.status !== "LIVE") {
            throw new AppError(
              409,
              "Match must be LIVE before starting an innings",
            );
          }

          if (
            innings.match.totalOvers === null ||
            !Number.isInteger(innings.match.totalOvers) ||
            innings.match.totalOvers <= 0
          ) {
            throw new AppError(
              409,
              "Match totalOvers must be set before starting an innings",
            );
          }

          if (innings.inningsNumber === 1) {
            const { tossWinnerTeamId, tossDecision, teamAId, teamBId } = innings.match;

            if (!tossWinnerTeamId || (tossDecision !== "BAT" && tossDecision !== "BOWL")) {
              throw new AppError(
                409,
                "Match toss must be recorded before starting innings 1",
              );
            }

            const expectedBattingTeamId =
              tossDecision === "BAT"
                ? tossWinnerTeamId
                : tossWinnerTeamId === teamAId
                  ? teamBId
                  : teamAId;

            if (innings.battingTeamId !== expectedBattingTeamId) {
              throw new AppError(
                409,
                "Innings 1 batting team does not match the match toss decision",
              );
            }
          } else if (innings.inningsNumber === 2) {
            if (
              !innings1ForResult ||
              (innings1ForResult.status !== "COMPLETED" &&
                innings1ForResult.status !== "DECLARED")
            ) {
              throw new AppError(
                409,
                "Innings 1 must be COMPLETED or DECLARED before starting innings 2",
              );
            }

            if (
              innings.battingTeamId !== innings1ForResult.bowlingTeamId ||
              innings.bowlingTeamId !== innings1ForResult.battingTeamId
            ) {
              throw new AppError(
                409,
                "Innings 2 batting and bowling teams must be swapped from innings 1",
              );
            }
          }

          const activeOtherInnings = await tx.innings.findFirst({
            where: {
              matchId: innings.matchId,
              status: "IN_PROGRESS",
              id: { not: innings.id },
            },
            select: { id: true },
          });

          if (activeOtherInnings) {
            throw new AppError(
              409,
              "Another innings in this match is already in progress",
            );
          }
        }

        const clearPointers =
          input.status === "COMPLETED" || input.status === "DECLARED"
            ? {
                currentStrikerId: null,
                currentNonStrikerId: null,
                currentBowlerId: null,
              }
            : {};

        const updatedInnings = await tx.innings.update({
          where: { id },
          data: {
            status: input.status,
            ...clearPointers,
          },
        });

        if (
          (input.status === "COMPLETED" || input.status === "DECLARED") &&
          innings.inningsNumber === 2 &&
          innings1ForResult
        ) {
          const matchResult = computeCricketMatchResult({
            innings1TotalRuns: innings1ForResult.totalRuns,
            innings1BattingTeamName: innings1ForResult.battingTeam.name,
            innings1BattingTeamId: innings1ForResult.battingTeamId,
            innings2TotalRuns: updatedInnings.totalRuns,
            innings2Wickets: updatedInnings.wickets,
            innings2BattingTeamName: innings.battingTeam.name,
            innings2BattingTeamId: innings.battingTeamId,
            playersPerSide: innings.match.playersPerSide,
          });

          await tx.match.update({
            where: { id: innings.matchId },
            data: {
              status: "COMPLETED",
              winnerTeamId: matchResult.winnerTeamId,
              resultDescription: matchResult.resultDescription,
            },
          });
        }

        const targetRuns =
          innings.inningsNumber === 2 && innings1ForResult
            ? innings1ForResult.totalRuns + 1
            : null;

        return {
          ...updatedInnings,
          ...(targetRuns !== null ? { targetRuns } : {}),
        };
      },
      {
        isolationLevel: "Serializable",
      },
    ),
  );
}

export async function deleteInnings(id: string) {
  const innings = await prisma.innings.findUnique({
    where: { id },
  });

  if (!innings) {
    throw new AppError(404, "Innings not found");
  }

  return prisma.innings.delete({
    where: { id },
  });
}

export interface UpdateBattingPairInput {
  strikerId: string;
  nonStrikerId: string;
  expectedStrikerId: string | null;
  expectedNonStrikerId: string | null;
}

export async function updateBattingPair(
  id: string,
  updatedBy: string,
  input: UpdateBattingPairInput,
) {
  const {
    strikerId,
    nonStrikerId,
    expectedStrikerId,
    expectedNonStrikerId,
  } = input;

  if (strikerId === nonStrikerId) {
    throw new AppError(400, "Striker and non-striker must be different players.");
  }

  const result = await withSerializationRetry(() =>
    prisma.$transaction(
      async (tx) => {
        const innings = await tx.innings.findUnique({
          where: { id },
          include: {
            match: {
              select: {
                id: true,
                status: true,
                tournamentSportId: true,
              },
            },
          },
        });

        if (!innings) {
          throw new AppError(404, "Innings not found.");
        }

        if (innings.status !== "IN_PROGRESS") {
          throw new AppError(409, "Innings is not in progress.");
        }

        if (innings.match.status !== "LIVE") {
          throw new AppError(409, "Match is not live.");
        }

        if (
          innings.currentStrikerId !== expectedStrikerId ||
          innings.currentNonStrikerId !== expectedNonStrikerId
        ) {
          throw new AppError(
            409,
            "Current batting pair has changed. Please refresh and try again.",
          );
        }

        const memberships = await tx.teamMembership.findMany({
          where: {
            userId: { in: [strikerId, nonStrikerId] },
            teamId: innings.battingTeamId,
            tournamentSportId: innings.match.tournamentSportId,
            status: "ACTIVE",
          },
          select: { userId: true },
        });

        const activeIds = new Set(memberships.map((m) => m.userId));
        if (!activeIds.has(strikerId) || !activeIds.has(nonStrikerId)) {
          throw new AppError(
            400,
            "Both batters must be active members of the batting team.",
          );
        }

        const previousDismissal = await tx.scoreEvent.findFirst({
          where: {
            inningsId: id,
            dismissedPlayerId: { in: [strikerId, nonStrikerId] },
            eventType: { not: "RETIRED_HURT" },
          },
          select: { dismissedPlayerId: true },
        });

        if (previousDismissal) {
          throw new AppError(
            409,
            "Cannot select a player who has already been dismissed in this innings.",
          );
        }

        const updatedInnings = await tx.innings.update({
          where: { id },
          data: {
            currentStrikerId: strikerId,
            currentNonStrikerId: nonStrikerId,
          },
        });

        return {
          updatedInnings,
          matchId: innings.matchId,
          oldPair: {
            strikerId: innings.currentStrikerId,
            nonStrikerId: innings.currentNonStrikerId,
          },
        };
      },
      {
        isolationLevel: "Serializable",
      },
    ),
  );

  logger.info("Manual batting pair updated", {
    inningsId: id,
    matchId: result.matchId,
    updatedBy,
    oldPair: result.oldPair,
    newPair: {
      strikerId,
      nonStrikerId,
    },
  });

  return result.updatedInnings;
}

export interface RetireHurtInput {
  retiredBatterId: string;
  replacementBatterId: string;
  expectedStrikerId: string | null;
  expectedNonStrikerId: string | null;
}

export async function retireHurtBatter(
  id: string,
  updatedBy: string,
  input: RetireHurtInput,
) {
  const {
    retiredBatterId,
    replacementBatterId,
    expectedStrikerId,
    expectedNonStrikerId,
  } = input;

  if (retiredBatterId === replacementBatterId) {
    throw new AppError(
      400,
      "Retired batter and replacement batter must be different players.",
    );
  }

  const result = await withSerializationRetry(() =>
    prisma.$transaction(
      async (tx) => {
        const innings = await tx.innings.findUnique({
          where: { id },
          include: {
            match: {
              select: {
                id: true,
                status: true,
                tournamentSportId: true,
              },
            },
          },
        });

        if (!innings) {
          throw new AppError(404, "Innings not found.");
        }

        if (innings.status !== "IN_PROGRESS") {
          throw new AppError(409, "Innings is not in progress.");
        }

        if (innings.match.status !== "LIVE") {
          throw new AppError(409, "Match is not live.");
        }

        if (
          innings.currentStrikerId !== expectedStrikerId ||
          innings.currentNonStrikerId !== expectedNonStrikerId
        ) {
          throw new AppError(
            409,
            "Current batting pair has changed. Please refresh and try again.",
          );
        }

        if (!innings.currentStrikerId || !innings.currentNonStrikerId) {
          throw new AppError(
            409,
            "Current batting pair has not been set for this innings.",
          );
        }

        if (
          retiredBatterId !== innings.currentStrikerId &&
          retiredBatterId !== innings.currentNonStrikerId
        ) {
          throw new AppError(
            400,
            "Retired batter must be one of the current batters.",
          );
        }

        if (
          [innings.currentStrikerId, innings.currentNonStrikerId].includes(
            replacementBatterId,
          )
        ) {
          throw new AppError(
            400,
            "Replacement batter must be different from the current batters.",
          );
        }

        const membership = await tx.teamMembership.findFirst({
          where: {
            userId: replacementBatterId,
            teamId: innings.battingTeamId,
            tournamentSportId: innings.match.tournamentSportId,
            status: "ACTIVE",
          },
          select: { userId: true },
        });

        if (!membership) {
          throw new AppError(
            400,
            "Replacement batter must be an active member of the batting team.",
          );
        }

        const previousDismissal = await tx.scoreEvent.findFirst({
          where: {
            inningsId: id,
            dismissedPlayerId: replacementBatterId,
            eventType: { not: "RETIRED_HURT" },
          },
          select: { dismissedPlayerId: true },
        });

        if (previousDismissal) {
          throw new AppError(
            409,
            "Replacement batter has already been dismissed in this innings.",
          );
        }

        const nextStrikerId =
          retiredBatterId === innings.currentStrikerId
            ? replacementBatterId
            : innings.currentStrikerId;
        const nextNonStrikerId =
          retiredBatterId === innings.currentNonStrikerId
            ? replacementBatterId
            : innings.currentNonStrikerId;

        const lastEvent = await tx.scoreEvent.aggregate({
          where: { inningsId: id },
          _max: { sequenceNumber: true },
        });
        const sequenceNumber = (lastEvent._max.sequenceNumber ?? 0) + 1;

        const scoreEvent = await tx.scoreEvent.create({
          data: {
            inningsId: id,
            sequenceNumber,
            strikerId: nextStrikerId,
            nonStrikerId: nextNonStrikerId,
            bowlerId: null,
            runsOffBat: 0,
            extras: 0,
            completedRuns: 0,
            battersCrossed: false,
            extraType: null,
            eventType: "RETIRED_HURT",
            isLegalDelivery: false,
            dismissedPlayerId: retiredBatterId,
            dismissalType: null,
          },
        });

        const updatedInnings = await tx.innings.update({
          where: { id },
          data: {
            currentStrikerId: nextStrikerId,
            currentNonStrikerId: nextNonStrikerId,
          },
        });

        return {
          updatedInnings,
          scoreEvent,
          matchId: innings.matchId,
          oldPair: {
            strikerId: innings.currentStrikerId,
            nonStrikerId: innings.currentNonStrikerId,
          },
          newPair: {
            strikerId: nextStrikerId,
            nonStrikerId: nextNonStrikerId,
          },
        };
      },
      {
        isolationLevel: "Serializable",
      },
    ),
  );

  logger.info("Batter retired hurt", {
    inningsId: id,
    matchId: result.matchId,
    updatedBy,
    retiredBatterId,
    replacementBatterId,
    oldPair: result.oldPair,
    newPair: result.newPair,
  });

  return {
    innings: result.updatedInnings,
    scoreEvent: result.scoreEvent,
  };
}

export interface UpdateBowlerInput {
  bowlerId: string;
  expectedBowlerId: string | null;
}

export async function updateBowler(
  id: string,
  updatedBy: string,
  input: UpdateBowlerInput,
) {
  const { bowlerId, expectedBowlerId } = input;

  const result = await withSerializationRetry(() =>
    prisma.$transaction(
      async (tx) => {
        const innings = await tx.innings.findUnique({
          where: { id },
          include: {
            match: {
              select: {
                id: true,
                status: true,
                tournamentSportId: true,
                maxOversPerBowler: true,
              },
            },
          },
        });

        if (!innings) {
          throw new AppError(404, "Innings not found.");
        }

        if (innings.status !== "IN_PROGRESS") {
          throw new AppError(409, "Innings is not in progress.");
        }

        if (innings.match.status !== "LIVE") {
          throw new AppError(409, "Match is not live.");
        }

        if (innings.currentBowlerId !== expectedBowlerId) {
          throw new AppError(
            409,
            "Current bowler has changed. Please refresh and try again.",
          );
        }

        const membership = await tx.teamMembership.findFirst({
          where: {
            userId: bowlerId,
            teamId: innings.bowlingTeamId,
            tournamentSportId: innings.match.tournamentSportId,
            status: "ACTIVE",
          },
          select: { userId: true },
        });

        if (!membership) {
          throw new AppError(
            400,
            "Bowler must be an active member of the bowling team.",
          );
        }

        await validateBowlerEligibilityForInnings(tx, {
          inningsId: id,
          bowlerId,
          totalBalls: innings.totalBalls,
          maxOversPerBowler: innings.match.maxOversPerBowler,
        });

        const updatedInnings = await tx.innings.update({
          where: { id },
          data: { currentBowlerId: bowlerId },
        });

        return {
          updatedInnings,
          matchId: innings.matchId,
          oldBowlerId: innings.currentBowlerId,
        };
      },
      {
        isolationLevel: "Serializable",
      },
    ),
  );

  logger.info("Current bowler updated", {
    inningsId: id,
    matchId: result.matchId,
    updatedBy,
    oldBowlerId: result.oldBowlerId,
    newBowlerId: bowlerId,
  });

  return result.updatedInnings;
}
