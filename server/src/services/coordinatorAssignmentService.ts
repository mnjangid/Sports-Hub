
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../db/prisma.js";

type AssignCoordinatorInput = {
  userId: string;
  sportId: string;
  assignedBy: string;
  universityId: string;
};

export async function assignCoordinatorToSport(
  input: AssignCoordinatorInput,
) {
  return prisma.$transaction(async (tx) => {
    // 1. Verify the target user belongs to this university and is active.
    const user = await tx.user.findFirst({
      where: {
        id: input.userId,
        universityId: input.universityId,
        status: "ACTIVE",
      },
      select: { id: true },
    });

    if (!user) {
      throw new Error("TARGET_USER_NOT_FOUND");
    }

    // 2. Verify the sport belongs to this university and is active.
    const sport = await tx.sport.findFirst({
      where: {
        id: input.sportId,
        universityId: input.universityId,
        status: "ACTIVE",
      },
      select: { id: true },
    });

    if (!sport) {
      throw new Error("SPORT_NOT_FOUND");
    }

    // 3. Check whether this coordinator already has an active assignment.
    const existingAssignment = await tx.coordinatorAssignment.findFirst({
      where: {
        userId: input.userId,
        sportId: input.sportId,
        status: "ACTIVE",
      },
      select: { id: true },
    });

    if (existingAssignment) {
      throw new Error("ACTIVE_ASSIGNMENT_ALREADY_EXISTS");
    }

    // 4. Ensure the user has the COORDINATOR role.
    const coordinatorRole = await tx.role.findUnique({
      where: { name: "COORDINATOR" },
      select: { id: true },
    });

    if (!coordinatorRole) {
      throw new Error("COORDINATOR_ROLE_NOT_CONFIGURED");
    }

    await tx.userRole.upsert({
      where: {
        userId_roleId: {
          userId: input.userId,
          roleId: coordinatorRole.id,
        },
      },
      create: {
        userId: input.userId,
        roleId: coordinatorRole.id,
      },
      update: {},
    });

    // 5. Create the assignment while retaining its audit information.
    try {
      return await tx.coordinatorAssignment.create({
        data: {
          userId: input.userId,
          sportId: input.sportId,
          assignedBy: input.assignedBy,
          status: "ACTIVE",
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new Error("ACTIVE_ASSIGNMENT_ALREADY_EXISTS");
      }
      throw error;
    }
  });
}


export async function getUniversityCoordinatorAssignments(
  universityId: string,
) {
  return prisma.coordinatorAssignment.findMany({
    where: {
      status: "ACTIVE",

      sport: {
        is: {
          universityId,
        },
      },

      coordinator: {
        is: {
          universityId,
        },
      },
    },

    include: {
      coordinator: {
        select: {
          id: true,
          fullName: true,
          email: true,
          status: true,
          rollNumber: true,
          department: true,
          academicYear: true,
          gender: true,
          age: true,
          phoneNumber: true,
          profilePhotoUrl: true,
        },
      },

      sport: {
        select: {
          id: true,
          name: true,
        },
      },
    },

    orderBy: {
      assignedAt: "desc",
    },
  });
}

export async function deactivateCoordinatorAssignment(
  assignmentId: string,
  universityId: string,
) {
  return prisma.$transaction(async (tx) => {
    // 1. Find an active assignment belonging to this university.
    const assignment = await tx.coordinatorAssignment.findFirst({
      where: {
        id: assignmentId,
        status: "ACTIVE",
        sport: {
          is: {
            universityId,
          },
        },
        coordinator: {
          is: {
            universityId,
          },
        },
      },
      select: {
        id: true,
        userId: true,
      },
    });

    if (!assignment) {
      throw new Error("ASSIGNMENT_NOT_FOUND");
    }

    // 2. Deactivate the assignment instead of deleting it.
    const updatedAssignment =
      await tx.coordinatorAssignment.update({
        where: {
          id: assignment.id,
        },
        data: {
          status: "INACTIVE",
        },
      });

    // 3. Check whether the coordinator has other active assignments.
    const remainingAssignments =
      await tx.coordinatorAssignment.count({
        where: {
          userId: assignment.userId,
          status: "ACTIVE",
        },
      });

    // 4. Remove COORDINATOR role only if no active assignments remain.
    if (remainingAssignments === 0) {
      const coordinatorRole = await tx.role.findUnique({
        where: {
          name: "COORDINATOR",
        },
        select: {
          id: true,
        },
      });

      if (coordinatorRole) {
        await tx.userRole.deleteMany({
          where: {
            userId: assignment.userId,
            roleId: coordinatorRole.id,
          },
        });
      }
    }

    return updatedAssignment;
  });
}