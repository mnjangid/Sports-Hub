
import { prisma } from "../db/prisma.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { AppError } from "../utils/appError.js";

type UpdateTournamentInput = {
  name?: string;
  description?: string | null;
  format?: Prisma.TournamentUpdateInput["format"];
  startDate?: Date | null;
  endDate?: Date | null;
  sportIds?: string[];
};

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


export async function deleteTournament(
  id: string,
  universityId: string,
) {
  return prisma.$transaction(async (tx) => {
    // 1. Find the tournament within the admin's university.
    const tournament = await tx.tournament.findFirst({
      where: {
        id,
        universityId,
      },
      select: {
        id: true,
        name: true,
        status: true,
        _count: {
          select: {
            teams: true,
            matches: true,
            notices: true,
          },
        },
      },
    });

    if (!tournament) {
      throw new AppError(404, "Tournament not found.");
    }

    // 2. Never delete a live tournament.
    if (tournament.status === "IN_PROGRESS") {
      throw new AppError(
        409,
        "Cannot delete a tournament that is currently in progress.",
      );
    }

    // 3. Block deletion if dependent records exist.
    if (
      tournament._count.teams > 0 ||
      tournament._count.matches > 0 ||
      tournament._count.notices > 0
    ) {
      throw new AppError(
        409,
        "Cannot delete a tournament that has teams, matches, or notices associated with it.",
      );
    }

    // 4. Delete TournamentSport records first.
    await tx.tournamentSport.deleteMany({
      where: {
        tournamentId: tournament.id,
        universityId,
      },
    });

    // 5. Delete the tournament itself.
    await tx.tournament.delete({
      where: {
        id: tournament.id,
      },
    });

    return {
      id: tournament.id,
      name: tournament.name,
    };
  });
}


export async function updateTournament(
  id: string,
  universityId: string,
  input: UpdateTournamentInput,
) {
  return prisma.$transaction(async (tx) => {
    // 1. Find tournament within the Admin's university.
    const tournament = await tx.tournament.findFirst({
      where: {
        id,
        universityId,
      },
      select: {
        id: true,
        status: true,
        startDate: true,
        endDate: true,
      },
    });

    if (!tournament) {
      throw new AppError(404, "Tournament not found.");
    }

    // 2. Prevent editing a live tournament.
    if (tournament.status === "IN_PROGRESS") {
      throw new AppError(
        409,
        "Cannot edit a tournament that is currently in progress.",
      );
    }

    // 3. Prepare only the fields supplied by the Admin.
    const updateData: Prisma.TournamentUpdateInput = {};

    if (input.name !== undefined) {
      updateData.name = input.name;
    }

    if (input.description !== undefined) {
      updateData.description = input.description;
    }

    if (input.format !== undefined) {
      updateData.format = input.format;
    }

    if (input.startDate !== undefined) {
      updateData.startDate = input.startDate;
    }

    if (input.endDate !== undefined) {
      updateData.endDate = input.endDate;
    }

    // 4. Validate the resulting date range.
    const finalStartDate =
      input.startDate !== undefined
        ? input.startDate
        : tournament.startDate;

    const finalEndDate =
      input.endDate !== undefined
        ? input.endDate
        : tournament.endDate;

    if (
      finalStartDate &&
      finalEndDate &&
      finalEndDate < finalStartDate
    ) {
      throw new AppError(
        400,
        "End date cannot be earlier than start date.",
      );
    }

    // 5. Update sport associations only when sportIds is supplied.
    if (input.sportIds !== undefined) {
      const uniqueSportIds = [...new Set(input.sportIds)];

      if (
        uniqueSportIds.length !== input.sportIds.length ||
        uniqueSportIds.length === 0
      ) {
        throw new AppError(
          400,
          "At least one unique sport ID is required.",
        );
      }

      // Existing teams or matches make sport changes unsafe.
      const dependentRecords = await tx.tournament.findUnique({
        where: { id: tournament.id },
        select: {
          _count: {
            select: {
              teams: true,
              matches: true,
            },
          },
        },
      });

      if (
        dependentRecords &&
        (dependentRecords._count.teams > 0 ||
          dependentRecords._count.matches > 0)
      ) {
        throw new AppError(
          409,
          "Cannot change tournament sports after teams or matches have been created.",
        );
      }

      // Verify all sports belong to this university and are active.
      const validSports = await tx.sport.findMany({
        where: {
          id: { in: uniqueSportIds },
          universityId,
          status: "ACTIVE",
        },
        select: { id: true },
      });

      if (validSports.length !== uniqueSportIds.length) {
        throw new AppError(
          400,
          "One or more sports are invalid, inactive, or belong to another university.",
        );
      }

      // Replace existing tournament-sport associations.
      await tx.tournamentSport.deleteMany({
        where: {
          tournamentId: tournament.id,
          universityId,
        },
      });

      await tx.tournamentSport.createMany({
        data: uniqueSportIds.map((sportId) => ({
          tournamentId: tournament.id,
          sportId,
          universityId,
        })),
      });
    }

    // 6. Update tournament details.
    const updatedTournament = await tx.tournament.update({
      where: {
        id: tournament.id,
      },
      data: updateData,
      include: {
        tournamentSports: {
          include: {
            sport: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
    });

    return updatedTournament;
  });
}
