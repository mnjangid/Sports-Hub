
import { Router } from "express";
import { getTournaments, getTournamentByIdController, createTournamentController, deleteTournamentController,updateTournamentController} from "../controllers/tournamentController.js";
import { authMiddleware } from "../middlewares/authMiddleware.js";
import { requireRole } from "../middlewares/roleMiddleware.js";
import { requireSportCreateAccess } from "../middlewares/sportAuthorization.js";


const router = Router();

router.get("/", getTournaments);
router.get("/:id", getTournamentByIdController);
router.post("/", authMiddleware, requireRole("ADMIN"), requireSportCreateAccess, createTournamentController);
router.delete(
    "/:id",
    authMiddleware,
    requireRole("ADMIN"),
    deleteTournamentController,
);
router.patch(
  "/:id",
  authMiddleware,
  requireRole("ADMIN"),
  updateTournamentController,
);

export default router;
