// import type { Request, Response, NextFunction } from "express";
// import { Prisma } from "../../generated/prisma/client.js";
// import { prisma } from "../db/prisma.js";
// import { AppError } from "../utils/appError.js";

// const MATCH_STATUSES = ["SCHEDULED", "LIVE", "COMPLETED", "POSTPONED", "CANCELLED", "ABANDONED"];

// function badId(res: Response): null {
//   res.status(400).json({ success: false, message: "id param is required" });
//   return null;
// }

// export async function createMatch(req: Request, res: Response, next: NextFunction) {
//   try {
//     const { tournamentId, teamAId, teamBId, venue, scheduledAt } = req.body;

//     if (typeof tournamentId !== "string" || !tournamentId) {
//       res.status(400).json({ success: false, message: "tournamentId is required" });
//       return;
//     }

//     if (typeof teamAId !== "string" || !teamAId) {
//       res.status(400).json({ success: false, message: "teamAId is required" });
//       return;
//     }

//     if (typeof teamBId !== "string" || !teamBId) {
//       res.status(400).json({ success: false, message: "teamBId is required" });
//       return;
//     }


//     if (teamAId === teamBId) {
//       res.status(400).json({ success: false, message: "A team cannot play against itself" });
//       return;
//     }


//     if (venue !== undefined && typeof venue !== "string") {
//       res.status(400).json({ success: false, message: "venue should be a string" });
//       return;
//     }

    
//     let scheduledDate: Date | undefined;
//     if (scheduledAt !== undefined) {
//       scheduledDate = new Date(scheduledAt);
//       if (isNaN(scheduledDate.getTime())) {
//         res.status(400).json({ success: false, message: "scheduledAt must be a valid date" });
//         return;
//       }
//     }

//     const tournament = await prisma.tournament.findUnique({ where: { id: tournamentId } });
//     if (!tournament) throw new AppError(404, "Tournament not found");

//     const teamA = await prisma.team.findUnique({ where: { id: teamAId } });

//     if (!teamA) throw new AppError(404, "Team A not found");

//     const teamB = await prisma.team.findUnique({ where: { id: teamBId } });
//     if (!teamB) throw new AppError(404, "Team B not found");

//     if (teamA.tournamentId !== tournamentId || teamB.tournamentId !== tournamentId) {
//       res.status(400).json({ success: false, message: "Both teams must belong to this tournament" });
//       return;
//     }

//     const data: Prisma.MatchUncheckedCreateInput = { tournamentId, teamAId, teamBId };


//     if (venue !== undefined) data.venue = venue;
//     if (scheduledDate !== undefined) data.scheduledAt = scheduledDate;

//     const match = await prisma.match.create({ data });
//     res.status(201).json({ success: true, data: match });
//   } catch (err) { next(err); }
// }

// export async function listMatches(req: Request, res: Response, next: NextFunction) {
//   try {
//     const tournamentId = typeof req.query.tournamentId === "string" ? req.query.tournamentId : undefined;
//     const teamId = typeof req.query.teamId === "string" ? req.query.teamId : undefined;
//     const status = typeof req.query.status === "string" ? req.query.status : undefined;

//     if (status !== undefined && !MATCH_STATUSES.includes(status)) {
//       res.status(400).json({ success: false, message: "status must be SCHEDULED, LIVE, COMPLETED, POSTPONED, CANCELLED or ABANDONED" });
//       return;
//     }

//     const where: Prisma.MatchWhereInput = {};
//     if (tournamentId) where.tournamentId = tournamentId;
//     if (status) where.status = status as "SCHEDULED" | "LIVE" | "COMPLETED" | "POSTPONED" | "CANCELLED" | "ABANDONED";
//     if (teamId) where.OR = [{ teamAId: teamId }, { teamBId: teamId }];

//     const args: Prisma.MatchFindManyArgs = { orderBy: { scheduledAt: "asc" } };
//     if (tournamentId || status || teamId) args.where = where;

//     const matches = await prisma.match.findMany(args);
//     res.status(200).json({ success: true, data: matches });
//   } catch (err) { next(err); }
// }



// export async function getMatch(req: Request, res: Response, next: NextFunction) {
//   try {
//     const { id } = req.params;
//     if (typeof id !== "string" || !id) return badId(res);
//     const match = await prisma.match.findUnique({
//       where: { id },
//       include: {
//         tournament: { select: { id: true, name: true } },
//         teamA: { select: { id: true, name: true } },
//         teamB: { select: { id: true, name: true } },
//         winnerTeam: { select: { id: true, name: true } },
//         innings: { orderBy: { inningsNumber: "asc" } },
//       },
//     });
//     if (!match) throw new AppError(404, "Match not found");
//     res.json({ success: true, data: match });
//   } catch (err) { next(err); }
// }



