import type { Request, Response, NextFunction } from "express";
import {
  getAllTournaments,
  getTournamentById,
  createTournament,
} from "../services/tournamentService.js";
import { TournamentFormat } from "../../generated/prisma/client.js";
import { requireValidUuid } from "../utils/validation.js";

export async function getTournaments(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const universityId = requireValidUuid(req.query.universityId, "universityId");
    const tournaments = await getAllTournaments(universityId);

    res.status(200).json({
      success: true,
      count: tournaments.length,
      data: tournaments,
    });
  } catch (error) {
    next(error);
  }
}

export async function getTournamentByIdController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = requireValidUuid(req.params.id, "id");
    const universityId = requireValidUuid(req.query.universityId, "universityId");

    const tournament = await getTournamentById(id, universityId);

    if (!tournament) {
      res.status(404).json({
        success: false,
        message: "Tournament not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: tournament,
    });
  } catch (error) {
    next(error);
  }
}

export async function createTournamentController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const authUser = res.locals.authUser;
    if (!authUser?.userId || !authUser?.universityId) {
      res.status(403).json({
        success: false,
        message: "A university-scoped account is required for this operation.",
      });
      return;
    }

    const {
      name,
      description,
      sportId,
      sportIds,
      format,
      startDate,
      endDate,
    } = req.body;

    if (typeof name !== "string" || !name.trim()) {
      res.status(400).json({
        success: false,
        message: "name is required",
      });
      return;
    }

    let resolvedSportIds: string[] = [];
    if (sportIds !== undefined) {
      if (!Array.isArray(sportIds) || sportIds.length === 0) {
        res.status(400).json({
          success: false,
          message: "sportIds must be a non-empty array of UUIDs",
        });
        return;
      }
      resolvedSportIds = Array.from(
        new Set(sportIds.map((id) => requireValidUuid(id, "sportIds"))),
      );
    } else {
      const validSportId = requireValidUuid(sportId, "sportId");
      resolvedSportIds = [validSportId];
    }

    if (description !== undefined && typeof description !== "string") {
      res.status(400).json({
        success: false,
        message: "description must be a string",
      });
      return;
    }

    if (
      format !== undefined &&
      (typeof format !== "string" ||
        !Object.values(TournamentFormat).includes(
          format as (typeof TournamentFormat)[keyof typeof TournamentFormat],
        ))
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid tournament format",
      });
      return;
    }

    let parsedStartDate: Date | undefined;
    if (startDate !== undefined) {
      if (typeof startDate !== "string" || Number.isNaN(Date.parse(startDate))) {
        res.status(400).json({
          success: false,
          message: "startDate must be a valid date string",
        });
        return;
      }
      parsedStartDate = new Date(startDate);
    }

    let parsedEndDate: Date | undefined;
    if (endDate !== undefined) {
      if (typeof endDate !== "string" || Number.isNaN(Date.parse(endDate))) {
        res.status(400).json({
          success: false,
          message: "endDate must be a valid date string",
        });
        return;
      }
      parsedEndDate = new Date(endDate);
    }

    if (parsedStartDate && parsedEndDate && parsedEndDate < parsedStartDate) {
      res.status(400).json({
        success: false,
        message: "endDate cannot be earlier than startDate",
      });
      return;
    }

    const tournament = await createTournament({
      name: name.trim(),
      universityId: authUser.universityId,
      sportIds: resolvedSportIds,
      createdBy: authUser.userId,
      ...(description !== undefined && { description }),
      ...(format !== undefined && {
        format:
          format as (typeof TournamentFormat)[keyof typeof TournamentFormat],
      }),
      ...(parsedStartDate !== undefined && { startDate: parsedStartDate }),
      ...(parsedEndDate !== undefined && { endDate: parsedEndDate }),
    });

    res.status(201).json({
      success: true,
      message: "Tournament created successfully",
      data: tournament,
    });
  } catch (error) {
    next(error);
  }
}
