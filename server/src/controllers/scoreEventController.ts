import type { Request, Response, NextFunction } from "express";
import {
  createScoreEvent,
  updateScoreEvent,
} from "../services/scoreEventService.js";
import { AppError } from "../utils/appError.js";
import { requireValidUuid } from "../utils/validation.js";

export async function createScoreEventController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const result = await createScoreEvent(req.body);

    return res.status(201).json({
      success: true,
      message: "Score event created successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function correctScoreEventController(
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

    const result = await updateScoreEvent(id, authUser.userId, req.body);

    return res.status(200).json({
      success: true,
      message: "Score event corrected successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}
