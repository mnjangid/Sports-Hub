
import { prisma } from "../db/prisma.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { AppError } from "../utils/appError.js";

const tournamentSportsInclude = {
  tournamentSports: {
    include: {
      sport: {
        select: {
          id: true,
          name: true,
          status: true,
        },
      },
    },
    orderBy: {
      createdAt: "asc" as const,
    },
  },
};

export async function getAllTournaments(universityId: string) {
  return prisma.tournament.findMany({
    where: {
      universityId,
    },
    include: tournamentSportsInclude,
    orderBy: {
      createdAt: "desc",
    },
  });
}

export async function getTournamentById(id: string, universityId: string) {
  return prisma.tournament.findFirst({
    where: {
      id,
      universityId,
    },
    include: {
      ...tournamentSportsInclude,
      teams: true,
    },
  });
}

export async function createTournament(data: {
  name: string;
  description?: string;
  universityId: string;
  sportIds: string[];
  createdBy: string;
  format?: Prisma.TournamentCreateInput["format"];
  startDate?: Date;
  endDate?: Date;
}) {
  const uniqueSportIds = Array.from(new Set(data.sportIds));

  if (uniqueSportIds.length === 0) {
    throw new AppError(400, "At least one sportId is required.");
  }

  return prisma.$transaction(async (tx) => {
    const sports = await tx.sport.findMany({
      where: {
        id: { in: uniqueSportIds },
      },
      select: {
        id: true,
        universityId: true,
        status: true,
      },
    });

    if (sports.length !== uniqueSportIds.length) {
      throw new AppError(404, "One or more sports were not found.");
    }

    for (const sport of sports) {
      if (sport.universityId !== data.universityId) {
        throw new AppError(
          403,
          "All tournament sports must belong to your university.",
        );
      }

      if (sport.status !== "ACTIVE") {
        throw new AppError(
          400,
          "Cannot create a tournament with an inactive sport.",
        );
      }
    }

    const tournament = await tx.tournament.create({
      data: {
        name: data.name,
        ...(data.description !== undefined && {
          description: data.description,
        }),
        university: {
          connect: { id: data.universityId },
        },
        creator: {
          connect: { id: data.createdBy },
        },
        ...(data.format !== undefined && {
          format: data.format,
        }),
        ...(data.startDate !== undefined && {
          startDate: data.startDate,
        }),
        ...(data.endDate !== undefined && {
          endDate: data.endDate,
        }),
      },
    });

    await tx.tournamentSport.createMany({
      data: uniqueSportIds.map((sportId) => ({
        tournamentId: tournament.id,
        sportId,
        universityId: data.universityId,
        status: "ACTIVE",
      })),
    });

    return tx.tournament.findUniqueOrThrow({
      where: { id: tournament.id },
      include: tournamentSportsInclude,
    });
  });
}