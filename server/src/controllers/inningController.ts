// import type { Request, Response, NextFunction } from "express";
// import { Prisma } from "../../generated/prisma/client.js";
// import { prisma } from "../db/prisma.js";
// import { AppError } from "../utils/appError.js";

// const INNINGS_STATUSES = ["NOT_STARTED", "IN_PROGRESS", "COMPLETED", "DECLARED"];

// function badId(res: Response): null {
//   res.status(400).json({ success: false, message: "id param is required" });
//   return null;
// }

// export async function createInnings(req: Request, res: Response, next: NextFunction) {
//   try {
//     const { matchId, inningsNumber, battingTeamId, bowlingTeamId } = req.body;

//     if (typeof matchId !== "string" || !matchId) {
//       res.status(400).json({ success: false, message: "matchId is required" });
//       return;
//     }

//     if (typeof battingTeamId !== "string" || !battingTeamId) {
//       res.status(400).json({ success: false, message: "battingTeamId is required" });
//       return;
//     }

//     if (typeof bowlingTeamId !== "string" || !bowlingTeamId) {
//       res.status(400).json({ success: false, message: "bowlingTeamId is required" });
//       return;
//     }

//     if (typeof inningsNumber !== "number" || !Number.isInteger(inningsNumber) || inningsNumber < 1) {
//       res.status(400).json({ success: false, message: "inningsNumber must be a positive integer" });
//       return;
//     }

//     if (battingTeamId === bowlingTeamId) {
//       res.status(400).json({ success: false, message: "Batting and bowling teams cannot be the same" });
//       return;
//     }


//     const match = await prisma.match.findUnique({ where: { id: matchId } });
//     if (!match) throw new AppError(404, "Match not found");

//     const pairOk =
//       (battingTeamId === match.teamAId && bowlingTeamId === match.teamBId) ||
//       (battingTeamId === match.teamBId && bowlingTeamId === match.teamAId);
    

//     if (!pairOk) {
//       res.status(400).json({ success: false, message: "Batting and bowling teams must be the two teams playing this match" });
//       return;
//     }

//     const innings = await prisma.innings.create({
//       data: { matchId, inningsNumber, battingTeamId, bowlingTeamId },
//     });
//     res.status(201).json({ success: true, data: innings });
//   } catch (err) {

//     if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
//       res.status(409).json({ success: false, message: "This match already has an innings with that number" });
//       return;
//     }
//     next(err);
//   }
// }

// export async function listInnings(req: Request, res: Response, next: NextFunction) {
//   try {
//     const matchId = typeof req.query.matchId === "string" ? req.query.matchId : undefined;
//     const status = typeof req.query.status === "string" ? req.query.status : undefined;

//     if (status !== undefined && !INNINGS_STATUSES.includes(status)) {
//       res.status(400).json({ success: false, message: "status must be NOT_STARTED, IN_PROGRESS, COMPLETED or DECLARED" });
//       return;
//     }

//     const where: Prisma.InningsWhereInput = {};
//     if (matchId) where.matchId = matchId;
//     if (status) where.status = status as "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | "DECLARED";

//     const args: Prisma.InningsFindManyArgs = { orderBy: { inningsNumber: "asc" } };
//     if (matchId || status) args.where = where;

//     const innings = await prisma.innings.findMany(args);
//     res.status(200).json({ success: true, data: innings });
//   } catch (err) { next(err); }
// }

// export async function getInnings(req: Request, res: Response, next: NextFunction) {
//   try {
//     const { id } = req.params;
//     if (typeof id !== "string" || !id) return badId(res);
//     const innings = await prisma.innings.findUnique({
//       where: { id },
//       include: {
//         match: { select: { id: true, status: true, venue: true, scheduledAt: true } },
//         battingTeam: { select: { id: true, name: true } },
//         bowlingTeam: { select: { id: true, name: true } },
//         _count: { select: { scoreEvents: true } },
//       },
//     });
//     if (!innings) throw new AppError(404, "Innings not found");
//     res.json({ success: true, data: innings });
//   } catch (err) { next(err); }
// }

// export async function updateInnings(req: Request, res: Response, next: NextFunction) {
//   try {
//     const { id } = req.params;
//     if (typeof id !== "string" || !id) return badId(res);

//     const { totalRuns, wickets, totalBalls, status } = req.body;

