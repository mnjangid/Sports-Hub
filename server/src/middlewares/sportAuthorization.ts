
import type { Request, Response, NextFunction } from "express";
import { prisma } from "../db/prisma.js";
import { isValidUuid } from "../utils/validation.js";

export async function requireSportAssignment(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const authUser = res.locals.authUser;

    if (!authUser?.userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    if (!authUser.universityId) {
      res.status(403).json({
        success: false,
        message: "A university-scoped account is required for this operation.",
      });
      return;
    }

    const tournamentId = req.body?.tournamentId;

    if (!isValidUuid(tournamentId)) {
      res.status(400).json({
        success: false,
        message: "A valid tournamentId UUID is required.",
      });
      return;
    }

    // Resolve the tournament's sport and verify university ownership.
    const tournament = await prisma.tournament.findFirst({
      where: {
        id: tournamentId,
        sport: {
          universityId: authUser.universityId,
        },
      },
      select: {
        sportId: true,
      },
    });

    if (!tournament) {
      res.status(404).json({
        success: false,
        message: "Tournament not found in your university.",
      });
      return;
    }

    // Admins can manage all sports in their own university.
    const isAdmin = await prisma.userRole.findFirst({
      where: {
        userId: authUser.userId,
        role: { name: "ADMIN" },
      },
      select: { userId: true },
    });

    if (isAdmin) {
      next();
      return;
    }

    // Coordinators need an active assignment for this sport.
    const assignment = await prisma.coordinatorAssignment.findFirst({
      where: {
        userId: authUser.userId,
        sportId: tournament.sportId,
        status: "ACTIVE",
        sport: {
          universityId: authUser.universityId,
        },
      },
      select: { id: true },
    });

    if (!assignment) {
      res.status(403).json({
        success: false,
        message: "You are not authorized to manage this sport.",
      });
      return;
    }

    next();
  } catch (error) {
    next(error);
  }
}

export async function requireSportCreateAccess(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const authUser = res.locals.authUser;

    if (!authUser?.userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    if (!authUser.universityId) {
      res.status(403).json({
        success: false,
        message: "A university-scoped account is required for this operation.",
      });
      return;
    }

    const sportId = req.body?.sportId;

    if (!isValidUuid(sportId)) {
      res.status(400).json({
        success: false,
        message: "A valid sportId UUID is required.",
      });
      return;
    }

    const sport = await prisma.sport.findUnique({
      where: { id: sportId.trim() },
      select: {
        id: true,
        universityId: true,
        status: true,
      },
    });

    if (!sport) {
      res.status(404).json({
        success: false,
        message: "Sport not found.",
      });
      return;
    }

    if (sport.universityId !== authUser.universityId) {
      res.status(403).json({
        success: false,
        message: "This sport belongs to another university.",
      });
      return;
    }

    if (sport.status !== "ACTIVE") {
      res.status(400).json({
        success: false,
        message: "Cannot create a tournament for an inactive sport.",
      });
      return;
    }

    const isAdmin = await prisma.userRole.findFirst({
      where: {
        userId: authUser.userId,
        role: { name: "ADMIN" },
      },
      select: { userId: true },
    });

    if (isAdmin) {
      next();
      return;
    }

    const assignment = await prisma.coordinatorAssignment.findFirst({
      where: {
        userId: authUser.userId,
        sportId: sport.id,
        status: "ACTIVE",
        sport: {
          universityId: authUser.universityId,
        },
      },
      select: { id: true },
    });

    if (!assignment) {
      res.status(403).json({
        success: false,
        message: "You are not authorized to manage this sport.",
      });
      return;
    }

    next();
  } catch (error) {
    next(error);
  }
}
