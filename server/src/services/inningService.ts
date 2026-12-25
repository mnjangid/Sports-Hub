
import { Prisma, InningsStatus } from "../../generated/prisma/client.js";
import { prisma } from "../db/prisma.js";
import { AppError } from "../utils/appError.js";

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
        select: { id: true, status: true },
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

  return prisma.innings.update({
    where: { id },
    data: { status: input.status },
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
