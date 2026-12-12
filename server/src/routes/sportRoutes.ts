
import { Router } from "express";
import * as sportController from "../controllers/sportController.js";
import { authMiddleware } from "../middlewares/authMiddleware.js";
import { requireRole } from "../middlewares/roleMiddleware.js";

const router = Router();

// Public endpoints: anyone can view sports.
router.get("/", sportController.listSports);
router.get("/:id", sportController.getSport);

// Admin (own university) / Super-admin endpoints.
router.post(
  "/",
  authMiddleware,
  requireRole("ADMIN", "SUPER_ADMIN"),
  sportController.createSport,
);

router.patch(
  "/:id",
  authMiddleware,
  requireRole("ADMIN", "SUPER_ADMIN"),
  sportController.updateSport,
);

router.delete(
  "/:id",
  authMiddleware,
  requireRole("ADMIN", "SUPER_ADMIN"),
  sportController.deactivateSport,
);

export default router;
