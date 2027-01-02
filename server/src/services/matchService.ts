
import { Prisma, MatchStatus } from "../../generated/prisma/client.js";
import { prisma } from "../db/prisma.js";
import { AppError } from "../utils/appError.js";
import logger from "../utils/logger.js";
import {
  computeCricketMatchResult,
  computeDefaultMaxOversPerBowler,
  validateMaxOversPerBowler,
  withSerializationRetry,
} from "./scoreEventService.js";

type CreateMatchInput = {
  tournamentSportId: string;
  tournamentId?: string;
  teamAId: string;
  teamBId: string;
  venue?: string;
  scheduledAt?: Date;
  totalOvers?: number;
  playersPerSide?: number;
  maxOversPerBowler?: number;
};

type ListMatchesInput = {
  universityId: string;
  tournamentId?: string;
  tournamentSportId?: string;
  teamId?: string;
  status?: MatchStatus;
};

type UpdateMatchInput = {
  venue?: string | null;
  scheduledAt?: Date | null;
  status?: MatchStatus;
  winnerTeamId?: string | null;
  resultDescription?: string | null;
  tossWinnerTeamId?: string | null; 
  tossDecision?: string | null; 
  totalOvers?: number | null;
  playersPerSide?: number;
  maxOversPerBowler?: number;
};

export async function createMatch(input: CreateMatchInput) {
  const {
    tournamentSportId,
    tournamentId,
    teamAId,
    teamBId,
    venue,
    scheduledAt,
    totalOvers,
    playersPerSide,
    maxOversPerBowler,
  } = input;

  if (
    totalOvers !== undefined &&
    (!Number.isInteger(totalOvers) || totalOvers <= 0)
  ) {
    throw new AppError(400, "totalOvers must be a positive integer");
  }

  if (
    playersPerSide !== undefined &&
    (!Number.isInteger(playersPerSide) || playersPerSide < 2 || playersPerSide > 11)
  ) {
    throw new AppError(400, "playersPerSide must be an integer between 2 and 11");
  }

  const effectivePlayersPerSide = playersPerSide ?? 11;

  if (maxOversPerBowler !== undefined && totalOvers === undefined) {
    throw new AppError(
      400,
      "totalOvers is required when maxOversPerBowler is specified",
    );
  }

  if (totalOvers !== undefined && maxOversPerBowler !== undefined) {
    validateMaxOversPerBowler(
      maxOversPerBowler,
      totalOvers,
      effectivePlayersPerSide,
    );
  }

  const tournamentSport = await prisma.tournamentSport.findUnique({
    where: { id: tournamentSportId },
    select: { id: true, tournamentId: true, status: true },
  });

  if (!tournamentSport) {
    throw new AppError(404, "Tournament sport not found");
  }

  if (tournamentId !== undefined && tournamentSport.tournamentId !== tournamentId) {
    throw new AppError(400, "Tournament sport does not belong to this tournament");
  }

  if (tournamentSport.status !== "ACTIVE") {
    throw new AppError(400, "Cannot create a match for an inactive tournament sport");
  }

  if (teamAId === teamBId) {
    throw new AppError(400, "A team cannot play against itself");
  }

  const [teamA, teamB] = await Promise.all([
    prisma.team.findUnique({
      where: { id: teamAId },
      select: { id: true, tournamentSportId: true },
    }),
    prisma.team.findUnique({
      where: { id: teamBId },
      select: { id: true, tournamentSportId: true },
    }),
  ]);

  if (!teamA) {
    throw new AppError(404, "Team A not found");
  }

  if (!teamB) {
    throw new AppError(404, "Team B not found");
  }

  if (
    teamA.tournamentSportId !== tournamentSport.id ||
    teamB.tournamentSportId !== tournamentSport.id
  ) {
    throw new AppError(400, "Both teams must belong to this tournament sport");
  }

  const data: Prisma.MatchUncheckedCreateInput = {
    tournamentId: tournamentSport.tournamentId,
    tournamentSportId: tournamentSport.id,
    teamAId,
    teamBId,
  };

  if (venue !== undefined) data.venue = venue;
  if (scheduledAt !== undefined) data.scheduledAt = scheduledAt;
  if (totalOvers !== undefined) {
    data.totalOvers = totalOvers;
    data.maxOversPerBowler =
      maxOversPerBowler ??
      computeDefaultMaxOversPerBowler(totalOvers, effectivePlayersPerSide);
  }
  if (playersPerSide !== undefined) data.playersPerSide = playersPerSide;

  return prisma.match.create({
    data,
    include: {
      tournament: {
        select: { id: true, name: true },
      },
      tournamentSport: {
        select: {
          id: true,
          sport: { select: { id: true, name: true } },
        },
      },
    },
  });
}

