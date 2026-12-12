import { Prisma, RecordStatus } from "../../generated/prisma/client.js";
import { prisma } from "../db/prisma.js";
import { AppError } from "../utils/appError.js";

type SportActor = {
  universityId: string | null;
  isSuperAdmin: boolean;
};

type CreateSportInput = {
  universityId?: string;
  name: string;
  description?: string | null;
};

type UpdateSportInput = {
  name?: string;
  description?: string | null;
  status?: RecordStatus;
};

function handleSportPrismaError(error: unknown): never {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  ) {
    throw new AppError(
      409,
      "A sport with this name already exists in this university.",
    );
  }
  throw error;
}

export async function createSport(input: CreateSportInput, actor: SportActor) {
  const name = input.name.trim();
  if (!name) {
    throw new AppError(400, "Sport name cannot be empty.");
  }

  let targetUniversityId: string;

  if (actor.isSuperAdmin) {
    if (!input.universityId) {
      throw new AppError(400, "universityId is required.");
    }
    targetUniversityId = input.universityId;
  } else {
    if (!actor.universityId) {
      throw new AppError(
        403,
        "A university-scoped account is required to create a sport.",
      );
    }
    if (
      input.universityId !== undefined &&
      input.universityId !== actor.universityId
    ) {
      throw new AppError(
        403,
        "You cannot create a sport for another university.",
      );
    }
    targetUniversityId = actor.universityId;
  }

  const university = await prisma.university.findUnique({
    where: { id: targetUniversityId },
    select: { id: true, status: true },
  });

  if (!university) {
    throw new AppError(404, "University not found.");
  }

  if (university.status !== "ACTIVE") {
    throw new AppError(400, "Cannot add a sport to an inactive university.");
  }

  try {
    return await prisma.sport.create({
      data: {
        universityId: targetUniversityId,
        name,
        ...(input.description !== undefined && {
          description: input.description,
        }),
      },
    });
  } catch (error) {
    handleSportPrismaError(error);
  }
}

export async function listSports(filters: {
  universityId: string;
  status?: RecordStatus;
}) {
  const where: Prisma.SportWhereInput = {
    universityId: filters.universityId,
  };
  if (filters.status) where.status = filters.status;

  return prisma.sport.findMany({
    where,
    orderBy: { createdAt: "desc" },
  });
}

export async function getSport(id: string, universityId: string) {
  const sport = await prisma.sport.findFirst({
    where: { id, universityId },
    include: { university: { select: { id: true, name: true } } },
  });

  if (!sport) {
    throw new AppError(404, "Sport not found.");
  }

  return sport;
}

export async function updateSport(
  id: string,
  input: UpdateSportInput,
  actor: SportActor,
) {
  const existing = await prisma.sport.findUnique({
    where: { id },
    select: { id: true, universityId: true },
  });

  if (!existing) {
    throw new AppError(404, "Sport not found.");
  }

  if (
    !actor.isSuperAdmin &&
    (!actor.universityId || existing.universityId !== actor.universityId)
  ) {
    throw new AppError(403, "This sport belongs to another university.");
  }

  const data: Prisma.SportUpdateInput = {};

  if (input.name !== undefined) {
    const trimmed = input.name.trim();
    if (!trimmed) {
      throw new AppError(400, "Sport name cannot be empty.");
    }
    data.name = trimmed;
  }

  if (input.description !== undefined) {
    data.description = input.description;
  }

  if (input.status !== undefined) {
    data.status = input.status;
  }

  if (Object.keys(data).length === 0) {
    throw new AppError(400, "Provide at least one field to update.");
  }

  try {
    return await prisma.sport.update({ where: { id }, data });
  } catch (error) {
    handleSportPrismaError(error);
  }
}

export async function deactivateSport(id: string, actor: SportActor) {
  const existing = await prisma.sport.findUnique({
    where: { id },
    select: { id: true, universityId: true },
  });

  if (!existing) {
    throw new AppError(404, "Sport not found.");
  }

  if (
    !actor.isSuperAdmin &&
    (!actor.universityId || existing.universityId !== actor.universityId)
  ) {
    throw new AppError(403, "This sport belongs to another university.");
  }

  return prisma.sport.update({
    where: { id },
    data: { status: "INACTIVE" },
  });
}
