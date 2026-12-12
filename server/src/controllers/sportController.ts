import type { Request, Response, NextFunction } from "express";
import type { RecordStatus } from "../../generated/prisma/client.js";
import * as sportService from "../services/sportService.js";
import { AppError } from "../utils/appError.js";
import { requireValidUuid } from "../utils/validation.js";

function badId(res: Response): null {
  res.status(400).json({ success: false, message: "id param is required" });
  return null;
}

function getActor(res: Response) {
  const authUser = res.locals.authUser;
  const roles: string[] = Array.isArray(authUser?.roles) ? authUser.roles : [];
  return {
    universityId: (authUser?.universityId ?? null) as string | null,
    isSuperAdmin: roles.includes("SUPER_ADMIN"),
  };
}

export async function createSport(req: Request, res: Response, next: NextFunction) {
  try {
    const { universityId, name, description } = req.body;
    const validUniversityId =
      universityId !== undefined
        ? requireValidUuid(universityId, "universityId")
        : undefined;
    if (!name || typeof name !== "string" || !name.trim()) {
      throw new AppError(400, "name is required and should be a non-empty string");
    }
    if (description !== undefined && description !== null && typeof description !== "string") {
      throw new AppError(400, "description must be a string or null");
    }

    const sport = await sportService.createSport(
      {
        ...(validUniversityId !== undefined && { universityId: validUniversityId }),
        name,
        ...(description !== undefined && { description }),
      },
      getActor(res),
    );
    res.status(201).json({ success: true, data: sport });
  } catch (err) {
    next(err);
  }
}

export async function listSports(req: Request, res: Response, next: NextFunction) {
  try {
    const universityId = requireValidUuid(req.query.universityId, "universityId");
    const rawStatus = req.query.status;
    const status = typeof rawStatus === "string" ? rawStatus : undefined;
    if (status !== undefined && status !== "ACTIVE" && status !== "INACTIVE") {
      throw new AppError(400, "status must be ACTIVE or INACTIVE");
    }
    const sports = await sportService.listSports({
      universityId,
      ...(status && { status: status as RecordStatus }),
    });
    res.status(200).json({ success: true, data: sports });
  } catch (err) {
    next(err);
  }
}

export async function getSport(req: Request, res: Response, next: NextFunction) {
  try {
    const id = requireValidUuid(req.params.id, "id");
    const universityId = requireValidUuid(req.query.universityId, "universityId");
    const sport = await sportService.getSport(id, universityId);
    res.json({ success: true, data: sport });
  } catch (err) {
    next(err);
  }
}

export async function updateSport(req: Request, res: Response, next: NextFunction) {
  try {
    const id = requireValidUuid(req.params.id, "id");
    const { name, description, status } = req.body;
    if (name !== undefined && typeof name !== "string") {
      throw new AppError(400, "name must be a string");
    }
    if (description !== undefined && description !== null && typeof description !== "string") {
      throw new AppError(400, "description must be a string or null");
    }
    if (status !== undefined && status !== "ACTIVE" && status !== "INACTIVE") {
      throw new AppError(400, "status must be ACTIVE or INACTIVE");
    }

    const sport = await sportService.updateSport(
      id,
      {
        ...(name !== undefined && { name }),
        ...(description !== undefined && { description }),
        ...(status !== undefined && { status: status as RecordStatus }),
      },
      getActor(res),
    );
    res.json({ success: true, data: sport });
  } catch (err) {
    next(err);
  }
}

export async function deactivateSport(req: Request, res: Response, next: NextFunction) {
  try {
    const id = requireValidUuid(req.params.id, "id");
    const sport = await sportService.deactivateSport(id, getActor(res));
    res.json({ success: true, data: sport });
  } catch (err) {
    next(err);
  }
}