export async function listMatches(input: ListMatchesInput) {
  const where: Prisma.MatchWhereInput = {
    tournament: {
      universityId: input.universityId,
    },
  };

  if (input.tournamentId) {
    where.tournamentId = input.tournamentId;
  }

  if (input.tournamentSportId) {
    where.tournamentSportId = input.tournamentSportId;
  }

  if (input.status) {
    where.status = input.status;
  }

  if (input.teamId) {
    where.OR = [
      { teamAId: input.teamId },
      { teamBId: input.teamId },
    ];
  }

  return prisma.match.findMany({
    where,
    include: {
      tournament: {
        select: { id: true, name: true },
      },
      tournamentSport: {
        select: {
          id: true,
          sport: { select: { id: true, name: true } },
        },
      },
    },
    orderBy: { scheduledAt: "asc" },
  });
}

export async function getMatch(id: string, universityId: string) {
  const match = await prisma.match.findFirst({
    where: {
      id,
      tournament: {
        universityId,
      },
    },
    include: {
      tournament: {
        select: { id: true, name: true },
      },
      tournamentSport: {
        select: {
          id: true,
          sport: { select: { id: true, name: true } },
        },
      },
      teamA: {
        select: { id: true, name: true },
      },
      teamB: {
        select: { id: true, name: true },
      },
      winnerTeam: {
        select: { id: true, name: true },
      },
      innings: {
        orderBy: { inningsNumber: "asc" },
      },
    },
  });

  if (!match) {
    throw new AppError(404, "Match not found");
  }

  const innings1 = match.innings.find((inn) => inn.inningsNumber === 1);
  const innings2 = match.innings.find((inn) => inn.inningsNumber === 2);
  const targetRuns =
    innings2?.revisedTarget ??
    (innings1 &&
    (innings1.status === "COMPLETED" || innings1.status === "DECLARED")
      ? innings1.totalRuns + 1
      : null);

  return {
    ...match,
    targetRuns,
  };
}

