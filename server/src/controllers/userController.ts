import type { Request, Response, NextFunction } from "express";

import { getUniversityStudents } from "../services/userService.js";

export async function getStudents(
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

        // Validate search parameter.
        const searchParam = req.query.search;

        if (
            searchParam !== undefined &&
            typeof searchParam !== "string"
        ) {
            res.status(400).json({
                success: false,
                message: "Invalid search parameter.",
            });
            return;
        }

        const search = searchParam?.trim();

        if (search && search.length > 100) {
            res.status(400).json({
                success: false,
                message: "Search query cannot exceed 100 characters.",
            });
            return;
        }

        // Parse pagination parameters.
        const pageParam = req.query.page;
        const limitParam = req.query.limit;

        if (
            (pageParam !== undefined && typeof pageParam !== "string") ||
            (limitParam !== undefined && typeof limitParam !== "string")
        ) {
            res.status(400).json({
                success: false,
                message: "Invalid pagination parameters.",
            });
            return;
        }

        const page = pageParam === undefined ? 1 : Number(pageParam);
        const limit = limitParam === undefined ? 10 : Number(limitParam);

        if (
            !Number.isInteger(page) ||
            page < 1 ||
            !Number.isInteger(limit) ||
            limit < 1 ||
            limit > 50
        ) {
            res.status(400).json({
                success: false,
                message: "Invalid page or limit value.",
            });
            return;
        }

        const { students, total } = await getUniversityStudents({
            universityId: authUser.universityId,
            ...(search ? { search } : {}),
            skip: (page - 1) * limit,
            take: limit,
        });
        res.status(200).json({
            success: true,
            message: "University students fetched successfully.",
            data: students,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
            },
        });
    } catch (error) {
        next(error);
    }
}