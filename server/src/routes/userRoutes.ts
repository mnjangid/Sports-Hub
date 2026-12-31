import { Router } from "express";

import { getStudents } from "../controllers/userController.js";

import { authMiddleware } from "../middlewares/authMiddleware.js";
import { requireRole } from "../middlewares/roleMiddleware.js";

const router = Router();

router.get(
  "/",
  authMiddleware,
  requireRole("STUDENT", "COORDINATOR", "ADMIN"),
  getStudents,
);

export default router;