// export async function updateMatch(req: Request, res: Response, next: NextFunction) {
//   try {
//     const { id } = req.params;
//     if (typeof id !== "string" || !id) return badId(res);

//     const match = await prisma.match.findUnique({ where: { id } });
//     if (!match) throw new AppError(404, "Match not found");

//     const { venue, scheduledAt, status, winnerTeamId, resultDescription } = req.body;

//     if (status !== undefined && !MATCH_STATUSES.includes(status)) {
//       res.status(400).json({ success: false, message: "status must be SCHEDULED, LIVE, COMPLETED, POSTPONED, CANCELLED or ABANDONED" });
//       return;
//     }
//     if (venue !== undefined && venue !== null && typeof venue !== "string") {
//       res.status(400).json({ success: false, message: "venue should be a string" });
//       return;
//     }
//     if (resultDescription !== undefined && resultDescription !== null && typeof resultDescription !== "string") {
//       res.status(400).json({ success: false, message: "resultDescription should be a string" });
//       return;
//     }

    
//     if (winnerTeamId !== undefined && winnerTeamId !== null && winnerTeamId !== match.teamAId && winnerTeamId !== match.teamBId) {
//       res.status(400).json({ success: false, message: "winnerTeamId must be one of the two teams in this match" });
//       return;
//     }

//     const data: Prisma.MatchUpdateInput = {};
//     if (venue !== undefined) data.venue = venue;
//     if (status !== undefined) data.status = status;
//     if (winnerTeamId !== undefined) data.winnerTeam = winnerTeamId;
//     if (resultDescription !== undefined) data.resultDescription = resultDescription;
//     if (scheduledAt !== undefined) {
//       if (scheduledAt === null) {
//         data.scheduledAt = null;
//       } else {
//         const parsed = new Date(scheduledAt);
//         if (isNaN(parsed.getTime())) {
//           res.status(400).json({ success: false, message: "scheduledAt must be a valid date" });
//           return;
//         }
//         data.scheduledAt = parsed;
//       }
//     }

//     const updated = await prisma.match.update({ where: { id }, data });
//     res.json({ success: true, data: updated });
//   } catch (err) { next(err); }
// }



// export async function deleteMatch(req: Request, res: Response, next: NextFunction) {
//   try {
//     const { id } = req.params;
//     if (typeof id !== "string" || !id) return badId(res);

//     const match = await prisma.match.findUnique({ where: { id } });
//     if (!match) throw new AppError(404, "Match not found");


//     await prisma.match.delete({ where: { id } });
//     res.json({ success: true, message: "Match deleted" });
//   } catch (err) {

//     if (err instanceof Prisma.PrismaClientKnownRequestError && (err.code === "P2003" || err.code === "P2014")) {
//       res.status(409).json({ success: false, message: "Match has innings — delete them first" });
//       return;
//     }
    
//     next(err);
//   }
// }



// SEPARATED THE DB LOGIC WITH CONTROLLER

import type { Request, Response, NextFunction } from "express";
import { MatchStatus } from "../../generated/prisma/client.js";
import * as matchService from "../services/matchService.js";
import { AppError } from "../utils/appError.js";
import { requireValidUuid } from "../utils/validation.js";

const MATCH_STATUSES = [
  "SCHEDULED",
  "LIVE",
  "COMPLETED",
  "POSTPONED",
  "CANCELLED",
  "ABANDONED",
];

function badId(res: Response): null {
  res.status(400).json({
    success: false,
    message: "id param is required",
  });
  return null;
}

