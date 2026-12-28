import jwt, { type JwtPayload } from "jsonwebtoken";
import { prisma } from "../db/prisma.js";

export type AuthenticatedWsUser = {
  userId: string;
  universityId: string | null;
  roles: string[];
};

export async function authenticateWebSocketToken(
  token: string,
): Promise<AuthenticatedWsUser | null> {
  const jwtSecret = process.env.JWT_SECRET;

  if (!jwtSecret) {
    throw new Error("JWT_SECRET_NOT_CONFIGURED");
  }

  let decoded: string | JwtPayload;

  try {
    decoded = jwt.verify(token, jwtSecret);
  } catch {
    return null;
  }

  if (
    typeof decoded === "string" ||
    typeof decoded.userId !== "string" ||
    (decoded.universityId !== null &&
      typeof decoded.universityId !== "string")
  ) {
    return null;
  }

  const user = await prisma.user.findUnique({
    where: { id: decoded.userId },
    select: {
      id: true,
      universityId: true,
      status: true,
      userRoles: {
        select: {
          role: {
            select: { name: true },
          },
        },
      },
    },
  });

  if (!user || user.status !== "ACTIVE") {
    return null;
  }

  const roles = user.userRoles.map((ur) => ur.role.name);

  if (!user.universityId && !roles.includes("SUPER_ADMIN")) {
    return null;
  }

  if (user.universityId !== decoded.universityId) {
    return null;
  }

  return {
    userId: user.id,
    universityId: user.universityId,
    roles,
  };
}