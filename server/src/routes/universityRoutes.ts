import { Router } from "express";
import * as universityController from "../controllers/universityController.js";
import { authMiddleware, optionalAuthMiddleware } from "../middlewares/authMiddleware.js";
import { requireRole } from "../middlewares/roleMiddleware.js";

const router = Router();

router.get("/", optionalAuthMiddleware, universityController.listUniversities);
router.get("/:id", optionalAuthMiddleware, universityController.getUniversity);

router.post(
  "/",
  authMiddleware,
  requireRole("SUPER_ADMIN"),
  universityController.createUniversity,
);

router.patch(
  "/:id",
  authMiddleware,
  requireRole("SUPER_ADMIN", "ADMIN"),
  universityController.updateUniversity,
);

router.delete(
  "/:id",
  authMiddleware,
  requireRole("SUPER_ADMIN"),
  universityController.deactivateUniversity,
);

router.post(
  "/:id/admins",
  authMiddleware,
  requireRole("SUPER_ADMIN"),
  universityController.assignUniversityAdmin,
);

export default router;