export async function createMatch(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const tournamentSportId = requireValidUuid(
      req.body?.tournamentSportId,
      "tournamentSportId",
    );
    const tournamentId =
      req.body?.tournamentId !== undefined
        ? requireValidUuid(req.body.tournamentId, "tournamentId")
        : undefined;
    const teamAId = requireValidUuid(req.body?.teamAId, "teamAId");
    const teamBId = requireValidUuid(req.body?.teamBId, "teamBId");
    const { venue, scheduledAt, totalOvers, playersPerSide, maxOversPerBowler } = req.body;

    if (teamAId === teamBId) {
      res.status(400).json({
        success: false,
        message: "A team cannot play against itself",
      });
      return;
    }

    if (
      totalOvers !== undefined &&
      (typeof totalOvers !== "number" || !Number.isInteger(totalOvers) || totalOvers <= 0)
    ) {
      res.status(400).json({
        success: false,
        message: "totalOvers must be a positive integer",
      });
      return;
    }

    if (
      playersPerSide !== undefined &&
      (typeof playersPerSide !== "number" ||
        !Number.isInteger(playersPerSide) ||
        playersPerSide < 2 ||
        playersPerSide > 11)
    ) {
      res.status(400).json({
        success: false,
        message: "playersPerSide must be an integer between 2 and 11",
      });
      return;
    }

    if (
      maxOversPerBowler !== undefined &&
      (typeof maxOversPerBowler !== "number" ||
        !Number.isInteger(maxOversPerBowler) ||
        maxOversPerBowler < 1)
    ) {
      res.status(400).json({
        success: false,
        message: "maxOversPerBowler must be a positive integer",
      });
      return;
    }

    if (venue !== undefined && typeof venue !== "string") {
      res.status(400).json({ success: false, message: "venue should be a string" });
      return;
    }

    let scheduledDate: Date | undefined;

    if (scheduledAt !== undefined) {
      scheduledDate = new Date(scheduledAt);

      if (isNaN(scheduledDate.getTime())) {
        res.status(400).json({
          success: false,
          message: "scheduledAt must be a valid date",
        });
        return;
      }
    }

    const match = await matchService.createMatch({
      tournamentSportId,
      ...(tournamentId !== undefined && { tournamentId }),
      teamAId,
      teamBId,
      ...(venue !== undefined && { venue }),
      ...(scheduledDate !== undefined && { scheduledAt: scheduledDate }),
      ...(totalOvers !== undefined && { totalOvers }),
      ...(playersPerSide !== undefined && { playersPerSide }),
      ...(maxOversPerBowler !== undefined && { maxOversPerBowler }),
    });

    res.status(201).json({ success: true, data: match });
  } catch (err) {
    next(err);
  }
}

export async function listMatches(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const universityId = requireValidUuid(req.query.universityId, "universityId");

    const tournamentId =
      req.query.tournamentId !== undefined
        ? requireValidUuid(req.query.tournamentId, "tournamentId")
        : undefined;

    const tournamentSportId =
      req.query.tournamentSportId !== undefined
        ? requireValidUuid(req.query.tournamentSportId, "tournamentSportId")
        : undefined;

    const teamId =
      req.query.teamId !== undefined
        ? requireValidUuid(req.query.teamId, "teamId")
        : undefined;

    const status =
      typeof req.query.status === "string" ? req.query.status : undefined;

    if (status !== undefined && !MATCH_STATUSES.includes(status)) {
      res.status(400).json({
        success: false,
        message:
          "status must be SCHEDULED, LIVE, COMPLETED, POSTPONED, CANCELLED or ABANDONED",
      });
      return;
    }

    const matches = await matchService.listMatches({
      universityId,
      ...(tournamentId && { tournamentId }),
      ...(tournamentSportId && { tournamentSportId }),
      ...(teamId && { teamId }),
      ...(status && { status: status as MatchStatus }),
    });

    res.status(200).json({ success: true, data: matches });
  } catch (err) {
    next(err);
  }
}

export async function getMatch(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = requireValidUuid(req.params.id, "id");
    const universityId = requireValidUuid(req.query.universityId, "universityId");

    const match = await matchService.getMatch(id, universityId);

    res.status(200).json({ success: true, data: match });
  } catch (err) {
    next(err);
  }
}

