import type { Request, Response, NextFunction } from "express";
import { prisma } from "../db/prisma.js";
import { isValidUuid } from "../utils/validation.js";

type ResourceType = "team" | "membership" | "match" | "innings" | "scoreEvent";

type AuthorizationOptions = {
  resource: ResourceType;
  paramName?: string;
  source?: "params" | "body";
  fieldName?: string;
};

export function requireTournamentSportAccess(options: AuthorizationOptions) {
  return async (req: Request, res: Response, next: NextFunction) => {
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

      const source = options.source ?? "params";
      const fieldName = options.fieldName ?? options.paramName ?? "id";

      const rawId =
        source === "body" ? req.body?.[fieldName] : req.params[fieldName];

      const id = Array.isArray(rawId) ? rawId[0] : rawId;
      if (!isValidUuid(id)) {
        res.status(400).json({
          success: false,
          message: "A valid resource id UUID is required.",
        });
        return;
      }

      // Resolve the resource to its tournament and sport.
      let sportId: string;
      let universityId: string;

      if (options.resource === "team") {
        const team = await prisma.team.findUnique({
          where: { id },
          select: {
            tournamentSport: {
              select: {
                sportId: true,
                universityId: true,
              },
            },
          },
        });

        if (!team) {
          res.status(404).json({
            success: false,
            message: "Team not found.",
          });
          return;
        }

        sportId = team.tournamentSport.sportId;
        universityId = team.tournamentSport.universityId;
      } else if (options.resource === "membership") {
        const membership = await prisma.teamMembership.findUnique({
          where: { id },
          select: {
            tournamentSport: {
              select: {
                sportId: true,
                universityId: true,
              },
            },
          },
        });

        if (!membership) {
          res.status(404).json({
            success: false,
            message: "Team membership not found.",
          });
          return;
        }

        sportId = membership.tournamentSport.sportId;
        universityId = membership.tournamentSport.universityId;
      } else if (options.resource === "match") {
        // New match logic
        if (source === "body" && fieldName === "tournamentId") {
          const tournament = await prisma.tournament.findUnique({
            where: { id },
            select: {
              universityId: true,
              sportId: true,
              tournamentSports: {
                where: { status: "ACTIVE" },
                select: { id: true, sportId: true },
              },
            },
          });

          if (!tournament) {
            res.status(404).json({
              success: false,
              message: "Tournament not found.",
            });
            return;
          }

          universityId = tournament.universityId;

          const bodyTournamentSportId = req.body?.tournamentSportId;
          const bodyTeamAId = req.body?.teamAId;
          let resolvedSportId: string | null = null;

          if (isValidUuid(bodyTournamentSportId)) {
            const matched = tournament.tournamentSports.find(
              (ts) => ts.id === bodyTournamentSportId,
            );
            if (!matched) {
              res.status(404).json({
                success: false,
                message: "Tournament sport not found in this tournament.",
              });
              return;
            }
            resolvedSportId = matched.sportId;
          } else if (isValidUuid(bodyTeamAId)) {
            const teamA = await prisma.team.findUnique({
              where: { id: bodyTeamAId },
              select: {
                tournamentId: true,
                tournamentSport: { select: { sportId: true } },
              },
            });
            if (teamA && teamA.tournamentId === id) {
              resolvedSportId = teamA.tournamentSport.sportId;
            }
          }

          if (!resolvedSportId) {
            if (tournament.tournamentSports.length === 1) {
              resolvedSportId = tournament.tournamentSports[0]!.sportId;
            } else if (tournament.sportId) {
              resolvedSportId = tournament.sportId;
            } else {
              res.status(400).json({
                success: false,
                message: "A valid tournamentSportId is required.",
              });
              return;
            }
          }

          sportId = resolvedSportId;
        } else {
          const match = await prisma.match.findUnique({
            where: { id },
            select: {
              tournamentSport: {
                select: {
                  sportId: true,
                  universityId: true,
                },
              },
            },
          });

          if (!match) {
            res.status(404).json({
              success: false,
              message: "Match not found.",
            });
            return;
          }

          sportId = match.tournamentSport.sportId;
          universityId = match.tournamentSport.universityId;
        }
      } else if (options.resource === "innings") {
        // New innings logic
        if (source === "body" && fieldName === "matchId") {
          const match = await prisma.match.findUnique({
            where: { id },
            select: {
              tournamentSport: {
                select: {
                  sportId: true,
                  universityId: true,
                },
              },
            },
          });

          if (!match) {
            res.status(404).json({
              success: false,
              message: "Match not found.",
            });
            return;
          }

          sportId = match.tournamentSport.sportId;
          universityId = match.tournamentSport.universityId;
        } else {
          const innings = await prisma.innings.findUnique({
            where: { id },
            select: {
              match: {
                select: {
                  tournamentSport: {
                    select: {
                      sportId: true,
                      universityId: true,
                    },
                  },
                },
              },
            },
          });

          if (!innings) {
            res.status(404).json({
              success: false,
              message: "Innings not found.",
            });
            return;
          }

          sportId = innings.match.tournamentSport.sportId;
          universityId = innings.match.tournamentSport.universityId;
        }
      } else if (options.resource === "scoreEvent") {
        const scoreEvent = await prisma.scoreEvent.findUnique({
          where: { id },
          select: {
            innings: {
              select: {
                match: {
                  select: {
                    tournamentSport: {
                      select: {
                        sportId: true,
                        universityId: true,
                      },
                    },
                  },
                },
              },
            },
          },
        });

        if (!scoreEvent) {
          res.status(404).json({
            success: false,
            message: "Score event not found.",
          });
          return;
        }

        sportId = scoreEvent.innings.match.tournamentSport.sportId;
        universityId = scoreEvent.innings.match.tournamentSport.universityId;
      } else {
        res.status(400).json({
          success: false,
          message: "Invalid resource type.",
        });
        return;
      }

      // A resource from another university must never be manageable.
      if (universityId !== authUser.universityId) {
        res.status(403).json({
          success: false,
          message: "This resource belongs to another university.",
        });
        return;
      }

      // University admins can manage resources within their university.
      const admin = await prisma.userRole.findFirst({
        where: {
          userId: authUser.userId,
          role: { name: "ADMIN" },
        },
        select: { userId: true },
      });

      if (admin) {
        next();
        return;
      }

      // Coordinators must have an active assignment for this sport.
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
  };
}

export async function requireTeamSportAccess(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const authUser = res.locals.authUser;
    const { teamId } = req.body;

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

    if (!isValidUuid(teamId)) {
      res.status(400).json({
        success: false,
        message: "A valid teamId UUID is required.",
      });
      return;
    }

    const team = await prisma.team.findUnique({
      where: { id: teamId },
      select: {
        tournamentSport: {
          select: {
            sportId: true,
            universityId: true,
          },
        },
      },
    });

    if (!team) {
      res.status(404).json({
        success: false,
        message: "Team not found.",
      });
      return;
    }

    const { sportId, universityId } = team.tournamentSport;

    if (universityId !== authUser.universityId) {
      res.status(403).json({
        success: false,
        message: "This team belongs to another university.",
      });
      return;
    }

    const admin = await prisma.userRole.findFirst({
      where: {
        userId: authUser.userId,
        role: { name: "ADMIN" },
      },
      select: { userId: true },
    });

    if (admin) {
      next();
      return;
    }

    const assignment = await prisma.coordinatorAssignment.findFirst({
      where: {
        userId: authUser.userId,
        sportId,
        status: "ACTIVE",
        sport: { universityId: authUser.universityId },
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
