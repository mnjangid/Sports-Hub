
import { Prisma, InningsStatus } from "../../generated/prisma/client.js";
import { prisma } from "../db/prisma.js";
import { AppError } from "../utils/appError.js";
import logger from "../utils/logger.js";
import {
  calculateCreditedRuns,
  computeCricketMatchResult,
  computeDefaultMaxOversPerBowler,
  resolveEffectiveInningsLimits,
  summarizeInningsOverHistory,
  validateBowlerEligibilityForInnings,
  validateMaxOversPerBowler,
  validatePlayersInMatchLineupIfConfigured,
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
        select: {
          scoreEvents: {
            where: { isUndone: false },
          },
        },
      },
    },
  });

  if (!innings) {
    throw new AppError(404, "Innings not found");
  }

  let targetRuns: number | null = innings.revisedTarget ?? null;
  if (innings.inningsNumber === 2 && targetRuns === null) {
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

export async function getInningsScoringState(id: string, universityId: string) {
  const innings = await prisma.innings.findFirst({
    where: {
      id,
      match: {
        tournament: {
          universityId,
        },
      },
    },
    select: {
      id: true,
      matchId: true,
      inningsNumber: true,
      battingTeamId: true,
      bowlingTeamId: true,
      status: true,
      totalRuns: true,
      wickets: true,
      totalBalls: true,
      currentStrikerId: true,
      currentNonStrikerId: true,
      currentBowlerId: true,
      oversLimit: true,
      maxOversPerBowler: true,
      revisedTarget: true,
      match: {
        select: {
          id: true,
          status: true,
          winnerTeamId: true,
          resultDescription: true,
          playersPerSide: true,
          totalOvers: true,
          maxOversPerBowler: true,
        },
      },
    },
  });

  if (!innings) {
    throw new AppError(404, "Innings not found");
  }

  let innings1Context: {
    totalRuns: number;
    status: InningsStatus;
    oversLimit: number | null;
    maxOversPerBowler: number | null;
  } | null = null;

  if (innings.inningsNumber === 2) {
    innings1Context = await prisma.innings.findUnique({
      where: {
        matchId_inningsNumber: {
          matchId: innings.matchId,
          inningsNumber: 1,
        },
      },
      select: {
        totalRuns: true,
        status: true,
        oversLimit: true,
        maxOversPerBowler: true,
      },
    });
  }

  const { effectiveOversLimit, effectiveMaxOversPerBowler } =
    resolveEffectiveInningsLimits({
      inningsNumber: innings.inningsNumber,
      oversLimit: innings.oversLimit,
      maxOversPerBowler: innings.maxOversPerBowler,
      innings1OversLimit: innings1Context?.oversLimit ?? null,
      innings1MaxOversPerBowler: innings1Context?.maxOversPerBowler ?? null,
      matchTotalOvers: innings.match.totalOvers,
      matchMaxOversPerBowler: innings.match.maxOversPerBowler,
      playersPerSide: innings.match.playersPerSide,
    });

  const targetRuns =
    innings.inningsNumber === 2
      ? (innings.revisedTarget ??
        (innings1Context &&
        (innings1Context.status === "COMPLETED" ||
          innings1Context.status === "DECLARED")
          ? innings1Context.totalRuns + 1
          : null))
      : null;

  const activeEvents = await prisma.scoreEvent.findMany({
    where: {
      inningsId: id,
      isUndone: false,
    },
    orderBy: { sequenceNumber: "asc" },
    select: {
      id: true,
      sequenceNumber: true,
      eventType: true,
      strikerId: true,
      nonStrikerId: true,
      bowlerId: true,
      runsOffBat: true,
      extras: true,
      completedRuns: true,
      extraType: true,
      isLegalDelivery: true,
      dismissedPlayerId: true,
      dismissalType: true,
      fielderId: true,
      assistFielderId: true,
      createdAt: true,
    },
  });

  const { oversBowledByBowler, bowlersInOver } = summarizeInningsOverHistory(
    activeEvents.filter((ev) => ev.eventType === "DELIVERY"),
  );

  const bowlerOverCounts: Record<string, number> = {};
  for (const [bId, oversSet] of oversBowledByBowler.entries()) {
    bowlerOverCounts[bId] = oversSet.size;
  }

  const currentOverIndex = Math.floor(innings.totalBalls / 6);
  const previousOverIndex = currentOverIndex - 1;
  const previousOverBowlerIds =
    previousOverIndex >= 0
      ? Array.from(bowlersInOver.get(previousOverIndex) ?? [])
      : [];

  const eventsByOver = new Map<number, typeof activeEvents>();
  let legalBallsBefore = 0;

  const dismissedSet = new Set<string>();
  const retiredHurtSet = new Set<string>();

  for (const ev of activeEvents) {
    const overIdx = Math.floor(legalBallsBefore / 6);
    const list = eventsByOver.get(overIdx);
    if (list) {
      list.push(ev);
    } else {
      eventsByOver.set(overIdx, [ev]);
    }

    if (ev.isLegalDelivery) {
      legalBallsBefore += 1;
    }

    if (ev.eventType === "RETIRED_HURT") {
      if (ev.dismissedPlayerId) {
        retiredHurtSet.add(ev.dismissedPlayerId);
      }
    } else {
      if (ev.strikerId) retiredHurtSet.delete(ev.strikerId);
      if (ev.nonStrikerId) retiredHurtSet.delete(ev.nonStrikerId);
      if (ev.dismissedPlayerId) {
        dismissedSet.add(ev.dismissedPlayerId);
        retiredHurtSet.delete(ev.dismissedPlayerId);
      }
    }
  }

  if (innings.currentStrikerId) retiredHurtSet.delete(innings.currentStrikerId);
  if (innings.currentNonStrikerId) retiredHurtSet.delete(innings.currentNonStrikerId);

  const currentOverList = eventsByOver.get(currentOverIndex) ?? [];
  const hasBallInCurrentOver = currentOverList.some(
    (ev) => ev.eventType === "DELIVERY",
  );
  const currentOverEvents =
    !hasBallInCurrentOver && previousOverIndex >= 0
      ? (eventsByOver.get(previousOverIndex) ?? [])
      : currentOverList;

  const lastActiveEventId =
    activeEvents[activeEvents.length - 1]?.id ?? null;

  return {
    innings: {
      id: innings.id,
      matchId: innings.matchId,
      inningsNumber: innings.inningsNumber,
      battingTeamId: innings.battingTeamId,
      bowlingTeamId: innings.bowlingTeamId,
      status: innings.status,
      totalRuns: innings.totalRuns,
      wickets: innings.wickets,
      totalBalls: innings.totalBalls,
      currentStrikerId: innings.currentStrikerId,
      currentNonStrikerId: innings.currentNonStrikerId,
      currentBowlerId: innings.currentBowlerId,
      oversLimit: innings.oversLimit,
      maxOversPerBowler: innings.maxOversPerBowler,
      revisedTarget: innings.revisedTarget,
      effectiveOversLimit,
      effectiveMaxOversPerBowler,
      targetRuns,
    },
    match: innings.match,
    lastActiveEventId,
    currentOverEvents,
    dismissedPlayerIds: Array.from(dismissedSet),
    retiredHurtPlayerIds: Array.from(retiredHurtSet),
    bowlerOverCounts,
    previousOverBowlerIds,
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
                maxOversPerBowler: true,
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
          oversLimit: number | null;
          maxOversPerBowler: number | null;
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
              oversLimit: true,
              maxOversPerBowler: true,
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

          const { effectiveOversLimit } = resolveEffectiveInningsLimits({
            inningsNumber: innings.inningsNumber,
            oversLimit: innings.oversLimit ?? null,
            maxOversPerBowler: innings.maxOversPerBowler ?? null,
            innings1OversLimit: innings1ForResult?.oversLimit ?? null,
            innings1MaxOversPerBowler:
              innings1ForResult?.maxOversPerBowler ?? null,
            matchTotalOvers: innings.match.totalOvers,
            matchMaxOversPerBowler: innings.match.maxOversPerBowler,
            playersPerSide: innings.match.playersPerSide,
          });

          if (
            effectiveOversLimit === null ||
            !Number.isInteger(effectiveOversLimit) ||
            effectiveOversLimit <= 0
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

            const [teamAXICount, teamBXICount] = await Promise.all([
              tx.matchLineupPlayer.count({
                where: {
                  matchId: innings.matchId,
                  teamId: innings.match.teamAId,
                },
              }),
              tx.matchLineupPlayer.count({
                where: {
                  matchId: innings.matchId,
                  teamId: innings.match.teamBId,
                },
              }),
            ]);

            if (
              teamAXICount !== innings.match.playersPerSide ||
              teamBXICount !== innings.match.playersPerSide
            ) {
              throw new AppError(
                409,
                "Both teams must have a complete playing XI selected before starting innings 1",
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

        const targetRuns =
          innings.inningsNumber === 2
            ? (innings.revisedTarget ??
              (innings1ForResult ? innings1ForResult.totalRuns + 1 : null))
            : null;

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
            targetRuns,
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

        await validatePlayersInMatchLineupIfConfigured(tx, {
          matchId: innings.matchId,
          teamId: innings.battingTeamId,
          playerIds: [strikerId, nonStrikerId],
          roleLabel: "Both batters",
        });

        const previousDismissal = await tx.scoreEvent.findFirst({
          where: {
            inningsId: id,
            dismissedPlayerId: { in: [strikerId, nonStrikerId] },
            isUndone: false,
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

        await validatePlayersInMatchLineupIfConfigured(tx, {
          matchId: innings.matchId,
          teamId: innings.battingTeamId,
          playerIds: [replacementBatterId],
          roleLabel: "Replacement batter",
        });

        const previousDismissal = await tx.scoreEvent.findFirst({
          where: {
            inningsId: id,
            dismissedPlayerId: replacementBatterId,
            isUndone: false,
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
            previousStrikerId: innings.currentStrikerId,
            previousNonStrikerId: innings.currentNonStrikerId,
            previousBowlerId: innings.currentBowlerId,
            completedInnings: false,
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
                totalOvers: true,
                playersPerSide: true,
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

        await validatePlayersInMatchLineupIfConfigured(tx, {
          matchId: innings.matchId,
          teamId: innings.bowlingTeamId,
          playerIds: [bowlerId],
          roleLabel: "Bowler",
        });

        let innings1Limits: {
          oversLimit: number | null;
          maxOversPerBowler: number | null;
        } | null = null;
        if (innings.inningsNumber === 2) {
          innings1Limits = await tx.innings.findUnique({
            where: {
              matchId_inningsNumber: {
                matchId: innings.matchId,
                inningsNumber: 1,
              },
            },
            select: {
              oversLimit: true,
              maxOversPerBowler: true,
            },
          });
        }

        const { effectiveMaxOversPerBowler } = resolveEffectiveInningsLimits({
          inningsNumber: innings.inningsNumber,
          oversLimit: innings.oversLimit ?? null,
          maxOversPerBowler: innings.maxOversPerBowler ?? null,
          innings1OversLimit: innings1Limits?.oversLimit ?? null,
          innings1MaxOversPerBowler: innings1Limits?.maxOversPerBowler ?? null,
          matchTotalOvers: innings.match.totalOvers,
          matchMaxOversPerBowler: innings.match.maxOversPerBowler,
          playersPerSide: innings.match.playersPerSide,
        });

        await validateBowlerEligibilityForInnings(tx, {
          inningsId: id,
          bowlerId,
          totalBalls: innings.totalBalls,
          maxOversPerBowler: effectiveMaxOversPerBowler,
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

export interface UpdateInningsLimitsInput {
  oversLimit?: number;
  maxOversPerBowler?: number;
  revisedTarget?: number;
  expectedOversLimit: number | null;
  expectedMaxOversPerBowler: number | null;
  expectedRevisedTarget: number | null;
}

export async function updateInningsLimits(
  id: string,
  updatedBy: string,
  input: UpdateInningsLimitsInput,
) {
  const {
    oversLimit,
    maxOversPerBowler,
    revisedTarget,
    expectedOversLimit,
    expectedMaxOversPerBowler,
    expectedRevisedTarget,
  } = input;

  if (
    oversLimit === undefined &&
    maxOversPerBowler === undefined &&
    revisedTarget === undefined
  ) {
    throw new AppError(
      400,
      "At least one of oversLimit, maxOversPerBowler, or revisedTarget must be provided.",
    );
  }

  const result = await withSerializationRetry(() =>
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
                totalOvers: true,
                playersPerSide: true,
                maxOversPerBowler: true,
              },
            },
          },
        });

        if (!innings) {
          throw new AppError(404, "Innings not found.");
        }

        if (innings.match.status !== "LIVE") {
          throw new AppError(409, "Match is not live.");
        }

        if (
          innings.status !== "NOT_STARTED" &&
          innings.status !== "IN_PROGRESS"
        ) {
          throw new AppError(
            409,
            "Innings limits can only be updated on NOT_STARTED or IN_PROGRESS innings.",
          );
        }

        if (
          innings.oversLimit !== expectedOversLimit ||
          innings.maxOversPerBowler !== expectedMaxOversPerBowler ||
          innings.revisedTarget !== expectedRevisedTarget
        ) {
          throw new AppError(
            409,
            "Innings limits or revised target have changed. Please refresh and try again.",
          );
        }

        let innings1Context: {
          totalRuns: number;
          oversLimit: number | null;
          maxOversPerBowler: number | null;
          battingTeamId: string;
          battingTeam: { name: string };
        } | null = null;

        if (innings.inningsNumber === 2) {
          innings1Context = await tx.innings.findUnique({
            where: {
              matchId_inningsNumber: {
                matchId: innings.matchId,
                inningsNumber: 1,
              },
            },
            select: {
              totalRuns: true,
              oversLimit: true,
              maxOversPerBowler: true,
              battingTeamId: true,
              battingTeam: { select: { name: true } },
            },
          });
        }

        const { effectiveOversLimit: currentOversLimit } =
          resolveEffectiveInningsLimits({
            inningsNumber: innings.inningsNumber,
            oversLimit: innings.oversLimit,
            maxOversPerBowler: innings.maxOversPerBowler,
            innings1OversLimit: innings1Context?.oversLimit ?? null,
            innings1MaxOversPerBowler:
              innings1Context?.maxOversPerBowler ?? null,
            matchTotalOvers: innings.match.totalOvers,
            matchMaxOversPerBowler: innings.match.maxOversPerBowler,
            playersPerSide: innings.match.playersPerSide,
          });

        if (currentOversLimit === null || currentOversLimit <= 0) {
          throw new AppError(
            409,
            "Match totalOvers must be set before adjusting innings limits.",
          );
        }

        let nextOversLimit = innings.oversLimit;
        let nextEffectiveOversLimit = currentOversLimit;

        if (oversLimit !== undefined) {
          if (!Number.isInteger(oversLimit) || oversLimit < 1) {
            throw new AppError(400, "oversLimit must be a positive integer.");
          }
          if (oversLimit > currentOversLimit) {
            throw new AppError(
              400,
              "oversLimit can only be reduced below the current overs limit.",
            );
          }
          if (oversLimit * 6 < innings.totalBalls) {
            throw new AppError(
              400,
              "oversLimit cannot be reduced below overs already started.",
            );
          }
          nextOversLimit = oversLimit;
          nextEffectiveOversLimit = oversLimit;
        }

        let nextMaxOversPerBowler = innings.maxOversPerBowler;
        if (maxOversPerBowler !== undefined) {
          validateMaxOversPerBowler(
            maxOversPerBowler,
            nextEffectiveOversLimit,
            innings.match.playersPerSide,
          );
          nextMaxOversPerBowler = maxOversPerBowler;
        } else if (oversLimit !== undefined) {
          nextMaxOversPerBowler = computeDefaultMaxOversPerBowler(
            nextEffectiveOversLimit,
            innings.match.playersPerSide,
          );
        }

        let nextRevisedTarget = innings.revisedTarget;
        if (revisedTarget !== undefined) {
          if (innings.inningsNumber !== 2) {
            throw new AppError(
              400,
              "revisedTarget can only be set on innings 2.",
            );
          }
          if (!Number.isInteger(revisedTarget) || revisedTarget <= innings.totalRuns) {
            throw new AppError(
              400,
              "revisedTarget must exceed the current innings score.",
            );
          }
          nextRevisedTarget = revisedTarget;
        }

        const shouldCompleteInnings =
          innings.status === "IN_PROGRESS" &&
          innings.totalBalls >= nextEffectiveOversLimit * 6;

        const updatedInnings = await tx.innings.update({
          where: { id },
          data: {
            oversLimit: nextOversLimit,
            maxOversPerBowler: nextMaxOversPerBowler,
            revisedTarget: nextRevisedTarget,
            ...(shouldCompleteInnings
              ? {
                  status: "COMPLETED",
                  currentStrikerId: null,
                  currentNonStrikerId: null,
                  currentBowlerId: null,
                }
              : {}),
          },
        });

        if (
          shouldCompleteInnings &&
          innings.inningsNumber === 2 &&
          innings1Context
        ) {
          const effectiveTargetRuns =
            nextRevisedTarget ?? innings1Context.totalRuns + 1;

          const matchResult = computeCricketMatchResult({
            innings1TotalRuns: innings1Context.totalRuns,
            innings1BattingTeamName: innings1Context.battingTeam.name,
            innings1BattingTeamId: innings1Context.battingTeamId,
            innings2TotalRuns: updatedInnings.totalRuns,
            innings2Wickets: updatedInnings.wickets,
            innings2BattingTeamName: innings.battingTeam.name,
            innings2BattingTeamId: innings.battingTeamId,
            playersPerSide: innings.match.playersPerSide,
            targetRuns: effectiveTargetRuns,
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
          innings.inningsNumber === 2
            ? (nextRevisedTarget ??
              (innings1Context ? innings1Context.totalRuns + 1 : null))
            : null;

        return {
          updatedInnings: {
            ...updatedInnings,
            ...(targetRuns !== null ? { targetRuns } : {}),
          },
          matchId: innings.matchId,
          oldLimits: {
            oversLimit: innings.oversLimit,
            maxOversPerBowler: innings.maxOversPerBowler,
            revisedTarget: innings.revisedTarget,
          },
          newLimits: {
            oversLimit: nextOversLimit,
            maxOversPerBowler: nextMaxOversPerBowler,
            revisedTarget: nextRevisedTarget,
          },
        };
      },
      {
        isolationLevel: "Serializable",
      },
    ),
  );

  logger.info("Innings limits updated", {
    inningsId: id,
    matchId: result.matchId,
    updatedBy,
    oldLimits: result.oldLimits,
    newLimits: result.newLimits,
  });

  return result.updatedInnings;
}

export interface UndoLastScoreEventInput {
  expectedLastEventId: string;
  reason?: string;
}

export async function undoLastScoreEvent(
  inningsId: string,
  undoneBy: string,
  input: UndoLastScoreEventInput,
) {
  const { expectedLastEventId, reason } = input;
  const trimmedReason =
    typeof reason === "string" ? reason.trim() : "";

  if (trimmedReason.length > 500) {
    throw new AppError(400, "Undo reason cannot exceed 500 characters.");
  }

  const normalizedReason = trimmedReason || "Undo last score event";

  const result = await withSerializationRetry(() =>
    prisma.$transaction(
      async (tx) => {
        const innings = await tx.innings.findUnique({
          where: { id: inningsId },
          include: {
            match: {
              select: {
                id: true,
                status: true,
              },
            },
          },
        });

        if (!innings) {
          throw new AppError(404, "Innings not found.");
        }

        if (
          innings.match.status === "CANCELLED" ||
          innings.match.status === "ABANDONED"
        ) {
          throw new AppError(
            409,
            "Cannot undo events on a cancelled or abandoned match.",
          );
        }

        if (innings.status === "NOT_STARTED") {
          throw new AppError(409, "Innings has not started.");
        }

        if (innings.status === "DECLARED") {
          throw new AppError(409, "Cannot undo events on a declared innings.");
        }

        if (innings.inningsNumber === 1) {
          const innings2 = await tx.innings.findUnique({
            where: {
              matchId_inningsNumber: {
                matchId: innings.matchId,
                inningsNumber: 2,
              },
            },
            select: {
              status: true,
              revisedTarget: true,
            },
          });

          if (
            innings2 &&
            (innings2.status !== "NOT_STARTED" ||
              innings2.revisedTarget !== null)
          ) {
            throw new AppError(
              409,
              "Cannot undo innings 1 after innings 2 has started or has a revised target.",
            );
          }
        }

        const lastActiveEvent = await tx.scoreEvent.findFirst({
          where: {
            inningsId,
            isUndone: false,
          },
          orderBy: { sequenceNumber: "desc" },
        });

        if (!lastActiveEvent) {
          throw new AppError(409, "No active score event to undo.");
        }

        if (lastActiveEvent.id !== expectedLastEventId) {
          throw new AppError(
            409,
            "Last score event has changed. Please refresh and try again.",
          );
        }

        if (
          innings.status === "COMPLETED" &&
          !lastActiveEvent.completedInnings
        ) {
          throw new AppError(
            409,
            "Cannot undo because this innings was completed separately from the last event.",
          );
        }

        const hasPreSnapshots =
          lastActiveEvent.previousStrikerId !== null ||
          lastActiveEvent.previousNonStrikerId !== null ||
          lastActiveEvent.previousBowlerId !== null ||
          lastActiveEvent.completedInnings;

        let restoredStrikerId: string | null;
        let restoredNonStrikerId: string | null;
        let restoredBowlerId: string | null;

        if (hasPreSnapshots) {
          restoredStrikerId = lastActiveEvent.previousStrikerId;
          restoredNonStrikerId = lastActiveEvent.previousNonStrikerId;
          restoredBowlerId = lastActiveEvent.previousBowlerId;
        } else if (lastActiveEvent.eventType === "DELIVERY") {
          restoredStrikerId = lastActiveEvent.strikerId;
          restoredNonStrikerId = lastActiveEvent.nonStrikerId;
          restoredBowlerId = lastActiveEvent.bowlerId;
        } else if (
          lastActiveEvent.eventType === "PENALTY_RUNS" &&
          innings.currentStrikerId === null &&
          innings.currentNonStrikerId === null &&
          innings.currentBowlerId === null
        ) {
          restoredStrikerId = null;
          restoredNonStrikerId = null;
          restoredBowlerId = null;
        } else {
          throw new AppError(
            409,
            "Cannot undo this legacy event because it lacks previous batting and bowling state snapshots.",
          );
        }

        const undoneEvent = await tx.scoreEvent.update({
          where: { id: lastActiveEvent.id },
          data: {
            isUndone: true,
            undoneAt: new Date(),
            undoneBy,
          },
        });

        const revision = await tx.scoreEventRevision.create({
          data: {
            scoreEventId: lastActiveEvent.id,
            editedBy: undoneBy,
            previousValues: {
              isUndone: false,
              runsOffBat: lastActiveEvent.runsOffBat,
              extras: lastActiveEvent.extras,
            },
            newValues: {
              isUndone: true,
            },
            reason: normalizedReason,
          },
        });

        const activeEvents = await tx.scoreEvent.findMany({
          where: {
            inningsId,
            isUndone: false,
          },
          select: {
            eventType: true,
            runsOffBat: true,
            extras: true,
            isLegalDelivery: true,
            dismissedPlayerId: true,
          },
        });

        let totalRuns = 0;
        let wickets = 0;
        let totalBalls = 0;

        for (const ev of activeEvents) {
          totalRuns += calculateCreditedRuns({
            eventType: ev.eventType,
            runsOffBat: ev.runsOffBat,
            extras: ev.extras,
          });
          if (ev.dismissedPlayerId && ev.eventType !== "RETIRED_HURT") {
            wickets += 1;
          }
          if (ev.isLegalDelivery) {
            totalBalls += 1;
          }
        }

        const updatedInnings = await tx.innings.update({
          where: { id: inningsId },
          data: {
            totalRuns,
            wickets,
            totalBalls,
            status: "IN_PROGRESS",
            currentStrikerId: restoredStrikerId,
            currentNonStrikerId: restoredNonStrikerId,
            currentBowlerId: restoredBowlerId,
          },
        });

        let reopenedMatch = false;
        if (innings.inningsNumber === 2 && lastActiveEvent.completedInnings) {
          await tx.match.update({
            where: { id: innings.matchId },
            data: {
              status: "LIVE",
              winnerTeamId: null,
              resultDescription: null,
            },
          });
          reopenedMatch = true;
        }

        return {
          updatedInnings,
          undoneEvent,
          revision,
          matchId: innings.matchId,
          reopenedMatch,
        };
      },
      {
        isolationLevel: "Serializable",
      },
    ),
  );

  logger.info("Last score event undone", {
    inningsId,
    matchId: result.matchId,
    undoneBy,
    scoreEventId: result.undoneEvent.id,
    sequenceNumber: result.undoneEvent.sequenceNumber,
    reopenedMatch: result.reopenedMatch,
    reason: normalizedReason,
  });

  return {
    innings: result.updatedInnings,
    undoneEvent: result.undoneEvent,
    revision: result.revision,
  };
}