export async function updateMatch(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = requireValidUuid(req.params.id, "id");

    const {
      venue,
      scheduledAt,
      status,
      winnerTeamId,
      resultDescription,
      tossWinnerTeamId,
      tossDecision,
      totalOvers,
      playersPerSide,
      maxOversPerBowler,
    } = req.body;

    const validWinnerTeamId =
      winnerTeamId !== undefined && winnerTeamId !== null
        ? requireValidUuid(winnerTeamId, "winnerTeamId")
        : winnerTeamId;

    const validTossWinnerTeamId =
      tossWinnerTeamId !== undefined
        ? requireValidUuid(tossWinnerTeamId, "tossWinnerTeamId")
        : undefined;

    if (
      tossDecision !== undefined &&
      tossDecision !== "BAT" &&
      tossDecision !== "BOWL"
    ) {
      res.status(400).json({
        success: false,
        message: "tossDecision must be BAT or BOWL",
      });
      return;
    }

    if (
      totalOvers !== undefined &&
      (typeof totalOvers !== "number" || !Number.isInteger(totalOvers) || totalOvers <= 0)
    ) {
      res.status(400).json({
        success: false,
        message: "totalOvers must be a positive integer",
      });
      return;
    }

    if (
      playersPerSide !== undefined &&
      (typeof playersPerSide !== "number" ||
        !Number.isInteger(playersPerSide) ||
        playersPerSide < 2 ||
        playersPerSide > 11)
    ) {
      res.status(400).json({
        success: false,
        message: "playersPerSide must be an integer between 2 and 11",
      });
      return;
    }

    if (
      maxOversPerBowler !== undefined &&
      (typeof maxOversPerBowler !== "number" ||
        !Number.isInteger(maxOversPerBowler) ||
        maxOversPerBowler < 1)
    ) {
      res.status(400).json({
        success: false,
        message: "maxOversPerBowler must be a positive integer",
      });
      return;
    }

    if (status !== undefined && !MATCH_STATUSES.includes(status)) {
      res.status(400).json({
        success: false,
        message:
          "status must be SCHEDULED, LIVE, COMPLETED, POSTPONED, CANCELLED or ABANDONED",
      });
      return;
    }

    if (venue !== undefined && venue !== null && typeof venue !== "string") {
      res.status(400).json({
        success: false,
        message: "venue should be a string",
      });
      return;
    }

    if (
      resultDescription !== undefined &&
      resultDescription !== null &&
      typeof resultDescription !== "string"
    ) {
      res.status(400).json({
        success: false,
        message: "resultDescription should be a string",
      });
      return;
    }

    let parsedScheduledAt: Date | null | undefined;

    if (scheduledAt !== undefined) {
      if (scheduledAt === null) {
        parsedScheduledAt = null;
      } else {
        parsedScheduledAt = new Date(scheduledAt);

        if (isNaN(parsedScheduledAt.getTime())) {
          res.status(400).json({
            success: false,
            message: "scheduledAt must be a valid date",
          });
          return;
        }
      }
    }

    const updated = await matchService.updateMatch(id, {
      ...(venue !== undefined && { venue }),
      ...(parsedScheduledAt !== undefined && {
        scheduledAt: parsedScheduledAt,
      }),
      ...(status !== undefined && { status: status as MatchStatus }),
      ...(validWinnerTeamId !== undefined && { winnerTeamId: validWinnerTeamId }),
      ...(resultDescription !== undefined && { resultDescription }),
      ...(validTossWinnerTeamId !== undefined && { tossWinnerTeamId: validTossWinnerTeamId }),
      ...(tossDecision !== undefined && { tossDecision }),
      ...(totalOvers !== undefined && { totalOvers }),
      ...(playersPerSide !== undefined && { playersPerSide }),
      ...(maxOversPerBowler !== undefined && { maxOversPerBowler }),
    });

    res.status(200).json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export async function deleteMatch(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = requireValidUuid(req.params.id, "id");

    await matchService.deleteMatch(id);

    res.status(200).json({
      success: true,
      message: "Match deleted",
    });
  } catch (err) {
    if (
      err instanceof Error &&
      "code" in err &&
      (err.code === "P2003" || err.code === "P2014")
    ) {
      res.status(409).json({
        success: false,
        message: "Match has innings — delete them first",
      });
      return;
    }

    next(err);
  }
}

export async function getMatchPlayingXI(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = requireValidUuid(req.params.id, "id");
    const universityId = requireValidUuid(
      req.query.universityId,
      "universityId",
    );

    const lineups = await matchService.getMatchPlayingXI(id, universityId);
    res.status(200).json({ success: true, data: lineups });
  } catch (err) {
    next(err);
  }
}

export async function setMatchPlayingXI(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = requireValidUuid(req.params.id, "id");
    const authUser = res.locals.authUser;

    if (!authUser?.userId) {
      throw new AppError(401, "Authentication required.");
    }

    const teamId = requireValidUuid(req.body?.teamId, "teamId");
    const rawPlayerIds = req.body?.playerIds;

    if (!Array.isArray(rawPlayerIds)) {
      res.status(400).json({
        success: false,
        message: "playerIds must be an array of user UUIDs.",
      });
      return;
    }

    const playerIds = rawPlayerIds.map((pid, idx) =>
      requireValidUuid(pid, `playerIds[${idx}]`),
    );

    const result = await matchService.setMatchPlayingXI(id, authUser.userId, {
      teamId,
      playerIds,
    });

    res.status(200).json({
      success: true,
      message: "Playing XI updated successfully.",
      data: result,
    });
  } catch (err) {
    next(err);
  }
}