export async function updateMatch(
  id: string,
  input: UpdateMatchInput,
) {
  const match = await prisma.match.findUnique({
    where: { id },
  });

  if (!match) {
    throw new AppError(404, "Match not found");
  }

  if (
    input.winnerTeamId !== undefined &&
    input.winnerTeamId !== null &&
    input.winnerTeamId !== match.teamAId &&
    input.winnerTeamId !== match.teamBId
  ) {
    throw new AppError(
      400,
      "winnerTeamId must be one of the two teams in this match",
    );
  }

  const isAbandonOrCancel =
    input.status === "ABANDONED" || input.status === "CANCELLED";

  if (
    !isAbandonOrCancel &&
    (input.status !== undefined ||
      input.winnerTeamId !== undefined ||
      input.resultDescription !== undefined)
  ) {
    const [innings1, innings2] = await Promise.all([
      prisma.innings.findUnique({
        where: {
          matchId_inningsNumber: {
            matchId: id,
            inningsNumber: 1,
          },
        },
        select: {
          totalRuns: true,
          battingTeamId: true,
          battingTeam: { select: { name: true } },
        },
      }),
      prisma.innings.findUnique({
        where: {
          matchId_inningsNumber: {
            matchId: id,
            inningsNumber: 2,
          },
        },
        select: {
          status: true,
          totalRuns: true,
          wickets: true,
          revisedTarget: true,
          battingTeamId: true,
          battingTeam: { select: { name: true } },
        },
      }),
    ]);

    if (
      innings1 &&
      innings2 &&
      (innings2.status === "COMPLETED" || innings2.status === "DECLARED")
    ) {
      const computed = computeCricketMatchResult({
        innings1TotalRuns: innings1.totalRuns,
        innings1BattingTeamName: innings1.battingTeam.name,
        innings1BattingTeamId: innings1.battingTeamId,
        innings2TotalRuns: innings2.totalRuns,
        innings2Wickets: innings2.wickets,
        innings2BattingTeamName: innings2.battingTeam.name,
        innings2BattingTeamId: innings2.battingTeamId,
        playersPerSide: match.playersPerSide,
        targetRuns: innings2.revisedTarget ?? innings1.totalRuns + 1,
      });

      if (
        (input.status !== undefined && input.status !== "COMPLETED") ||
        (input.winnerTeamId !== undefined &&
          input.winnerTeamId !== computed.winnerTeamId) ||
        (input.resultDescription !== undefined &&
          input.resultDescription !== computed.resultDescription)
      ) {
        throw new AppError(
          409,
          "Cannot modify match result to contradict the computed innings result",
        );
      }
    }
  }

  if (input.totalOvers !== undefined) {
    if (
      input.totalOvers === null ||
      !Number.isInteger(input.totalOvers) ||
      input.totalOvers <= 0
    ) {
      throw new AppError(400, "totalOvers must be a positive integer");
    }
  }

  if (input.playersPerSide !== undefined) {
    if (
      !Number.isInteger(input.playersPerSide) ||
      input.playersPerSide < 2 ||
      input.playersPerSide > 11
    ) {
      throw new AppError(
        400,
        "playersPerSide must be an integer between 2 and 11",
      );
    }
  }

  if (input.tossWinnerTeamId !== undefined) {
    if (
      input.tossWinnerTeamId === null ||
      (input.tossWinnerTeamId !== match.teamAId &&
        input.tossWinnerTeamId !== match.teamBId)
    ) {
      throw new AppError(
        400,
        "tossWinnerTeamId must be one of the two teams in this match",
      );
    }
  }

  if (input.tossDecision !== undefined) {
    if (input.tossDecision !== "BAT" && input.tossDecision !== "BOWL") {
      throw new AppError(400, "tossDecision must be BAT or BOWL");
    }
  }

  const nextTossWinner =
    input.tossWinnerTeamId !== undefined
      ? input.tossWinnerTeamId
      : match.tossWinnerTeamId;
  const nextTossDecision =
    input.tossDecision !== undefined
      ? input.tossDecision
      : match.tossDecision;

  if (
    (nextTossWinner !== null && nextTossDecision === null) ||
    (nextTossWinner === null && nextTossDecision !== null)
  ) {
    throw new AppError(
      400,
      "tossWinnerTeamId and tossDecision must be provided together",
    );
  }

  if (
    input.tossWinnerTeamId !== undefined ||
    input.tossDecision !== undefined ||
    input.totalOvers !== undefined ||
    input.playersPerSide !== undefined ||
    input.maxOversPerBowler !== undefined
  ) {
    const startedInnings = await prisma.innings.findFirst({
      where: {
        matchId: id,
        status: { not: "NOT_STARTED" },
      },
      select: { id: true },
    });

    if (startedInnings) {
      throw new AppError(
        409,
        "Cannot change toss, totalOvers, playersPerSide, or maxOversPerBowler after an innings has started",
      );
    }
  }

  const nextTotalOvers =
    input.totalOvers !== undefined ? input.totalOvers : match.totalOvers;
  const nextPlayersPerSide =
    input.playersPerSide !== undefined ? input.playersPerSide : match.playersPerSide;

  let nextMaxOversPerBowler: number | undefined;
  if (input.maxOversPerBowler !== undefined) {
    if (nextTotalOvers === null) {
      throw new AppError(
        400,
        "totalOvers is required when maxOversPerBowler is specified",
      );
    }
    validateMaxOversPerBowler(
      input.maxOversPerBowler,
      nextTotalOvers,
      nextPlayersPerSide,
    );
    nextMaxOversPerBowler = input.maxOversPerBowler;
  } else if (
    (input.totalOvers !== undefined || input.playersPerSide !== undefined) &&
    nextTotalOvers !== null
  ) {
    nextMaxOversPerBowler = computeDefaultMaxOversPerBowler(
      nextTotalOvers,
      nextPlayersPerSide,
    );
  }

  const data: Prisma.MatchUncheckedUpdateInput = {};

  if (input.venue !== undefined) data.venue = input.venue;
  if (input.scheduledAt !== undefined) {
    data.scheduledAt = input.scheduledAt;
  }
  if (input.status !== undefined) data.status = input.status;
  if (input.winnerTeamId !== undefined) {
    data.winnerTeamId = input.winnerTeamId;
  }
  if (input.resultDescription !== undefined) {
    data.resultDescription = input.resultDescription;
  }
  if (input.tossWinnerTeamId !== undefined) {
    data.tossWinnerTeamId = input.tossWinnerTeamId;
  }
  if (input.tossDecision !== undefined) {
    data.tossDecision = input.tossDecision;
  }
  if (input.totalOvers !== undefined) data.totalOvers = input.totalOvers;
  if (input.playersPerSide !== undefined) {
    data.playersPerSide = input.playersPerSide;
  }
  if (nextMaxOversPerBowler !== undefined) {
    data.maxOversPerBowler = nextMaxOversPerBowler;
  }

  return prisma.match.update({
    where: { id },
    data,
  });
}

