
import { Prisma, InningsStatus } from "../../generated/prisma/client.js";
import { prisma } from "../db/prisma.js";
import { AppError } from "../utils/appError.js";
import logger from "../utils/logger.js";
import {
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

  return innings;
}

export async function updateInnings(
  id: string,
  input: UpdateInningsInput,
) {
  const innings = await prisma.innings.findUnique({
    where: { id },
    include: {
      match: {
        select: {
          id: true,
          status: true,
          teamAId: true,
          teamBId: true,
          totalOvers: true,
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
    }

    const activeOtherInnings = await prisma.innings.findFirst({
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

  return prisma.innings.update({
    where: { id },
    data: {
      status: input.status,
      ...clearPointers,
    },
  });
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
