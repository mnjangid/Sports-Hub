import type { Request, Response, NextFunction } from "express";
import type { RecordStatus } from "../../generated/prisma/client.js";
import * as universityService from "../services/universityService.js";
import { AppError } from "../utils/appError.js";
import { requireValidUuid } from "../utils/validation.js";

function getActor(res: Response) {
  const authUser = res.locals.authUser;
  const roles: string[] = Array.isArray(authUser?.roles) ? authUser.roles : [];
  return {
    universityId: (authUser?.universityId ?? null) as string | null,
    isSuperAdmin: roles.includes("SUPER_ADMIN"),
  };
}

export async function createUniversity(req: Request, res: Response, next: NextFunction) {
  try {
    const { name, logoUrl, description } = req.body;
    if (typeof name !== "string" || !name.trim()) {
      throw new AppError(400, "name is required and should be a non-empty string");
    }
    if (logoUrl !== undefined && logoUrl !== null && typeof logoUrl !== "string") {
      throw new AppError(400, "logoUrl must be a string or null");
    }
    if (description !== undefined && description !== null && typeof description !== "string") {
      throw new AppError(400, "description must be a string or null");
    }
    const university = await universityService.createUniversity({
      name,
      ...(logoUrl !== undefined && { logoUrl }),
      ...(description !== undefined && { description }),
    });
    res.status(201).json({ success: true, data: university });
  } catch (err) {
    next(err);
  }
}

export async function listUniversities(req: Request, res: Response, next: NextFunction) {
  try {
    const rawStatus = req.query.status;
    const status = typeof rawStatus === "string" ? rawStatus : undefined;
    if (status !== undefined && status !== "ACTIVE" && status !== "INACTIVE") {
      throw new AppError(400, "status must be ACTIVE or INACTIVE");
    }

    if (status === "INACTIVE") {
      const authUser = res.locals.authUser;
      if (!authUser?.userId) {
        throw new AppError(401, "Authentication required to view inactive universities.");
      }
      const roles: string[] = Array.isArray(authUser.roles) ? authUser.roles : [];
      if (!roles.includes("SUPER_ADMIN")) {
        throw new AppError(403, "Only a platform super-admin can view inactive universities.");
      }
    }

    const universities = await universityService.listUniversities(
      (status as RecordStatus | undefined) ?? "ACTIVE",
    );
    res.status(200).json({ success: true, data: universities });
  } catch (err) {
    next(err);
  }
}

export async function getUniversity(req: Request, res: Response, next: NextFunction) {
  try {
    const id = requireValidUuid(req.params.id, "id");
    const authUser = res.locals.authUser;
    const roles: string[] = Array.isArray(authUser?.roles) ? authUser.roles : [];
    const includeInactive =
      roles.includes("SUPER_ADMIN") ||
      (roles.includes("ADMIN") && authUser?.universityId === id);

    const university = await universityService.getUniversity(id, includeInactive);
    res.json({ success: true, data: university });
  } catch (err) {
    next(err);
  }
}

export async function updateUniversity(req: Request, res: Response, next: NextFunction) {
  try {
    const id = requireValidUuid(req.params.id, "id");
    const { name, logoUrl, description, status } = req.body;
    if (name !== undefined && typeof name !== "string") {
      throw new AppError(400, "name must be a string");
    }
    if (logoUrl !== undefined && logoUrl !== null && typeof logoUrl !== "string") {
      throw new AppError(400, "logoUrl must be a string or null");
    }
    if (description !== undefined && description !== null && typeof description !== "string") {
      throw new AppError(400, "description must be a string or null");
    }
    if (status !== undefined && status !== "ACTIVE" && status !== "INACTIVE") {
      throw new AppError(400, "status must be ACTIVE or INACTIVE");
    }

    const university = await universityService.updateUniversity(
      id,
      {
        ...(name !== undefined && { name }),
        ...(logoUrl !== undefined && { logoUrl }),
        ...(description !== undefined && { description }),
        ...(status !== undefined && { status: status as RecordStatus }),
      },
      getActor(res),
    );
    res.json({ success: true, data: university });
  } catch (err) {
    next(err);
  }
}

export async function deactivateUniversity(req: Request, res: Response, next: NextFunction) {
  try {
    const id = requireValidUuid(req.params.id, "id");
    const university = await universityService.deactivateUniversity(id);
    res.json({ success: true, data: university });
  } catch (err) {
    next(err);
  }
}

export async function assignUniversityAdmin(req: Request, res: Response, next: NextFunction) {
  try {
    const id = requireValidUuid(req.params.id, "id");
    const userId = requireValidUuid(req.body?.userId, "userId");
    const assignment = await universityService.assignUniversityAdmin(id, userId);
    res.status(201).json({
      success: true,
      message: "University administrator assigned successfully.",
      data: assignment,
    });
  } catch (err) {
    next(err);
  }
}