export async function deleteMatch(id: string) {
  const match = await prisma.match.findUnique({
    where: { id },
  });

  if (!match) {
    throw new AppError(404, "Match not found");
  }

  return prisma.match.delete({
    where: { id },
  });
}

export async function getMatchPlayingXI(matchId: string, universityId: string) {
  const match = await prisma.match.findFirst({
    where: {
      id: matchId,
      tournament: { universityId },
    },
    select: {
      id: true,
      teamAId: true,
      teamBId: true,
      playersPerSide: true,
      lineupPlayers: {
        orderBy: { createdAt: "asc" },
        select: {
          teamId: true,
          userId: true,
          user: {
            select: {
              id: true,
              fullName: true,
              rollNumber: true,
            },
          },
        },
      },
    },
  });

  if (!match) {
    throw new AppError(404, "Match not found");
  }

  return {
    matchId: match.id,
    playersPerSide: match.playersPerSide,
    teamA: {
      teamId: match.teamAId,
      players: match.lineupPlayers
        .filter((p) => p.teamId === match.teamAId)
        .map((p) => p.user),
    },
    teamB: {
      teamId: match.teamBId,
      players: match.lineupPlayers
        .filter((p) => p.teamId === match.teamBId)
        .map((p) => p.user),
    },
  };
}

export interface SetMatchPlayingXIInput {
  teamId: string;
  playerIds: string[];
}

