
import { Prisma, MatchStatus } from "../../generated/prisma/client.js";
import { prisma } from "../db/prisma.js";
import { AppError } from "../utils/appError.js";

type CreateMatchInput = {
  tournamentSportId: string;
  tournamentId?: string;
  teamAId: string;
  teamBId: string;
  venue?: string;
  scheduledAt?: Date;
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
};

export async function createMatch(input: CreateMatchInput) {
  const { tournamentSportId, tournamentId, teamAId, teamBId, venue, scheduledAt } = input;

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

  return match;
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
