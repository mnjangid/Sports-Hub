import bcrypt from "bcryptjs";
import { prisma } from "../db/prisma.js";
import { Prisma } from "../../generated/prisma/client.js";
import jwt from "jsonwebtoken";
import type { AuthTokenPayload } from "../middlewares/authMiddleware.js";

type RegisterInput = {
  fullName: string;
  email: string;
  password: string;
  universityId: string;
};

export async function registerUser(input: RegisterInput) {
  const email = input.email.trim().toLowerCase();

  // Verify target university exists and is active.
  const university = await prisma.university.findUnique({
    where: { id: input.universityId },
    select: { id: true, status: true },
  });

  if (!university) {
    throw new Error("INVALID_UNIVERSITY");
  }

  if (university.status !== "ACTIVE") {
    throw new Error("UNIVERSITY_INACTIVE");
  }

  // Verify default STUDENT role is configured.
  const studentRole = await prisma.role.findUnique({
    where: { name: "STUDENT" },
    select: { id: true },
  });

  if (!studentRole) {
    throw new Error("STUDENT_ROLE_NOT_CONFIGURED");
  }

  // Check whether this email already exists.
  const existingUser = await prisma.user.findUnique({
    where: {
      email,
    },
  });

  if (existingUser) {
    throw new Error("EMAIL_ALREADY_REGISTERED");
  }

  // Never store the original password.
  const passwordHash = await bcrypt.hash(input.password, 12);

  try {
    const user = await prisma.user.create({
      data: {
        fullName: input.fullName.trim(),
        email,
        passwordHash,
        university: {
          connect: { id: university.id },
        },
        userRoles: {
          create: {
            role: {
              connect: {
                id: studentRole.id,
              },
            },
          },
        },
      },
      select: {
        id: true,
        universityId: true,
        fullName: true,
        email: true,
        status: true,
        createdAt: true,
      },
    });

    return user;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new Error("EMAIL_ALREADY_REGISTERED");
    }

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      (error.code === "P2003" || error.code === "P2025")
    ) {
      throw new Error("INVALID_UNIVERSITY");
    }

    throw error;
  }
}

type LoginInput = {
  email: string;
  password: string;
};

export async function loginUser(input: LoginInput) {
  const email = input.email.trim().toLowerCase();

  const user = await prisma.user.findUnique({
    where: { email },
    include: {
      userRoles: {
        include: {
          role: {
            select: {
              name: true,
            },
          },
        },
      },
    },
  });

  if (!user) {
    throw new Error("INVALID_CREDENTIALS");
  }

  const passwordMatches = await bcrypt.compare(
    input.password,
    user.passwordHash,
  );

  if (!passwordMatches) {
    throw new Error("INVALID_CREDENTIALS");
  }

  if (user.status !== "ACTIVE") {
    throw new Error("ACCOUNT_INACTIVE");
  }

  const jwtSecret = process.env.JWT_SECRET;

  if (!jwtSecret) {
    throw new Error("JWT_SECRET_NOT_CONFIGURED");
  }

  const roles = user.userRoles.map(
    (userRole) => userRole.role.name,
  );

  if (!user.universityId && !roles.includes("SUPER_ADMIN")) {
    throw new Error("ACCOUNT_UNIVERSITY_MISSING");
  }

  const token = jwt.sign(
    {
      userId: user.id,
      universityId: user.universityId,
    },
    jwtSecret,
    { expiresIn: "1h" },
  );

  return {
    token,
    user: {
      id: user.id,
      universityId: user.universityId,
      fullName: user.fullName,
      email: user.email,
      rollNumber: user.rollNumber,
      department: user.department,
      academicYear: user.academicYear,
      phoneNumber: user.phoneNumber,
      gender: user.gender,
      age: user.age,
      profilePhotoUrl: user.profilePhotoUrl,
      status: user.status,
      roles,
    },
  };
}

export async function getCurrentUser(authUser: AuthTokenPayload) {
  const user = await prisma.user.findUnique({
    where: { id: authUser.userId },
    include: {
      userRoles: {
        include: {
          role: {
            select: {
              name: true,
            },
          },
        },
      },
    },
  });

  if (!user || user.status !== "ACTIVE") {
    throw new Error("USER_NOT_FOUND_OR_INACTIVE");
  }

  const roles = user.userRoles.map(
    (userRole) => userRole.role.name,
  );

  if (!user.universityId && !roles.includes("SUPER_ADMIN")) {
    throw new Error("USER_NOT_FOUND_OR_INACTIVE");
  }

  return {
    id: user.id,
    universityId: user.universityId,
    fullName: user.fullName,
    email: user.email,
    rollNumber: user.rollNumber,
    department: user.department,
    academicYear: user.academicYear,
    phoneNumber: user.phoneNumber,
    gender: user.gender,
    age: user.age,
    profilePhotoUrl: user.profilePhotoUrl,
    status: user.status,
    createdAt: user.createdAt,
    roles,
  };
}

export type UpdateProfileInput = {
  fullName?: string;
  gender?: string | null;
  age?: number | null;
  department?: string | null;
  academicYear?: string | null;
  rollNumber?: string | null;
  phoneNumber?: string | null;
};

export async function updateProfile(
  authUser: AuthTokenPayload,
  input: UpdateProfileInput,
) {
  try {
    await prisma.user.update({
      where: { id: authUser.userId },
      data: input,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new Error("ROLL_NUMBER_TAKEN");
    }
    throw error;
  }
  return getCurrentUser(authUser);
}