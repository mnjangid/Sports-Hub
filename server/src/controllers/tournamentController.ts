import type { Request, Response, NextFunction } from "express";
import { AppError } from "../utils/appError.js";
import {
  getAllTournaments,
  getTournamentById,
  createTournament,
  deleteTournament,
  updateTournament,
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


export async function deleteTournamentController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const authUser = res.locals.authUser;

    if (!authUser?.userId || !authUser?.universityId) {
      res.status(403).json({
        success: false,
        message:
          "A university-scoped account is required for this operation.",
      });
      return;
    }

    const id = requireValidUuid(req.params.id, "id");

    const tournament = await deleteTournament(
      id,
      authUser.universityId,
    );

    res.status(200).json({
      success: true,
      message: "Tournament deleted successfully.",
      data: tournament,
    });
  } catch (error) {
    next(error);
  }
}


export async function updateTournamentController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const authUser = res.locals.authUser;

    if (!authUser?.userId || !authUser?.universityId) {
      res.status(403).json({
        success: false,
        message:
          "A university-scoped account is required for this operation.",
      });
      return;
    }

    const id = requireValidUuid(req.params.id, "id");
    const body = req.body;

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new AppError(400, "A valid request body is required.");
    }

    const input: {
      name?: string;
      description?: string | null;
      format?: TournamentFormat;
      startDate?: Date | null;
      endDate?: Date | null;
      sportIds?: string[];
    } = {};

    // Name
    if (body.name !== undefined) {
      if (
        typeof body.name !== "string" ||
        !body.name.trim()
      ) {
        throw new AppError(400, "Valid tournament name is required.");
      }

      input.name = body.name.trim();
    }

    // Description
    if (body.description !== undefined) {
      if (
        body.description !== null &&
        typeof body.description !== "string"
      ) {
        throw new AppError(400, "Invalid description.");
      }

      input.description =
        typeof body.description === "string"
          ? body.description.trim()
          : null;
    }

    // Format
    if (body.format !== undefined) {
      if (
        typeof body.format !== "string" ||
        !Object.values(TournamentFormat).includes(
          body.format as TournamentFormat,
        )
      ) {
        throw new AppError(400, "Invalid tournament format.");
      }

      input.format = body.format as TournamentFormat;
    }

    // Start date
    if (body.startDate !== undefined) {
      if (body.startDate === null) {
        input.startDate = null;
      } else if (typeof body.startDate === "string") {
        const date = new Date(body.startDate);

        if (Number.isNaN(date.getTime())) {
          throw new AppError(400, "Invalid start date.");
        }

        input.startDate = date;
      } else {
        throw new AppError(400, "Invalid start date.");
      }
    }

    // End date
    if (body.endDate !== undefined) {
      if (body.endDate === null) {
        input.endDate = null;
      } else if (typeof body.endDate === "string") {
        const date = new Date(body.endDate);

        if (Number.isNaN(date.getTime())) {
          throw new AppError(400, "Invalid end date.");
        }

        input.endDate = date;
      } else {
        throw new AppError(400, "Invalid end date.");
      }
    }

    // Sport IDs
    if (body.sportIds !== undefined) {
      if (
        !Array.isArray(body.sportIds) ||
        body.sportIds.length === 0
      ) {
        throw new AppError(
          400,
          "sportIds must be a non-empty array.",
        );
      }

      input.sportIds = body.sportIds.map(
        (sportId: unknown) => {
          if (typeof sportId !== "string") {
            throw new AppError(400, "Invalid sport ID.");
          }

          return requireValidUuid(sportId, "sportId");
        },
      );
    }

    if (Object.keys(input).length === 0) {
      throw new AppError(
        400,
        "At least one field must be provided for update.",
      );
    }

    const updatedTournament = await updateTournament(
      id,
      authUser.universityId,
      input,
    );

    res.status(200).json({
      success: true,
      message: "Tournament updated successfully.",
      data: updatedTournament,
    });
  } catch (error) {
    next(error);
  }
}
