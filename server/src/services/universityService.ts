import { Prisma, RecordStatus } from "../../generated/prisma/client.js";
import { prisma } from "../db/prisma.js";
import { AppError } from "../utils/appError.js";

type CreateUniversityInput = {
  name: string;
  logoUrl?: string | null;
  description?: string | null;
};

type UpdateUniversityInput = {
  name?: string;
  logoUrl?: string | null;
  description?: string | null;
  status?: RecordStatus;
};

type UniversityActor = {
  universityId: string | null;
  isSuperAdmin: boolean;
};

export async function createUniversity(input: CreateUniversityInput) {
  const name = input.name.trim();
  if (!name) {
    throw new AppError(400, "University name cannot be empty.");
  }

  return prisma.university.create({
    data: {
      name,
      ...(input.logoUrl !== undefined && { logoUrl: input.logoUrl }),
      ...(input.description !== undefined && { description: input.description }),
    },
  });
}

export async function listUniversities(status: RecordStatus = "ACTIVE") {
  return prisma.university.findMany({
    where: { status },
    orderBy: { createdAt: "desc" },
  });
}

export async function getUniversity(id: string, includeInactive = false) {
  const university = await prisma.university.findUnique({ where: { id } });
  if (!university || (!includeInactive && university.status !== "ACTIVE")) {
    throw new AppError(404, "University not found.");
  }
  return university;
}

export async function updateUniversity(
  id: string,
  input: UpdateUniversityInput,
  actor: UniversityActor,
) {
  if (!actor.isSuperAdmin) {
    if (!actor.universityId || id !== actor.universityId) {
      throw new AppError(
        403,
        "You are not authorized to update another university.",
      );
    }

    if (input.status !== undefined) {
      throw new AppError(
        403,
        "Only a platform super-admin can change university status.",
      );
    }
  }

  const existing = await prisma.university.findUnique({
    where: { id },
    select: { id: true },
  });

  if (!existing) {
    throw new AppError(404, "University not found.");
  }

  const data: Prisma.UniversityUpdateInput = {};

  if (input.name !== undefined) {
    const trimmed = input.name.trim();
    if (!trimmed) {
      throw new AppError(400, "University name cannot be empty.");
    }
    data.name = trimmed;
  }

  if (input.logoUrl !== undefined) {
    data.logoUrl = input.logoUrl;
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

  return prisma.university.update({ where: { id }, data });
}

export async function deactivateUniversity(id: string) {
  const existing = await prisma.university.findUnique({
    where: { id },
    select: { id: true },
  });

  if (!existing) {
    throw new AppError(404, "University not found.");
  }

  return prisma.university.update({
    where: { id },
    data: { status: "INACTIVE" },
  });
}

export async function assignUniversityAdmin(
  universityId: string,
  userId: string,
) {
  return prisma.$transaction(async (tx) => {
    const university = await tx.university.findUnique({
      where: { id: universityId },
      select: { id: true, status: true },
    });

    if (!university) {
      throw new AppError(404, "University not found.");
    }

    if (university.status !== "ACTIVE") {
      throw new AppError(400, "Cannot assign admin to an inactive university.");
    }

    const user = await tx.user.findFirst({
      where: {
        id: userId,
        universityId,
      },
      select: { id: true, status: true },
    });

    if (!user) {
      throw new AppError(404, "User not found in this university.");
    }

    if (user.status !== "ACTIVE") {
      throw new AppError(400, "Target user account is not active.");
    }

    const adminRole = await tx.role.findUnique({
      where: { name: "ADMIN" },
      select: { id: true },
    });

    if (!adminRole) {
      throw new AppError(500, "ADMIN role is not configured.");
    }

    return tx.userRole.upsert({
      where: {
        userId_roleId: {
          userId: user.id,
          roleId: adminRole.id,
        },
      },
      create: {
        userId: user.id,
        roleId: adminRole.id,
      },
      update: {},
    });
  });
}
