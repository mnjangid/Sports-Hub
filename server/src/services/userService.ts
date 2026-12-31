import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../db/prisma.js";

type GetUniversityStudentsInput = {
  universityId: string;
  search?: string;
  skip: number;
  take: number;
};

export async function getUniversityStudents(
  input: GetUniversityStudentsInput,
) {
  const where: Prisma.UserWhereInput = {
    universityId: input.universityId,
    status: "ACTIVE",

    // Only users having the STUDENT role.
    userRoles: {
      some: {
        role: {
          is: {
            name: "STUDENT",
          },
        },
      },
    },

    // Apply search only when a search term is provided.
    ...(input.search
      ? {
          OR: [
            {
              fullName: {
                contains: input.search,
                mode: "insensitive",
              },
            },
            {
              email: {
                contains: input.search,
                mode: "insensitive",
              },
            },
            {
              rollNumber: {
                contains: input.search,
                mode: "insensitive",
              },
            },
          ],
        }
      : {}),
  };

  const [students, total] = await prisma.$transaction([
    prisma.user.findMany({
      where,
      select: {
        id: true,
        fullName: true,
        email: true,
        rollNumber: true,
        department: true,
        academicYear: true,
        profilePhotoUrl: true,
        gender: true,
        age: true,
        phoneNumber: true,
      },
      orderBy: {
        fullName: "asc",
      },
      skip: input.skip,
      take: input.take,
    }),

    prisma.user.count({
      where,
    }),
  ]);

  return {
    students,
    total,
  };
}