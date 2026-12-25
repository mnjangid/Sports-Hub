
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

    const rawTournamentSportId = req.body?.tournamentSportId;
    const rawTournamentId = req.body?.tournamentId;
    const rawSportId = req.body?.sportId;

    let sportId: string | null = null;

    if (rawTournamentSportId !== undefined) {
      if (!isValidUuid(rawTournamentSportId)) {
        res.status(400).json({
          success: false,
          message: "A valid tournamentSportId UUID is required.",
        });
        return;
      }

      const tournamentSport = await prisma.tournamentSport.findFirst({
        where: {
          id: rawTournamentSportId,
          universityId: authUser.universityId,
        },
        select: {
          sportId: true,
        },
      });

      if (!tournamentSport) {
        res.status(404).json({
          success: false,
          message: "Tournament sport not found in your university.",
        });
        return;
      }

      sportId = tournamentSport.sportId;
    } else {
      if (!isValidUuid(rawTournamentId)) {
        res.status(400).json({
          success: false,
          message: "A valid tournamentId UUID is required.",
        });
        return;
      }

      const tournament = await prisma.tournament.findFirst({
        where: {
          id: rawTournamentId,
          universityId: authUser.universityId,
        },
        select: {
          sportId: true,
          tournamentSports: {
            where: {
              status: "ACTIVE",
              ...(isValidUuid(rawSportId) ? { sportId: rawSportId } : {}),
            },
            select: { sportId: true },
            take: 2,
          },
        },
      });

      if (!tournament) {
        res.status(404).json({
          success: false,
          message: "Tournament not found in your university.",
        });
        return;
      }

      if (tournament.tournamentSports.length === 1) {
        sportId = tournament.tournamentSports[0]!.sportId;
      } else if (tournament.tournamentSports.length > 1) {
        res.status(400).json({
          success: false,
          message: "A valid tournamentSportId UUID is required for multi-sport tournaments.",
        });
        return;
      } else {
        sportId = tournament.sportId;
      }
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

    if (!sportId) {
      res.status(403).json({
        success: false,
        message: "You are not authorized to manage this sport.",
      });
      return;
    }

    // Coordinators need an active assignment for this sport.
    const assignment = await prisma.coordinatorAssignment.findFirst({
      where: {
        userId: authUser.userId,
        sportId,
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

    const rawSportIds = req.body?.sportIds;
    const rawSportId = req.body?.sportId;

    let sportIds: string[] = [];

    if (rawSportIds !== undefined) {
      if (!Array.isArray(rawSportIds) || rawSportIds.length === 0) {
        res.status(400).json({
          success: false,
          message: "sportIds must be a non-empty array of UUIDs.",
        });
        return;
      }

      const deduped = new Set<string>();
      for (const item of rawSportIds) {
        if (!isValidUuid(item)) {
          res.status(400).json({
            success: false,
            message: "Each sportId in sportIds must be a valid UUID.",
          });
          return;
        }
        deduped.add(item.trim());
      }
      sportIds = Array.from(deduped);
    } else {
      if (!isValidUuid(rawSportId)) {
        res.status(400).json({
          success: false,
          message: "A valid sportId or sportIds array is required.",
        });
        return;
      }
      sportIds = [rawSportId.trim()];
    }

    const sports =
      sportIds.length === 1
        ? (() => {
            return prisma.sport
              .findUnique({
                where: { id: sportIds[0]! },
                select: {
                  id: true,
                  universityId: true,
                  status: true,
                },
              })
              .then((s) => (s ? [s] : []));
          })()
        : prisma.sport.findMany({
            where: { id: { in: sportIds } },
            select: {
              id: true,
              universityId: true,
              status: true,
            },
          });

    const resolvedSports = await sports;

    if (resolvedSports.length !== sportIds.length) {
      res.status(404).json({
        success: false,
        message:
          sportIds.length === 1
            ? "Sport not found."
            : "One or more sports were not found.",
      });
      return;
    }

    for (const sport of resolvedSports) {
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

    const assignments = await prisma.coordinatorAssignment.findMany({
      where: {
        userId: authUser.userId,
        sportId: { in: sportIds },
        status: "ACTIVE",
        sport: {
          universityId: authUser.universityId,
        },
      },
      select: { sportId: true },
    });

    if (assignments.length !== sportIds.length) {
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