export async function setMatchPlayingXI(
  matchId: string,
  updatedBy: string,
  input: SetMatchPlayingXIInput,
) {
  const { teamId, playerIds } = input;
  const uniquePlayerIds = Array.from(new Set(playerIds));

  if (uniquePlayerIds.length !== playerIds.length) {
    throw new AppError(400, "Playing XI players must be distinct.");
  }

  const result = await withSerializationRetry(() =>
    prisma.$transaction(
      async (tx) => {
        const match = await tx.match.findUnique({
          where: { id: matchId },
          select: {
            id: true,
            status: true,
            tournamentSportId: true,
            teamAId: true,
            teamBId: true,
            playersPerSide: true,
          },
        });

        if (!match) {
          throw new AppError(404, "Match not found.");
        }

        if (
          match.status === "COMPLETED" ||
          match.status === "CANCELLED" ||
          match.status === "ABANDONED"
        ) {
          throw new AppError(
            409,
            "Cannot update playing XI for a finished or cancelled match.",
          );
        }

        if (teamId !== match.teamAId && teamId !== match.teamBId) {
          throw new AppError(
            400,
            "teamId must be one of the two teams in this match.",
          );
        }

        if (uniquePlayerIds.length !== match.playersPerSide) {
          throw new AppError(
            400,
            `Playing XI must contain exactly ${match.playersPerSide} players.`,
          );
        }

        const memberships = await tx.teamMembership.findMany({
          where: {
            userId: { in: uniquePlayerIds },
            teamId,
            tournamentSportId: match.tournamentSportId,
            status: "ACTIVE",
          },
          select: { userId: true },
        });

        if (memberships.length !== uniquePlayerIds.length) {
          throw new AppError(
            400,
            "All selected players must be active members of the team in this tournament sport.",
          );
        }

        const existingLineup = await tx.matchLineupPlayer.findMany({
          where: { matchId, teamId },
          select: { userId: true },
        });
        const previousPlayerIds = existingLineup.map((p) => p.userId);

        const startedInnings = await tx.innings.findFirst({
          where: {
            matchId,
            status: { not: "NOT_STARTED" },
          },
          select: { id: true },
        });

        if (startedInnings && previousPlayerIds.length > 0) {
          const removedIds = previousPlayerIds.filter(
            (uid) => !uniquePlayerIds.includes(uid),
          );

          if (removedIds.length > 0) {
            const activeInPair = await tx.innings.findFirst({
              where: {
                matchId,
                OR: [
                  { currentStrikerId: { in: removedIds } },
                  { currentNonStrikerId: { in: removedIds } },
                  { currentBowlerId: { in: removedIds } },
                ],
              },
              select: { id: true },
            });

            if (activeInPair) {
              throw new AppError(
                409,
                "Cannot remove a player who is part of the current batting pair or current bowler.",
              );
            }

            const participatedEvent = await tx.scoreEvent.findFirst({
              where: {
                innings: { matchId },
                isUndone: false,
                OR: [
                  { strikerId: { in: removedIds } },
                  { nonStrikerId: { in: removedIds } },
                  { bowlerId: { in: removedIds } },
                  { dismissedPlayerId: { in: removedIds } },
                  { fielderId: { in: removedIds } },
                  { assistFielderId: { in: removedIds } },
                ],
              },
              select: { id: true },
            });

            if (participatedEvent) {
              throw new AppError(
                409,
                "Cannot remove a player who has already participated in this match.",
              );
            }
          }
        }

        await tx.matchLineupPlayer.deleteMany({
          where: { matchId, teamId },
        });

        await tx.matchLineupPlayer.createMany({
          data: uniquePlayerIds.map((userId) => ({
            matchId,
            teamId,
            tournamentSportId: match.tournamentSportId,
            userId,
          })),
        });

        const players = await tx.matchLineupPlayer.findMany({
          where: { matchId, teamId },
          orderBy: { createdAt: "asc" },
          select: {
            user: {
              select: {
                id: true,
                fullName: true,
                rollNumber: true,
              },
            },
          },
        });

        return {
          matchId,
          teamId,
          players: players.map((p) => p.user),
          previousPlayerIds,
        };
      },
      {
        isolationLevel: "Serializable",
      },
    ),
  );

  logger.info("Match playing XI updated", {
    matchId,
    teamId,
    updatedBy,
    previousPlayerIds: result.previousPlayerIds,
    playerIds: uniquePlayerIds,
  });

  return {
    matchId: result.matchId,
    teamId: result.teamId,
    players: result.players,
  };
}
