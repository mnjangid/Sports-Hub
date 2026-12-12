import bcrypt from "bcryptjs";
import type { PrismaClient } from "../../generated/prisma/client.js";

export type SeedEnv = {
  SUPER_ADMIN_EMAIL?: string | undefined;
  SUPER_ADMIN_PASSWORD?: string | undefined;
  SUPER_ADMIN_NAME?: string | undefined;
  SEED_DEMO_DATA?: string | undefined;
};

export async function seedDatabase(
  prisma: PrismaClient,
  env: SeedEnv = process.env,
) {
  const roleNames = ["STUDENT", "COORDINATOR", "ADMIN", "SUPER_ADMIN"];

  for (const name of roleNames) {
    await prisma.role.upsert({
      where: { name },
      update: {},
      create: { name },
    });
  }

  const superAdminEmail = env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  const superAdminPassword = env.SUPER_ADMIN_PASSWORD;
  const superAdminName =
    env.SUPER_ADMIN_NAME?.trim() || "Platform Super Admin";

  let superAdminBootstrapped: "created" | "preserved" | "skipped" = "skipped";

  if (superAdminEmail && superAdminPassword) {
    const superAdminRole = await prisma.role.findUniqueOrThrow({
      where: { name: "SUPER_ADMIN" },
    });

    const existingUser = await prisma.user.findUnique({
      where: { email: superAdminEmail },
    });

    if (existingUser && existingUser.universityId !== null) {
      throw new Error(
        `Cannot bootstrap SUPER_ADMIN: email "${superAdminEmail}" already belongs to a university user.`,
      );
    }

    const superAdminUser =
      existingUser ??
      (await prisma.user.create({
        data: {
          universityId: null,
          fullName: superAdminName,
          email: superAdminEmail,
          passwordHash: await bcrypt.hash(superAdminPassword, 12),
        },
      }));

    await prisma.userRole.upsert({
      where: {
        userId_roleId: {
          userId: superAdminUser.id,
          roleId: superAdminRole.id,
        },
      },
      update: {},
      create: {
        userId: superAdminUser.id,
        roleId: superAdminRole.id,
      },
    });

    superAdminBootstrapped = existingUser ? "preserved" : "created";
  }

  let testAdminSeeded = false;

  if (env.SEED_DEMO_DATA === "true") {
    const testUniversity = await prisma.university.findFirst({
      where: { name: "TEST University" },
    });

    if (testUniversity) {
      const adminRole = await prisma.role.findUniqueOrThrow({
        where: { name: "ADMIN" },
      });

      const existingTestAdmin = await prisma.user.findUnique({
        where: { email: "test@gmail.com" },
      });

      const testAdmin =
        existingTestAdmin ??
        (await prisma.user.create({
          data: {
            universityId: testUniversity.id,
            fullName: "Test Admin",
            email: "test@gmail.com",
            passwordHash: await bcrypt.hash("password", 10),
          },
        }));

      await prisma.userRole.upsert({
        where: {
          userId_roleId: {
            userId: testAdmin.id,
            roleId: adminRole.id,
          },
        },
        update: {},
        create: {
          userId: testAdmin.id,
          roleId: adminRole.id,
        },
      });

      testAdminSeeded = true;
    }
  }

  return {
    rolesSeeded: roleNames,
    superAdminBootstrapped,
    testAdminSeeded,
  };
}
