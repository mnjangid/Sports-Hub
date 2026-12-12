
import type { Request, Response, NextFunction } from "express";
import jwt, { type JwtPayload } from "jsonwebtoken";
import { prisma } from "../db/prisma.js";

export type AuthTokenPayload = JwtPayload & {
  userId: string;
  universityId: string | null;
  roles?: string[];
};

export async function authMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith("Bearer ")) {
    res.status(401).json({
      success: false,
      message: "Authentication token is required.",
    });
    return;
  }

  const token = authHeader.slice("Bearer ".length).trim();
  const jwtSecret = process.env.JWT_SECRET;

  if (!jwtSecret) {
    next(new Error("JWT_SECRET_NOT_CONFIGURED"));
    return;
  }

  let decoded: string | JwtPayload;
  try {
    decoded = jwt.verify(token, jwtSecret);
  } catch {
    res.status(401).json({
      success: false,
      message: "Invalid or expired authentication token.",
    });
    return;
  }

  if (
    typeof decoded === "string" ||
    typeof decoded.userId !== "string" ||
    (decoded.universityId !== null && typeof decoded.universityId !== "string")
  ) {
    res.status(401).json({
      success: false,
      message: "Invalid authentication token.",
    });
    return;
  }

  try {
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

    if (!user) {
      res.status(401).json({
        success: false,
        message: "User account not found.",
      });
      return;
    }

    if (user.status !== "ACTIVE") {
      res.status(403).json({
        success: false,
        message: "This account is inactive.",
      });
      return;
    }

    const roles = user.userRoles.map((ur) => ur.role.name);

    if (!user.universityId && !roles.includes("SUPER_ADMIN")) {
      res.status(403).json({
        success: false,
        message: "User account is missing a university assignment.",
      });
      return;
    }

    if (user.universityId !== decoded.universityId) {
      res.status(401).json({
        success: false,
        message: "Invalid authentication token.",
      });
      return;
    }

    res.locals.authUser = {
      ...decoded,
      userId: user.id,
      universityId: user.universityId,
      roles,
    } satisfies AuthTokenPayload;

    next();
  } catch (error) {
    next(error);
  }
}

export async function optionalAuthMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  if (!req.headers.authorization) {
    next();
    return;
  }

  return authMiddleware(req, res, next);
}
