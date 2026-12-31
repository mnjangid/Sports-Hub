
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../db/prisma.js";
import { AppError } from "../utils/appError.js";

type CreateTeamInput = {
  tournamentSportId: string;
  tournamentId?: string;
  name: string;
  logoUrl?: string | null;
};

type UpdateTeamInput = {
  name?: string;
  logoUrl?: string | null;
};

function handlePrismaError(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      throw new AppError(
        409,
        "A team with this name already exists in this tournament sport.",
      );
    }

    if (error.code === "P2025") {
      throw new AppError(404, "Team not found.");
    }

    if (error.code === "P2003" || error.code === "P2014") {
      throw new AppError(
        409,
        "Team has players or matches. Remove its dependencies first.",
      );
    }
  }

  throw error;
}

export async function createTeam(input: CreateTeamInput) {
  const name = input.name.trim();

  if (!name) {
    throw new AppError(400, "Team name cannot be empty.");
  }

  const tournamentSport = await prisma.tournamentSport.findUnique({
    where: { id: input.tournamentSportId },
    select: {
      id: true,
      tournamentId: true,
      status: true,
    },
  });

  if (!tournamentSport) {
    throw new AppError(404, "Tournament sport not found.");
  }

  if (
    input.tournamentId !== undefined &&
    tournamentSport.tournamentId !== input.tournamentId
  ) {
    throw new AppError(
      400,
      "Tournament sport does not belong to the specified tournament.",
    );
  }

  if (tournamentSport.status !== "ACTIVE") {
    throw new AppError(
      400,
      "Cannot create a team for an inactive tournament sport.",
    );
  }

  try {
    return await prisma.team.create({
      data: {
        tournamentId: tournamentSport.tournamentId,
        tournamentSportId: tournamentSport.id,
        name,
        logoUrl: input.logoUrl ?? null,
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
      },
    });
  } catch (error) {
    handlePrismaError(error);
  }
}

export async function listTeams(
  universityId: string,
  tournamentId?: string,
  tournamentSportId?: string,
) {
  return prisma.team.findMany({
    where: {
      ...(tournamentId ? { tournamentId } : {}),
      ...(tournamentSportId ? { tournamentSportId } : {}),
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
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function getTeam(id: string, universityId: string) {
  const team = await prisma.team.findFirst({
    where: {
      id,
      tournament: {
        universityId,
      },
    },
    include: {
      tournament: {
        select: {
          id: true,
          name: true,
        },
      },
      tournamentSport: {
        select: {
          id: true,
          sport: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      },
      _count: {
        select: {
          memberships: true,
        },
      },
    },
  });

  if (!team) {
    throw new AppError(404, "Team not found.");
  }

  return team;
}

export async function updateTeam(
  id: string,
  input: UpdateTeamInput,
) {
  const data: Prisma.TeamUpdateInput = {};

  if (input.name !== undefined) {
    const name = input.name.trim();

    if (!name) {
      throw new AppError(400, "Team name cannot be empty.");
    }

    data.name = name;
  }

  if (input.logoUrl !== undefined) {
    data.logoUrl = input.logoUrl;
  }

  if (Object.keys(data).length === 0) {
    throw new AppError(400, "Provide at least one field to update.");
  }

  try {
    return await prisma.team.update({
      where: { id },
      data,
    });
  } catch (error) {
    handlePrismaError(error);
  }
}

export async function deleteTeam(id: string) {
  try {
    return await prisma.$transaction(async (tx) => {
      const team = await tx.team.findUnique({
        where: { id },
        select: {
          id: true,
          _count: {
            select: {
              matchesAsTeamA: true,
              matchesAsTeamB: true,
              matchesWon: true,
              battingInnings: true,
              bowlingInnings: true,
            },
          },
        },
      });

      if (!team) {
        throw new AppError(404, "Team not found.");
      }

      const counts = team._count;

      const hasMatchHistory =
        counts.matchesAsTeamA > 0 ||
        counts.matchesAsTeamB > 0 ||
        counts.matchesWon > 0 ||
        counts.battingInnings > 0 ||
        counts.bowlingInnings > 0;

      if (hasMatchHistory) {
        throw new AppError(
          409,
          "Team has match history. It cannot be deleted.",
        );
      }

      await tx.teamMembership.deleteMany({
        where: { teamId: id },
      });

      return await tx.team.delete({
        where: { id },
      });
    });
  } catch (error) {
    handlePrismaError(error);
  }
}