//     if (totalRuns !== undefined && (!Number.isInteger(totalRuns) || totalRuns < 0)) {
//       res.status(400).json({ success: false, message: "totalRuns must be a non-negative integer" });
//       return;
//     }
//     if (wickets !== undefined && (!Number.isInteger(wickets) || wickets < 0 || wickets > 10)) {
//       res.status(400).json({ success: false, message: "iwckets must be an integer between 0 and 10" });
//       return;
//     }
//     if (totalBalls !== undefined && (!Number.isInteger(totalBalls) || totalBalls < 0)) {
//       res.status(400).json({ success: false, message: "totalBalls must be a non-negative integer" });
//       return;
//     }
//     if (status !== undefined && !INNINGS_STATUSES.includes(status)) {
//       res.status(400).json({ success: false, message: "status must be NOT_STARTED, IN_PROGRESS, COMPLETED or DECLARED" });
//       return;
//     }

//     const data: Prisma.InningsUpdateInput = {};
//     if (totalRuns !== undefined) data.totalRuns = totalRuns;
//     if (wickets !== undefined) data.wickets = wickets;
//     if (totalBalls !== undefined) data.totalBalls = totalBalls;
//     if (status !== undefined) data.status = status;

//     const innings = await prisma.innings.update({ where: { id }, data });
//     res.json({ success: true, data: innings });
//   } catch (err) { next(err); }
// }


// export async function deleteInnings(req: Request, res: Response, next: NextFunction) {
//   try {
//     const { id } = req.params;
//     if (typeof id !== "string" || !id) return badId(res);

//     const innings = await prisma.innings.findUnique({ where: { id } });
//     if (!innings) throw new AppError(404, "Innings not found");

//     await prisma.innings.delete({ where: { id } });
//     res.json({ success: true, message: "Innings deleted" });

//   } catch (err) {
//     if (err instanceof Prisma.PrismaClientKnownRequestError && (err.code === "P2003" || err.code === "P2014")) {
//       res.status(409).json({ success: false, message: "Innings has score events — it cannot be deleted" });
//       return;
//     }
//     next(err);
//   }
  
// }


// SEPARATED THE DB LOGIC WITH CONTROLLER

import type { Request, Response, NextFunction } from "express";
import { Prisma, InningsStatus } from "../../generated/prisma/client.js";
import * as inningsService from "../services/inningService.js";
import { AppError } from "../utils/appError.js";
import { requireValidUuid } from "../utils/validation.js";
import { broadcastToMatch } from "../websocket/matchRooms.js";

const INNINGS_STATUSES = [
  "NOT_STARTED",
  "IN_PROGRESS",
  "COMPLETED",
  "DECLARED",
];

function badId(res: Response): null {
  res.status(400).json({
    success: false,
    message: "id param is required",
  });
  return null;
}

export async function createInnings(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const matchId = requireValidUuid(req.body?.matchId, "matchId");
    const battingTeamId = requireValidUuid(req.body?.battingTeamId, "battingTeamId");
    const bowlingTeamId = requireValidUuid(req.body?.bowlingTeamId, "bowlingTeamId");
    const { inningsNumber } = req.body;

    if (
      typeof inningsNumber !== "number" ||
      !Number.isInteger(inningsNumber) ||
      inningsNumber < 1 ||
      inningsNumber > 2
    ) {
      res.status(400).json({
        success: false,
        message: "inningsNumber must be 1 or 2",
      });
      return;
    }

    if (battingTeamId === bowlingTeamId) {
      res.status(400).json({
        success: false,
        message: "Batting and bowling teams cannot be the same",
      });
      return;
    }

    const innings = await inningsService.createInnings({
      matchId,
      inningsNumber,
      battingTeamId,
      bowlingTeamId,
    });

    res.status(201).json({ success: true, data: innings });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      res.status(409).json({
        success: false,
        message: "This match already has an innings with that number",
      });
      return;
    }

    next(err);
  }
}

export async function listInnings(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const universityId = requireValidUuid(req.query.universityId, "universityId");

    const matchId =
      req.query.matchId !== undefined
        ? requireValidUuid(req.query.matchId, "matchId")
        : undefined;

    const status =
      typeof req.query.status === "string" ? req.query.status : undefined;

    if (status !== undefined && !INNINGS_STATUSES.includes(status)) {
      res.status(400).json({
        success: false,
        message:
          "status must be NOT_STARTED, IN_PROGRESS, COMPLETED or DECLARED",
      });
      return;
    }

    const innings = await inningsService.listInnings({
      universityId,
      ...(matchId && { matchId }),
      ...(status && { status: status as InningsStatus }),
    });

    res.status(200).json({ success: true, data: innings });
  } catch (err) {
    next(err);
  }
}

