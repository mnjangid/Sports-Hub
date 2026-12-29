
import type { Request, Response, NextFunction } from "express";
import { assignCoordinatorToSport, getUniversityCoordinatorAssignments, deactivateCoordinatorAssignment } from "../services/coordinatorAssignmentService.js";
import { requireValidUuid } from "../utils/validation.js";
import { prisma } from "../db/prisma.js";

export async function assignCoordinator(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const authUser = res.locals.authUser;
    if (!authUser?.userId || !authUser?.universityId) {
      res.status(403).json({
        success: false,
        message: "A valid university context is required.",
      });
      return;
    }

    const userId = requireValidUuid(req.body?.userId, "userId");
    const sportId = requireValidUuid(req.body?.sportId, "sportId");

    const assignment = await assignCoordinatorToSport({
      userId,
      sportId,
      assignedBy: authUser.userId,
      universityId: authUser.universityId,
    });

    res.status(201).json({
      success: true,
      message: "Coordinator assigned successfully.",
      data: assignment,
    });
  } catch (error) {
    if (error instanceof Error) {
      const knownErrors: Record<string, { status: number; message: string }> = {
        TARGET_USER_NOT_FOUND: {
          status: 404,
          message: "Active user not found in your university.",
        },
        SPORT_NOT_FOUND: {
          status: 404,
          message: "Active sport not found in your university.",
        },
        ACTIVE_ASSIGNMENT_ALREADY_EXISTS: {
          status: 409,
          message: "This user is already assigned to this sport.",
        },
        COORDINATOR_ROLE_NOT_CONFIGURED: {
          status: 500,
          message: "Coordinator role is not configured.",
        },
      };

      const knownError = knownErrors[error.message];

      if (knownError) {
        res.status(knownError.status).json({
          success: false,
          message: knownError.message,
        });
        return;
      }
    }

    next(error);
  }
}


export async function getMyAssignments(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const authUser = res.locals.authUser;
    if (!authUser?.userId) {
      res.status(403).json({ success: false, message: "Login required." });
      return;
    }

    const assignments = await prisma.coordinatorAssignment.findMany({
      where: { userId: authUser.userId, status: "ACTIVE" },
      include: { sport: { select: { id: true, name: true } } },
      orderBy: { assignedAt: "asc" },
    });

    res.json({ success: true, data: assignments });
  } catch (error) {
    next(error);
  }
}


export async function getUniversityAssignments(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const authUser = res.locals.authUser;

    if (!authUser?.userId || !authUser?.universityId) {
      res.status(403).json({
        success: false,
        message: "A valid university context is required.",
      });
      return;
    }

    const assignments = await getUniversityCoordinatorAssignments(
      authUser.universityId,
    );

    res.status(200).json({
      success: true,
      message: "Coordinator assignments fetched successfully.",
      data: assignments,
    });
  } catch (error) {
    next(error);
  }
}

export async function deactivateCoordinator(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const authUser = res.locals.authUser;

    if (!authUser?.userId || !authUser?.universityId) {
      res.status(403).json({
        success: false,
        message: "A valid university context is required.",
      });
      return;
    }

    const assignmentId = requireValidUuid(
      req.params.id,
      "assignmentId",
    );

    const assignment = await deactivateCoordinatorAssignment(
      assignmentId,
      authUser.universityId,
    );

    res.status(200).json({
      success: true,
      message: "Coordinator assignment deactivated successfully.",
      data: assignment,
    });
  } catch (error) {
    if (error instanceof Error) {
      const knownErrors: Record<
        string,
        { status: number; message: string }
      > = {
        ASSIGNMENT_NOT_FOUND: {
          status: 404,
          message: "Active coordinator assignment not found.",
        },
      };

      const knownError = knownErrors[error.message];

      if (knownError) {
        res.status(knownError.status).json({
          success: false,
          message: knownError.message,
        });
        return;
      }
    }

    next(error);
  }
}