export async function getInnings(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = requireValidUuid(req.params.id, "id");
    const universityId = requireValidUuid(req.query.universityId, "universityId");

    const innings = await inningsService.getInnings(id, universityId);

    res.status(200).json({ success: true, data: innings });
  } catch (err) {
    next(err);
  }
}

export async function getInningsScoringState(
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

    const state = await inningsService.getInningsScoringState(id, universityId);

    res.status(200).json({ success: true, data: state });
  } catch (err) {
    next(err);
  }
}

export async function updateInnings(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = requireValidUuid(req.params.id, "id");

    const { totalRuns, wickets, totalBalls, status } = req.body;

    if (
      totalRuns !== undefined ||
      wickets !== undefined ||
      totalBalls !== undefined
    ) {
      res.status(400).json({
        success: false,
        message:
          "totalRuns, wickets, and totalBalls are derived from score events and cannot be modified directly",
      });
      return;
    }

    if (status === undefined || !INNINGS_STATUSES.includes(status)) {
      res.status(400).json({
        success: false,
        message:
          "status is required and must be NOT_STARTED, IN_PROGRESS, COMPLETED or DECLARED",
      });
      return;
    }

    const innings = await inningsService.updateInnings(id, {
      status: status as InningsStatus,
    });

    broadcastToMatch(innings.matchId, {
      type: "SCORE_UPDATED",
      matchId: innings.matchId,
    });

    res.status(200).json({ success: true, data: innings });
  } catch (err) {
    next(err);
  }
}

export async function deleteInnings(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = requireValidUuid(req.params.id, "id");

    await inningsService.deleteInnings(id);

    res.status(200).json({
      success: true,
      message: "Innings deleted",
    });
  } catch (err) {
    if (
      err instanceof Error &&
      "code" in err &&
      (err.code === "P2003" || err.code === "P2014")
    ) {
      res.status(409).json({
        success: false,
        message: "Innings has score events — it cannot be deleted",
      });
      return;
    }

    next(err);
  }
}

export async function updateBattingPair(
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

    const strikerId = requireValidUuid(req.body?.strikerId, "strikerId");
    const nonStrikerId = requireValidUuid(req.body?.nonStrikerId, "nonStrikerId");

    if (req.body?.expectedStrikerId === undefined) {
      throw new AppError(400, "expectedStrikerId is required (null if unset).");
    }
    if (req.body?.expectedNonStrikerId === undefined) {
      throw new AppError(400, "expectedNonStrikerId is required (null if unset).");
    }

    const expectedStrikerId =
      req.body.expectedStrikerId === null
        ? null
        : requireValidUuid(req.body.expectedStrikerId, "expectedStrikerId");

    const expectedNonStrikerId =
      req.body.expectedNonStrikerId === null
        ? null
        : requireValidUuid(req.body.expectedNonStrikerId, "expectedNonStrikerId");

    const innings = await inningsService.updateBattingPair(id, authUser.userId, {
      strikerId,
      nonStrikerId,
      expectedStrikerId,
      expectedNonStrikerId,
    });

    broadcastToMatch(innings.matchId, {
      type: "SCORE_UPDATED",
      matchId: innings.matchId,
    });

    res.status(200).json({
      success: true,
      message: "Batting pair updated successfully.",
      data: innings,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateBowler(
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

    const bowlerId = requireValidUuid(req.body?.bowlerId, "bowlerId");

    if (req.body?.expectedBowlerId === undefined) {
      throw new AppError(400, "expectedBowlerId is required (null if unset).");
    }

    const expectedBowlerId =
      req.body.expectedBowlerId === null
        ? null
        : requireValidUuid(req.body.expectedBowlerId, "expectedBowlerId");

    const innings = await inningsService.updateBowler(id, authUser.userId, {
      bowlerId,
      expectedBowlerId,
    });

    broadcastToMatch(innings.matchId, {
      type: "SCORE_UPDATED",
      matchId: innings.matchId,
    });

    res.status(200).json({
      success: true,
      message: "Bowler updated successfully.",
      data: innings,
    });
  } catch (err) {
    next(err);
  }
}

export async function retireHurt(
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

    const retiredBatterId = requireValidUuid(
      req.body?.retiredBatterId,
      "retiredBatterId",
    );
    const replacementBatterId = requireValidUuid(
      req.body?.replacementBatterId,
      "replacementBatterId",
    );

    if (req.body?.expectedStrikerId === undefined) {
      throw new AppError(400, "expectedStrikerId is required (null if unset).");
    }
    if (req.body?.expectedNonStrikerId === undefined) {
      throw new AppError(
        400,
        "expectedNonStrikerId is required (null if unset).",
      );
    }

    const expectedStrikerId =
      req.body.expectedStrikerId === null
        ? null
        : requireValidUuid(req.body.expectedStrikerId, "expectedStrikerId");

    const expectedNonStrikerId =
      req.body.expectedNonStrikerId === null
        ? null
        : requireValidUuid(
            req.body.expectedNonStrikerId,
            "expectedNonStrikerId",
          );

    const result = await inningsService.retireHurtBatter(id, authUser.userId, {
      retiredBatterId,
      replacementBatterId,
      expectedStrikerId,
      expectedNonStrikerId,
    });

    broadcastToMatch(result.innings.matchId, {
      type: "SCORE_UPDATED",
      matchId: result.innings.matchId,
    });

    res.status(200).json({
      success: true,
      message: "Retired hurt recorded successfully.",
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateInningsLimits(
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

    const {
      oversLimit,
      maxOversPerBowler,
      revisedTarget,
      expectedOversLimit,
      expectedMaxOversPerBowler,
      expectedRevisedTarget,
    } = req.body ?? {};

    if (expectedOversLimit === undefined) {
      throw new AppError(400, "expectedOversLimit is required (null if unset).");
    }
    if (expectedMaxOversPerBowler === undefined) {
      throw new AppError(
        400,
        "expectedMaxOversPerBowler is required (null if unset).",
      );
    }
    if (expectedRevisedTarget === undefined) {
      throw new AppError(
        400,
        "expectedRevisedTarget is required (null if unset).",
      );
    }

    if (
      expectedOversLimit !== null &&
      (typeof expectedOversLimit !== "number" ||
        !Number.isInteger(expectedOversLimit))
    ) {
      throw new AppError(400, "expectedOversLimit must be an integer or null.");
    }
    if (
      expectedMaxOversPerBowler !== null &&
      (typeof expectedMaxOversPerBowler !== "number" ||
        !Number.isInteger(expectedMaxOversPerBowler))
    ) {
      throw new AppError(
        400,
        "expectedMaxOversPerBowler must be an integer or null.",
      );
    }
    if (
      expectedRevisedTarget !== null &&
      (typeof expectedRevisedTarget !== "number" ||
        !Number.isInteger(expectedRevisedTarget))
    ) {
      throw new AppError(
        400,
        "expectedRevisedTarget must be an integer or null.",
      );
    }

    if (
      oversLimit !== undefined &&
      (typeof oversLimit !== "number" || !Number.isInteger(oversLimit) || oversLimit < 1)
    ) {
      throw new AppError(400, "oversLimit must be a positive integer.");
    }
    if (
      maxOversPerBowler !== undefined &&
      (typeof maxOversPerBowler !== "number" ||
        !Number.isInteger(maxOversPerBowler) ||
        maxOversPerBowler < 1)
    ) {
      throw new AppError(400, "maxOversPerBowler must be a positive integer.");
    }
    if (
      revisedTarget !== undefined &&
      (typeof revisedTarget !== "number" ||
        !Number.isInteger(revisedTarget) ||
        revisedTarget < 1)
    ) {
      throw new AppError(400, "revisedTarget must be a positive integer.");
    }

    const innings = await inningsService.updateInningsLimits(
      id,
      authUser.userId,
      {
        ...(oversLimit !== undefined && { oversLimit }),
        ...(maxOversPerBowler !== undefined && { maxOversPerBowler }),
        ...(revisedTarget !== undefined && { revisedTarget }),
        expectedOversLimit,
        expectedMaxOversPerBowler,
        expectedRevisedTarget,
      },
    );

    broadcastToMatch(innings.matchId, {
      type: "SCORE_UPDATED",
      matchId: innings.matchId,
    });

    res.status(200).json({
      success: true,
      message: "Innings limits updated successfully.",
      data: innings,
    });
  } catch (err) {
    next(err);
  }
}

export async function undoLastEvent(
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

    const expectedLastEventId = requireValidUuid(
      req.body?.expectedLastEventId,
      "expectedLastEventId",
    );

    const { reason } = req.body ?? {};
    if (reason !== undefined && typeof reason !== "string") {
      throw new AppError(400, "reason must be a string.");
    }

    const result = await inningsService.undoLastScoreEvent(id, authUser.userId, {
      expectedLastEventId,
      ...(reason !== undefined && { reason }),
    });

    broadcastToMatch(result.innings.matchId, {
      type: "SCORE_UPDATED",
      matchId: result.innings.matchId,
    });

    res.status(200).json({
      success: true,
      message: "Last score event undone successfully.",
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

